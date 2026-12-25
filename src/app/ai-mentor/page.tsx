import { Suspense } from "react";
import type { Metadata } from "next";
import { RefreshCw } from "lucide-react";
import { AIMentorWorkspace } from "@/components/ai-chat/AIMentorWorkspace";

export const metadata: Metadata = {
  title: "AI Mentor & Learner Memory",
  description:
    "Full-page QbitX AI Mentor workspace with LangGraph multi-agent debugging, Hybrid RAG citations, and persistent Learner Memory.",
};

export default function AIMentorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen student-canvas flex flex-col items-center justify-center gap-3">
          <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
          <p className="text-xs font-medium text-slate-500">
            Loading QbitX AI Mentor Workspace...
          </p>
        </div>
      }
    >
      <AIMentorWorkspace />
    </Suspense>
  );
}
