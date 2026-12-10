"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, Loader2, MessageSquarePlus, X } from "lucide-react";
import { useAuth } from "@/context/authContext";
import { Button } from "@/components/ui/button";

interface MentorRequestButtonProps {
  mentorUserId: string;
  mentorName: string;
}

export function MentorRequestButton({
  mentorUserId,
  mentorName,
}: MentorRequestButtonProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleOpen = () => {
    if (isLoading) return;
    if (!user) {
      router.push(`/register/student?redirect=${encodeURIComponent("/mentors")}`);
      return;
    }
    setFeedback(null);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/mentorship/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorId: mentorUserId,
          subject,
          description,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({
          type: "err",
          text: json.error || "Failed to send mentorship request.",
        });
      } else {
        setFeedback({
          type: "ok",
          text: `Request sent to ${mentorName}. You will receive a notification when they respond.`,
        });
        setSubject("");
        setDescription("");
      }
    } catch {
      setFeedback({ type: "err", text: "Network error submitting mentorship request." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        onClick={handleOpen}
        disabled={isLoading}
        className="w-full rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold"
      >
        <MessageSquarePlus className="h-4 w-4 mr-2" />
        Request Mentorship
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Request mentorship from ${mentorName}`}
        >
          <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold font-heading flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-sky-500" />
                  Request Mentorship
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Send a 1:1 coaching or architecture review request to {mentorName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close mentorship request dialog"
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback?.type === "ok" ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300 space-y-3">
                <div className="flex items-start gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => setOpen(false)}
                >
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Topic / Subject</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Architecture review for Next.js + Postgres capstone"
                    className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Goals & Context</label>
                  <textarea
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe your current progress, blockers, and what feedback you need."
                    className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
                {feedback?.type === "err" && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {feedback.text}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="bg-sky-600 hover:bg-sky-700 text-white"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Sending...
                      </>
                    ) : (
                      "Send Request"
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
