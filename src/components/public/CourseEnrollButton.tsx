"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2, LogIn, Sparkles } from "lucide-react";
import { useAuth } from "@/context/authContext";
import { Button } from "@/components/ui/button";

interface CourseEnrollButtonProps {
  courseId: string;
  courseTitle: string;
  requiredTier?: string;
}

export function CourseEnrollButton({
  courseId,
  courseTitle,
  requiredTier = "free",
}: CourseEnrollButtonProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enrolledMsg, setEnrolledMsg] = useState<string | null>(null);

  const redirectPath = `/courses/${encodeURIComponent(courseId)}`;

  const handleEnroll = async () => {
    if (!user) {
      router.push(`/register/student?redirect=${encodeURIComponent(redirectPath)}`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/content/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Unable to enroll right now. Please try again.");
        setSubmitting(false);
        return;
      }
      setEnrolledMsg(json.message || `Enrolled in ${courseTitle}`);
      router.push(`/student/workspace?courseId=${encodeURIComponent(courseId)}`);
    } catch {
      setError("Network error while enrolling in course.");
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <Button disabled className="w-full h-11 rounded-xl font-bold">
        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        Checking enrollment status...
      </Button>
    );
  }

  if (!user) {
    return (
      <div className="space-y-3">
        <Link
          href={`/register/student?redirect=${encodeURIComponent(redirectPath)}`}
          className="inline-flex w-full h-11 items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold px-5 shadow-md shadow-sky-600/20 transition-colors"
        >
          <Sparkles className="h-4 w-4" />
          {requiredTier === "free"
            ? "Create Account to Enroll Free"
            : `Start with ${requiredTier.toUpperCase()} Access`}
          <ArrowRight className="h-4 w-4" />
        </Link>
        <div className="text-center text-xs text-muted-foreground">
          Already on QbitX?{" "}
          <Link
            href={`/login/student?redirect=${encodeURIComponent(redirectPath)}`}
            className="font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
          >
            <LogIn className="h-3 w-3" /> Sign in to enroll
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <Button
        type="button"
        onClick={handleEnroll}
        disabled={submitting}
        className="w-full h-11 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-md shadow-sky-600/20"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Enrolling & Opening Workspace...
          </>
        ) : (
          <>
            {user.role === "mentor" || user.role === "admin"
              ? "Preview Course in Workspace"
              : "Enroll & Open Workspace"}
            <ArrowRight className="h-4 w-4 ml-2" />
          </>
        )}
      </Button>
      {enrolledMsg && (
        <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          {enrolledMsg}
        </p>
      )}
      {error && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
      )}
    </div>
  );
}
