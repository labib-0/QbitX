import { Suspense } from "react";
import type { Metadata } from "next";
import { UnifiedLoginClient } from "@/components/auth/UnifiedLoginClient";
import { isDemoModeEnabled } from "@/server/config/demo-mode";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In | QbitX",
  description: "Sign in to your QbitX student, mentor, or administrator portal.",
};

export default function LoginPage() {
  const demoModeEnabled = isDemoModeEnabled();

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-xs font-bold text-muted-foreground">
          Loading Login Portal...
        </div>
      }
    >
      <UnifiedLoginClient demoModeEnabled={demoModeEnabled} />
    </Suspense>
  );
}
