"use client";

import { useState, useEffect } from "react";
import { HelpCircle, Plus, Trash2, Check, X, RefreshCw } from "lucide-react";

interface QuizQuestionDraft {
  id: string;
  questionText: string;
  options: Array<{ id: number; text: string }>;
  correctOptionIndex: number;
  explanation: string;
}

interface VisualQuizBuilderProps {
  courseId: string;
  lessonId: string;
  lessonTitle?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function VisualQuizBuilder({
  courseId,
  lessonId,
  lessonTitle = "Lesson Quiz",
  onClose,
  onSaved,
}: VisualQuizBuilderProps) {
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState(`${lessonTitle} — Knowledge Check`);
  const [passingScore, setPassingScore] = useState(70);
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([
    {
      id: "q-initial-1",
      questionText: "",
      options: [
        { id: 0, text: "" },
        { id: 1, text: "" },
        { id: 2, text: "" },
        { id: 3, text: "" },
      ],
      correctOptionIndex: 0,
      explanation: "",
    },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadExistingQuiz() {
      try {
        const res = await fetch(
          `/api/content/assessments?courseId=${encodeURIComponent(courseId)}&lessonId=${encodeURIComponent(lessonId)}&assessmentType=quiz&includeAnswers=true`
        );
        const json = await res.json();
        if (!active) return;
        if (res.ok && json.success && Array.isArray(json.data) && json.data.length > 0) {
          const existing = json.data[0];
          setAssessmentId(existing.id);
          setQuizTitle((prev) => existing.title || prev);
          setPassingScore(existing.passingScore ?? 70);
          if (Array.isArray(existing.questions) && existing.questions.length > 0) {
            setQuestions(
              existing.questions.map((q: {
                id: string;
                questionText: string;
                options: Array<{ id: number; text: string }>;
                correctOptionIndex?: number;
                explanation?: string | null;
              }) => ({
                id: q.id,
                questionText: q.questionText,
                options:
                  Array.isArray(q.options) && q.options.length >= 2
                    ? q.options
                    : [
                        { id: 0, text: "" },
                        { id: 1, text: "" },
                      ],
                correctOptionIndex: q.correctOptionIndex ?? 0,
                explanation: q.explanation || "",
              }))
            );
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadExistingQuiz();
    return () => {
      active = false;
    };
  }, [courseId, lessonId]);

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}-${prev.length}`,
        questionText: "",
        options: [
          { id: 0, text: "" },
          { id: 1, text: "" },
          { id: 2, text: "" },
          { id: 3, text: "" },
        ],
        correctOptionIndex: 0,
        explanation: "",
      },
    ]);
  };

  const handleSaveQuiz = async () => {
    setError("");
    const validQuestions = questions
      .map((q, idx) => ({
        questionText: q.questionText.trim(),
        options: q.options.filter((o) => o.text.trim().length > 0).map((o, oIdx) => ({
          id: oIdx,
          text: o.text.trim(),
        })),
        correctOptionIndex: q.correctOptionIndex,
        explanation: q.explanation.trim(),
        orderIndex: idx + 1,
      }))
      .filter((q) => q.questionText.length >= 3 && q.options.length >= 2);

    if (validQuestions.length === 0) {
      setError("Add at least 1 question with 2+ non-empty options before saving.");
      return;
    }

    setSaving(true);
    try {
      const sanitizedQuestions = validQuestions.map((q) => ({
        ...q,
        correctOptionIndex: Math.min(q.correctOptionIndex, q.options.length - 1),
      }));

      const res = assessmentId
        ? await fetch(`/api/content/assessments/${encodeURIComponent(assessmentId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: quizTitle.trim(),
              passingScore,
              assessmentType: "quiz",
              questions: sanitizedQuestions,
            }),
          })
        : await fetch("/api/content/assessments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              courseId,
              lessonId,
              title: quizTitle.trim(),
              passingScore,
              assessmentType: "quiz",
              questions: sanitizedQuestions,
            }),
          });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to save quiz.");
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
      <div className="w-full max-w-2xl rounded-3xl border border-border bg-card p-6 space-y-5 shadow-2xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-purple-500" />
            <h3 className="font-extrabold text-lg text-foreground font-heading">
              Visual Quiz Builder
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quiz Builder"
            className="p-1.5 rounded-xl bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="h-48 rounded-2xl bg-muted/40 animate-pulse" />
        ) : (
          <div className="space-y-4 overflow-y-auto pr-1 flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="Quiz Title"
                className="sm:col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={passingScore}
                onChange={(e) => setPassingScore(parseInt(e.target.value, 10) || 70)}
                placeholder="Passing %"
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs font-semibold text-red-500">
                {error}
              </div>
            )}

            {questions.map((q, qIndex) => (
              <div key={q.id} className="p-4 rounded-2xl border border-border bg-muted/20 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-foreground font-heading">
                    Question #{qIndex + 1}
                  </span>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((item) => item.id !== q.id))}
                      className="text-muted-foreground hover:text-red-500"
                      aria-label="Remove question"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <textarea
                  value={q.questionText}
                  onChange={(e) => {
                    const next = [...questions];
                    next[qIndex] = { ...q, questionText: e.target.value };
                    setQuestions(next);
                  }}
                  rows={2}
                  placeholder="Enter question stem..."
                  className="w-full rounded-xl bg-background border border-border p-3 font-medium focus:border-purple-500 focus:outline-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctOptionIndex === optIdx;
                    return (
                      <div key={optIdx} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...questions];
                            next[qIndex] = { ...q, correctOptionIndex: optIdx };
                            setQuestions(next);
                          }}
                          className={`p-1.5 rounded-lg border shrink-0 transition-colors ${
                            isCorrect
                              ? "bg-emerald-500 border-emerald-500 text-white"
                              : "bg-card border-border text-muted-foreground hover:border-emerald-500/50"
                          }`}
                          title="Mark as correct option"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => {
                            const next = [...questions];
                            const nextOpts = [...q.options];
                            nextOpts[optIdx] = { id: optIdx, text: e.target.value };
                            next[qIndex] = { ...q, options: nextOpts };
                            setQuestions(next);
                          }}
                          placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                          className="w-full rounded-lg bg-background border border-border px-2.5 py-1.5 text-xs focus:border-purple-500 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={q.explanation}
                  onChange={(e) => {
                    const next = [...questions];
                    next[qIndex] = { ...q, explanation: e.target.value };
                    setQuestions(next);
                  }}
                  placeholder="Optional explanation shown after submission..."
                  className="w-full rounded-lg bg-background border border-border px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={addQuestion}
              className="w-full py-2.5 rounded-xl border-2 border-dashed border-border hover:border-purple-500/50 text-xs font-bold text-muted-foreground hover:text-purple-500 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="h-4 w-4" /> Add Another Question
            </button>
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
            onClick={() => void handleSaveQuiz()}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
            <span>Save Quiz to PostgreSQL</span>
          </button>
        </div>
      </div>
    </div>
  );
}
