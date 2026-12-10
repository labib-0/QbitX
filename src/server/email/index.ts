import net from "node:net";
import tls from "node:tls";
import { isDemoModeEnabled } from "@/server/config/demo-mode";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailDispatchResult {
  delivered: boolean;
  provider: "resend" | "smtp" | "dev-log";
  devPreviewUrl?: string;
}

interface DevEmailOutboxEntry {
  to: string;
  subject: string;
  url?: string;
  createdAt: string;
}

const DEV_OUTBOX: DevEmailOutboxEntry[] = [];
const MAX_DEV_OUTBOX = 25;

function recordDevOutbox(entry: DevEmailOutboxEntry) {
  DEV_OUTBOX.unshift(entry);
  if (DEV_OUTBOX.length > MAX_DEV_OUTBOX) {
    DEV_OUTBOX.length = MAX_DEV_OUTBOX;
  }
}

export function getDevOutboxForRecipient(email: string): DevEmailOutboxEntry | undefined {
  if (process.env.NODE_ENV === "production" || !isDemoModeEnabled()) {
    return undefined;
  }
  const normalized = email.trim().toLowerCase();
  return DEV_OUTBOX.find((item) => item.to.toLowerCase() === normalized);
}

/**
 * Minimal RFC-2821 SMTP delivery helper using Node's native net/tls sockets.
 * Supports STARTTLS on port 587 and implicit TLS on port 465 when SMTP_HOST is set.
 */
async function sendViaSmtp(msg: EmailMessage): Promise<void> {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";
  const fromAddress = process.env.EMAIL_FROM || "QbitX <no-reply@qbitx.com>";
  const envelopeFromMatch = fromAddress.match(/<([^>]+)>/);
  const envelopeFrom = envelopeFromMatch ? envelopeFromMatch[1] : fromAddress;

  if (!host) {
    throw new Error("SMTP_HOST is not configured");
  }

  return new Promise<void>((resolve, reject) => {
    const useImplicitTls = port === 465 || process.env.SMTP_SECURE === "true";
    let socket: net.Socket | tls.TLSSocket = useImplicitTls
      ? tls.connect({ host, port, servername: host })
      : net.createConnection({ host, port });

    let step = 0;
    let buffer = "";
    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error("SMTP delivery timed out"));
    }, 10000);

    const writeLine = (cmd: string) => {
      socket.write(`${cmd}\r\n`);
    };

    const handleResponse = (code: number, line: string) => {
      if (code >= 400) {
        clearTimeout(timeout);
        socket.destroy();
        reject(new Error(`SMTP error (${code}): ${line}`));
        return;
      }

      if (step === 0 && code === 220) {
        step = 1;
        writeLine(`EHLO qbitx.local`);
      } else if (step === 1 && code === 250) {
        if (!useImplicitTls && port === 587) {
          step = 2;
          writeLine("STARTTLS");
        } else if (user && pass) {
          step = 4;
          writeLine("AUTH LOGIN");
        } else {
          step = 6;
          writeLine(`MAIL FROM:<${envelopeFrom}>`);
        }
      } else if (step === 2 && code === 220) {
        const plainSocket = socket;
        socket = tls.connect({ socket: plainSocket, servername: host }, () => {
          step = 3;
          writeLine("EHLO qbitx.local");
        });
        socket.on("data", onData);
        socket.on("error", onError);
      } else if (step === 3 && code === 250) {
        if (user && pass) {
          step = 4;
          writeLine("AUTH LOGIN");
        } else {
          step = 6;
          writeLine(`MAIL FROM:<${envelopeFrom}>`);
        }
      } else if (step === 4 && code === 334) {
        step = 5;
        writeLine(Buffer.from(user).toString("base64"));
      } else if (step === 5 && code === 334) {
        step = 51;
        writeLine(Buffer.from(pass).toString("base64"));
      } else if (step === 51 && code === 235) {
        step = 6;
        writeLine(`MAIL FROM:<${envelopeFrom}>`);
      } else if (step === 6 && code === 250) {
        step = 7;
        writeLine(`RCPT TO:<${msg.to}>`);
      } else if (step === 7 && code === 250) {
        step = 8;
        writeLine("DATA");
      } else if (step === 8 && code === 354) {
        step = 9;
        const mime = [
          `From: ${fromAddress}`,
          `To: ${msg.to}`,
          `Subject: ${msg.subject}`,
          `MIME-Version: 1.0`,
          `Content-Type: text/html; charset=UTF-8`,
          "",
          msg.html,
          ".",
        ].join("\r\n");
        socket.write(`${mime}\r\n`);
      } else if (step === 9 && code === 250) {
        step = 10;
        writeLine("QUIT");
        clearTimeout(timeout);
        socket.end();
        resolve();
      }
    };

    const onError = (err: Error) => {
      clearTimeout(timeout);
      reject(err);
    };

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\r\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line) continue;
        // Multi-line SMTP responses have '-' after 3-digit code; wait for space terminator
        const match = line.match(/^(\d{3})([\s-])(.*)$/);
        if (match && match[2] === " ") {
          handleResponse(parseInt(match[1], 10), match[3]);
        }
      }
    };

    socket.on("data", onData);
    socket.on("error", onError);
  });
}

