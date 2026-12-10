"use client";

import React, { useState, useEffect, useRef } from "react";
import { ExternalLink, VideoOff, CheckCircle, Clock, Save } from "lucide-react";

interface YouTubeVideoPlayerProps {
  videoId?: string | null;
  title: string;
  lessonId?: string;
  courseId?: string;
  initialWatchSeconds?: number;
  onComplete?: () => void;
  onProgressTick?: (watchSeconds: number) => void;
  isCompleted?: boolean;
}

/**
 * Extracts a clean 11-character YouTube video ID from various URL formats
 */
export function extractYouTubeId(urlOrId?: string | null): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  const match = trimmed.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
  );

  return match ? match[1] : null;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function YouTubeVideoPlayer({
  videoId,
  title,
  lessonId,
  courseId,
  initialWatchSeconds = 0,
  onComplete,
  onProgressTick,
  isCompleted = false,
}: YouTubeVideoPlayerProps) {
  const [hasError, setHasError] = useState(false);
  const [watchSeconds, setWatchSeconds] = useState(Math.max(0, initialWatchSeconds));
  const [savingCheckpoint, setSavingCheckpoint] = useState(false);
  const cleanId = extractYouTubeId(videoId);
  const watchRef = useRef(watchSeconds);

  useEffect(() => {
    watchRef.current = watchSeconds;
  }, [watchSeconds]);

  // Periodically persist watch progress while student keeps the lesson open
  useEffect(() => {
    if (!cleanId || !lessonId || !courseId) return;
    const interval = setInterval(() => {
      const nextSecs = watchRef.current + 15;
      setWatchSeconds(nextSecs);
      if (onProgressTick) {
        onProgressTick(nextSecs);
      } else {
        void fetch("/api/content/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lessonId,
            courseId,
            isCompleted: false,
            watchTimeSeconds: nextSecs,
          }),
        }).catch(() => null);
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [cleanId, lessonId, courseId, onProgressTick]);

  const handleSaveCheckpoint = async () => {
    if (!lessonId || !courseId) return;
    setSavingCheckpoint(true);
    try {
      const nextSecs = watchSeconds + 30;
      setWatchSeconds(nextSecs);
      await fetch("/api/content/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId,
          courseId,
          isCompleted: false,
          watchTimeSeconds: nextSecs,
        }),
      });
    } finally {
      setSavingCheckpoint(false);
    }
  };

  if (!cleanId || hasError) {
    return (
      <div className="w-full aspect-video rounded-2xl bg-slate-900 border border-border flex flex-col items-center justify-center p-6 text-center text-slate-300 space-y-4">
        <div className="p-3 rounded-full bg-slate-800 text-amber-400">
          <VideoOff className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-white font-heading">Video Currently Unavailable</h3>
          <p className="text-xs text-slate-400 max-w-md">
            This lecture video reference is either missing or embedding is restricted. Please refer to the written lesson notes below.
          </p>
        </div>
        {cleanId && (
          <a
            href={`https://www.youtube.com/watch?v=${cleanId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-400 transition-colors"
          >
            <span>Watch Directly on YouTube</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    );
  }

  const startParam = initialWatchSeconds > 5 ? `&start=${Math.floor(initialWatchSeconds)}` : "";

  return (
    <div className="space-y-3">
      {/* Privacy-enhanced YouTube Embed */}
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-border/50">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1&enablejsapi=1${startParam}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full border-0"
          onError={() => setHasError(true)}
        />
      </div>

      {/* Lesson Progress & Complete Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-card border border-border text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          {isCompleted ? (
            <span className="flex items-center gap-1 text-emerald-500 font-bold">
              <CheckCircle className="h-4 w-4" />
              <span>Lesson Completed</span>
            </span>
          ) : (
            <span className="text-muted-foreground font-medium">
              Study the video lecture and review the notes below.
            </span>
          )}

          {watchSeconds > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold text-[11px]">
              <Clock className="h-3 w-3" />
              Watch time synced: {formatDuration(watchSeconds)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {lessonId && courseId && !isCompleted && (
            <button
              type="button"
              disabled={savingCheckpoint}
              onClick={() => void handleSaveCheckpoint()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-muted/50 hover:bg-muted text-foreground font-bold transition-colors disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 text-sky-500" />
              <span>{savingCheckpoint ? "Saving..." : "Save Watch Time"}</span>
            </button>
          )}

          {onComplete && !isCompleted && (
            <button
              type="button"
              onClick={onComplete}
              className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white font-bold transition-all shadow-md shadow-sky-500/20 font-heading"
            >
              Mark Complete &amp; Continue
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
