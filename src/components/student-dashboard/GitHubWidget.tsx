"use client";

import { useCallback, useEffect, useState } from "react";
import { Code2, Star, GitFork, RefreshCw, ExternalLink, CheckCircle2, Plus, AlertCircle, Link2 } from "lucide-react";

interface GitHubRepo {
  id: string;
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string;
  language: string | null;
  stars: number;
  forks: number;
  updatedAt: string;
}

interface GitHubConnection {
  githubUsername: string;
  avatarUrl: string | null;
  profileUrl: string | null;
  bio: string | null;
  publicRepos: number;
  followers: number;
  totalStars: number;
  topLanguages: Array<{ name: string; count: number; percentage: number }>;
  cachedRepos: GitHubRepo[];
  importedRepoIds: string[];
  lastSyncedAt: string;
}

export function GitHubWidget() {
  const [connection, setConnection] = useState<GitHubConnection | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadGitHub = useCallback(async (refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/github${refresh ? "?refresh=true" : ""}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load GitHub data");
      setConnection(json.data?.connection || null);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not load GitHub integration");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadGitHub(false);
    });
    return () => {
      active = false;
    };
  }, [loadGitHub]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "connect", username: usernameInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "GitHub user lookup failed");
      setConnection(json.data.connection);
      if (json.data.warning) setNotice(json.data.warning);
      setUsernameInput("");
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to connect GitHub account");
    } finally {
      setSyncing(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Sync failed");
      setConnection(json.data.connection);
      setNotice(json.data.warning || "Repositories synced cleanly from GitHub.");
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "GitHub sync error");
    } finally {
      setSyncing(false);
    }
  };

  const handleImportRepo = async (repoId: string) => {
    setImportingId(repoId);
    setError(null);
    try {
      const res = await fetch("/api/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import_repo", repoId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Import failed");
      setConnection(json.data.connection);
      setNotice("Repository imported to your verified public Portfolio!");
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to import repository");
    } finally {
      setImportingId(null);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  return (
    <div className="rounded-3xl bg-card border border-border p-5 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-2xl bg-zinc-900 text-white dark:bg-zinc-800">
            <Code2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">GitHub Developer Integration</h3>
            <p className="text-[11px] text-muted-foreground">
              {connection
                ? `Connected @${connection.githubUsername} • ${connection.publicRepos} repos • ${connection.totalStars} stars`
                : "Connect your GitHub handle to sync repositories into your portfolio"}
            </p>
          </div>
        </div>

        {connection && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSync}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Sync Repos"}</span>
            </button>
            {connection.profileUrl && (
              <a
                href={connection.profileUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-xl border border-border hover:bg-muted"
                title="View on GitHub"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </div>

      {notice && (
        <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 text-xs font-semibold">
          {notice}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!connection ? (
        <form onSubmit={handleConnect} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            required
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            placeholder="Enter GitHub username (e.g. octocat)"
            className="flex-1 px-4 py-2.5 rounded-2xl bg-background border border-border text-xs font-medium outline-none"
          />
          <button
            type="submit"
            disabled={syncing}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 dark:bg-sky-600 dark:hover:bg-sky-700 text-white text-xs font-extrabold disabled:opacity-50"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{syncing ? "Connecting..." : "Connect GitHub"}</span>
          </button>
        </form>
      ) : (
        <>
          {/* Language breakdown */}
          {connection.topLanguages && connection.topLanguages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {connection.topLanguages.map((lang) => (
                <span
                  key={lang.name}
                  className="px-3 py-1 rounded-full bg-muted/60 border border-border text-[11px] font-bold"
                >
                  {lang.name} • {lang.percentage}%
                </span>
              ))}
            </div>
          )}

          {/* Repositories list */}
          <div className="space-y-2.5">
            {(connection.cachedRepos || []).slice(0, 5).map((repo) => {
              const isImported = (connection.importedRepoIds || []).includes(repo.id);
              return (
                <div
                  key={repo.id}
                  className="p-3.5 rounded-2xl bg-background/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <a
                        href={repo.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-extrabold text-foreground hover:text-sky-500 truncate"
                      >
                        {repo.name}
                      </a>
                      {repo.language && (
                        <span className="px-2 py-0.5 rounded-full bg-muted text-[10px] font-bold">
                          {repo.language}
                        </span>
                      )}
                    </div>
                    {repo.description && (
                      <p className="text-[11px] text-muted-foreground line-clamp-1">{repo.description}</p>
                    )}
                    <div className="flex items-center gap-3 text-[10px] text-muted-foreground font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 text-amber-500" /> {repo.stars}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <GitFork className="h-3 w-3" /> {repo.forks}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isImported || importingId === repo.id}
                    onClick={() => handleImportRepo(repo.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 ${
                      isImported
                        ? "bg-emerald-500/15 text-emerald-600 cursor-default"
                        : "bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-400"
                    }`}
                  >
                    {isImported ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Imported
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> {importingId === repo.id ? "Importing..." : "Add to Portfolio"}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleConnect} className="flex gap-2 pt-2 border-t border-border">
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="Switch GitHub username..."
              className="flex-1 px-3 py-1.5 rounded-xl bg-background border border-border text-[11px]"
            />
            <button
              type="submit"
              disabled={syncing || !usernameInput.trim()}
              className="px-3 py-1.5 rounded-xl bg-muted hover:bg-muted/80 text-[11px] font-bold"
            >
              Switch
            </button>
          </form>
        </>
      )}
    </div>
  );
}
