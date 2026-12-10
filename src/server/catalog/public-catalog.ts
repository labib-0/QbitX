import { db, schema } from "@/server/db";
import { and, asc, desc, eq, or } from "drizzle-orm";

export interface PublicCourseSummary {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  difficulty: string;
  requiredTier: string;
  trackId: string | null;
  trackTitle: string | null;
  trackSlug: string | null;
  thumbnailUrl: string | null;
  instructorName: string | null;
  durationHours: number | null;
  moduleCount: number;
  lessonCount: number;
  enrollmentCount: number;
  isFeatured: boolean;
}

export interface PublicCourseSyllabus {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  difficulty: string;
  requiredTier: string;
  thumbnailUrl: string | null;
  instructorId: string | null;
  instructorName: string | null;
  instructorBio: string | null;
  instructorHeadline: string | null;
  instructorCompany: string | null;
  instructorImage: string | null;
  instructorExpertise: string[];
  trackTitle: string | null;
  trackSlug: string | null;
  durationHours: number | null;
  prerequisites: string[];
  learningOutcomes: string[];
  totalLessons: number;
  enrollmentCount: number;
  modules: {
    id: string;
    title: string;
    description: string | null;
    orderIndex: number;
    lessons: {
      id: string;
      title: string;
      description: string | null;
      lessonType: string;
      durationMinutes: number | null;
      orderIndex: number;
    }[];
  }[];
}

export interface PublicMentorItem {
  id: string;
  userId: string;
  name: string;
  image: string | null;
  headline: string | null;
  bio: string | null;
  companyOrUniversity: string | null;
  expertise: string[];
  technologies: string[];
  yearsOfExperience: number;
  availabilityStatus: string | null;
  rating: string | null;
  reviewCount: number;
  courses: {
    id: string;
    slug: string;
    title: string;
    difficulty: string;
    requiredTier: string;
  }[];
}

export async function getPublicCatalog(filters?: {
  q?: string;
  track?: string;
  difficulty?: string;
}) {
  const queryText = (filters?.q || "").trim().toLowerCase();
  const trackFilter = (filters?.track || "").trim().toLowerCase();
  const difficultyFilter = (filters?.difficulty || "").trim().toLowerCase();

  const [publishedTracks, publishedCourses, allModules, allLessons, allEnrollments] =
    await Promise.all([
      db
        .select({
          id: schema.tracks.id,
          slug: schema.tracks.slug,
          title: schema.tracks.title,
          description: schema.tracks.description,
          orderIndex: schema.tracks.orderIndex,
        })
        .from(schema.tracks)
        .where(eq(schema.tracks.isPublished, true))
        .orderBy(asc(schema.tracks.orderIndex)),
      db
        .select({
          id: schema.courses.id,
          slug: schema.courses.slug,
          title: schema.courses.title,
          description: schema.courses.description,
          category: schema.courses.category,
          difficulty: schema.courses.difficulty,
          requiredTier: schema.courses.requiredTier,
          trackId: schema.courses.trackId,
          thumbnailUrl: schema.courses.thumbnailUrl,
          instructorName: schema.courses.instructorName,
          durationHours: schema.courses.durationHours,
          createdAt: schema.courses.createdAt,
        })
        .from(schema.courses)
        .where(eq(schema.courses.isPublished, true))
        .orderBy(desc(schema.courses.createdAt)),
      db
        .select({ id: schema.modules.id, courseId: schema.modules.courseId })
        .from(schema.modules)
        .where(eq(schema.modules.isPublished, true)),
      db
        .select({ id: schema.lessons.id, courseId: schema.lessons.courseId })
        .from(schema.lessons)
        .where(eq(schema.lessons.isPublished, true)),
      db.select({ courseId: schema.enrollments.courseId }).from(schema.enrollments),
    ]);

  const trackById = new Map<string, (typeof publishedTracks)[number]>();
  for (const t of publishedTracks) {
    trackById.set(t.id, t);
  }

  const moduleCounts = new Map<string, number>();
  for (const m of allModules) {
    moduleCounts.set(m.courseId, (moduleCounts.get(m.courseId) || 0) + 1);
  }

  const lessonCounts = new Map<string, number>();
  for (const l of allLessons) {
    lessonCounts.set(l.courseId, (lessonCounts.get(l.courseId) || 0) + 1);
  }

  const enrollmentCounts = new Map<string, number>();
  for (const e of allEnrollments) {
    enrollmentCounts.set(e.courseId, (enrollmentCounts.get(e.courseId) || 0) + 1);
  }

  let courses: PublicCourseSummary[] = publishedCourses.map((c) => {
    const track = c.trackId ? trackById.get(c.trackId) : undefined;
    const enrollmentCount = enrollmentCounts.get(c.id) || 0;
    const isFeatured =
      c.id === "crs-ai-web-eng" || c.requiredTier === "pro" || enrollmentCount >= 2;
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      difficulty: c.difficulty,
      requiredTier: c.requiredTier,
      trackId: c.trackId,
      trackTitle: track?.title || null,
      trackSlug: track?.slug || null,
      thumbnailUrl: c.thumbnailUrl,
      instructorName: c.instructorName,
      durationHours: c.durationHours,
      moduleCount: moduleCounts.get(c.id) || 0,
      lessonCount: lessonCounts.get(c.id) || 0,
      enrollmentCount,
      isFeatured,
    };
  });

  if (queryText) {
    courses = courses.filter(
      (c) =>
        c.title.toLowerCase().includes(queryText) ||
        (c.description || "").toLowerCase().includes(queryText) ||
        c.category.toLowerCase().includes(queryText) ||
        (c.instructorName || "").toLowerCase().includes(queryText) ||
        (c.trackTitle || "").toLowerCase().includes(queryText)
    );
  }

  if (trackFilter && trackFilter !== "all") {
    courses = courses.filter(
      (c) =>
        (c.trackId || "").toLowerCase() === trackFilter ||
        (c.trackSlug || "").toLowerCase() === trackFilter
    );
  }

  if (difficultyFilter && difficultyFilter !== "all") {
    courses = courses.filter((c) => c.difficulty.toLowerCase() === difficultyFilter);
  }

  return {
    tracks: publishedTracks,
    courses,
  };
}

