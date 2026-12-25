"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  mergeAcademicBridge,
  mergeCatalogWithEnrollments,
  resolveSpotlightCourse,
} from "./dashboard-view-helpers";

export interface DashboardEnrolledCourse {
  enrollmentId?: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  category: string;
  difficulty: string;
  thumbnailUrl?: string | null;
  instructorName?: string | null;
  progressPercent: number;
  status: string;
  enrolledAt?: string;
}

export interface DashboardAnnouncement {
  id: string;
  title: string;
  message: string;
  authorName: string;
  priority: string;
  isPinned: boolean;
  createdAt: string;
}

export interface DashboardNotification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface DashboardProfile {
  university?: string | null;
  department?: string | null;
  academicYear?: string | null;
  gpa?: string | null;
  weeklyHours?: string | null;
  academicSubjects?: string[] | null;
  onboardingCompleted?: boolean | null;
  targetRoleSlug?: string | null;
  level?: number | null;
  xp?: number | null;
}

export interface DashboardStats {
  enrolledCoursesCount: number;
  completedCoursesCount: number;
  completedLessonsCount: number;
  averageProgressPercent: number;
  activeProjectsCount: number;
  certificatesCount?: number;
  level: number;
  xp: number;
}

export interface StudentDashboardPayload {
  profile: DashboardProfile | null;
  stats: DashboardStats;
  activeCourses: DashboardEnrolledCourse[];
  recentCourse: DashboardEnrolledCourse | null;
  unreadNotifications: DashboardNotification[];
  announcements: DashboardAnnouncement[];
}

export interface SkillGapItem {
  skillName: string;
  category: string;
  currentScore: number;
  targetScore: number;
  gap: number;
  verificationStatus: string;
  courseId?: string | null;
  courseTitle?: string | null;
  projectId?: string | null;
  projectTitle?: string | null;
  actionHref: string;
}

export interface AcademicBridgeItem {
  subject: string;
  completed: boolean;
  industryBridge: string;
}

export interface StudentJourneySnapshot {
  targetRole: {
    slug: string;
    title: string;
    description: string;
    trackSlug: string;
  };
  readinessScore: number;
  diagnosticSummary: {
    completed: boolean;
    score: number | null;
    academicSubjectsCount: number;
    weeklyHours: string;
  };
  skillGaps: SkillGapItem[];
  academicBridge: AcademicBridgeItem[];
  nextBestStep: {
    stepKey: string;
    title: string;
    description: string;
    ctaLabel: string;
    actionType: "route" | "tab";
    target: string;
  };
  verifiedSkillsSummary: {
    total: number;
    mentorEndorsed: number;
    projectVerified: number;
    quizVerified: number;
    selfAssessed: number;
  };
  verifiedPortfolioCount: number;
  activeTeamsCount: number;
}

export interface CatalogCourseItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  thumbnailUrl?: string | null;
  instructorName?: string | null;
  durationHours?: number | null;
  isEnrolled: boolean;
  progressPercent: number;
  enrollmentStatus?: string | null;
}

export interface VerifiedSkillItem {
  id: string;
  skillName: string;
  category?: string | null;
  score: number;
  targetScore?: number;
  endorsedBy?: string | null;
  verificationStatus?: string | null;
  evidenceSummary?: string | null;
}

export interface RecommendedMentorItem {
  mentorProfileId: string;
  userId: string;
  name: string;
  headline: string;
  avatarUrl?: string | null;
  companyOrUniversity?: string | null;
  expertise: string[];
  yearsOfExperience: number;
  rating?: string | null;
  matchScore: number;
  matchReasons: string[];
  openOfficeHoursCount: number;
}

export interface SpotlightCourseResolution {
  course: DashboardEnrolledCourse | null;
  reason: "top-gap" | "last-active" | "starter";
  alternatives: DashboardEnrolledCourse[];
}

interface SliceState<T> {
  data: T;
  loading: boolean;
  error: string | null;
}

export interface StudentDashboardContextValue {
  dashboard: SliceState<StudentDashboardPayload | null>;
  journey: SliceState<StudentJourneySnapshot | null>;
  courses: SliceState<CatalogCourseItem[]>;
  skills: SliceState<VerifiedSkillItem[]>;
  mentors: SliceState<RecommendedMentorItem[]>;
  spotlight: SpotlightCourseResolution;
  isColdStart: boolean;
  displayedAcademicBridge: AcademicBridgeItem[];
  refreshDashboard: () => Promise<void>;
  refreshJourney: () => Promise<void>;
  refreshCourses: () => Promise<void>;
  refreshSkills: () => Promise<void>;
  refreshMentors: () => Promise<void>;
  refreshAll: () => Promise<void>;
  markCourseEnrolled: (courseId: string) => void;
  setSpotlightOverride: (courseId: string | null) => void;
  prependAnnouncement: (ann: DashboardAnnouncement) => void;
}

