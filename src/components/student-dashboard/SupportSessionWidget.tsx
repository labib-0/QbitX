"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, Ticket, Video, CheckCircle2, Clock, RefreshCw, AlertCircle } from "lucide-react";

interface SupportTicketRow {
  id: string;
  subject: string;
  category: string;
  status: string;
  preferredSlot: string | null;
  createdAt: string;
}

interface OfficeHourSlot {
  id: string;
  mentorName: string;
  title: string;
  topic: string;
  startTime: string;
  meetingUrl: string | null;
  status: string;
}

export function SupportSessionWidget() {
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [sessions, setSessions] = useState<OfficeHourSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tktRes, calRes] = await Promise.all([
        fetch("/api/support"),
        fetch("/api/mentor/calendar"),
      ]);
      const tktJson = await tktRes.json();
      const calJson = await calRes.json();
      if (tktRes.ok && tktJson.success) setTickets(tktJson.data || []);
      if (calRes.ok && calJson.success) setSessions(calJson.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to load support sessions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleBookSlot = async (sessionId: string) => {
    setBookingId(sessionId);
    setError(null);
    try {
      const res = await fetch("/api/mentor/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: sessionId, action: "book" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Booking failed");
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? json.data : s)));
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not book office hour");
    } finally {
      setBookingId(null);
    }
  };

  return (
    <div className="rounded-3xl bg-card border border-border p-5 space-y-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-extrabold flex items-center gap-2">
            <Calendar className="h-4 w-4 text-sky-500" />
            <span>Mentor Office Hours &amp; Support Sessions</span>
          </h3>
          <p className="text-[11px] text-muted-foreground">
            Book live 1:1 mentor clinics or track your active helpdesk requests
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="p-1.5 rounded-xl bg-muted/60 hover:bg-muted border border-border"
          aria-label="Refresh sessions"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-32 rounded-2xl bg-muted/40 animate-pulse" />
      ) : (
        <div className="space-y-4">
          {sessions.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                Mentor Office Hours ({sessions.length})
              </div>
              {sessions.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-2xl bg-background/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold">{s.title}</div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                      <span>{s.mentorName}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(s.startTime).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>

                  {s.status === "booked" ? (
                    s.meetingUrl ? (
                      <a
                        href={s.meetingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 text-xs font-extrabold shrink-0"
                      >
                        <Video className="h-3.5 w-3.5" /> Join Room
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 text-xs font-bold shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Booked
                      </span>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={bookingId === s.id}
                      onClick={() => handleBookSlot(s.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shrink-0"
                    >
                      {bookingId === s.id ? "Booking..." : "Reserve Slot"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tickets.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Ticket className="h-3.5 w-3.5" />
                <span>Your Support Requests ({tickets.length})</span>
              </div>
              {tickets.slice(0, 3).map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-2xl bg-background/50 border border-border flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{t.subject}</div>
                    <div className="text-[11px] text-muted-foreground">{t.category}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[10px] font-extrabold uppercase shrink-0">
                    {t.status.replace("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
