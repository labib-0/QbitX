import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { runScheduledMaintenance } from "@/server/automation/cron-runner";

function verifyCronSecret(authHeader: string | null): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret || !authHeader) {
    return false;
  }
  const expected = `Bearer ${configuredSecret}`;
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(authHeader.trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

async function authorizeCronRequest(request: NextRequest): Promise<
  | {
      authorized: true;
      triggerSource: "cron" | "admin_manual";
      actorId?: string;
      actorName?: string;
    }
  | { authorized: false; status: 401 | 403; error: string }
> {
  const authHeader = request.headers.get("authorization");

  if (authHeader) {
    if (verifyCronSecret(authHeader)) {
      return {
        authorized: true,
        triggerSource: "cron",
        actorName: "Scheduled Cron",
      };
    }
    return {
      authorized: false,
      status: 401,
      error: "Unauthorized: Invalid cron bearer token",
    };
  }

  const sessionCtx = await getServerSession();
  if (!sessionCtx) {
    return {
      authorized: false,
      status: 401,
      error: "Unauthorized: Missing CRON_SECRET bearer token or admin session",
    };
  }

  if (sessionCtx.user.role !== "admin" && sessionCtx.user.role !== "super_admin") {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: Only admins may manually trigger platform maintenance",
    };
  }

  return {
    authorized: true,
    triggerSource: "admin_manual",
    actorId: sessionCtx.user.id,
    actorName: sessionCtx.user.name,
  };
}

async function executeCron(request: NextRequest) {
  try {
    const auth = await authorizeCronRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const result = await runScheduledMaintenance({
      triggerSource: auth.triggerSource,
      actorId: auth.actorId,
      actorName: auth.actorName,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error: unknown) {
    return handleApiError(error, "/api/cron/run");
  }
}

export async function GET(request: NextRequest) {
  return executeCron(request);
}

export async function POST(request: NextRequest) {
  return executeCron(request);
}
