import { NextResponse } from "next/server";
import { getActivePlans, getBillingMode } from "@/server/billing";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    const plans = await getActivePlans();
    return NextResponse.json({
      success: true,
      mode: getBillingMode(),
      data: plans,
    });
  } catch (error) {
    return handleApiError(error, "/api/billing/plans GET");
  }
}
