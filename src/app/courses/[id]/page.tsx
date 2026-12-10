import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Lock,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Badge } from "@/components/ui/badge";
import { CourseEnrollButton } from "@/components/public/CourseEnrollButton";
import { getPublicCourseSyllabus } from "@/server/catalog/public-catalog";

export const dynamic = "force-dynamic";

interface CourseDetailProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: CourseDetailProps): Promise<Metadata> {
  const { id } = await params;
  const course = await getPublicCourseSyllabus(id);

  if (!course) {
    return {
      title: "Course Not Found | QbitX",
      description: "The requested course could not be found or is no longer published.",
    };
  }

  const description =
    course.description ||
    `Learn ${course.title} with structured modules, coding labs, and mentorship on QbitX.`;

  return {
    title: `${course.title} | QbitX Courses`,
    description,
    openGraph: {
      title: course.title,
      description,
      type: "article",
    },
  };
}

function getLessonIcon(type: string) {
  switch (type) {
    case "video":
      return <Video className="h-4 w-4 text-sky-500 shrink-0" />;
    case "coding":
      return <Code2 className="h-4 w-4 text-indigo-500 shrink-0" />;
    case "quiz":
    case "assignment":
      return <HelpCircle className="h-4 w-4 text-amber-500 shrink-0" />;
    default:
      return <FileText className="h-4 w-4 text-emerald-500 shrink-0" />;
  }
}

