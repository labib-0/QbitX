import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, eq, ilike, or } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  type: "course" | "lesson" | "project" | "mentor" | "student" | "team" | "announcement" | "documentation";
  category?: string;
  href: string;
}

const DOCS_SEARCH_INDEX: Array<Omit<SearchResultItem, "type">> = [
  { id: "doc-pitch", title: "YC Pitch Deck & Problem/Solution", subtitle: "Business case, Bangladeshi market opportunity, team & traction", category: "Documentation", href: "/docs#problem" },
  { id: "doc-arch", title: "System Architecture Diagram", subtitle: "Next.js App Router, Drizzle ORM, Neon PostgreSQL & AI Orchestrator", category: "Documentation", href: "/docs#architecture" },
  { id: "doc-api", title: "API & Authentication Reference", subtitle: "Better Auth RBAC guards, REST endpoints & validation contracts", category: "Documentation", href: "/docs#api-docs" },
  { id: "doc-ai", title: "AI Layer & Multi-Provider Orchestration", subtitle: "OpenAI, Google Gemini, Anthropic Claude & pedagogical fallback", category: "Documentation", href: "/docs#ai-layer" },
  { id: "doc-security", title: "Security & Privacy Governance", subtitle: "Role-based access control, audit logs & credential verification", category: "Documentation", href: "/docs#security" },
];

export async function GET(request: NextRequest) {
  try {
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "search:global",
      maxRequests: 60,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const session = await getServerSession();
    const role = session?.user?.role || "guest";
    const isStaff = ["mentor", "admin", "super_admin"].includes(role);

    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || "").trim();

    if (!query) {
      // Return quick suggested items for empty omnibox
      const topCourses = await db
        .select({ id: schema.courses.id, title: schema.courses.title, category: schema.courses.category })
        .from(schema.courses)
        .where(isStaff ? undefined : eq(schema.courses.isPublished, true))
        .limit(4);

      const quickItems: SearchResultItem[] = [
        ...topCourses.map((c: { id: string; title: string; category: string }) => ({
          id: c.id,
          title: c.title,
          subtitle: `${c.category} • Course`,
          type: "course" as const,
          category: c.category,
          href: `/student/workspace?courseId=${c.id}`,
        })),
        ...DOCS_SEARCH_INDEX.slice(0, 2).map((d) => ({ ...d, type: "documentation" as const })),
      ];

      return attachRateLimitHeaders(
        NextResponse.json({ success: true, data: quickItems, query: "" }),
        state
      );
    }

    const pattern = `%${query}%`;
    const results: SearchResultItem[] = [];

    // 1. Courses
    const courseRows = await db
      .select({
        id: schema.courses.id,
        title: schema.courses.title,
        category: schema.courses.category,
        instructorName: schema.courses.instructorName,
        isPublished: schema.courses.isPublished,
      })
      .from(schema.courses)
      .where(
        and(
          isStaff ? undefined : eq(schema.courses.isPublished, true),
          or(
            ilike(schema.courses.title, pattern),
            ilike(schema.courses.description, pattern),
            ilike(schema.courses.category, pattern),
            ilike(schema.courses.instructorName, pattern)
          )
        )
      )
      .limit(6);

    for (const c of courseRows) {
      results.push({
        id: c.id,
        title: c.title,
        subtitle: `${c.category} • ${c.instructorName || "Faculty"}`,
        type: "course",
        category: c.category,
        href: `/student/workspace?courseId=${c.id}`,
      });
    }

    // 2. Lessons (for authenticated users)
    if (session) {
      const lessonRows = await db
        .select({
          id: schema.lessons.id,
          courseId: schema.lessons.courseId,
          title: schema.lessons.title,
          lessonType: schema.lessons.lessonType,
        })
        .from(schema.lessons)
        .where(
          and(
            isStaff ? undefined : eq(schema.lessons.isPublished, true),
            ilike(schema.lessons.title, pattern)
          )
        )
        .limit(5);

      for (const l of lessonRows) {
        results.push({
          id: l.id,
          title: l.title,
          subtitle: `Lesson (${l.lessonType})`,
          type: "lesson",
          category: "Curriculum",
          href: `/student/workspace?courseId=${l.courseId}&lessonId=${l.id}`,
        });
      }
    }

    // 3. Projects
    const projectRows = await db
      .select({
        id: schema.projects.id,
        title: schema.projects.title,
        difficulty: schema.projects.difficulty,
      })
      .from(schema.projects)
      .where(
        or(
          ilike(schema.projects.title, pattern),
          ilike(schema.projects.description, pattern)
        )
      )
      .limit(5);

    for (const p of projectRows) {
      results.push({
        id: p.id,
        title: p.title,
        subtitle: `Capstone Project • ${p.difficulty}`,
        type: "project",
        category: "Capstone",
        href: role === "mentor" ? "/mentor/projects" : "/student/dashboard",
      });
    }

    // 4. Mentors
    const mentorRows = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
      })
      .from(schema.users)
      .where(and(eq(schema.users.role, "mentor"), ilike(schema.users.name, pattern)))
      .limit(4);

    for (const m of mentorRows) {
      results.push({
        id: m.id,
        title: m.name,
        subtitle: `Faculty Mentor • ${m.email}`,
        type: "mentor",
        category: "Mentorship",
        href: role === "student" ? "/student/dashboard" : "/mentor/dashboard",
      });
    }

    // 5. Announcements (authenticated)
    if (session) {
      const annRows = await db
        .select({
          id: schema.announcements.id,
          title: schema.announcements.title,
          authorName: schema.announcements.authorName,
        })
        .from(schema.announcements)
        .where(or(ilike(schema.announcements.title, pattern), ilike(schema.announcements.message, pattern)))
        .limit(4);

      for (const a of annRows) {
        results.push({
          id: a.id,
          title: a.title,
          subtitle: `Announcement by ${a.authorName}`,
          type: "announcement",
          category: "Notices",
          href: role === "mentor" ? "/mentor/announcements" : "/student/dashboard",
        });
      }
    }

    // 6. Staff-only search: students & capstone teams
    if (isStaff) {
      const studentRows = await db
        .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
        .from(schema.users)
        .where(and(eq(schema.users.role, "student"), ilike(schema.users.name, pattern)))
        .limit(4);

      for (const s of studentRows) {
        results.push({
          id: s.id,
          title: s.name,
          subtitle: `Student • ${s.email}`,
          type: "student",
          category: "Roster",
          href: role === "admin" || role === "super_admin" ? "/admin/users" : "/mentor/dashboard",
        });
      }

      const teamRows = await db
        .select({ id: schema.capstoneTeams.id, name: schema.capstoneTeams.name, projectTitle: schema.capstoneTeams.projectTitle })
        .from(schema.capstoneTeams)
        .where(or(ilike(schema.capstoneTeams.name, pattern), ilike(schema.capstoneTeams.projectTitle, pattern)))
        .limit(4);

      for (const t of teamRows) {
        results.push({
          id: t.id,
          title: t.name,
          subtitle: t.projectTitle,
          type: "team",
          category: "Teams",
          href: "/mentor/dashboard",
        });
      }
    }

    // 7. Documentation sections
    const lowerQ = query.toLowerCase();
    for (const d of DOCS_SEARCH_INDEX) {
      if (
        d.title.toLowerCase().includes(lowerQ) ||
        d.subtitle.toLowerCase().includes(lowerQ)
      ) {
        results.push({ ...d, type: "documentation" });
      }
    }

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data: results.slice(0, 20),
        query,
        role,
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "/api/search");
  }
}