export async function getPublicCourseSyllabus(
  idOrSlug: string
): Promise<PublicCourseSyllabus | null> {
  const rows = await db
    .select({
      id: schema.courses.id,
      slug: schema.courses.slug,
      title: schema.courses.title,
      description: schema.courses.description,
      category: schema.courses.category,
      difficulty: schema.courses.difficulty,
      requiredTier: schema.courses.requiredTier,
      trackId: schema.courses.trackId,
      thumbnailUrl: schema.courses.thumbnailUrl,
      instructorId: schema.courses.instructorId,
      instructorName: schema.courses.instructorName,
      durationHours: schema.courses.durationHours,
      prerequisites: schema.courses.prerequisites,
      learningOutcomes: schema.courses.learningOutcomes,
      isPublished: schema.courses.isPublished,
    })
    .from(schema.courses)
    .where(
      and(
        eq(schema.courses.isPublished, true),
        or(eq(schema.courses.id, idOrSlug), eq(schema.courses.slug, idOrSlug))
      )
    )
    .limit(1);

  const course = rows[0];
  if (!course) {
    return null;
  }

  const [courseModules, publicLessons, enrollments, trackRows] = await Promise.all([
    db
      .select({
        id: schema.modules.id,
        title: schema.modules.title,
        description: schema.modules.description,
        orderIndex: schema.modules.orderIndex,
      })
      .from(schema.modules)
      .where(
        and(eq(schema.modules.courseId, course.id), eq(schema.modules.isPublished, true))
      )
      .orderBy(asc(schema.modules.orderIndex)),
    // Intentionally select ONLY safe public syllabus columns (never contentMarkdown, starterCode, solutionCode, or quiz keys)
    db
      .select({
        id: schema.lessons.id,
        moduleId: schema.lessons.moduleId,
        title: schema.lessons.title,
        description: schema.lessons.description,
        lessonType: schema.lessons.lessonType,
        durationMinutes: schema.lessons.durationMinutes,
        orderIndex: schema.lessons.orderIndex,
      })
      .from(schema.lessons)
      .where(
        and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.isPublished, true))
      )
      .orderBy(asc(schema.lessons.orderIndex)),
    db
      .select({ id: schema.enrollments.id })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.courseId, course.id)),
    course.trackId
      ? db
          .select({ title: schema.tracks.title, slug: schema.tracks.slug })
          .from(schema.tracks)
          .where(eq(schema.tracks.id, course.trackId))
          .limit(1)
      : Promise.resolve([]),
  ]);

  let instructorBio: string | null = null;
  let instructorHeadline: string | null = null;
  let instructorCompany: string | null = null;
  let instructorImage: string | null = null;
  let instructorExpertise: string[] = [];

  if (course.instructorId) {
    const [mentorRows, userRows] = await Promise.all([
      db
        .select({
          bio: schema.mentorProfiles.bio,
          headline: schema.mentorProfiles.headline,
          company: schema.mentorProfiles.company,
          companyOrUniversity: schema.mentorProfiles.companyOrUniversity,
          expertise: schema.mentorProfiles.expertise,
          fullName: schema.mentorProfiles.fullName,
        })
        .from(schema.mentorProfiles)
        .where(eq(schema.mentorProfiles.userId, course.instructorId))
        .limit(1),
      db
        .select({ image: schema.users.image, name: schema.users.name })
        .from(schema.users)
        .where(eq(schema.users.id, course.instructorId))
        .limit(1),
    ]);
    const mp = mentorRows[0];
    const usr = userRows[0];
    if (mp) {
      instructorBio = mp.bio || null;
      instructorHeadline = mp.headline || null;
      instructorCompany = mp.companyOrUniversity || mp.company || null;
      instructorExpertise = Array.isArray(mp.expertise) ? mp.expertise : [];
    }
    if (usr) {
      instructorImage = usr.image || null;
    }
  }

  const lessonsByModule = new Map<string, (typeof publicLessons)[number][]>();
  for (const lesson of publicLessons) {
    const list = lessonsByModule.get(lesson.moduleId) || [];
    list.push(lesson);
    lessonsByModule.set(lesson.moduleId, list);
  }

  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: course.description,
    category: course.category,
    difficulty: course.difficulty,
    requiredTier: course.requiredTier,
    thumbnailUrl: course.thumbnailUrl,
    instructorId: course.instructorId,
    instructorName: course.instructorName,
    instructorBio,
    instructorHeadline,
    instructorCompany,
    instructorImage,
    instructorExpertise,
    trackTitle: trackRows[0]?.title || null,
    trackSlug: trackRows[0]?.slug || null,
    durationHours: course.durationHours,
    prerequisites: Array.isArray(course.prerequisites) ? course.prerequisites : [],
    learningOutcomes: Array.isArray(course.learningOutcomes) ? course.learningOutcomes : [],
    totalLessons: publicLessons.length,
    enrollmentCount: enrollments.length,
    modules: courseModules.map((mod) => ({
      ...mod,
      lessons: lessonsByModule.get(mod.id) || [],
    })),
  };
}

