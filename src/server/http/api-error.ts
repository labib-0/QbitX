import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "@/server/observability/logger";

const GENERIC_SERVER_ERROR = "An unexpected server error occurred. Please try again.";
const GENERIC_CLIENT_ERROR = "Invalid request.";

/**
 * Log the real failure server-side and return a generic 5xx body.
 *
 * API routes must never echo driver/connection/auth internals to clients:
 * error messages can contain connection strings, SQL, or stack details.
 */
export function internalErrorResponse(error: unknown, context: string) {
  logger.error("Unhandled API error", {
    route: context,
    errorName: error instanceof Error ? error.name : typeof error,
    errorMessage: error instanceof Error ? error.message : String(error),
  });

  return NextResponse.json(
    { success: false, error: GENERIC_SERVER_ERROR },
    { status: 500, headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * Same contract for malformed/unexpected 400 paths where the caught error
 * message would otherwise be reflected back to the caller.
 */
export function badRequestResponse(error: unknown, context: string) {
  logger.warn("Bad request", {
    route: context,
    errorMessage: error instanceof Error ? error.message : String(error),
  });

  return NextResponse.json(
    { success: false, error: GENERIC_CLIENT_ERROR },
    { status: 400, headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * Unified API route error mapper for auth, Zod validation, and internal failures.
 */
export function handleApiError(error: unknown, context: string) {
  const err = error as { name?: string; message?: string };
  if (err?.name === "UnauthorizedError") {
    return NextResponse.json(
      { success: false, error: err.message || "Authentication required" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (err?.name === "ForbiddenError") {
    return NextResponse.json(
      { success: false, error: err.message || "Insufficient permissions" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (err?.name === "NotFoundError") {
    return NextResponse.json(
      { success: false, error: err.message || "Resource not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (err?.name === "ServiceUnavailableError") {
    return NextResponse.json(
      { success: false, error: err.message || "Service temporarily unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { success: false, error: error.errors[0]?.message || GENERIC_CLIENT_ERROR },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  return internalErrorResponse(error, context);
}
