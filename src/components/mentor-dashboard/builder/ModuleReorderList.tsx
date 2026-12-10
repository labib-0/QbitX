"use client";

import { useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  Plus,
  Trash2,
  Video,
  FileText,
  Code2,
  HelpCircle,
  BookOpen,
} from "lucide-react";
import { LessonTypeSelector } from "./LessonTypeSelector";
import { ActivityType } from "@/types/content";

export interface BuilderLesson {
  id: string;
  moduleId: string;
  courseId: string;
  title: string;
  description?: string | null;
  lessonType: string;
  youtubeVideoId?: string | null;
  durationMinutes: number;
  orderIndex: number;
  contentMarkdown?: string | null;
  starterCode?: string | null;
  solutionCode?: string | null;
  testCases?: Array<{ id: string; name: string; input: string; expected: string }>;
  isPublished: boolean;
}

export interface BuilderModule {
  id: string;
  courseId: string;
  title: string;
  description?: string | null;
  orderIndex: number;
  isPublished: boolean;
  lessons: BuilderLesson[];
}

interface ModuleReorderListProps {
  courseId: string;
  modules: BuilderModule[];
  selectedLessonId?: string | null;
  onSelectLesson: (lesson: BuilderLesson) => void;
  onRefresh: () => Promise<void>;
  onError?: (msg: string) => void;
}

function getLessonIcon(type: string) {
  switch (type) {
    case "video":
      return Video;
    case "coding_lab":
      return Code2;
    case "quiz":
      return HelpCircle;
    default:
      return FileText;
  }
}

function mapActivityToLessonType(type: ActivityType): "reading" | "video" | "coding_lab" | "quiz" {
  if (type === "video" || type === "coding_lab" || type === "quiz") {
    return type;
  }
  return "reading";
}

export function ModuleReorderList({
  courseId,
  modules,
  selectedLessonId,
  onSelectLesson,
  onRefresh,
  onError,
}: ModuleReorderListProps) {
  const [newModTitle, setNewModTitle] = useState("");
  const [addingModule, setAddingModule] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [typePickerModuleId, setTypePickerModuleId] = useState<string | null>(null);

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newModTitle.trim().length < 2) return;
    setAddingModule(true);
    try {
      const res = await fetch("/api/content/modules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          title: newModTitle.trim(),
          orderIndex: modules.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onError?.(json.error || "Failed to add module.");
        return;
      }
      setNewModTitle("");
      await onRefresh();
    } finally {
      setAddingModule(false);
    }
  };

  const handleMoveModule = async (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= modules.length) return;

    const reordered = [...modules];
    const temp = reordered[index];
    reordered[index] = reordered[targetIdx];
    reordered[targetIdx] = temp;

    setReordering(true);
    try {
      const res = await fetch("/api/content/modules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          orderedIds: reordered.map((m) => m.id),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onError?.(json.error || "Failed to reorder modules.");
        return;
      }
      await onRefresh();
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteModule = async (modId: string) => {
    const res = await fetch(`/api/content/modules?id=${encodeURIComponent(modId)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      onError?.(json.error || "Failed to delete module.");
      return;
    }
    await onRefresh();
  };

  const handleCreateLessonWithType = async (activityType: ActivityType) => {
    const targetModuleId = typePickerModuleId;
    setTypePickerModuleId(null);
    if (!targetModuleId) return;

    const mappedType = mapActivityToLessonType(activityType);
    const mod = modules.find((m) => m.id === targetModuleId);
    const nextNum = (mod?.lessons?.length || 0) + 1;

    const res = await fetch("/api/content/lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId,
        moduleId: targetModuleId,
        title: `New ${mappedType.replace("_", " ")} ${nextNum}`,
        lessonType: mappedType,
        contentMarkdown:
          mappedType === "coding_lab"
            ? "# Interactive Coding Lab\n\nImplement `solve(nums)` and click Run & Save to execute all test cases."
            : "# New Lesson Guide\n\nEdit markdown notes, attach media, or embed a lecture video.",
        starterCode:
          mappedType === "coding_lab"
            ? `function solve(nums) {\n  return nums.reduce((a, b) => a + b, 0);\n}`
            : undefined,
        testCases:
          mappedType === "coding_lab"
            ? [
                {
                  id: `tc-${Date.now()}`,
                  name: "Sample Sum Check",
                  input: "solve([1, 2, 3])",
                  expected: "6",
                },
              ]
            : undefined,
        orderIndex: nextNum,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      onError?.(json.error || "Failed to create lesson.");
      return;
    }
    await onRefresh();
    if (json.data) {
      onSelectLesson(json.data);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    const res = await fetch(`/api/content/lessons/${encodeURIComponent(lessonId)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      onError?.(json.error || "Failed to delete lesson.");
      return;
    }
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider font-heading flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-purple-500" />
          Modules ({modules.length})
        </span>
      </div>

      {/* Add Module Inline Form */}
      <form onSubmit={handleAddModule} className="flex gap-2">
        <input
          type="text"
          value={newModTitle}
          onChange={(e) => setNewModTitle(e.target.value)}
          placeholder="New module title..."
          className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
        />
        <button
          type="submit"
          disabled={addingModule || newModTitle.trim().length < 2}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Module
        </button>
      </form>

      {/* Modules & Lessons Tree */}
      <div className="space-y-3">
        {modules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
            No modules yet. Add your first curriculum module above.
          </div>
        ) : (
          modules.map((mod, idx) => (
            <div key={mod.id} className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="p-3 bg-muted/40 flex items-center justify-between gap-2 border-b border-border/50">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-purple-500 uppercase tracking-wider block">
                    Module {idx + 1}
                  </span>
                  <h4 className="font-bold text-xs text-foreground truncate">{mod.title}</h4>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0 || reordering}
                    onClick={() => void handleMoveModule(idx, "up")}
                    className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30"
                    title="Move module up"
                    aria-label="Move module up"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === modules.length - 1 || reordering}
                    onClick={() => void handleMoveModule(idx, "down")}
                    className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30"
                    title="Move module down"
                    aria-label="Move module down"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypePickerModuleId(mod.id)}
                    className="px-2 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white text-[10px] font-bold flex items-center gap-0.5 transition-colors"
                    title="Add lesson to module"
                  >
                    <Plus className="h-3 w-3" /> Lesson
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteModule(mod.id)}
                    className="p-1 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-500"
                    title="Delete module"
                    aria-label="Delete module"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-2 space-y-1">
                {!mod.lessons || mod.lessons.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground text-center py-2">
                    No lessons yet in this module.
                  </p>
                ) : (
                  mod.lessons.map((les) => {
                    const Icon = getLessonIcon(les.lessonType);
                    const isSelected = selectedLessonId === les.id;
                    return (
                      <div
                        key={les.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                          isSelected
                            ? "border-sky-500/40 bg-sky-500/10 text-foreground"
                            : "border-transparent hover:bg-muted text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectLesson(les)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <Icon className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                          <span className="truncate font-semibold text-xs">{les.title}</span>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold uppercase text-muted-foreground">
                            {les.lessonType}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLesson(les.id)}
                            aria-label="Delete lesson"
                            className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {typePickerModuleId && (
        <LessonTypeSelector
          onSelectType={(t) => void handleCreateLessonWithType(t)}
          onClose={() => setTypePickerModuleId(null)}
        />
      )}
    </div>
  );
}