export async function getPublicMentorDirectory(filters?: {
  q?: string;
  expertise?: string;
}): Promise<{ mentors: PublicMentorItem[]; allExpertise: string[] }> {
  const queryText = (filters?.q || "").trim().toLowerCase();
  const expertiseFilter = (filters?.expertise || "").trim().toLowerCase();

  const [mentorRows, publishedCourses] = await Promise.all([
    db
      .select({
        id: schema.mentorProfiles.id,
        userId: schema.mentorProfiles.userId,
        name: schema.users.name,
        fullName: schema.mentorProfiles.fullName,
        image: schema.users.image,
        headline: schema.mentorProfiles.headline,
        bio: schema.mentorProfiles.bio,
        company: schema.mentorProfiles.company,
        companyOrUniversity: schema.mentorProfiles.companyOrUniversity,
        expertise: schema.mentorProfiles.expertise,
        technologies: schema.mentorProfiles.technologies,
        yearsOfExperience: schema.mentorProfiles.yearsOfExperience,
        availabilityStatus: schema.mentorProfiles.availabilityStatus,
        rating: schema.mentorProfiles.rating,
        reviewCount: schema.mentorProfiles.reviewCount,
      })
      .from(schema.mentorProfiles)
      .innerJoin(schema.users, eq(schema.mentorProfiles.userId, schema.users.id))
      .where(
        and(eq(schema.mentorProfiles.isApproved, true), eq(schema.users.status, "active"))
      )
      .orderBy(desc(schema.mentorProfiles.yearsOfExperience)),
    db
      .select({
        id: schema.courses.id,
        slug: schema.courses.slug,
        title: schema.courses.title,
        difficulty: schema.courses.difficulty,
        requiredTier: schema.courses.requiredTier,
        instructorId: schema.courses.instructorId,
      })
      .from(schema.courses)
      .where(eq(schema.courses.isPublished, true)),
  ]);

  const coursesByInstructor = new Map<
    string,
    { id: string; slug: string; title: string; difficulty: string; requiredTier: string }[]
  >();
  for (const c of publishedCourses) {
    if (!c.instructorId) continue;
    const list = coursesByInstructor.get(c.instructorId) || [];
    list.push({
      id: c.id,
      slug: c.slug,
      title: c.title,
      difficulty: c.difficulty,
      requiredTier: c.requiredTier,
    });
    coursesByInstructor.set(c.instructorId, list);
  }

  const expertiseSet = new Set<string>();
  const allMentors: PublicMentorItem[] = mentorRows.map((m) => {
    const expertiseList = Array.isArray(m.expertise) ? m.expertise : [];
    for (const tag of expertiseList) {
      expertiseSet.add(tag);
    }
    return {
      id: m.id,
      userId: m.userId,
      name: m.fullName || m.name,
      image: m.image,
      headline: m.headline,
      bio: m.bio,
      companyOrUniversity: m.companyOrUniversity || m.company,
      expertise: expertiseList,
      technologies: Array.isArray(m.technologies) ? m.technologies : [],
      yearsOfExperience: m.yearsOfExperience || 1,
      availabilityStatus: m.availabilityStatus || "available",
      rating: m.rating || "5.0",
      reviewCount: m.reviewCount || 0,
      courses: coursesByInstructor.get(m.userId) || [],
    };
  });

  let filtered = allMentors;
  if (queryText) {
    filtered = filtered.filter(
      (m) =>
        m.name.toLowerCase().includes(queryText) ||
        (m.bio || "").toLowerCase().includes(queryText) ||
        (m.companyOrUniversity || "").toLowerCase().includes(queryText) ||
        (m.headline || "").toLowerCase().includes(queryText) ||
        m.expertise.some((e) => e.toLowerCase().includes(queryText)) ||
        m.technologies.some((t) => t.toLowerCase().includes(queryText))
    );
  }

  if (expertiseFilter && expertiseFilter !== "all") {
    filtered = filtered.filter((m) =>
      m.expertise.some((e) => e.toLowerCase() === expertiseFilter)
    );
  }

  return {
    mentors: filtered,
    allExpertise: Array.from(expertiseSet).sort(),
  };
}

export async function getSitemapPublicEntities(): Promise<{
  courses: { id: string; updatedAt: Date }[];
  portfolioHandles: string[];
}> {
  try {
    const [courses, students] = await Promise.all([
      db
        .select({ id: schema.courses.id, updatedAt: schema.courses.updatedAt })
        .from(schema.courses)
        .where(eq(schema.courses.isPublished, true)),
      db
        .select({ email: schema.users.email })
        .from(schema.users)
        .where(and(eq(schema.users.role, "student"), eq(schema.users.status, "active")))
        .limit(50),
    ]);

    const portfolioHandles = students
      .map((u) => u.email.split("@")[0]?.trim())
      .filter((h): h is string => Boolean(h && h.length > 0 && !h.startsWith("deleted-")));

    return { courses, portfolioHandles };
  } catch {
    return { courses: [], portfolioHandles: [] };
  }
}
