"use client";

import { MentorLayout } from "@/components/mentor-dashboard/MentorLayout";
import { SettingsWidget } from "@/components/student-dashboard/SettingsWidget";

export default function MentorSettingsPage() {
  return (
    <MentorLayout>
      <div className="max-w-5xl mx-auto">
        <SettingsWidget />
      </div>
    </MentorLayout>
  );
}
