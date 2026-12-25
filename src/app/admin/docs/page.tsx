"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { AdminLayout } from "@/components/admin-dashboard/AdminLayout";
import {
  Presentation,
  Calendar,
  Clock,
  Users,
  Save,
  RotateCcw,
  ExternalLink,
  Plus,
  Trash2,
  Globe,
  Lock,
  Check,
  AlertCircle,
} from "lucide-react";
import { DocsOverrideMode, TeamMember } from "@/types/docs";

export default function AdminDocsPage() {
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [overrideMode, setOverrideMode] = useState<DocsOverrideMode>("force_public");
  const [startDate, setStartDate] = useState<string>("2026-06-10T00:00");
  const [endDate, setEndDate] = useState<string>("2026-06-14T23:59");
  const [noticeMessage, setNoticeMessage] = useState<string>("");
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const [newMember, setNewMember] = useState<Partial<TeamMember>>({
    name: "",
    role: "",
    email: "",
    avatarUrl: "",
    affiliation: "",
    bio: "",
  });
  const [showAddMember, setShowAddMember] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSettings() {
      try {
        const res = await fetch("/api/admin/docs/settings", { cache: "no-store" });
        if (res.ok && active) {
          const data = await res.json();
          const settingsPayload = data.settings || data.data;
          if (settingsPayload) {
            setOverrideMode(settingsPayload.schedule.overrideMode);
            setStartDate(settingsPayload.schedule.startDate?.slice(0, 16) || "2026-06-10T00:00");
            setEndDate(settingsPayload.schedule.endDate?.slice(0, 16) || "2026-06-14T23:59");
            setNoticeMessage(settingsPayload.customNoticeMessage || "");
            setTeamMembers(settingsPayload.teamMembers || []);
          }
        }
      } catch (e) {
        console.error(e);
        if (active) setFeedback({ type: "error", message: "Failed to load docs settings." });
      }
    }
    void loadSettings();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSettings = async () => {
    try {
      setSaving(true);
      setFeedback(null);

      const payload = {
        schedule: {
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          overrideMode,
        },
        customNoticeMessage: noticeMessage,
        teamMembers,
      };

      const res = await fetch("/api/admin/docs/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setFeedback({
          type: "success",
          message: "Docs visibility and showcase settings saved successfully.",
        });
        const freshRes = await fetch("/api/admin/docs/settings", { cache: "no-store" });
        if (freshRes.ok) {
          const data = await freshRes.json();
          const settingsPayload = data.settings || data.data;
          if (settingsPayload) {
            setOverrideMode(settingsPayload.schedule.overrideMode);
            setStartDate(settingsPayload.schedule.startDate?.slice(0, 16) || "2026-06-10T00:00");
            setEndDate(settingsPayload.schedule.endDate?.slice(0, 16) || "2026-06-14T23:59");
            setNoticeMessage(settingsPayload.customNoticeMessage || "");
            setTeamMembers(settingsPayload.teamMembers || []);
          }
        }
      } else {
        const err = await res.json().catch(() => null);
        setFeedback({ type: "error", message: err?.error || "Failed to update docs settings." });
      }
    } catch (e) {
      console.error(e);
      setFeedback({ type: "error", message: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setOverrideMode("force_public");
    setStartDate("2026-06-10T00:00");
    setEndDate("2026-06-14T23:59");
    setNoticeMessage(
      "The QbitX Showcase and Pitch Deck portal is scheduled for the official judging window from June 10 (00:00 UTC) to June 14 (23:59 UTC), 2026. Authorized judges and administrators may sign in below."
    );
  };

  const handleAddMember = () => {
    if (!newMember.name || !newMember.email || !newMember.role) {
      setFeedback({ type: "error", message: "Name, role, and email are required for team members." });
      return;
    }

    const member: TeamMember = {
      id: `team-${Date.now()}`,
      name: newMember.name,
      role: newMember.role,
      email: newMember.email,
      avatarUrl:
        newMember.avatarUrl ||
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
      affiliation: newMember.affiliation || "QbitX Core Labs",
      bio: newMember.bio || "",
    };

    setTeamMembers([...teamMembers, member]);
    setNewMember({ name: "", role: "", email: "", avatarUrl: "", affiliation: "", bio: "" });
    setShowAddMember(false);
  };

  const handleRemoveMember = (id: string) => {
    setTeamMembers(teamMembers.filter((m) => m.id !== id));
  };

  const handleUpdateMemberField = (id: string, field: keyof TeamMember, val: string) => {
    setTeamMembers(teamMembers.map((m) => (m.id === id ? { ...m, [field]: val } : m)));
  };

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-6xl">
        {/* Header Card */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              <Presentation className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Showcase Engine</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
              Pitch Deck &amp; Docs Management
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Control public visibility scheduling, judging windows, and team showcase profiles on /docs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/docs"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              <span>View Live /docs</span>
              <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
            </Link>

            <button
              type="button"
              onClick={() => void handleSaveSettings()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              {saving ? (
                <>
                  <div className="h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Publish Settings</span>
                </>
              )}
            </button>
          </div>
        </section>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 font-medium ${
              feedback.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
                : "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300"
            }`}
          >
            {feedback.type === "success" ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Section 1: Visibility & Scheduling */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Access Control &amp; Window Scheduling</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configure start/end UTC timestamps or override publication visibility immediately.
              </p>
            </div>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              <span>Reset Default (June 10–14)</span>
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-[0.06em]">
              Publication Mode Override
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    value: "force_public",
                    title: "Force Public",
                    desc: "Publicly accessible immediately to anyone with the /docs URL.",
                    Icon: Globe,
                    activeClass:
                      "border-emerald-300 dark:border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-500/10",
                    iconColor: "text-emerald-600 dark:text-emerald-400",
                  },
                  {
                    value: "auto",
                    title: "Auto Schedule",
                    desc: "Strictly available between the Start and End UTC timestamps below.",
                    Icon: Clock,
                    activeClass:
                      "border-sky-300 dark:border-sky-500/50 bg-sky-50/70 dark:bg-sky-500/10",
                    iconColor: "text-sky-600 dark:text-sky-400",
                  },
                  {
                    value: "force_private",
                    title: "Force Private",
                    desc: "Locked for public visitors; only signed-in Admin accounts can view.",
                    Icon: Lock,
                    activeClass:
                      "border-red-300 dark:border-red-500/50 bg-red-50/70 dark:bg-red-500/10",
                    iconColor: "text-red-600 dark:text-red-400",
                  },
                ] as const
              ).map((opt) => {
                const OptIcon = opt.Icon;
                const isSelected = overrideMode === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`p-4 rounded-xl border cursor-pointer transition-colors flex flex-col gap-1.5 ${
                      isSelected
                        ? opt.activeClass
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
                        <OptIcon className={`h-4 w-4 ${opt.iconColor}`} />
                        <span>{opt.title}</span>
                      </span>
                      <input
                        type="radio"
                        name="overrideMode"
                        value={opt.value}
                        checked={isSelected}
                        onChange={() => setOverrideMode(opt.value)}
                        className="accent-sky-600"
                      />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {opt.desc}
                    </p>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                <span>Showcase Window Start Time (UTC)</span>
              </label>
              <input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Default: June 10, 2026, 00:00:00 UTC
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                <span>Showcase Window End Time (UTC)</span>
              </label>
              <input
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Default: June 14, 2026, 23:59:59 UTC
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Locked Window Visitor Notice
            </label>
            <textarea
              rows={3}
              value={noticeMessage}
              onChange={(e) => setNoticeMessage(e.target.value)}
              placeholder="Notice shown to unauthorized visitors outside the showcase window..."
              className="w-full p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>
        </section>

        {/* Section 2: Team Showcase Management */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Team Showcase Roster</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Displayed on the YC Pitch Deck slide with uniform 1:1 avatars and affiliations.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddMember((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Member</span>
            </button>
          </div>

          {showAddMember && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-4">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-[0.06em]">
                New Team Member Profile
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Full Name (e.g. Labib Ul Hasan)"
                  value={newMember.name}
                  onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Role (e.g. Lead Full-Stack Architect)"
                  value={newMember.role}
                  onChange={(e) => setNewMember({ ...newMember, role: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="email"
                  placeholder="Email Address"
                  value={newMember.email}
                  onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Avatar Image URL (1:1 crop)"
                  value={newMember.avatarUrl}
                  onChange={(e) => setNewMember({ ...newMember, avatarUrl: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Affiliation (e.g. QbitX Labs)"
                  value={newMember.affiliation}
                  onChange={(e) => setNewMember({ ...newMember, affiliation: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Short Bio"
                  value={newMember.bio}
                  onChange={(e) => setNewMember({ ...newMember, bio: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddMember(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                >
                  Confirm Add
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {teamMembers.map((member) => (
              <div
                key={member.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800">
                    {member.avatarUrl ? (
                      <Image
                        src={member.avatarUrl}
                        alt={member.name}
                        width={44}
                        height={44}
                        unoptimized
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-semibold text-xs text-slate-700 dark:text-slate-200">
                        {member.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="space-y-0.5 min-w-0 flex-1">
                    <input
                      type="text"
                      aria-label={`Member name ${member.name}`}
                      value={member.name}
                      onChange={(e) => handleUpdateMemberField(member.id, "name", e.target.value)}
                      className="w-full max-w-xs font-semibold text-sm text-slate-900 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-sky-500 focus:outline-none px-1 py-0.5 rounded"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <input
                        type="text"
                        aria-label={`Member role ${member.name}`}
                        value={member.role}
                        onChange={(e) => handleUpdateMemberField(member.id, "role", e.target.value)}
                        className="text-sky-700 dark:text-sky-400 font-medium bg-transparent border-b border-transparent hover:border-slate-200 focus:border-sky-500 focus:outline-none px-1 py-0.5 rounded text-xs"
                      />
                      <span aria-hidden="true">·</span>
                      <input
                        type="text"
                        aria-label={`Member email ${member.name}`}
                        value={member.email}
                        onChange={(e) => handleUpdateMemberField(member.id, "email", e.target.value)}
                        className="text-slate-600 dark:text-slate-400 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-sky-500 focus:outline-none px-1 py-0.5 rounded text-xs"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveMember(member.id)}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors self-end md:self-center shrink-0"
                  title="Remove Member"
                  aria-label={`Remove ${member.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
