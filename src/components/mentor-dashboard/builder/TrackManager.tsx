"use client";

import { useState, useEffect, useCallback } from "react";
import { Compass, Plus, BookOpen, Trash2, CheckCircle2, Clock, RefreshCw } from "lucide-react";

interface TrackCourseSummary {
  id: string;
  title: string;
  isPublished: boolean;
}

interface TrackItem {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  icon: string;
  isPublished: boolean;
  courses: TrackCourseSummary[];
  courseIds: string[];
}

export function TrackManager() {
  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const loadTracks = useCallback(async () => {
    try {
      const res = await fetch("/api/content/tracks", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success) {
        setTracks(json.data || []);
      } else {
        setError(json.error || "Unable to fetch curriculum tracks.");
      }
    } catch {
      setError("Network error loading tracks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initTracks() {
      try {
        const res = await fetch("/api/content/tracks", { cache: "no-store" });
        const json = await res.json();
        if (!active) return;
        if (res.ok && json.success) {
          setTracks(json.data || []);
        } else {
          setError(json.error || "Unable to fetch curriculum tracks.");
        }
      } catch {
        if (active) setError("Network error loading tracks.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initTracks();
    return () => {
      active = false;
    };
  }, []);

  const handleCreateTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/content/tracks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || `Structured career pathway in ${title.trim()}.`,
          icon: "Compass",
          isPublished: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to create track.");
        return;
      }
      setTitle("");
      setDescription("");
      await loadTracks();
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (track: TrackItem) => {
    const res = await fetch("/api/content/tracks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: track.id,
        isPublished: !track.isPublished,
      }),
    });
    if (res.ok) {
      await loadTracks();
    }
  };

  const handleDeleteTrack = async (id: string) => {
    const res = await fetch(`/api/content/tracks?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadTracks();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h3 className="font-extrabold text-lg text-foreground font-heading flex items-center gap-2">
            <Compass className="h-5 w-5 text-purple-500" />
            Curriculum Track Manager
          </h3>
          <p className="text-xs text-muted-foreground">
            Organize individual QbitX courses into curated career tracks stored in PostgreSQL.
          </p>
        </div>
      </div>

      {/* Create Track Form */}
      <form
        onSubmit={handleCreateTrack}
        className="rounded-2xl border border-border bg-card p-5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Track title (e.g. Cloud & DevOps Engineering)"
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-foreground"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short outcome summary..."
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
          />
        </div>
        {error && <p className="text-xs font-semibold text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={saving || title.trim().length < 3}
          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
        >
          {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          <span>Create Learning Track</span>
        </button>
      </form>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tracks.map((track) => (
            <div
              key={track.id}
              className="rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-4 hover:border-purple-500/40 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void togglePublish(track)}
                    className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                      track.isPublished
                        ? "bg-emerald-500/10 text-emerald-600"
                        : "bg-amber-500/10 text-amber-600"
                    }`}
                  >
                    {track.isPublished ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Published
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" /> Draft
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" /> {track.courses?.length ?? 0} Courses
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTrack(track.id)}
                      aria-label="Delete track"
                      className="p-1 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-muted"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <h4 className="font-extrabold text-sm text-foreground font-heading">{track.title}</h4>
                <p className="text-xs text-muted-foreground line-clamp-2">{track.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
