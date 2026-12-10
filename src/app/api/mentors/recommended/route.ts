import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { getRecommendedMentorsForUser } from "@/server/mentorship/matcher";

export async function GET() {
  try {
    const { user } = await requireUser();
    const result = await getRecommendedMentorsForUser(user.id);
    return NextResponse.json({ success: true, data: result });
  } catch (error: unknown) {
    return handleApiError(error, "/api/mentors/recommended GET");
  }
}
