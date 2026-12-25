import type {
  AcademicBridgeItem,
  CatalogCourseItem,
  DashboardEnrolledCourse,
  SpotlightCourseResolution,
  StudentJourneySnapshot,
} from "./StudentDashboardContext";

export const CS_SUBJECT_INDUSTRY_MAP: Record<string, string> = {
  "data structures & algorithms":
    "Big-O latency profiling, graph traversal pipelines, caching, and technical interview mastery",
  "object-oriented programming":
    "Clean TypeScript service interfaces, domain modeling, and dependency injection",
  "database management systems (dbms)":
    "PostgreSQL 3NF schemas, composite indexes, and ACID transactions in Drizzle ORM",
  "operating systems":
    "Worker processes, thread pools, memory pressure, and Docker container scheduling",
  "computer networks":
    "HTTP/2, SSE streams, rate limiting, TLS termination, and webhook HMAC verification",
  "software engineering":
    "Automated testing pyramids, PR reviews, CI/CD pipelines, and observability",
  "linear algebra & probability":
    "Vector embeddings, cosine similarity search, and transformer attention scoring",
  "artificial intelligence":
    "Prompt evaluation rubrics, grounded context retrieval, and hallucination checks",
  "human-computer interaction":
    "WCAG keyboard navigation, focus trapping, skeleton states, and perceived latency",
};

export function resolveSpotlightCourse(params: {
  activeCourses: DashboardEnrolledCourse[];
  recentCourse: DashboardEnrolledCourse | null;
  nextBestStep: StudentJourneySnapshot["nextBestStep"] | null | undefined;
  overrideCourseId?: string | null;
}): SpotlightCourseResolution {
  const { activeCourses, recentCourse, nextBestStep, overrideCourseId } = params;
  const incomplete = activeCourses.filter(
    (c) => c.status !== "completed" && Number(c.progressPercent || 0) < 100
  );

  if (activeCourses.length === 0) {
    return { course: null, reason: "starter", alternatives: [] };
  }

  let topGapCourseId: string | null = null;
  const target = nextBestStep?.target || "";
  if (nextBestStep?.stepKey === "resume_lesson" && target.includes("courseId=")) {
    const qs = target.split("?")[1] || "";
    topGapCourseId = new URLSearchParams(qs).get("courseId");
  }

  let chosen: DashboardEnrolledCourse | null = null;
  let reason: SpotlightCourseResolution["reason"] = "last-active";

  if (overrideCourseId) {
    const overrideMatch = activeCourses.find((c) => c.courseId === overrideCourseId);
    if (overrideMatch) {
      chosen = overrideMatch;
      reason = overrideMatch.courseId === topGapCourseId ? "top-gap" : "last-active";
    }
  }

  if (!chosen && topGapCourseId) {
    const gapMatch = incomplete.find((c) => c.courseId === topGapCourseId);
    if (gapMatch) {
      chosen = gapMatch;
      reason = "top-gap";
    }
  }

  if (!chosen) {
    chosen = incomplete[0] || recentCourse || activeCourses[0] || null;
    reason = "last-active";
  }

  const alternatives = incomplete.filter((c) => c.courseId !== chosen?.courseId);
  return { course: chosen, reason, alternatives };
}

export function mergeCatalogWithEnrollments(
  rawCourses: Array<Omit<CatalogCourseItem, "isEnrolled" | "progressPercent" | "enrollmentStatus">>,
  activeCourses: DashboardEnrolledCourse[]
): CatalogCourseItem[] {
  const enrolledById = new Map<string, DashboardEnrolledCourse>();
  for (const ec of activeCourses) {
    enrolledById.set(ec.courseId, ec);
  }

  const items: CatalogCourseItem[] = rawCourses.map((c) => {
    const enr = enrolledById.get(c.id);
    return {
      ...c,
      isEnrolled: Boolean(enr),
      progressPercent: enr ? Math.min(100, Math.max(0, Number(enr.progressPercent || 0))) : 0,
      enrollmentStatus: enr?.status || null,
    };
  });

  const seen = new Set(items.map((i) => i.id));
  for (const ec of activeCourses) {
    if (!seen.has(ec.courseId)) {
      items.unshift({
        id: ec.courseId,
        slug: ec.courseSlug,
        title: ec.courseTitle,
        description: "Enrolled track in your active QbitX engineering roadmap.",
        category: ec.category,
        difficulty: ec.difficulty,
        thumbnailUrl: ec.thumbnailUrl,
        instructorName: ec.instructorName,
        isEnrolled: true,
        progressPercent: Math.min(100, Math.max(0, Number(ec.progressPercent || 0))),
        enrollmentStatus: ec.status,
      });
    }
  }

  return items;
}

export function mergeAcademicBridge(
  bridgeFromApi: AcademicBridgeItem[],
  completedSubjects: string[]
): AcademicBridgeItem[] {
  const seen = new Set(bridgeFromApi.map((item) => item.subject.toLowerCase()));
  const combined: AcademicBridgeItem[] = [...bridgeFromApi];

  for (const subj of completedSubjects) {
    const normalized = subj.trim();
    if (!normalized || seen.has(normalized.toLowerCase())) continue;
    seen.add(normalized.toLowerCase());
    combined.push({
      subject: normalized,
      completed: true,
      industryBridge:
        CS_SUBJECT_INDUSTRY_MAP[normalized.toLowerCase()] ||
        "Core CS principles applied directly to production software architecture and debugging",
    });
  }

  return combined;
}

export function getAdaptiveCourseGridClass(count: number): string {
  if (count === 1) return "grid-cols-1 max-w-xl";
  if (count === 2 || count === 4) return "grid-cols-1 md:grid-cols-2";
  return "grid-cols-1 md:grid-cols-2 2xl:grid-cols-3";
}

export function computeLevelProgress(xp: number, xpPerLevel = 500) {
  const safeXp = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  const xpInCurrentLevel = safeXp > 0 ? safeXp % xpPerLevel : 0;
  const xpToNextLevel = safeXp > 0 ? xpPerLevel - xpInCurrentLevel : xpPerLevel;
  const progressPercent = safeXp > 0 ? Math.round((xpInCurrentLevel / xpPerLevel) * 100) : 0;
  return { safeXp, xpInCurrentLevel, xpToNextLevel, progressPercent };
}
