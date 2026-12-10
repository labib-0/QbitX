"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { LearningWorkspace } from "@/components/workspace/LearningWorkspace";
import { RefreshCw, BookOpen } from "lucide-react";
import Link from "next/link";

function WorkspaceContent() {
  const searchParams = useSearchParams();

  const queryCourseId = searchParams.get("courseId");
  const queryLessonId = searchParams.get("lessonId") || undefined;

  const [resolvedCourseId, setResolvedCourseId] = useState<string | null>(null);
  const [resolvingEnrollment, setResolvingEnrollment] = useState(!queryCourseId);
  const [resolveError, setResolveError] = useState<string | null>(null);

  // If no courseId in URL, resolve from active student enrollment
  useEffect(() => {
    if (queryCourseId) {
      return;
    }

    let active = true;
    async function resolveActiveCourse() {
      try {
        const res = await fetch("/api/student/dashboard");
        const json = await res.json();

        if (!active) return;
        if (res.ok && json.success && json.data?.recentCourse?.courseId) {
          setResolvedCourseId(json.data.recentCourse.courseId);
        } else {
          setResolvedCourseId(null);
        }
      } catch (err: unknown) {
        console.error("Failed to resolve active enrollment:", err);
        if (active) setResolveError("Unable to locate active course enrollment.");
      } finally {
        if (active) setResolvingEnrollment(false);
      }
    }

    void resolveActiveCourse();
    return () => {
      active = false;
    };
  }, [queryCourseId]);

  const courseId = queryCourseId || resolvedCourseId;
  const lessonId = queryCourseId ? queryLessonId : undefined;
  const isResolving = !queryCourseId && resolvingEnrollment;

  if (isResolving) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="h-8 w-8 animate-spin text-sky-500" />
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-heading">
          Locating Enrolled Course Workspace...
        </p>
      </div>
    );
  }

  if (resolveError || !courseId) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center space-y-5">
        <div className="h-16 w-16 rounded-3xl bg-sky-500/10 text-sky-500 flex items-center justify-center mx-auto">
          <BookOpen className="h-8 w-8" />
        </div>
        <div className="space-y-2 max-w-md">
          <h1 className="text-2xl font-extrabold text-foreground font-heading">No Course Selected</h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            You must select an enrolled course to access the interactive learning workspace.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/student/dashboard"
            className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold transition-all shadow-md shadow-sky-500/20"
          >
            Go to Course Catalog
          </Link>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2.5 rounded-xl border border-border text-foreground text-xs font-bold hover:bg-muted"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return <LearningWorkspace initialCourseId={courseId} initialLessonId={lessonId} />;
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex flex-col items-center justify-center space-y-4">
          <RefreshCw className="h-8 w-8 animate-spin text-sky-500" />
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-heading">
            Initializing Learning Workspace...
          </p>
        </div>
      }
    >
      <WorkspaceContent />
    </Suspense>
  );
}
