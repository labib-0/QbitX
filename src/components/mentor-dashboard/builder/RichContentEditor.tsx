"use client";

import { useState, useEffect } from "react";
import {
  Bold,
  Code,
  Heading2,
  List,
  Image as ImageIcon,
  Save,
  Eye,
  Plus,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { BuilderLesson } from "./ModuleReorderList";

interface RichContentEditorProps {
  lesson: BuilderLesson;
  initialContent?: string;
  onSaveSuccess: () => Promise<void>;
  onOpenMediaModal?: () => void;
  onOpenQuizBuilder?: () => void;
  onOpenAssignmentBuilder?: () => void;
  onError?: (msg: string) => void;
  injectedMarkdown?: string | null;
  onConsumeInjectedMarkdown?: () => void;
}

export function RichContentEditor({
  lesson,
  onSaveSuccess,
  onOpenMediaModal,
  onOpenQuizBuilder,
  onOpenAssignmentBuilder,
  onError,
  injectedMarkdown,
  onConsumeInjectedMarkdown,
}: RichContentEditorProps) {
  const [title, setTitle] = useState(lesson.title);
  const [lessonType, setLessonType] = useState<"reading" | "video" | "coding_lab" | "quiz">(
    (lesson.lessonType as "reading" | "video" | "coding_lab" | "quiz") || "reading"
  );
  const [youtubeVideoId, setYoutubeVideoId] = useState(lesson.youtubeVideoId || "");
  const [durationMinutes, setDurationMinutes] = useState(lesson.durationMinutes || 15);
  const [content, setContent] = useState(lesson.contentMarkdown || "");
  const [starterCode, setStarterCode] = useState(lesson.starterCode || "");
  const [solutionCode, setSolutionCode] = useState(lesson.solutionCode || "");
  const [testCases, setTestCases] = useState<
    Array<{ id: string; name: string; input: string; expected: string }>
  >(Array.isArray(lesson.testCases) ? lesson.testCases : []);
  const [isPublished, setIsPublished] = useState(Boolean(lesson.isPublished));

  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState("");
  const [resources, setResources] = useState<
    Array<{ id: string; title: string; url: string; resourceType: string }>
  >([]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setTitle(lesson.title);
      setLessonType((lesson.lessonType as "reading" | "video" | "coding_lab" | "quiz") || "reading");
      setYoutubeVideoId(lesson.youtubeVideoId || "");
      setDurationMinutes(lesson.durationMinutes || 15);
      setContent(lesson.contentMarkdown || "");
      setStarterCode(lesson.starterCode || "");
      setSolutionCode(lesson.solutionCode || "");
      setTestCases(Array.isArray(lesson.testCases) ? lesson.testCases : []);
      setIsPublished(Boolean(lesson.isPublished));
    });

    fetch(`/api/content/resources?lessonId=${encodeURIComponent(lesson.id)}`)
      .then((r) => r.json())
      .then((json) => {
        if (active && json.success && Array.isArray(json.data)) {
          setResources(json.data);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [lesson]);

  useEffect(() => {
    if (!injectedMarkdown) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setContent((prev) => (prev ? `${prev}\n\n${injectedMarkdown}` : injectedMarkdown));
      onConsumeInjectedMarkdown?.();
    });
    return () => {
      active = false;
    };
  }, [injectedMarkdown, onConsumeInjectedMarkdown]);

  const insertText = (snippet: string) => {
    setContent((prev) => prev + snippet);
  };

  const handleSave = async () => {
    if (title.trim().length < 2) {
      onError?.("Lesson title must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setSavedFeedback("");
    try {
      const res = await fetch(`/api/content/lessons/${encodeURIComponent(lesson.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          lessonType,
          youtubeVideoId: lessonType === "video" ? youtubeVideoId.trim() : null,
          durationMinutes: Number(durationMinutes) || 15,
          contentMarkdown: content,
          starterCode: lessonType === "coding_lab" ? starterCode : null,
          solutionCode: lessonType === "coding_lab" ? solutionCode : null,
          testCases: lessonType === "coding_lab" ? testCases : [],
          isPublished,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onError?.(json.error || "Failed to save lesson.");
        return;
      }
      setSavedFeedback("Saved to PostgreSQL");
      setTimeout(() => setSavedFeedback(""), 2500);
      await onSaveSuccess();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteResource = async (resId: string) => {
    const res = await fetch(`/api/content/resources?id=${encodeURIComponent(resId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setResources((prev) => prev.filter((r) => r.id !== resId));
    }
  };

  return (
    <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm space-y-0">
      {/* Lesson Metadata Bar */}
      <div className="p-4 border-b border-border bg-muted/20 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Lesson Title"
            className="sm:col-span-6 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-foreground"
          />
          <select
            aria-label="Lesson type"
            value={lessonType}
            onChange={(e) =>
              setLessonType(e.target.value as "reading" | "video" | "coding_lab" | "quiz")
            }
            className="sm:col-span-3 rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold text-foreground"
          >
            <option value="reading">Reading Guide</option>
            <option value="video">Video Lecture</option>
            <option value="coding_lab">Coding Lab</option>
            <option value="quiz">Quiz / Assessment</option>
          </select>
          <input
            type="number"
            min={1}
            max={300}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(parseInt(e.target.value, 10) || 15)}
            className="sm:col-span-3 rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold text-foreground"
            title="Duration (minutes)"
          />
        </div>

        {lessonType === "video" && (
          <div className="flex flex-col sm:flex-row gap-2 items-center">
            <label className="text-[11px] font-bold text-muted-foreground shrink-0">
              YouTube URL / ID:
            </label>
            <input
              type="text"
              value={youtubeVideoId}
              onChange={(e) => setYoutubeVideoId(e.target.value)}
              placeholder="e.g. https://www.youtube.com/watch?v=kqtD5dpn9C8 or kqtD5dpn9C8"
              className="flex-1 rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
            />
          </div>
        )}

        {/* Quick Actions for Quiz / Assignment / Media / Publish */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenMediaModal && (
              <button
                type="button"
                onClick={onOpenMediaModal}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-background hover:bg-muted px-3 py-1.5 font-bold text-foreground"
              >
                <ImageIcon className="h-3.5 w-3.5 text-sky-500" /> Media Library
              </button>
            )}
            {onOpenQuizBuilder && (
              <button
                type="button"
                onClick={onOpenQuizBuilder}
                className="inline-flex items-center gap-1 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 px-3 py-1.5 font-bold text-purple-600 dark:text-purple-400"
              >
                Visual Quiz Builder
              </button>
            )}
            {onOpenAssignmentBuilder && (
              <button
                type="button"
                onClick={onOpenAssignmentBuilder}
                className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 px-3 py-1.5 font-bold text-indigo-600 dark:text-indigo-400"
              >
                Assignment Rubric
              </button>
            )}
          </div>

          <label className="flex items-center gap-1.5 font-bold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="rounded border-border text-emerald-500"
            />
            <span>Lesson Published</span>
          </label>
        </div>
      </div>

      {/* Markdown Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-border bg-muted/40">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => insertText("\n## Heading\n")}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
            title="Heading"
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertText("**Bold Text**")}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
            title="Bold"
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertText("\n```typescript\n// TypeScript sample\n```\n")}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
            title="Code Block"
          >
            <Code className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertText("\n- Key concept item\n")}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
            title="Bullet List"
          >
            <List className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={`px-3 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors ${
              previewMode
                ? "bg-purple-500/10 text-purple-500 border border-purple-500/30"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{previewMode ? "Edit Markdown" : "Preview"}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{savedFeedback || "Save Lesson"}</span>
          </button>
        </div>
      </div>

      {/* Markdown Editor or Preview */}
      {!previewMode ? (
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={11}
          placeholder="Write structured curriculum notes in Markdown..."
          className="w-full bg-card p-5 font-mono text-xs sm:text-sm text-foreground leading-relaxed focus:outline-none resize-y"
        />
      ) : (
        <div className="p-6 min-h-[240px] bg-card text-foreground text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">
          {content || "Empty content draft."}
        </div>
      )}

      {/* Coding Lab Starter, Solution & Test Cases Editor */}
      {lessonType === "coding_lab" && (
        <div className="border-t border-border p-4 bg-muted/20 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground">Starter Code</label>
              <textarea
                rows={5}
                value={starterCode}
                onChange={(e) => setStarterCode(e.target.value)}
                className="w-full rounded-xl border border-border bg-slate-950 p-3 font-mono text-xs text-sky-200"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground">Reference Solution</label>
              <textarea
                rows={5}
                value={solutionCode}
                onChange={(e) => setSolutionCode(e.target.value)}
                className="w-full rounded-xl border border-border bg-slate-950 p-3 font-mono text-xs text-emerald-200"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-muted-foreground uppercase">
                Automated Sandbox Test Cases ({testCases.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setTestCases((prev) => [
                    ...prev,
                    {
                      id: `tc-${Date.now()}`,
                      name: `Test Case ${prev.length + 1}`,
                      input: "solve([1, 2])",
                      expected: "3",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 px-2.5 py-1 text-[11px] font-bold"
              >
                <Plus className="h-3 w-3" /> Add Test Case
              </button>
            </div>
            {testCases.map((tc, idx) => (
              <div key={tc.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={tc.name}
                  onChange={(e) => {
                    const next = [...testCases];
                    next[idx] = { ...tc, name: e.target.value };
                    setTestCases(next);
                  }}
                  placeholder="Test name"
                  className="sm:col-span-4 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={tc.input}
                  onChange={(e) => {
                    const next = [...testCases];
                    next[idx] = { ...tc, input: e.target.value };
                    setTestCases(next);
                  }}
                  placeholder="JS expression e.g. solve([2,4])"
                  className="sm:col-span-4 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="text"
                  value={tc.expected}
                  onChange={(e) => {
                    const next = [...testCases];
                    next[idx] = { ...tc, expected: e.target.value };
                    setTestCases(next);
                  }}
                  placeholder="Expected output"
                  className="sm:col-span-3 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setTestCases((prev) => prev.filter((item) => item.id !== tc.id))}
                  aria-label="Remove test case"
                  className="sm:col-span-1 flex items-center justify-center p-1.5 text-muted-foreground hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attached Resources Strip */}
      {resources.length > 0 && (
        <div className="border-t border-border p-4 bg-muted/10 space-y-2">
          <span className="text-[11px] font-extrabold text-muted-foreground uppercase">
            Attached Lesson Resources ({resources.length})
          </span>
          <div className="flex flex-wrap gap-2">
            {resources.map((r) => (
              <div
                key={r.id}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
              >
                <a href={r.url} target="_blank" rel="noreferrer" className="font-bold text-sky-600 hover:underline">
                  {r.title}
                </a>
                <button
                  type="button"
                  onClick={() => void handleDeleteResource(r.id)}
                  aria-label="Remove resource"
                  className="text-muted-foreground hover:text-red-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