export default async function PublicCourseDetailPage({ params }: CourseDetailProps) {
  const { id } = await params;
  const course = await getPublicCourseSyllabus(id);

  if (!course) {
    notFound();
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://qbitx.vercel.app";
  const courseJsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.description || course.title,
    provider: {
      "@type": "Organization",
      name: "QbitX",
      sameAs: baseUrl,
    },
    educationalLevel: course.difficulty,
    timeRequired: `PT${course.durationHours ?? 12}H`,
    instructor: course.instructorName
      ? {
          "@type": "Person",
          name: course.instructorName,
        }
      : undefined,
    offers: {
      "@type": "Offer",
      category: course.requiredTier === "free" ? "Free" : "Subscription",
      price: course.requiredTier === "pro" ? "29.00" : course.requiredTier === "institution" ? "199.00" : "0.00",
      priceCurrency: "USD",
    },
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(courseJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <main className="flex-1 container mx-auto px-4 md:px-6 pt-28 pb-20 max-w-6xl space-y-10">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link
            href="/courses"
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors font-medium"
          >
            <ArrowLeft className="h-4 w-4" />
            All Courses
          </Link>
          <span>/</span>
          <span className="truncate text-foreground font-semibold">{course.title}</span>
        </div>

        {/* Hero + Enrollment Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              {course.trackTitle && (
                <Badge className="bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20">
                  {course.trackTitle}
                </Badge>
              )}
              <Badge variant="outline" className="capitalize">
                {course.difficulty}
              </Badge>
              <Badge
                className={
                  course.requiredTier === "free"
                    ? "bg-emerald-600 text-white border-none"
                    : "bg-indigo-600 text-white border-none uppercase"
                }
              >
                {course.requiredTier === "free"
                  ? "Free Starter Included"
                  : `${course.requiredTier} Plan Access`}
              </Badge>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold font-heading tracking-tight">
              {course.title}
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
              {course.description ||
                "Hands-on project curriculum combining real engineering fundamentals with AI mentoring and faculty review."}
            </p>

            <div className="flex flex-wrap gap-6 text-sm text-muted-foreground pt-1">
              <div className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-sky-500" />
                <span>
                  <strong className="text-foreground">{course.durationHours ?? 12} hours</strong>{" "}
                  estimated
                </span>
              </div>
              <div className="inline-flex items-center gap-2">
                <Layers className="h-4 w-4 text-indigo-500" />
                <span>
                  <strong className="text-foreground">{course.modules.length} modules</strong> ·{" "}
                  {course.totalLessons} lessons
                </span>
              </div>
              <div className="inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-500" />
                <span>
                  <strong className="text-foreground">{course.enrollmentCount}</strong>{" "}
                  learners enrolled
                </span>
              </div>
            </div>

            {/* Learning Outcomes */}
            {course.learningOutcomes.length > 0 && (
              <section className="rounded-2xl border bg-card p-6 space-y-4">
                <h2 className="text-lg font-bold font-heading flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-sky-500" />
                  What You Will Master
                </h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {course.learningOutcomes.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Prerequisites */}
            {course.prerequisites.length > 0 && (
              <section className="rounded-2xl border bg-card/60 p-5 space-y-3">
                <h2 className="text-sm font-bold font-heading uppercase tracking-wider text-muted-foreground">
                  Recommended Prerequisites
                </h2>
                <div className="flex flex-wrap gap-2">
                  {course.prerequisites.map((req, idx) => (
                    <Badge key={idx} variant="secondary" className="text-xs font-medium">
                      {req}
                    </Badge>
                  ))}
                </div>
              </section>
            )}

            {/* Expandable Module & Lesson Syllabus Preview */}
            <section className="space-y-4" aria-label="Course syllabus">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold font-heading flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-sky-500" />
                  Course Syllabus Preview
                </h2>
                <span className="text-xs text-muted-foreground font-medium">
                  Full lessons &amp; workspaces unlock on enrollment
                </span>
              </div>

              {course.modules.length === 0 ? (
                <div className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">
                  Curriculum modules are being finalized by the faculty instructor.
                </div>
              ) : (
                <div className="space-y-3">
                  {course.modules.map((mod, idx) => (
                    <details
                      key={mod.id}
                      open={idx === 0}
                      className="group rounded-2xl border bg-card overflow-hidden"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 hover:bg-muted/40 transition-colors">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                              Module {idx + 1}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              · {mod.lessons.length}{" "}
                              {mod.lessons.length === 1 ? "lesson" : "lessons"}
                            </span>
                          </div>
                          <h3 className="text-base font-bold font-heading">{mod.title}</h3>
                          {mod.description && (
                            <p className="text-xs text-muted-foreground">{mod.description}</p>
                          )}
                        </div>
                        <ChevronDown className="h-5 w-5 text-muted-foreground shrink-0 transition-transform group-open:rotate-180" />
                      </summary>

                      <div className="border-t divide-y bg-background/40">
                        {mod.lessons.length === 0 ? (
                          <div className="px-5 py-4 text-xs text-muted-foreground">
                            No published lessons in this module yet.
                          </div>
                        ) : (
                          mod.lessons.map((lesson) => (
                            <div
                              key={lesson.id}
                              className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="mt-0.5">{getLessonIcon(lesson.lessonType)}</div>
                                <div className="min-w-0">
                                  <p className="font-medium truncate">{lesson.title}</p>
                                  {lesson.description && (
                                    <p className="text-xs text-muted-foreground line-clamp-1">
                                      {lesson.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 text-xs text-muted-foreground">
                                <Badge variant="outline" className="capitalize text-[10px]">
                                  {lesson.lessonType}
                                </Badge>
                                <span>{lesson.durationMinutes ?? 15}m</span>
                                <Lock
                                  className="h-3.5 w-3.5 text-muted-foreground/70"
                                  aria-label="Enrolled workspace content"
                                />
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Rail: Enrollment + Instructor Card */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            <div className="rounded-2xl border bg-card overflow-hidden shadow-sm">
              <div className="relative h-44 w-full bg-slate-900/10">
                {course.thumbnailUrl ? (
                  <Image
                    src={course.thumbnailUrl}
                    alt={course.title}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-sky-500/20 to-indigo-500/20">
                    <GraduationCap className="h-12 w-12 text-sky-500" />
                  </div>
                )}
              </div>

              <div className="p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Tier Requirement
                  </span>
                  <Badge
                    className={
                      course.requiredTier === "free"
                        ? "bg-emerald-600 text-white border-none"
                        : "bg-indigo-600 text-white border-none uppercase"
                    }
                  >
                    {course.requiredTier === "free" ? "Free Access" : `${course.requiredTier} Plan`}
                  </Badge>
                </div>

                <CourseEnrollButton
                  courseId={course.id}
                  courseTitle={course.title}
                  requiredTier={course.requiredTier}
                />

                <ul className="space-y-2 pt-2 border-t text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Interactive workspace &amp; coding sandbox
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    24/7 AI Mentor code reviews &amp; guidance
                  </li>
                  <li className="flex items-center gap-2">
                    <Award className="h-3.5 w-3.5 text-sky-500" />
                    Verifiable QbitX completion certificate
                  </li>
                </ul>
              </div>
            </div>

            {/* Instructor Card */}
            <div className="rounded-2xl border bg-card p-6 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Lead Course Instructor
              </p>
              <div className="flex items-center gap-3">
                <div className="relative h-12 w-12 rounded-full overflow-hidden border bg-muted shrink-0">
                  {course.instructorImage ? (
                    <Image
                      src={course.instructorImage}
                      alt={course.instructorName || "Instructor"}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-sm font-bold text-sky-600">
                      {(course.instructorName || "Q")[0]}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm truncate">
                    {course.instructorName || "Senior Faculty"}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate">
                    {course.instructorHeadline ||
                      course.instructorCompany ||
                      "QbitX Engineering Faculty"}
                  </p>
                </div>
              </div>

              {course.instructorBio && (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {course.instructorBio}
                </p>
              )}

              {course.instructorExpertise.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {course.instructorExpertise.slice(0, 4).map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-[10px]">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}

              <Link
                href="/mentors"
                className="inline-flex text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Explore full Mentor Directory →
              </Link>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
