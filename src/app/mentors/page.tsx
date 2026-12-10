import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  Filter,
  Search,
  Star,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Badge } from "@/components/ui/badge";
import { MentorRequestButton } from "@/components/public/MentorRequestButton";
import { getPublicMentorDirectory } from "@/server/catalog/public-catalog";
import { getServerSession } from "@/server/auth/session";
import { getRecommendedMentorsForUser } from "@/server/mentorship/matcher";
import { Sparkles, CheckCircle2 as CheckCircleIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mentor Directory | QbitX",
  description:
    "Connect with approved university faculty, principal architects, and industry software mentors guiding QbitX engineering cohorts.",
  openGraph: {
    title: "Engineering Mentor Directory | QbitX",
    description:
      "Connect with approved university faculty, principal architects, and senior software mentors on QbitX.",
    type: "website",
  },
};

interface MentorsPageProps {
  searchParams: Promise<{ q?: string; expertise?: string }>;
}

export default async function PublicMentorsPage({ searchParams }: MentorsPageProps) {
  const params = await searchParams;
  const q = params.q || "";
  const expertise = params.expertise || "all";

  const [{ mentors, allExpertise }, session] = await Promise.all([
    getPublicMentorDirectory({ q, expertise }),
    getServerSession().catch(() => null),
  ]);
  const hasFilters = Boolean(q.trim() || (expertise && expertise !== "all"));

  let matchMap = new Map<string, { matchScore: number; matchReasons: string[] }>();
  let targetRoleTitle: string | null = null;
  if (session?.user?.id) {
    try {
      const rec = await getRecommendedMentorsForUser(session.user.id);
      targetRoleTitle = rec.targetRoleTitle;
      matchMap = new Map(
        rec.recommendations.map((r) => [
          r.userId,
          { matchScore: r.matchScore, matchReasons: r.matchReasons },
        ])
      );
    } catch {
      // Non-fatal fallback to unranked directory
    }
  }

  const orderedMentors =
    matchMap.size > 0
      ? [...mentors].sort(
          (a, b) => (matchMap.get(b.userId)?.matchScore || 0) - (matchMap.get(a.userId)?.matchScore || 0)
        )
      : mentors;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1 container mx-auto px-4 md:px-6 pt-28 pb-20 max-w-7xl space-y-10">
        {/* Hero */}
        <section className="rounded-3xl border bg-gradient-to-br from-indigo-500/10 via-card to-sky-500/10 p-6 sm:p-10 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3.5 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
            <Users className="h-3.5 w-3.5" />
            Verified Faculty &amp; Industry Mentors
          </div>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-heading tracking-tight">
                Learn Directly from Senior Engineers
              </h1>
              <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                Every QbitX track pairs instant AI tutoring with approved human mentors for
                architecture reviews, office hours, and capstone project feedback.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex items-center gap-2 rounded-full border bg-card px-5 py-2.5 text-sm font-semibold hover:border-sky-500/50 transition-colors shrink-0"
            >
              <BookOpen className="h-4 w-4 text-sky-500" />
              Browse Courses
            </Link>
          </div>
        </section>

        {/* Filter Bar */}
        <form
          method="GET"
          action="/mentors"
          className="rounded-2xl border bg-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end shadow-sm"
        >
          <div className="md:col-span-6 space-y-1.5">
            <label
              htmlFor="mentor-search"
              className="block text-xs font-bold text-muted-foreground uppercase tracking-wider"
            >
              Search Mentors
            </label>
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="mentor-search"
                name="q"
                type="search"
                defaultValue={q}
                placeholder="Name, University, System Design, React, Algorithms..."
                className="w-full rounded-xl border bg-background pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor="expertise-filter"
              className="block text-xs font-bold text-muted-foreground uppercase tracking-wider"
            >
              Specialty / Expertise
            </label>
            <select
              id="expertise-filter"
              name="expertise"
              defaultValue={expertise}
              className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              <option value="all">All Areas of Expertise</option>
              {allExpertise.map((exp) => (
                <option key={exp} value={exp}>
                  {exp}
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
              Filter
            </button>
            {hasFilters && (
              <Link
                href="/mentors"
                className="inline-flex items-center justify-center rounded-xl border px-3 py-2 text-sm font-medium hover:bg-muted transition-colors"
              >
                Reset
              </Link>
            )}
          </div>
        </form>

        {/* Mentors Grid */}
        {orderedMentors.length === 0 ? (
          <div className="rounded-3xl border border-dashed bg-card/50 p-12 text-center space-y-3">
            <Users className="h-10 w-10 text-muted-foreground mx-auto" />
            <h2 className="text-xl font-bold font-heading">No mentors match your filter</h2>
            <p className="text-sm text-muted-foreground">
              Clear the search query or choose another area of expertise.
            </p>
            <Link
              href="/mentors"
              className="inline-flex rounded-full bg-sky-600 text-white px-5 py-2 text-sm font-semibold"
            >
              Reset Filters
            </Link>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {orderedMentors.map((mentor) => {
              const matchInfo = matchMap.get(mentor.userId);
              return (
              <article
                key={mentor.id}
                className="flex flex-col rounded-2xl border bg-card p-6 space-y-5 shadow-sm hover:border-sky-500/40 transition-all"
              >
                {matchInfo && (
                  <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/20 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-extrabold text-indigo-600 dark:text-indigo-400">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{matchInfo.matchScore}% Match for {targetRoleTitle}</span>
                    </span>
                    {matchInfo.matchReasons[0] && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                        <CheckCircleIcon className="h-3 w-3 text-emerald-500 shrink-0" />
                        <span className="truncate">{matchInfo.matchReasons[0]}</span>
                      </span>
                    )}
                  </div>
                )}
                <div className="flex items-start gap-4">
                  <div className="relative h-16 w-16 rounded-2xl overflow-hidden border bg-muted shrink-0">
                    {mentor.image ? (
                      <Image
                        src={mentor.image}
                        alt={mentor.name}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-lg font-bold text-sky-600">
                        {mentor.name[0] || "M"}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-lg font-bold font-heading truncate">{mentor.name}</h2>
                      <CheckCircle2
                        className="h-4 w-4 text-sky-500 shrink-0"
                        aria-label="Verified Mentor"
                      />
                    </div>
                    <p className="text-xs font-medium text-muted-foreground truncate">
                      {mentor.companyOrUniversity || mentor.headline || "Senior Engineering Mentor"}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                        {mentor.yearsOfExperience}+ yrs
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                        {mentor.rating || "5.0"}
                      </span>
                    </div>
                  </div>
                </div>

                {mentor.bio && (
                  <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
                    {mentor.bio}
                  </p>
                )}

                {mentor.expertise.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {mentor.expertise.slice(0, 5).map((tag) => (
                      <Badge key={tag} variant="secondary" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}

                {mentor.courses.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Courses Authored ({mentor.courses.length})
                    </p>
                    <ul className="space-y-1">
                      {mentor.courses.slice(0, 3).map((course) => (
                        <li key={course.id}>
                          <Link
                            href={`/courses/${course.id}`}
                            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline line-clamp-1"
                          >
                            {course.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-2">
                  <MentorRequestButton mentorUserId={mentor.userId} mentorName={mentor.name} />
                </div>
              </article>
              );
            })}
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