export async function sendTransactionalEmail(
  msg: EmailMessage,
  meta?: { actionUrl?: string }
): Promise<EmailDispatchResult> {
  const fromAddress = process.env.EMAIL_FROM || "QbitX <no-reply@qbitx.com>";
  const isProduction = process.env.NODE_ENV === "production";

  if (process.env.RESEND_API_KEY) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: msg.to,
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
        }),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        console.error(`[QbitX Email] Resend returned ${response.status}: ${bodyText}`);
      } else {
        return { delivered: true, provider: "resend" };
      }
    } catch (err) {
      console.error("[QbitX Email] Failed to dispatch via Resend:", err);
    }
  }

  if (process.env.SMTP_HOST) {
    try {
      await sendViaSmtp(msg);
      return { delivered: true, provider: "smtp" };
    } catch (err) {
      console.error("[QbitX Email] Failed to dispatch via SMTP:", err);
    }
  }

  if (!isProduction && isDemoModeEnabled()) {
    recordDevOutbox({
      to: msg.to,
      subject: msg.subject,
      url: meta?.actionUrl,
      createdAt: new Date().toISOString(),
    });
    console.info(
      `[QbitX Email Dev Fallback] To: ${msg.to} | Subject: ${msg.subject}${
        meta?.actionUrl ? ` | Action URL: ${meta.actionUrl}` : ""
      }`
    );
    return {
      delivered: false,
      provider: "dev-log",
      devPreviewUrl: meta?.actionUrl,
    };
  }

  console.warn(
    `[QbitX Email] Email '${msg.subject}' for ${msg.to} was not sent because neither RESEND_API_KEY nor SMTP_HOST is configured.`
  );
  return { delivered: false, provider: "dev-log" };
}

export async function sendVerificationEmail(to: string, url: string, userName?: string) {
  const safeName = userName ? ` ${userName}` : "";
  return sendTransactionalEmail(
    {
      to,
      subject: "Verify your QbitX email address",
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;">
        <h2>Welcome to QbitX${safeName}</h2>
        <p>Please verify your email address to unlock full platform capabilities:</p>
        <p><a href="${url}" style="display:inline-block;padding:12px 20px;background:#0ea5e9;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Verify Email Address</a></p>
        <p style="font-size:12px;color:#64748b;">Or copy this URL: ${url}</p>
      </div>`,
      text: `Verify your QbitX email address: ${url}`,
    },
    { actionUrl: url }
  );
}

export async function sendPasswordResetEmail(to: string, url: string, userName?: string) {
  const safeName = userName ? ` ${userName}` : "";
  return sendTransactionalEmail(
    {
      to,
      subject: "Reset your QbitX password",
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;">
        <h2>Password Reset Request${safeName}</h2>
        <p>We received a request to reset your QbitX account password. Click below to set a new password:</p>
        <p><a href="${url}" style="display:inline-block;padding:12px 20px;background:#0ea5e9;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Reset Password</a></p>
        <p style="font-size:12px;color:#64748b;">If you didn't request this, you can safely ignore this email. Link: ${url}</p>
      </div>`,
      text: `Reset your QbitX password: ${url}`,
    },
    { actionUrl: url }
  );
}
