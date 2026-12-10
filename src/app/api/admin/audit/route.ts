import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20));
    const role = searchParams.get("role")?.trim() || "";
    const actionType = searchParams.get("actionType")?.trim() || "";
    const search = searchParams.get("search")?.trim() || "";

    const filters = [];
    if (role && role !== "all") {
      filters.push(eq(schema.auditLogs.actorRole, role));
    }
    if (actionType && actionType !== "all") {
      filters.push(eq(schema.auditLogs.actionType, actionType));
    }
    if (search) {
      const pattern = `%${search}%`;
      filters.push(
        or(
          ilike(schema.auditLogs.actorName, pattern),
          ilike(schema.auditLogs.actionType, pattern),
          ilike(schema.auditLogs.targetId, pattern),
          ilike(schema.auditLogs.targetType, pattern),
          sql`CAST(${schema.auditLogs.details} AS TEXT) ILIKE ${pattern}`
        )!
      );
    }

    const whereClause = filters.length > 0 ? and(...filters) : undefined;

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.auditLogs)
      .where(whereClause);

    const logs = await db
      .select()
      .from(schema.auditLogs)
      .where(whereClause)
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(limit)
      .offset((page - 1) * limit);

    return NextResponse.json({
      success: true,
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/admin/audit");
  }
}
