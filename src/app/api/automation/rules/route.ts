import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDefaultAutomationRules } from "@/services/automation/AutomationPersistence";
import { handleApiError } from "@/server/http/api-error";

const toggleRuleSchema = z.object({
  id: z.string().min(1),
  isEnabled: z.boolean(),
});

export async function GET() {
  try {
    await requireAdmin();
    await ensureDefaultAutomationRules();

    const [rules, logs] = await Promise.all([
      db.select().from(schema.automationRules).orderBy(desc(schema.automationRules.createdAt)),
      db.select().from(schema.automationLogs).orderBy(desc(schema.automationLogs.createdAt)).limit(30),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        rules,
        auditLogs: logs,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/automation/rules");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const validated = toggleRuleSchema.parse(body);

    const [updated] = await db
      .update(schema.automationRules)
      .set({ isEnabled: validated.isEnabled, updatedAt: new Date() })
      .where(eq(schema.automationRules.id, validated.id))
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Rule not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/automation/rules");
  }
}
