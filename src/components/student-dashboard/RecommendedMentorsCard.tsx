"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Users, CheckCircle2, ArrowRight, AlertCircle, RefreshCw } from "lucide-react";
import {
  useStudentDashboard,
  type RecommendedMentorItem,
} from "./StudentDashboardContext";

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function RecommendedMentorsCard() {
  const { mentors, journey, refreshMentors } = useStudentDashboard();
  const [requestedIds, setRequestedIds] = useState<Record<string, boolean>>({});
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const targetRole = journey.data?.targetRole?.title || "Your Target Track";
  const mentorList = mentors.data;

  const handleRequestMentorship = async (mentor: RecommendedMentorItem) => {
    try {
      setRequestingId(mentor.userId);
      setRequestError(null);
      const res = await fetch("/api/mentorship/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorId: mentor.userId,
          subject: `${targetRole} Guidance & Skill Review`,
          description: `Hi ${mentor.name}, QbitX matched us (${mentor.matchScore}% fit: ${
            mentor.matchReasons[0] || "Engineering alignment"
          }). I'd love to request a mentorship check-in.`,
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Unable to send mentorship request");
      }
      setRequestedIds((prev) => ({ ...prev, [mentor.userId]: true }));
    } catch (err: unknown) {
      setRequestError(
        err instanceof Error ? err.message : "Could not send request. Please try again."
      );
    } finally {
      setRequestingId(null);
    }
  };

  if (mentors.loading && mentorList.length === 0) {
    return (
      <div className="h-52 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse border border-slate-200/70 dark:border-slate-800" />
    );
  }

  if (mentors.error && mentorList.length === 0) {
    return (
      <section
        aria-label="Recommended Mentors for Your Journey"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex items-center justify-between gap-4"
      >
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>{mentors.error}</span>
        </div>
        <button
          type="button"
          onClick={() => void refreshMentors()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </section>
    );
  }

  if (mentorList.length === 0) return null;

  return (
    <section
      aria-label="Recommended Mentors for Your Journey"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base sm:text-[17px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>Recommended Mentors for Your Journey</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Matched by your <span className="font-medium text-slate-700 dark:text-slate-300">{targetRole}</span> goal, open skill gaps, and office hours.
          </p>
        </div>

        <Link
          href="/mentors"
          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 hover:bg-sky-50/70 dark:hover:bg-sky-500/10 px-2.5 py-1.5 rounded-lg transition-colors"
        >
          <span>Browse all mentors</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {requestError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {requestError}
        </div>
      )}

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-3.5">
        {mentorList.slice(0, 3).map((m) => {
          const isRequested = Boolean(requestedIds[m.userId]);
          const isSending = requestingId === m.userId;

          return (
            <article
              key={m.mentorProfileId}
              className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center 2xl:flex-col 2xl:items-stretch justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-2.5 min-w-0 flex-1">
                {/* Identity Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {m.avatarUrl ? (
                      <Image
                        src={m.avatarUrl}
                        alt={m.name}
                        width={40}
                        height={40}
                        className="h-10 w-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm flex items-center justify-center shrink-0">
                        {getInitials(m.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {m.name}
                        </h3>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-500/15 border border-violet-200/80 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 text-[11px] font-semibold shrink-0 tabular-nums">
                          {m.matchScore}% match
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {m.headline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2-Line Gap Overlap Reasoning */}
                {m.matchReasons.length > 0 && (
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 sm:pl-[52px] 2xl:pl-0">
                    {m.matchReasons.slice(0, 2).map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 leading-snug">
                        <CheckCircle2 className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{reason}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Up to 3 Neutral Skill Tags */}
                {m.expertise.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 sm:pl-[52px] 2xl:pl-0">
                    {m.expertise.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer / Action Column */}
              <div className="pt-3 sm:pt-0 sm:pl-4 2xl:pl-0 2xl:pt-3 border-t sm:border-t-0 sm:border-l 2xl:border-l-0 2xl:border-t border-slate-100 dark:border-slate-800 flex sm:flex-col 2xl:flex-row items-center sm:items-end 2xl:items-center justify-between gap-2.5 shrink-0">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      m.openOfficeHoursCount > 0 ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  />
                  <span>
                    {m.openOfficeHoursCount} open {m.openOfficeHoursCount === 1 ? "slot" : "slots"}
                  </span>
                </span>

                <button
                  type="button"
                  disabled={isRequested || isSending}
                  onClick={() => void handleRequestMentorship(m)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                    isRequested
                      ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 cursor-default"
                      : "bg-white dark:bg-slate-800 hover:bg-slate-900 dark:hover:bg-slate-100 hover:text-white dark:hover:text-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-100 disabled:opacity-60"
                  }`}
                >
                  {isRequested
                    ? "Requested ✓"
                    : isSending
                    ? "Sending..."
                    : "Request Mentorship"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
