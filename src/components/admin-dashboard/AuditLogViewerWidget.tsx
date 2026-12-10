"use client";

import { useCallback, useEffect, useState } from "react";
import { Shield, Search, RefreshCw, ChevronLeft, ChevronRight, AlertCircle } from "lucide-react";

interface AuditLogRow {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  actionType: string;
  targetId: string | null;
  targetType: string | null;
  details: string | Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export function AuditLogViewerWidget() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "15",
      });
      if (roleFilter !== "all") params.set("role", roleFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load audit logs");
      }
      setLogs(json.data || []);
      setTotalPages(json.pagination?.totalPages || 1);
      setTotal(json.pagination?.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch audit logs");
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Shield className="h-5 w-5 text-red-500" />
            <span>System Audit Trail &amp; Security Ledger</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Immutable administrative, mentor, and automated governance events ({total} recorded)
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-muted/60 hover:bg-muted text-xs font-bold border border-border self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search actor, action type, target ID, or event details..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-card border border-border text-xs font-medium outline-none focus:ring-2 focus:ring-red-500/20"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="px-4 py-2.5 rounded-2xl bg-card border border-border text-xs font-bold outline-none"
        >
          <option value="all">All Roles</option>
          <option value="super_admin">Super Admin</option>
          <option value="admin">Admin</option>
          <option value="mentor">Mentor</option>
          <option value="student">Student</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No audit events match your current search filters.
        </div>
      ) : (
        <div className="rounded-3xl border border-border bg-card overflow-hidden">
          <div className="divide-y divide-border">
            {logs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/20 transition-colors">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                      {log.actionType}
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      {log.actorName || "System"}
                    </span>
                    {log.actorRole && (
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                        {log.actorRole}
                      </span>
                    )}
                    {log.targetType && (
                      <span className="text-[11px] text-muted-foreground">
                        • {log.targetType}: <code className="text-foreground/80">{log.targetId || "—"}</code>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {typeof log.details === "string"
                      ? log.details
                      : log.details
                      ? JSON.stringify(log.details)
                      : "Event logged"}
                  </p>
                </div>
                <div className="text-[11px] text-muted-foreground font-mono shrink-0 text-right">
                  <div>{new Date(log.createdAt).toLocaleString()}</div>
                  {log.ipAddress && <div className="text-[10px] opacity-75">IP: {log.ipAddress}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-card disabled:opacity-40 font-bold"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-card disabled:opacity-40 font-bold"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
