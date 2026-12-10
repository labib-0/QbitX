import type { Metadata } from "next";
import { StudentLoginClient } from "@/components/auth/StudentLoginClient";
import { isDemoModeEnabled } from "@/server/config/demo-mode";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Student Login | QbitX",
  description: "Sign in to access your QbitX student dashboard, coding workspace, and AI tutor.",
};

export default function StudentLoginPage() {
  return <StudentLoginClient demoModeEnabled={isDemoModeEnabled()} />;
}
