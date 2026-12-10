"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Plus, RefreshCw, AlertCircle, Users, Globe } from "lucide-react";

interface OrganizationRow {
  id: string;
  name: string;
  type: "university" | "corporate" | "bootcamp" | "research_lab";
  domain: string | null;
  contactEmail: string | null;
  city: string | null;
  memberCount: number;
  activeSeats: number;
  status: "active" | "pending" | "suspended";
}

export function OrganizationManagerWidget() {
  const [orgs, setOrgs] = useState<OrganizationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<OrganizationRow["type"]>("university");
  const [domain, setDomain] = useState("");
  const [city, setCity] = useState("Dhaka");
  const [activeSeats, setActiveSeats] = useState(200);

  const loadOrgs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/organizations");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load organizations");
      setOrgs(json.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to fetch organizations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadOrgs();
    });
    return () => {
      active = false;
    };
  }, [loadOrgs]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          domain: domain.trim() || undefined,
          city: city.trim() || "Dhaka",
          activeSeats: Number(activeSeats) || 150,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to create organization");
      setOrgs((prev) => [json.data, ...prev]);
      setName("");
      setDomain("");
      setShowAdd(false);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not create organization");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (org: OrganizationRow) => {
    const nextStatus = org.status === "active" ? "suspended" : "active";
    try {
      const res = await fetch("/api/admin/organizations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: org.id, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to update status");
      setOrgs((prev) => prev.map((o) => (o.id === org.id ? json.data : o)));
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Status update failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Building2 className="h-5 w-5 text-red-500" />
            <span>Partner Universities &amp; Organizations</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Manage academic &amp; industry seat allocations across Bangladeshi partner cohorts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Organization</span>
          </button>
          <button
            type="button"
            onClick={loadOrgs}
            className="p-2 rounded-xl bg-muted/60 hover:bg-muted border border-border"
            aria-label="Refresh organizations"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="p-5 rounded-3xl bg-card border border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Organization Name (e.g. BRAC University)"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium sm:col-span-2"
          />
          <select
            value={type}
            onChange={(e) =>
              setType(e.target.value as "university" | "corporate" | "bootcamp" | "research_lab")
            }
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-bold"
          >
            <option value="university">University</option>
            <option value="research_lab">Research Lab</option>
            <option value="corporate">Corporate Partner</option>
            <option value="bootcamp">Bootcamp / Guild</option>
          </select>
          <input
            type="number"
            min={10}
            value={activeSeats}
            onChange={(e) => setActiveSeats(Number(e.target.value))}
            placeholder="Seat Allocation"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
          />
          <input
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="Domain (e.g. bracu.ac.bd)"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium sm:col-span-2"
          />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save Partner"}
          </button>
        </form>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : orgs.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No partner organizations registered yet. Click &ldquo;Add Organization&rdquo; to onboard one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orgs.map((org) => (
            <div key={org.id} className="p-5 rounded-3xl bg-card border border-border flex flex-col justify-between gap-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-muted text-muted-foreground">
                    {org.type.replace("_", " ")}
                  </span>
                  <h3 className="text-sm font-extrabold text-foreground">{org.name}</h3>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    {org.domain && (
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3 w-3" /> {org.domain}
                      </span>
                    )}
                    {org.city && <span>• {org.city}</span>}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    org.status === "active"
                      ? "bg-emerald-500/15 text-emerald-600"
                      : org.status === "pending"
                      ? "bg-amber-500/15 text-amber-600"
                      : "bg-rose-500/15 text-rose-600"
                  }`}
                >
                  {org.status}
                </span>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border text-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {org.memberCount} / {org.activeSeats} seats utilized
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleStatus(org)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-bold"
                >
                  {org.status === "active" ? "Suspend" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
