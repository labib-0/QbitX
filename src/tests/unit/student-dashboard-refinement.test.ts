import { describe, expect, it } from "vitest";
import {
  computeLevelProgress,
  getAdaptiveCourseGridClass,
  mergeAcademicBridge,
  mergeCatalogWithEnrollments,
  resolveSpotlightCourse,
} from "@/components/student-dashboard/dashboard-view-helpers";

describe("Student Dashboard Executive UI Refinement helpers", () => {
  it("resolves one deterministic spotlight course and exposes remaining in-progress alternatives", () => {
    const activeCourses = [
      {
        courseId: "crs-ml-nlp",
        courseTitle: "Machine Learning & Bengali NLP Foundations",
        courseSlug: "ml-bengali-nlp",
        category: "AI & ML",
        difficulty: "intermediate",
        progressPercent: 40,
        status: "active",
      },
      {
        courseId: "crs-ai-web-eng",
        courseTitle: "Full-Stack AI Web Engineering with Next.js & Gemini",
        courseSlug: "fullstack-ai-web",
        category: "Web & AI Engineering",
        difficulty: "intermediate",
        progressPercent: 63,
        status: "active",
      },
    ];

    const resolved = resolveSpotlightCourse({
      activeCourses,
      recentCourse: activeCourses[0],
      nextBestStep: {
        stepKey: "resume_lesson",
        title: "Close Your Top Gap",
        description: "Resume Next.js & Gemini",
        ctaLabel: "Resume in Workspace",
        actionType: "route",
        target: "/student/workspace?courseId=crs-ai-web-eng",
      },
    });

    expect(resolved.course?.courseId).toBe("crs-ai-web-eng");
    expect(resolved.reason).toBe("top-gap");
    expect(resolved.alternatives).toHaveLength(1);
    expect(resolved.alternatives[0].courseId).toBe("crs-ml-nlp");

    const switched = resolveSpotlightCourse({
      activeCourses,
      recentCourse: activeCourses[0],
      nextBestStep: null,
      overrideCourseId: "crs-ml-nlp",
    });
    expect(switched.course?.courseId).toBe("crs-ml-nlp");
    expect(switched.alternatives.map((a) => a.courseId)).toEqual(["crs-ai-web-eng"]);
  });

  it("handles cold-start with zero active enrollments truthfully", () => {
    const resolved = resolveSpotlightCourse({
      activeCourses: [],
      recentCourse: null,
      nextBestStep: {
        stepKey: "diagnostic",
        title: "Complete Your Career Diagnostic",
        description: "Baseline setup",
        ctaLabel: "Launch Diagnostic",
        actionType: "route",
        target: "/onboarding",
      },
    });

    expect(resolved.course).toBeNull();
    expect(resolved.reason).toBe("starter");
    expect(resolved.alternatives).toEqual([]);

    const xpStats = computeLevelProgress(0);
    expect(xpStats).toEqual({
      safeXp: 0,
      xpInCurrentLevel: 0,
      xpToNextLevel: 500,
      progressPercent: 0,
    });
  });

  it("merges enrollment progress onto catalog courses without losing enrolled items", () => {
    const merged = mergeCatalogWithEnrollments(
      [
        {
          id: "crs-ml-nlp",
          slug: "ml-nlp",
          title: "Machine Learning & Bengali NLP Foundations",
          description: "NLP course",
          category: "AI & ML",
          difficulty: "intermediate",
        },
        {
          id: "crs-dsa",
          slug: "dsa",
          title: "DSA Mastery",
          description: "Algorithms",
          category: "Computer Science",
          difficulty: "beginner",
        },
      ],
      [
        {
          courseId: "crs-ml-nlp",
          courseTitle: "Machine Learning & Bengali NLP Foundations",
          courseSlug: "ml-nlp",
          category: "AI & ML",
          difficulty: "intermediate",
          progressPercent: 40,
          status: "active",
        },
        {
          courseId: "crs-cloud",
          courseTitle: "Cloud Backend",
          courseSlug: "cloud",
          category: "Cloud & Systems",
          difficulty: "advanced",
          progressPercent: 100,
          status: "completed",
        },
      ]
    );

    expect(merged.find((c) => c.id === "crs-ml-nlp")?.progressPercent).toBe(40);
    expect(merged.find((c) => c.id === "crs-ml-nlp")?.isEnrolled).toBe(true);
    expect(merged.find((c) => c.id === "crs-dsa")?.progressPercent).toBe(0);
    expect(merged.find((c) => c.id === "crs-dsa")?.isEnrolled).toBe(false);
    expect(merged.find((c) => c.id === "crs-cloud")?.enrollmentStatus).toBe("completed");
  });

  it("merges blueprint prerequisites with all completed CS subjects (fixes 3-vs-4 mismatch)", () => {
    const combined = mergeAcademicBridge(
      [
        { subject: "Object-Oriented Programming", completed: true, industryBridge: "OOP bridge" },
        { subject: "Database Management Systems (DBMS)", completed: true, industryBridge: "DBMS bridge" },
        { subject: "Software Engineering", completed: false, industryBridge: "SE bridge" },
      ],
      [
        "Object-Oriented Programming",
        "Database Management Systems (DBMS)",
        "Software Engineering",
        "Data Structures & Algorithms",
      ]
    );

    expect(combined).toHaveLength(4);
    expect(combined.map((c) => c.subject)).toContain("Data Structures & Algorithms");
    expect(
      combined.find((c) => c.subject === "Data Structures & Algorithms")?.industryBridge
    ).toContain("Big-O");
  });

  it("selects zero-orphan adaptive grid column classes", () => {
    expect(getAdaptiveCourseGridClass(1)).toBe("grid-cols-1 max-w-xl");
    expect(getAdaptiveCourseGridClass(2)).toBe("grid-cols-1 md:grid-cols-2");
    expect(getAdaptiveCourseGridClass(4)).toBe("grid-cols-1 md:grid-cols-2");
    expect(getAdaptiveCourseGridClass(3)).toBe("grid-cols-1 md:grid-cols-2 2xl:grid-cols-3");
    expect(getAdaptiveCourseGridClass(6)).toBe("grid-cols-1 md:grid-cols-2 2xl:grid-cols-3");
  });

  it("computes real XP progress within a 500-XP level band", () => {
    expect(computeLevelProgress(4450)).toEqual({
      safeXp: 4450,
      xpInCurrentLevel: 450,
      xpToNextLevel: 50,
      progressPercent: 90,
    });
  });
});
