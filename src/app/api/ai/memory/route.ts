import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { clearLearnerMemories, getLearnerMemorySnapshot } from "@/server/ai/memory";

export async function GET() {
  try {
    const { user } = await requireUser();
    const snapshot = await getLearnerMemorySnapshot(user.id, user.role || "student");
    return NextResponse.json({ success: true, data: snapshot });
  } catch (error) {
    return handleApiError(error, "/api/ai/memory GET");
  }
}

export async function DELETE() {
  try {
    const { user } = await requireUser();
    const clearedCount = await clearLearnerMemories(user.id);
    return NextResponse.json({
      success: true,
      clearedCount,
      message: "Stored AI session memories cleared.",
    });
  } catch (error) {
    return handleApiError(error, "/api/ai/memory DELETE");
  }
}
