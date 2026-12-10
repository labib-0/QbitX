"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, Clock, Plus, Trash2, CheckCircle2, RefreshCw, AlertCircle, Video } from "lucide-react";

interface OfficeHourItem {
  id: string;
  mentorName: string;
  title: string;
  description: string | null;
  topic: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  status: string;
  bookedByStudentName: string | null;
}

export function CalendarOfficeHoursWidget() {
  const [sessions, setSessions] = useState<OfficeHourItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("Architecture & Code Review");
  const [dateStr, setDateStr] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [timeStr, setTimeStr] = useState("16:00");
  const [durationMins, setDurationMins] = useState(45);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor/calendar");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load sessions");
      setSessions(json.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not load mentorship calendar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadSessions();
    });
    return () => {
      active = false;
    };
  }, [loadSessions]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const start = new Date(`${dateStr}T${timeStr}:00`);
      const end = new Date(start.getTime() + durationMins * 60 * 1000);
      const res = await fetch("/api/mentor/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          topic: topic.trim(),
          startTime: start.toISOString(),
          endTime: end.toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to schedule office hour");
      setSessions((prev) => [...prev, json.data]);
      setTitle("");
      setShowForm(false);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not create session");
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (id: string) => {
    try {
      const res = await fetch("/api/mentor/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "complete" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSessions((prev) => prev.map((s) => (s.id === id ? json.data : s)));
      }
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/mentor/calendar?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Calendar className="h-5 w-5 text-sky-500" />
            <span>Mentorship Calendar &amp; Office Hours</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Publish 1:1 and group office-hour slots automatically synced with student dashboard timelines
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Schedule Slot</span>
          </button>
          <button
            type="button"
            onClick={loadSessions}
            className="p-2 rounded-xl bg-muted/60 hover:bg-muted border border-border"
            aria-label="Refresh sessions"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="p-5 rounded-3xl bg-card border border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Session Title (e.g. Next.js 16 Auth Clinic)"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium lg:col-span-2"
          />
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
          />
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
          />
          <div className="flex gap-2">
            <input
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
            >
              {submitting ? "..." : "Create"}
            </button>
          </div>
          <select
            value={durationMins}
            onChange={(e) => setDurationMins(Number(e.target.value))}
            className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-bold"
          >
            <option value={30}>30 Minutes</option>
            <option value={45}>45 Minutes</option>
            <option value={60}>60 Minutes</option>
          </select>
        </form>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No upcoming office hour slots scheduled.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((s) => (
            <div key={s.id} className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        s.status === "booked"
                          ? "bg-sky-500/15 text-sky-600"
                          : s.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {s.status}
                    </span>
                    <span className="text-[11px] font-bold text-muted-foreground">{s.topic}</span>
                  </div>
                  <h3 className="text-sm font-extrabold">{s.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(s.id)}
                  className="p-1.5 rounded-xl text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                  title="Delete slot"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-sky-500" />
                  {new Date(s.startTime).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {s.bookedByStudentName && (
                  <span>
                    Booked by <strong className="text-foreground">{s.bookedByStudentName}</strong>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                {s.meetingUrl && (
                  <a
                    href={s.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-sky-500 hover:underline"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Meeting Room
                  </a>
                )}
                {s.status !== "completed" && (
                  <button
                    type="button"
                    onClick={() => handleComplete(s.id)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 text-xs font-bold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Completed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
