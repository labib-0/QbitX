import type { Metadata } from "next";
import { MentorLoginClient } from "@/components/auth/MentorLoginClient";
import { isDemoModeEnabled } from "@/server/config/demo-mode";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mentor Login | QbitX",
  description: "Sign in to your QbitX senior mentor portal for submission reviews and office hours.",
};

export default function MentorLoginPage() {
  return <MentorLoginClient demoModeEnabled={isDemoModeEnabled()} />;
}
