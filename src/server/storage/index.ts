import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export type StorageMode = "s3" | "local";

export interface StoredFileResult {
  key: string;
  url: string;
  mode: StorageMode;
}

export interface StorageProvider {
  readonly mode: StorageMode;
  put(params: {
    fileName: string;
    body: Buffer;
    contentType: string;
  }): Promise<StoredFileResult>;
  get(fileName: string): Promise<Buffer | null>;
  delete(fileName: string): Promise<void>;
}

const TMP_UPLOAD_PREFIX = "/tmp/qbitx-uploads";

export function isS3StorageConfigured(): boolean {
  return Boolean(
    process.env.STORAGE_S3_BUCKET &&
      process.env.STORAGE_S3_ACCESS_KEY_ID &&
      process.env.STORAGE_S3_SECRET_ACCESS_KEY
  );
}

export function getStorageMode(): StorageMode {
  return isS3StorageConfigured() ? "s3" : "local";
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, msg: string): Buffer {
  return crypto.createHmac("sha256", key).update(msg, "utf8").digest();
}

export class S3CompatibleStorageProvider implements StorageProvider {
  readonly mode = "s3" as const;

  private readonly bucket: string;
  private readonly region: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly endpoint: string;
  private readonly publicBaseUrl?: string;

  constructor() {
    this.bucket = process.env.STORAGE_S3_BUCKET || "";
    this.region = process.env.STORAGE_S3_REGION || "auto";
    this.accessKeyId = process.env.STORAGE_S3_ACCESS_KEY_ID || "";
    this.secretAccessKey = process.env.STORAGE_S3_SECRET_ACCESS_KEY || "";
    const rawEndpoint =
      process.env.STORAGE_S3_ENDPOINT ||
      `https://${this.bucket}.s3.${this.region === "auto" ? "us-east-1" : this.region}.amazonaws.com`;
    this.endpoint = rawEndpoint.replace(/\/+$/, "");
    this.publicBaseUrl = process.env.STORAGE_S3_PUBLIC_URL?.replace(/\/+$/, "");
  }

  private buildObjectUrl(safeFile: string): URL {
    const base = new URL(this.endpoint);
    if (!base.hostname.startsWith(`${this.bucket}.`) && !base.pathname.includes(this.bucket)) {
      base.pathname = `${base.pathname.replace(/\/$/, "")}/${this.bucket}/${encodeURIComponent(safeFile)}`;
    } else {
      base.pathname = `${base.pathname.replace(/\/$/, "")}/${encodeURIComponent(safeFile)}`;
    }
    return base;
  }

  private signHeaders(method: "PUT" | "GET" | "DELETE", url: URL, payloadHash: string, contentType?: string) {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const service = "s3";

    const headers: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    };
    if (contentType) {
      headers["content-type"] = contentType;
    }

    const sortedKeys = Object.keys(headers).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join("");
    const signedHeaders = sortedKeys.join(";");
    const canonicalRequest = [
      method,
      url.pathname,
      url.searchParams.toString(),
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/${this.region}/${service}/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = hmacSha256(`AWS4${this.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.region);
    const kService = hmacSha256(kRegion, service);
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign, "utf8")
      .digest("hex");

    headers.authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return headers;
  }

  async put(params: {
    fileName: string;
    body: Buffer;
    contentType: string;
  }): Promise<StoredFileResult> {
    const safeFile = path.basename(params.fileName);
    const url = this.buildObjectUrl(safeFile);
    const headers = this.signHeaders("PUT", url, sha256Hex(params.body), params.contentType);

    const res = await fetch(url.toString(), {
      method: "PUT",
      headers,
      body: new Uint8Array(params.body),
    });
    if (!res.ok) {
      throw new Error(`S3 upload failed (${res.status})`);
    }

    const publicUrl = this.publicBaseUrl
      ? `${this.publicBaseUrl}/${encodeURIComponent(safeFile)}`
      : `/api/uploads?file=${encodeURIComponent(safeFile)}`;

    return {
      key: safeFile,
      url: publicUrl,
      mode: "s3",
    };
  }

  async get(fileName: string): Promise<Buffer | null> {
    const safeFile = path.basename(fileName);
    const url = this.buildObjectUrl(safeFile);
    const headers = this.signHeaders("GET", url, sha256Hex(""));
    const res = await fetch(url.toString(), { method: "GET", headers });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }

  async delete(fileName: string): Promise<void> {
    const safeFile = path.basename(fileName);
    const url = this.buildObjectUrl(safeFile);
    const headers = this.signHeaders("DELETE", url, sha256Hex(""));
    await fetch(url.toString(), { method: "DELETE", headers }).catch(() => {});
  }
}

export class LocalStorageProvider implements StorageProvider {
  readonly mode = "local" as const;

  async put(params: {
    fileName: string;
    body: Buffer;
  }): Promise<StoredFileResult> {
    const safeFile = path.basename(params.fileName);
    let publicUrl = `/uploads/${safeFile}`;

    try {
      await fs.mkdir(
        path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads"),
        { recursive: true }
      );
      await fs.writeFile(
        path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", safeFile),
        params.body
      );
    } catch {
      await fs.mkdir(TMP_UPLOAD_PREFIX, { recursive: true });
      await fs.writeFile(`${TMP_UPLOAD_PREFIX}/${safeFile}`, params.body);
      publicUrl = `/api/uploads?file=${encodeURIComponent(safeFile)}`;
    }

    return {
      key: safeFile,
      url: publicUrl,
      mode: "local",
    };
  }

  async get(fileName: string): Promise<Buffer | null> {
    const safeFile = path.basename(fileName);
    try {
      return await fs.readFile(
        path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", safeFile)
      );
    } catch {
      try {
        return await fs.readFile(`${TMP_UPLOAD_PREFIX}/${safeFile}`);
      } catch {
        return null;
      }
    }
  }

  async delete(fileName: string): Promise<void> {
    const safeFile = path.basename(fileName);
    await fs
      .unlink(
        path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", safeFile)
      )
      .catch(() => {});
    await fs.unlink(`${TMP_UPLOAD_PREFIX}/${safeFile}`).catch(() => {});
  }
}

export function getStorageProvider(): StorageProvider {
  return isS3StorageConfigured() ? new S3CompatibleStorageProvider() : new LocalStorageProvider();
}
