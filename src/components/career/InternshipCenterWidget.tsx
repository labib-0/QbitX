"use client";

import { useState } from "react";
import { Building2, MapPin, Plus, ExternalLink } from "lucide-react";

interface InternshipItem {
  id: string;
  company: string;
  roleTitle: string;
  location?: string | null;
  compensation?: string | null;
  status: string;
  notes?: string | null;
  matchScore?: number | null;
  jobUrl?: string | null;
}

interface InternshipCenterWidgetProps {
  internships: InternshipItem[];
  onRefresh?: () => Promise<void> | void;
}

export function InternshipCenterWidget({ internships = [], onRefresh }: InternshipCenterWidgetProps) {
  const [company, setCompany] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [location, setLocation] = useState("Dhaka (Hybrid)");
  const [compensation] = useState("৳35,000 / mo");
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !roleTitle.trim()) return;
    setSaving(true);
    try {
      await fetch("/api/career", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "internship",
          company: company.trim(),
          roleTitle: roleTitle.trim(),
          location,
          compensation,
          status: "applied",
        }),
      });
      setCompany("");
      setRoleTitle("");
      await onRefresh?.();
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    await fetch("/api/career", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "internship", id, status }),
    });
    await onRefresh?.();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="p-4 rounded-3xl bg-card border border-border grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          type="text"
          required
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Company (e.g. TigerIT Bangladesh)"
          className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-medium"
        />
        <input
          type="text"
          required
          value={roleTitle}
          onChange={(e) => setRoleTitle(e.target.value)}
          placeholder="Role Title"
          className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-medium"
        />
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Location"
          className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-medium"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{saving ? "Logging..." : "Track Application"}</span>
        </button>
      </form>

      {internships.length === 0 ? (
        <div className="p-8 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No internship applications tracked yet. Add a target company above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {internships.map((app) => (
            <div key={app.id} className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-sky-500">
                    <Building2 className="h-3.5 w-3.5" />
                    <span>{app.company}</span>
                  </div>
                  <h4 className="text-sm font-extrabold mt-0.5">{app.roleTitle}</h4>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {app.location || "Dhaka / Remote"}
                    </span>
                    {app.compensation && <span>• {app.compensation}</span>}
                  </div>
                </div>

                <select
                  value={app.status}
                  onChange={(e) => handleStatusChange(app.id, e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-background border border-border text-xs font-bold"
                >
                  <option value="saved">Saved</option>
                  <option value="applied">Applied</option>
                  <option value="interviewing">Interviewing</option>
                  <option value="offer">Offer</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              {app.notes && <p className="text-xs text-muted-foreground">{app.notes}</p>}

              <div className="flex items-center justify-between pt-2 border-t border-border text-[11px]">
                <span className="font-bold text-emerald-500">{app.matchScore || 88}% Skill Match</span>
                {app.jobUrl && (
                  <a
                    href={app.jobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-sky-500 hover:underline"
                  >
                    <span>Job Posting</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
