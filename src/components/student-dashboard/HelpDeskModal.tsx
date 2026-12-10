"use client";

import { useCallback, useEffect, useState } from "react";
import { X, HelpCircle, Send, CheckCircle2, AlertCircle, Ticket } from "lucide-react";

interface HelpDeskModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SupportTicketRow {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
}

export function HelpDeskModal({ isOpen, onClose }: HelpDeskModalProps) {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("Technical Help");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [preferredSlot, setPreferredSlot] = useState("");
  const [description, setDescription] = useState("");
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const res = await fetch("/api/support");
      const json = await res.json();
      if (res.ok && json.success) setTickets(json.data || []);
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setSubmittedMsg(null);
      setError(null);
      void loadTickets();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, loadTickets, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setSubmitting(true);
    setError(null);
    setSubmittedMsg(null);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          category,
          priority,
          preferredSlot: preferredSlot.trim() || undefined,
          description: description.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to submit ticket");
      setTickets((prev) => [json.data, ...prev]);
      setSubject("");
      setDescription("");
      setPreferredSlot("");
      setSubmittedMsg("Support ticket submitted to PostgreSQL and assigned for mentor/support follow-up.");
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not submit ticket");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="QbitX Student Help Desk"
        className="w-full max-w-xl rounded-3xl bg-card border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-sky-500/15 text-sky-500">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold">QbitX Student Help Desk &amp; Session Booking</h3>
              <p className="text-[11px] text-muted-foreground">Submit live technical, mentorship, or course issues</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-muted text-muted-foreground"
            aria-label="Close Help Desk"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {submittedMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{submittedMsg}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Issue Subject (e.g. Need schema help in Module 2 lab)"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-background border border-border text-xs font-medium"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2.5 rounded-2xl bg-background border border-border text-xs font-bold"
              >
                <option value="Technical Help">Technical Help</option>
                <option value="Mentorship Session">Mentorship Session</option>
                <option value="Course Bug">Course Bug</option>
                <option value="Career Guidance">Career Guidance</option>
              </select>

              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as "low" | "normal" | "high" | "urgent")}
                className="px-3 py-2.5 rounded-2xl bg-background border border-border text-xs font-bold"
              >
                <option value="low">Low Priority</option>
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent</option>
              </select>

              <input
                type="text"
                value={preferredSlot}
                onChange={(e) => setPreferredSlot(e.target.value)}
                placeholder="Preferred time (e.g. 5 PM BDT)"
                className="px-3 py-2.5 rounded-2xl bg-background border border-border text-xs font-medium"
              />
            </div>

            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the error, course unit, or session goal in detail..."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-background border border-border text-xs font-medium resize-none"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? "Submitting Ticket..." : "Submit Support Request"}</span>
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Ticket className="h-3.5 w-3.5" />
                <span>Your Recent Tickets</span>
              </div>
              {tickets.slice(0, 4).map((t) => (
                <div key={t.id} className="p-3 rounded-2xl bg-muted/40 border border-border flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{t.subject}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {t.category} • {new Date(t.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 text-[10px] font-extrabold uppercase shrink-0">
                    {t.status.replace("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
