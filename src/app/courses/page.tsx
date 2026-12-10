import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Filter,
  GraduationCap,
  Layers,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Badge } from "@/components/ui/badge";
import { getPublicCatalog } from "@/server/catalog/public-catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Course Catalog | QbitX",
  description:
    "Explore project-based full-stack web engineering, data structures, AI/ML, and cloud architecture courses mentored by university faculty and senior engineers.",
  openGraph: {
    title: "QbitX Public Course Catalog",
    description:
      "Browse structured software engineering tracks, inspect detailed module syllabi, and start learning with AI + human mentorship.",
  },
};

interface CoursesPageProps {
  searchParams: Promise<{ q?: string; track?: string; difficulty?: string }>;
}

const DIFFICULTY_OPTIONS = [
  { value: "all", label: "All Levels" },
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

export default async function PublicCoursesPage({ searchParams }: CoursesPageProps) {
  const params = await searchParams;
  const q = params.q || "";
  const track = params.track || "all";
  const difficulty = params.difficulty || "all";

  const { tracks, courses } = await getPublicCatalog({ q, track, difficulty });

  const hasFilters = Boolean(q.trim() || (track && track !== "all") || (difficulty && difficulty !== "all"));

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1 container mx-auto px-4 md:px-6 pt-28 pb-20 max-w-7xl space-y-10">
        {/* Hero */}
        <section className="rounded-3xl border bg-gradient-to-br from-sky-500/10 via-card to-indigo-500/10 p-6 sm:p-10 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/20 bg-sky-500/10 px-3.5 py-1 text-xs font-bold text-sky-600 dark:text-sky-400">
            <GraduationCap className="h-3.5 w-3.5" />
            Public Engineering Curriculum
          </div>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-heading tracking-tight">
                Master Modern Software Engineering
              </h1>
              <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                Browse live-published courses across structured tracks. Preview complete module
                syllabi, difficulty tiers, and mentor instructors before you enroll.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/mentors"
                className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-semibold hover:border-sky-500/50 transition-colors"
              >
                <Users className="h-4 w-4 text-sky-500" />
                Meet Mentors
              </Link>
              <Link
                href="/register/student"
                className="inline-flex items-center gap-2 rounded-full bg-sky-600 hover:bg-sky-700 text-white px-5 py-2 text-sm font-semibold shadow-sm transition-colors"
              >
                Start Free
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Search & Filter Form */}
        <section aria-label="Filter courses">
          <form
            method="GET"
            action="/courses"
            className="rounded-2xl border bg-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end shadow-sm"
          >
            <div className="md:col-span-5 space-y-1.5">
              <label htmlFor="course-search" className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Search Courses
              </label>
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="course-search"
                  name="q"
                  type="search"
                  defaultValue={q}
                  placeholder="Next.js, Algorithms, Cloud, Mentor name..."
                  className="w-full rounded-xl border bg-background pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label htmlFor="track-filter" className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Learning Track
              </label>
              <select
                id="track-filter"
                name="track"
                defaultValue={track}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="all">All Learning Tracks</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label htmlFor="difficulty-filter" className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Difficulty
              </label>
              <select
                id="difficulty-filter"
                name="difficulty"
                defaultValue={difficulty}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex gap-2">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-sm font-semibold transition-colors"
              >
                <Filter className="h-3.5 w-3.5" />
                Apply
              </button>
              {hasFilters && (
                <Link
                  href="/courses"
                  className="inline-flex items-center justify-center rounded-xl border px-3 py-2 text-sm font-medium hover:bg-muted transition-colors"
                >
                  Reset
                </Link>
              )}
            </div>
          </form>
        </section>

        {/* Results Meta */}
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <p>
            Showing <span className="font-bold text-foreground">{courses.length}</span>{" "}
            published {courses.length === 1 ? "course" : "courses"}
          </p>
        </div>

        {/* Courses Grid */}
        {courses.length === 0 ? (
          <div className="rounded-3xl border border-dashed bg-card/50 p-12 text-center space-y-3">
            <BookOpen className="h-10 w-10 text-muted-foreground mx-auto" />
            <h2 className="text-xl font-bold font-heading">No matching courses found</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Try adjusting your search keywords, track filter, or difficulty level.
            </p>
            <Link
              href="/courses"
              className="inline-flex items-center gap-2 rounded-full bg-sky-600 text-white px-5 py-2 text-sm font-semibold"
            >
              Show All Courses
            </Link>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <article
                key={course.id}
                className="group flex flex-col rounded-2xl border bg-card overflow-hidden shadow-sm hover:border-sky-500/50 hover:shadow-md transition-all"
              >
                <div className="relative h-44 w-full bg-slate-900/10 overflow-hidden">
                  {course.thumbnailUrl ? (
                    <Image
                      src={course.thumbnailUrl}
                      alt={course.title}
                      fill
                      unoptimized
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-sky-500/20 to-indigo-500/20">
                      <BookOpen className="h-10 w-10 text-sky-500" />
                    </div>
                  )}

                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    {course.isFeatured && (
                      <Badge className="bg-amber-500 text-slate-950 font-bold border-none shadow-sm">
                        <Sparkles className="h-3 w-3 mr-1" />
                        Featured
                      </Badge>
                    )}
                    <Badge
                      variant="secondary"
                      className="bg-background/90 backdrop-blur text-foreground capitalize font-semibold"
                    >
                      {course.difficulty}
                    </Badge>
                  </div>

                  <div className="absolute top-3 right-3">
                    <Badge
                      className={
                        course.requiredTier === "free"
                          ? "bg-emerald-600 text-white border-none font-bold"
                          : "bg-indigo-600 text-white border-none font-bold uppercase"
                      }
                    >
                      {course.requiredTier === "free" ? "Free Tier" : `${course.requiredTier} Tier`}
                    </Badge>
                  </div>
                </div>

                <div className="flex-1 flex flex-col p-5 space-y-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-sky-600 dark:text-sky-400">
                        {course.trackTitle || course.category}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {course.durationHours ?? 12}h
                      </span>
                    </div>

                    <h2 className="text-lg font-bold font-heading leading-snug line-clamp-2 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      <Link href={`/courses/${course.id}`}>{course.title}</Link>
                    </h2>

                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {course.description || "Structured hands-on engineering course with mentored labs."}
                    </p>
                  </div>

                  <div className="pt-3 border-t space-y-3">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium truncate">
                        Mentor: <strong className="text-foreground">{course.instructorName || "Senior Faculty"}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Layers className="h-3.5 w-3.5" />
                        {course.moduleCount} modules · {course.lessonCount} lessons
                      </span>
                    </div>

                    <Link
                      href={`/courses/${course.id}`}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-secondary hover:bg-sky-600 hover:text-white text-secondary-foreground px-4 py-2.5 text-sm font-semibold transition-colors"
                    >
                      Preview Syllabus &amp; Enroll
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
