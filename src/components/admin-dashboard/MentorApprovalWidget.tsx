"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { UserCheck, CheckCircle2, Clock, RefreshCw, AlertTriangle, ShieldOff } from "lucide-react";

interface MentorRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  headline: string | null;
  company: string | null;
  expertise: string[] | null;
  yearsOfExperience: number | null;
  isApproved: boolean;
}

function getInitials(name?: string | null) {
  if (!name) return "MN";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MentorApprovalWidget() {
  const [mentors, setMentors] = useState<MentorRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const loadMentors = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/mentors", { cache: "no-store" });
      setError("");

      if (res.status === 401 || res.status === 403) {
        setError("Administrator authorization required to review mentor applications.");
        setMentors([]);
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed to load mentor applications (${res.status})`);
      }

      const json = await res.json();
      setMentors(Array.isArray(json?.data) ? json.data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load mentor applications.");
      setMentors([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadMentors();
    });
    return () => {
      active = false;
    };
  }, [loadMentors]);

  const handleDecision = async (mentor: MentorRecord, isApproved: boolean) => {
    setPendingId(mentor.id);
    setError("");

    try {
      const res = await fetch("/api/admin/mentors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mentorId: mentor.id, isApproved }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          body?.error ||
            `Failed to ${isApproved ? "approve" : "revoke"} this mentor (${res.status})`
        );
      }

      await loadMentors();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update mentor application.");
    } finally {
      setPendingId(null);
    }
  };

  const pendingCount = mentors.filter((mentor) => !mentor.isApproved).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <span>Mentor Approvals &amp; Access</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Review mentor applications and grant or revoke verified portal access.
          </p>
        </div>

        <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium tabular-nums self-start sm:self-auto">
          {pendingCount} Pending
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              void loadMentors();
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 px-3 py-1 font-medium"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-xs font-medium text-slate-500">
            <RefreshCw className="h-4 w-4 animate-spin text-sky-600" />
            <span>Loading mentor applications...</span>
          </div>
        ) : mentors.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No mentor applications found.
          </div>
        ) : (
          mentors.map((mentor) => (
            <div
              key={mentor.id}
              className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                {mentor.image ? (
                  <Image
                    src={mentor.image}
                    alt={mentor.name}
                    width={42}
                    height={42}
                    className="h-[42px] w-[42px] rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="h-[42px] w-[42px] rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                    {getInitials(mentor.name)}
                  </div>
                )}

                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {mentor.name}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        mentor.isApproved
                          ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                          : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                      }`}
                    >
                      {mentor.isApproved ? "Active" : "Pending"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {mentor.email}
                    {mentor.headline ? ` · ${mentor.headline}` : ""}
                    {mentor.company ? ` · ${mentor.company}` : ""}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {(mentor.expertise || []).slice(0, 4).map((exp, i) => (
                      <span
                        key={`${mentor.id}-exp-${i}`}
                        className="text-[11px] font-medium bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-700 dark:text-slate-300"
                      >
                        {exp}
                      </span>
                    ))}
                    {typeof mentor.yearsOfExperience === "number" && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 tabular-nums px-1">
                        <Clock className="h-3 w-3" />
                        <span>{mentor.yearsOfExperience} yrs</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {mentor.isApproved ? (
                <button
                  type="button"
                  onClick={() => void handleDecision(mentor, false)}
                  disabled={pendingId === mentor.id}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-800 dark:text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {pendingId === mentor.id ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldOff className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  <span>Revoke Mentor Access</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDecision(mentor, true)}
                  disabled={pendingId === mentor.id}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {pendingId === mentor.id ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Approve Mentor</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
