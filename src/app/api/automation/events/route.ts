import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/server/auth/session";
import { EventBus } from "@/services/automation/EventBus";
import { dispatchAutomationEvent } from "@/services/automation/AutomationPersistence";
import { handleApiError } from "@/server/http/api-error";

export async function POST(request: NextRequest) {
  try {
    const context = await requireRole(["admin", "super_admin"]);

    const body = await request.json();
    const { eventType, targetId, targetType, data } = body;

    if (!eventType) {
      return NextResponse.json(
        { success: false, error: "eventType is required" },
        { status: 400 }
      );
    }

    const [eventPayload, jobs] = await Promise.all([
      EventBus.publish({
        eventType,
        actorId: context.user.id,
        actorRole: context.user.role,
        targetId,
        targetType,
        data,
      }),
      dispatchAutomationEvent({
        eventType,
        actorId: context.user.id,
        targetUserId: data?.targetUserId || context.user.id,
        targetType,
        targetId,
        payload: data,
      }),
    ]);

    return NextResponse.json({ success: true, data: eventPayload, jobs });
  } catch (error) {
    return handleApiError(error, "/api/automation/events");
  }
}
