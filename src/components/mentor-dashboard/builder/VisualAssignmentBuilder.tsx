"use client";

import { useState, useEffect } from "react";
import { FileText, Plus, Trash2, X, RefreshCw } from "lucide-react";

interface RubricCriterion {
  id: string;
  title: string;
  maxPoints: number;
  description: string;
}

interface VisualAssignmentBuilderProps {
  courseId: string;
  lessonId: string;
  lessonTitle?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function VisualAssignmentBuilder({
  courseId,
  lessonId,
  lessonTitle = "Capstone Lab",
  onClose,
  onSaved,
}: VisualAssignmentBuilderProps) {
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [title, setTitle] = useState(`${lessonTitle} — Project Deliverable`);
  const [description, setDescription] = useState(
    "Submit a verified GitHub repository with passing automated tests and clean architecture docs."
  );
  const [rubrics, setRubrics] = useState<RubricCriterion[]>([
    {
      id: "rub-initial-1",
      title: "Code Correctness & Automated Tests",
      maxPoints: 40,
      description: "Covers edge cases, error handling, and clean Vitest/unit assertions.",
    },
    {
      id: "rub-initial-2",
      title: "Architecture & Database Design",
      maxPoints: 35,
      description: "Normalized relational schema, RBAC validation, and typed responses.",
    },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadExisting() {
      try {
        const res = await fetch(
          `/api/content/assessments?courseId=${encodeURIComponent(courseId)}&lessonId=${encodeURIComponent(lessonId)}&assessmentType=assignment`
        );
        const json = await res.json();
        if (!active) return;
        if (res.ok && json.success && Array.isArray(json.data) && json.data.length > 0) {
          const existing = json.data[0];
          setAssessmentId(existing.id);
          setTitle((prev) => existing.title || prev);
          setDescription(existing.description || "");
          if (Array.isArray(existing.rubrics) && existing.rubrics.length > 0) {
            setRubrics(
              existing.rubrics.map(
                (r: {
                  id: string;
                  title?: string;
                  criterion?: string;
                  maxPoints: number;
                  description?: string;
                }) => ({
                  id: r.id,
                  title: r.title ?? r.criterion ?? "",
                  maxPoints: Number(r.maxPoints) || 10,
                  description: r.description ?? "",
                })
              )
            );
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadExisting();
    return () => {
      active = false;
    };
  }, [courseId, lessonId]);

  const totalPoints = rubrics.reduce((sum, r) => sum + (Number(r.maxPoints) || 0), 0);

  const handleSave = async () => {
    setError("");
    const validRubrics = rubrics.filter((r) => r.title.trim().length > 0);
    if (title.trim().length < 2 || validRubrics.length === 0) {
      setError("Title and at least 1 rubric criterion are required.");
      return;
    }

    setSaving(true);
    try {
      const res = assessmentId
        ? await fetch(`/api/content/assessments/${encodeURIComponent(assessmentId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: title.trim(),
              description: description.trim(),
              assessmentType: "assignment",
              rubrics: validRubrics,
            }),
          })
        : await fetch("/api/content/assessments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              courseId,
              lessonId,
              title: title.trim(),
              description: description.trim(),
              assessmentType: "assignment",
              rubrics: validRubrics,
            }),
          });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to save assignment rubric.");
        return;
      }

      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-2xl rounded-3xl border border-border bg-card p-6 space-y-5 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-500" />
            <h3 className="font-extrabold text-lg text-foreground font-heading">
              Assignment &amp; Rubric Builder
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Assignment Builder"
            className="p-1.5 rounded-xl bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="h-48 rounded-2xl bg-muted/40 animate-pulse" />
        ) : (
          <div className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-muted-foreground">Assignment Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl bg-background border border-border px-3 py-2 font-bold text-foreground"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-muted-foreground">Deliverable Instructions</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 font-semibold text-red-500">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-foreground font-heading">Grading Rubric</span>
                <span className="text-[11px] font-bold text-emerald-500">
                  Total Points: {totalPoints}
                </span>
              </div>

              {rubrics.map((r, idx) => (
                <div key={r.id} className="p-3 rounded-2xl border border-border bg-muted/20 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={r.title}
                      onChange={(e) => {
                        const next = [...rubrics];
                        next[idx] = { ...r, title: e.target.value };
                        setRubrics(next);
                      }}
                      placeholder="Criterion Title"
                      className="flex-1 rounded-lg bg-background border border-border px-2.5 py-1.5 font-bold"
                    />
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={r.maxPoints}
                      onChange={(e) => {
                        const next = [...rubrics];
                        next[idx] = { ...r, maxPoints: parseInt(e.target.value, 10) || 10 };
                        setRubrics(next);
                      }}
                      className="w-20 rounded-lg bg-background border border-border px-2.5 py-1.5 text-center font-bold"
                    />
                    {rubrics.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRubrics((prev) => prev.filter((item) => item.id !== r.id))}
                        className="text-muted-foreground hover:text-red-500"
                        aria-label="Remove rubric criterion"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={r.description}
                    onChange={(e) => {
                      const next = [...rubrics];
                      next[idx] = { ...r, description: e.target.value };
                      setRubrics(next);
                    }}
                    placeholder="Description of grading criteria..."
                    className="w-full rounded-lg bg-background border border-border px-2.5 py-1.5"
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setRubrics((prev) => [
                    ...prev,
                    { id: `rub-${Date.now()}`, title: "", maxPoints: 25, description: "" },
                  ])
                }
                className="w-full py-2 rounded-xl border-2 border-dashed border-border hover:border-indigo-500/50 text-xs font-bold text-muted-foreground hover:text-indigo-500 flex items-center justify-center gap-1 transition-colors"
              >
                <Plus className="h-4 w-4" /> Add Rubric Criterion
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
            <span>Save Assignment Rubric</span>
          </button>
        </div>
      </div>
    </div>
  );
}
