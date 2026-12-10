"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookPlus,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Plus,
  Compass,
  Layers,
  Globe,
} from "lucide-react";
import { AuthoringAIAssistant } from "./AuthoringAIAssistant";
import { ModuleReorderList, BuilderModule, BuilderLesson } from "./ModuleReorderList";
import { RichContentEditor } from "./RichContentEditor";
import { VisualQuizBuilder } from "./VisualQuizBuilder";
import { VisualAssignmentBuilder } from "./VisualAssignmentBuilder";
import { TrackManager } from "./TrackManager";
import { MediaLibraryModal, UploadedAssetItem } from "./MediaLibraryModal";
import {
  PublishingValidationModal,
  CourseValidationPayload,
} from "./PublishingValidationModal";

interface CourseBuilderStudioProps {
  courseId: string;
}

interface CourseSummaryItem {
  id: string;
  title: string;
  category: string;
  isPublished: boolean;
}

export function CourseBuilderStudio({ courseId }: CourseBuilderStudioProps) {
  const [studioTab, setStudioTab] = useState<"curriculum" | "tracks">("curriculum");
  const [activeCourseId, setActiveCourseId] = useState(courseId);
  const [courseList, setCourseList] = useState<CourseSummaryItem[]>([]);
  const [course, setCourse] = useState<{
    id: string;
    title: string;
    category: string;
    description: string;
    isPublished: boolean;
  } | null>(null);
  const [modules, setModules] = useState<BuilderModule[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<BuilderLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showNewCourse, setShowNewCourse] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [creatingCourse, setCreatingCourse] = useState(false);

  const [showQuizModal, setShowQuizModal] = useState(false);
  const [showAssignmentModal, setShowAssignmentModal] = useState(false);
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [injectedMarkdown, setInjectedMarkdown] = useState<string | null>(null);

  const [validationResult, setValidationResult] = useState<CourseValidationPayload | null>(null);
  const [publishing, setPublishing] = useState(false);

  const loadCourse = useCallback(async () => {
    setError(null);
    try {
      const listRes = await fetch("/api/content/courses", { cache: "no-store" });
      const listJson = await listRes.json();
      const availableCourses: CourseSummaryItem[] = listJson.success ? listJson.data || [] : [];
      setCourseList(availableCourses);

      let detailRes = await fetch(`/api/content/courses/${encodeURIComponent(activeCourseId)}`, {
        cache: "no-store",
      });
      let detailJson = await detailRes.json();

      if ((!detailRes.ok || !detailJson.success) && availableCourses.length > 0) {
        const fallbackId = availableCourses[0].id;
        setActiveCourseId(fallbackId);
        detailRes = await fetch(`/api/content/courses/${encodeURIComponent(fallbackId)}`, {
          cache: "no-store",
        });
        detailJson = await detailRes.json();
      }

      if (!detailRes.ok || !detailJson.success || !detailJson.data) {
        throw new Error(detailJson.error || "Failed to load course details");
      }

      setCourse(detailJson.data);
      const loadedMods: BuilderModule[] = detailJson.data.modules || [];
      setModules(loadedMods);

      const allLessons = loadedMods.flatMap((m) => m.lessons || []);
      setSelectedLesson((prev) => {
        if (prev) {
          const updated = allLessons.find((l) => l.id === prev.id);
          if (updated) return updated;
        }
        return allLessons[0] || null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load course builder");
    } finally {
      setLoading(false);
    }
  }, [activeCourseId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadCourse();
    });
    return () => {
      active = false;
    };
  }, [loadCourse]);

  const handleCreateDraftCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCourseTitle.trim().length < 3) return;
    setCreatingCourse(true);
    setError(null);
    try {
      const res = await fetch("/api/content/builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_course",
          title: newCourseTitle.trim(),
          category: "Web & AI Engineering",
          difficulty: "intermediate",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to create draft course");
      }
      setNewCourseTitle("");
      setShowNewCourse(false);
      setActiveCourseId(json.data.course.id);
      setFeedback(`Created draft course "${json.data.course.title}" with initial module and lesson.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Course creation failed");
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleValidate = async () => {
    if (!course) return;
    setError(null);
    try {
      const res = await fetch("/api/content/builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "validate_publishing",
          courseId: course.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Validation failed");
      setValidationResult(json.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not run validation checks");
    }
  };

  const handleTogglePublish = async (publish: boolean) => {
    if (!course) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await fetch("/api/content/builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish_course",
          courseId: course.id,
          publish,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update course publication status");
      }
      setValidationResult(null);
      setFeedback(
        publish
          ? `Course "${course.title}" is now published live!`
          : `Course "${course.title}" moved back to Draft.`
      );
      await loadCourse();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Publish action failed");
    } finally {
      setPublishing(false);
    }
  };

  const handleAttachAsset = async (asset: UploadedAssetItem) => {
    if (!selectedLesson) return;
    const res = await fetch("/api/content/resources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lessonId: selectedLesson.id,
        title: asset.originalName,
        url: asset.url,
        resourceType: asset.mimeType === "application/pdf" ? "pdf" : "link",
      }),
    });
    if (res.ok) {
      setInjectedMarkdown(
        asset.mimeType.startsWith("image/")
          ? `![${asset.originalName}](${asset.url})`
          : `[Download ${asset.originalName}](${asset.url})`
      );
      setFeedback(`Attached "${asset.originalName}" to "${selectedLesson.title}".`);
      setShowMediaModal(false);
      await loadCourse();
    } else {
      setError("Failed to attach uploaded asset to lesson.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-extrabold flex items-center gap-2">
              <BookPlus className="h-5 w-5 text-purple-500" />
              <span>Course Builder Studio</span>
            </h2>
            {course && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  course.isPublished
                    ? "bg-emerald-500/15 text-emerald-600"
                    : "bg-amber-500/15 text-amber-600"
                }`}
              >
                <Globe className="h-3 w-3" />
                {course.isPublished ? "Published" : "Draft"}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {course ? `Editing: ${course.title} (${course.category})` : `Course ID: ${courseId}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-border bg-card p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setStudioTab("curriculum")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg ${
                studioTab === "curriculum"
                  ? "bg-sky-600 text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Curriculum
            </button>
            <button
              type="button"
              onClick={() => setStudioTab("tracks")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg ${
                studioTab === "tracks"
                  ? "bg-purple-600 text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Compass className="h-3.5 w-3.5" /> Tracks
            </button>
          </div>

          {courseList.length > 0 && studioTab === "curriculum" && (
            <select
              aria-label="Select course to edit"
              value={course?.id || activeCourseId}
              onChange={(e) => {
                setSelectedLesson(null);
                setActiveCourseId(e.target.value);
              }}
              className="px-3 py-2 rounded-xl bg-card border border-border text-xs font-bold max-w-[220px]"
            >
              {courseList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowNewCourse((v) => !v)}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Draft</span>
          </button>

          {studioTab === "curriculum" && (
            <button
              type="button"
              onClick={() => void handleValidate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Validate &amp; Publish</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadCourse()}
            aria-label="Reload studio"
            className="p-2 rounded-xl bg-muted/60 hover:bg-muted border border-border"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Inline New Course Draft Form */}
      {showNewCourse && (
        <form
          onSubmit={handleCreateDraftCourse}
          className="rounded-2xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={newCourseTitle}
            onChange={(e) => setNewCourseTitle(e.target.value)}
            placeholder="New draft course title (e.g. Microservices in Go & Postgres)"
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium"
          />
          <button
            type="submit"
            disabled={creatingCourse || newCourseTitle.trim().length < 3}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold disabled:opacity-50"
          >
            {creatingCourse ? "Creating..." : "Create Draft Course"}
          </button>
        </form>
      )}

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
          {feedback}
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {studioTab === "tracks" ? (
        <TrackManager />
      ) : loading ? (
        <div className="h-72 rounded-3xl border border-border bg-card animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Modules & Lessons Tree */}
          <div className="lg:col-span-4 rounded-3xl border border-border bg-card p-4 shadow-sm">
            {course && (
              <ModuleReorderList
                courseId={course.id}
                modules={modules}
                selectedLessonId={selectedLesson?.id}
                onSelectLesson={(les) => setSelectedLesson(les)}
                onRefresh={loadCourse}
                onError={(msg) => setError(msg)}
              />
            )}
          </div>

          {/* Center: Rich Content + Lab + Quiz/Assignment Lesson Editor */}
          <div className="lg:col-span-5">
            {selectedLesson ? (
              <RichContentEditor
                lesson={selectedLesson}
                onSaveSuccess={async () => {
                  setFeedback(`Saved changes to "${selectedLesson.title}".`);
                  await loadCourse();
                }}
                onOpenMediaModal={() => setShowMediaModal(true)}
                onOpenQuizBuilder={() => setShowQuizModal(true)}
                onOpenAssignmentBuilder={() => setShowAssignmentModal(true)}
                onError={(msg) => setError(msg)}
                injectedMarkdown={injectedMarkdown}
                onConsumeInjectedMarkdown={() => setInjectedMarkdown(null)}
              />
            ) : (
              <div className="rounded-3xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
                Select any lesson from the left curriculum outline—or add a new module &amp; lesson—to start authoring.
              </div>
            )}
          </div>

          {/* Right: AI Authoring Co-Pilot */}
          <div className="lg:col-span-3">
            <AuthoringAIAssistant
              courseTitle={course?.title}
              onApplyOutline={(text) => {
                setInjectedMarkdown(text);
                setFeedback("Applied AI draft into the active lesson editor.");
              }}
            />
          </div>
        </div>
      )}

      {showQuizModal && course && selectedLesson && (
        <VisualQuizBuilder
          courseId={course.id}
          lessonId={selectedLesson.id}
          lessonTitle={selectedLesson.title}
          onClose={() => setShowQuizModal(false)}
          onSaved={async () => {
            setFeedback(`Quiz questions saved for "${selectedLesson.title}".`);
            await loadCourse();
          }}
        />
      )}

      {showAssignmentModal && course && selectedLesson && (
        <VisualAssignmentBuilder
          courseId={course.id}
          lessonId={selectedLesson.id}
          lessonTitle={selectedLesson.title}
          onClose={() => setShowAssignmentModal(false)}
          onSaved={async () => {
            setFeedback(`Assignment rubric saved for "${selectedLesson.title}".`);
            await loadCourse();
          }}
        />
      )}

      {showMediaModal && course && (
        <MediaLibraryModal
          courseId={course.id}
          lessonId={selectedLesson?.id}
          onSelectAsset={handleAttachAsset}
          onClose={() => setShowMediaModal(false)}
        />
      )}

      {validationResult && (
        <PublishingValidationModal
          result={validationResult}
          publishing={publishing}
          onTogglePublish={handleTogglePublish}
          onClose={() => setValidationResult(null)}
        />
      )}
    </div>
  );
}
