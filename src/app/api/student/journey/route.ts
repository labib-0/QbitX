import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { computeStudentJourneySnapshot } from "@/server/career/roadmap-engine";

export async function GET() {
  try {
    const { user } = await requireUser();
    const snapshot = await computeStudentJourneySnapshot(user.id);
    return NextResponse.json({ success: true, data: snapshot });
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/journey GET");
  }
}