const DEFAULT_STATS: DashboardStats = {
  enrolledCoursesCount: 0,
  completedCoursesCount: 0,
  completedLessonsCount: 0,
  averageProgressPercent: 0,
  activeProjectsCount: 0,
  level: 1,
  xp: 0,
};

const StudentDashboardContext = createContext<StudentDashboardContextValue | null>(null);

export function StudentDashboardProvider({ children }: { children: React.ReactNode }) {
  const [dashboard, setDashboard] = useState<SliceState<StudentDashboardPayload | null>>({
    data: null,
    loading: true,
    error: null,
  });
  const [journey, setJourney] = useState<SliceState<StudentJourneySnapshot | null>>({
    data: null,
    loading: true,
    error: null,
  });
  const [rawCourses, setRawCourses] = useState<
    SliceState<Array<Omit<CatalogCourseItem, "isEnrolled" | "progressPercent" | "enrollmentStatus">>>
  >({
    data: [],
    loading: true,
    error: null,
  });
  const [skills, setSkills] = useState<SliceState<VerifiedSkillItem[]>>({
    data: [],
    loading: true,
    error: null,
  });
  const [mentors, setMentors] = useState<SliceState<RecommendedMentorItem[]>>({
    data: [],
    loading: true,
    error: null,
  });
  const [spotlightOverrideId, setSpotlightOverrideId] = useState<string | null>(null);

  const refreshDashboard = useCallback(async () => {
    setDashboard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch("/api/student/dashboard", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load dashboard summary");
      }
      setDashboard({
        data: {
          profile: json.data.profile || null,
          stats: json.data.stats || DEFAULT_STATS,
          activeCourses: Array.isArray(json.data.activeCourses) ? json.data.activeCourses : [],
          recentCourse: json.data.recentCourse || null,
          unreadNotifications: Array.isArray(json.data.unreadNotifications)
            ? json.data.unreadNotifications
            : [],
          announcements: Array.isArray(json.data.announcements) ? json.data.announcements : [],
        },
        loading: false,
        error: null,
      });
    } catch (err: unknown) {
      setDashboard((prev) => ({
        data: prev.data,
        loading: false,
        error: err instanceof Error ? err.message : "Unable to load dashboard summary",
      }));
    }
  }, []);

  const refreshJourney = useCallback(async () => {
    setJourney((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch("/api/student/journey", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load career journey");
      }
      setJourney({ data: json.data, loading: false, error: null });
    } catch (err: unknown) {
      setJourney((prev) => ({
        data: prev.data,
        loading: false,
        error: err instanceof Error ? err.message : "Unable to load career journey",
      }));
    }
  }, []);

  const refreshCourses = useCallback(async () => {
    setRawCourses((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch("/api/content/courses", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success || !Array.isArray(json.data)) {
        throw new Error(json.error || "Failed to load courses");
      }
      setRawCourses({ data: json.data, loading: false, error: null });
    } catch (err: unknown) {
      setRawCourses((prev) => ({
        data: prev.data,
        loading: false,
        error: err instanceof Error ? err.message : "Unable to load course catalog",
      }));
    }
  }, []);

  const refreshSkills = useCallback(async () => {
    setSkills((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch("/api/career", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load verified skills");
      }
      setSkills({
        data: Array.isArray(json.data?.skills) ? json.data.skills : [],
        loading: false,
        error: null,
      });
    } catch (err: unknown) {
      setSkills((prev) => ({
        data: prev.data,
        loading: false,
        error: err instanceof Error ? err.message : "Unable to load verified skills",
      }));
    }
  }, []);

  const refreshMentors = useCallback(async () => {
    setMentors((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch("/api/mentors/recommended", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load recommended mentors");
      }
      setMentors({
        data: Array.isArray(json.data?.recommendations) ? json.data.recommendations : [],
        loading: false,
        error: null,
      });
    } catch (err: unknown) {
      setMentors((prev) => ({
        data: prev.data,
        loading: false,
        error: err instanceof Error ? err.message : "Unable to load recommended mentors",
      }));
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      refreshDashboard(),
      refreshJourney(),
      refreshCourses(),
      refreshSkills(),
      refreshMentors(),
    ]);
  }, [refreshDashboard, refreshJourney, refreshCourses, refreshSkills, refreshMentors]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void refreshAll();
      }
    });
    return () => {
      active = false;
    };
  }, [refreshAll]);

  const mergedCourses = useMemo<SliceState<CatalogCourseItem[]>>(() => {
    const items = mergeCatalogWithEnrollments(
      rawCourses.data,
      dashboard.data?.activeCourses || []
    );

    return {
      data: items,
      loading: rawCourses.loading && dashboard.loading,
      error: rawCourses.error,
    };
  }, [rawCourses, dashboard.data?.activeCourses, dashboard.loading]);

  const spotlight = useMemo<SpotlightCourseResolution>(
    () =>
      resolveSpotlightCourse({
        activeCourses: dashboard.data?.activeCourses || [],
        recentCourse: dashboard.data?.recentCourse || null,
        nextBestStep: journey.data?.nextBestStep,
        overrideCourseId: spotlightOverrideId,
      }),
    [
      dashboard.data?.activeCourses,
      dashboard.data?.recentCourse,
      journey.data?.nextBestStep,
      spotlightOverrideId,
    ]
  );

  const displayedAcademicBridge = useMemo<AcademicBridgeItem[]>(
    () =>
      mergeAcademicBridge(
        journey.data?.academicBridge || [],
        dashboard.data?.profile?.academicSubjects || []
      ),
    [journey.data?.academicBridge, dashboard.data?.profile?.academicSubjects]
  );

  const isColdStart = useMemo(() => {
    const stats = dashboard.data?.stats;
    const completedOnboarding = Boolean(
      journey.data?.diagnosticSummary?.completed || dashboard.data?.profile?.onboardingCompleted
    );
    const hasProgress =
      (stats?.enrolledCoursesCount || 0) > 0 ||
      (stats?.completedLessonsCount || 0) > 0 ||
      (stats?.xp || 0) > 0 ||
      skills.data.length > 0;
    return !dashboard.loading && !journey.loading && !completedOnboarding && !hasProgress;
  }, [dashboard.data, dashboard.loading, journey.data, journey.loading, skills.data.length]);

  const markCourseEnrolled = useCallback(
    (courseId: string) => {
      const found = rawCourses.data.find((c) => c.id === courseId);
      if (!found) return;
      setDashboard((prev) => {
        if (!prev.data) return prev;
        if (prev.data.activeCourses.some((c) => c.courseId === courseId)) return prev;
        const added: DashboardEnrolledCourse = {
          courseId: found.id,
          courseTitle: found.title,
          courseSlug: found.slug,
          category: found.category,
          difficulty: found.difficulty,
          thumbnailUrl: found.thumbnailUrl,
          instructorName: found.instructorName,
          progressPercent: 0,
          status: "active",
          enrolledAt: new Date().toISOString(),
        };
        return {
          ...prev,
          data: {
            ...prev.data,
            activeCourses: [added, ...prev.data.activeCourses],
            recentCourse: prev.data.recentCourse || added,
            stats: {
              ...prev.data.stats,
              enrolledCoursesCount: prev.data.stats.enrolledCoursesCount + 1,
            },
          },
        };
      });
    },
    [rawCourses.data]
  );

  const prependAnnouncement = useCallback((ann: DashboardAnnouncement) => {
    setDashboard((prev) => {
      if (!prev.data) return prev;
      if (prev.data.announcements.some((a) => a.id === ann.id)) return prev;
      return {
        ...prev,
        data: {
          ...prev.data,
          announcements: [ann, ...prev.data.announcements],
        },
      };
    });
  }, []);

  const value = useMemo<StudentDashboardContextValue>(
    () => ({
      dashboard,
      journey,
      courses: mergedCourses,
      skills,
      mentors,
      spotlight,
      isColdStart,
      displayedAcademicBridge,
      refreshDashboard,
      refreshJourney,
      refreshCourses,
      refreshSkills,
      refreshMentors,
      refreshAll,
      markCourseEnrolled,
      setSpotlightOverride: setSpotlightOverrideId,
      prependAnnouncement,
    }),
    [
      dashboard,
      journey,
      mergedCourses,
      skills,
      mentors,
      spotlight,
      isColdStart,
      displayedAcademicBridge,
      refreshDashboard,
      refreshJourney,
      refreshCourses,
      refreshSkills,
      refreshMentors,
      refreshAll,
      markCourseEnrolled,
      prependAnnouncement,
    ]
  );

  return (
    <StudentDashboardContext.Provider value={value}>{children}</StudentDashboardContext.Provider>
  );
}

export function useStudentDashboard() {
  const ctx = useContext(StudentDashboardContext);
  if (!ctx) {
    throw new Error("useStudentDashboard must be used within StudentDashboardProvider");
  }
  return ctx;
}
