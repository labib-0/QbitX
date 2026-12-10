import { NextResponse } from "next/server";
import { DocsSettingsService } from "@/services/docs/DocsSettingsService";
import { getServerSession } from "@/server/auth/session";

export async function GET() {
  try {
    const session = await getServerSession();
    const userRole = session?.user?.role || null;

    const accessStatus = DocsSettingsService.evaluateAccess(userRole);

    return NextResponse.json({
      success: true,
      ...accessStatus,
      userRole,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to evaluate documentation status",
      },
      { status: 500 }
    );
  }
}
