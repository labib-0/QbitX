export type ChatMode = "standard" | "agent";

export interface ChatCitation {
  documentId?: string;
  slug?: string;
  title?: string;
  sourceType?: string;
  excerpt?: string;
  score?: number;
}

export interface ChatTraceEvent {
  node: string;
  action: string;
  detail?: string;
  timestamp?: string;
}

export interface ChatMessageMetadata {
  provider?: string;
  model?: string;
  isDemo?: boolean;
  citations?: ChatCitation[];
  traceEvents?: ChatTraceEvent[];
  intent?: string;
  selectedAgent?: string;
  feedback?: "liked" | "disliked" | null;
  pageContext?: PageContextInfo;
}

export interface ChatMessageItem {
  id: string;
  conversationId?: string;
  role: "user" | "assistant" | "system";
  content: string;
  metadata?: ChatMessageMetadata | null;
  createdAt: string;
  isLocalOnly?: boolean;
}

export interface ChatThreadSummary {
  id: string;
  title: string;
  mode: ChatMode;
  courseId?: string | null;
  lessonId?: string | null;
  contextTitle?: string | null;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionMemoryItem {
  id: string;
  conversationId: string;
  conversationTitle: string;
  summaryText: string;
  condensedTurnsCount: number;
  tokenEstimate: number;
  updatedAt: string;
}

export interface LearnerMemoryData {
  memoryActive: boolean;
  isColdStart: boolean;
  sessionMemories: SessionMemoryItem[];
  totalRememberedTurns: number;
  learnerContext: {
    userRole: string;
    targetRoleTitle: string | null;
    readinessScore: number | null;
    onboardingCompleted: boolean;
    activeCourses: Array<{
      courseId: string;
      title: string;
      progressPercent: number;
      status: string;
    }>;
    topSkillGaps: Array<{
      skillName: string;
      currentScore: number;
      targetScore: number;
      gap: number;
    }>;
    recentlyCompletedLessons: Array<{
      lessonId: string;
      title: string;
      completedAt: string;
    }>;
  };
}

export interface PageContextInfo {
  route: string;
  label: string;
  courseTitle?: string;
  lessonTitle?: string;
}

export function derivePageContext(pathname: string | null): PageContextInfo {
  const route = pathname || "/";
  if (route === "/") return { route, label: "QbitX Home" };
  if (route.startsWith("/student/dashboard")) return { route, label: "Student Dashboard" };
  if (route.startsWith("/student/workspace")) return { route, label: "Course Workspace" };
  if (route.startsWith("/mentor/builder")) return { route, label: "Course Builder" };
  if (route.startsWith("/mentor/assignments")) return { route, label: "Mentor Reviews" };
  if (route.startsWith("/mentor/dashboard")) return { route, label: "Mentor Dashboard" };
  if (route.startsWith("/mentor/")) return { route, label: "Mentor Workspace" };
  if (route.startsWith("/admin/health")) return { route, label: "System Health" };
  if (route.startsWith("/admin/docs")) return { route, label: "Docs Control" };
  if (route.startsWith("/admin/")) return { route, label: "Admin Console" };
  if (route.startsWith("/courses/")) return { route, label: "Course Syllabus" };
  if (route.startsWith("/courses")) return { route, label: "Course Catalog" };
  if (route.startsWith("/mentors")) return { route, label: "Mentor Directory" };
  if (route.startsWith("/docs")) return { route, label: "Live Docs & Deck" };
  if (route.startsWith("/portfolio/")) return { route, label: "Public Portfolio" };
  if (route.startsWith("/onboarding")) return { route, label: "Career Diagnostic" };
  if (route.startsWith("/community")) return { route, label: "Community Guilds" };
  if (route.startsWith("/ai-mentor") || route.startsWith("/student/ai-mentor")) {
    return { route, label: "AI Mentor Workspace" };
  }
  return { route, label: "QbitX Platform" };
}

export interface GroupedThreads {
  today: ChatThreadSummary[];
  lastSevenDays: ChatThreadSummary[];
  earlier: ChatThreadSummary[];
}

export function groupThreadsByDate(threads: ChatThreadSummary[]): GroupedThreads {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const grouped: GroupedThreads = { today: [], lastSevenDays: [], earlier: [] };
  for (const t of threads) {
    const ts = new Date(t.updatedAt).getTime();
    if (ts >= startOfToday) {
      grouped.today.push(t);
    } else if (ts >= sevenDaysAgo) {
      grouped.lastSevenDays.push(t);
    } else {
      grouped.earlier.push(t);
    }
  }
  return grouped;
}

export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export const PUBLIC_QUICK_FAQS: Array<{ prompt: string; answer: string }> = [
  {
    prompt: "How does QbitX AI Mentor work?",
    answer:
      "QbitX combines a fast **Standard Tutor** and a **LangGraph Multi-Agent Supervisor** (Tutor, Code Debugger, Career Coach) grounded in our Hybrid RAG curriculum index. Sign in to persist threads and build your personal Learner Memory.",
  },
  {
    prompt: "What is Learner Memory?",
    answer:
      "As you study, QbitX saves concise rolling summaries (`ai_session_memories`) alongside your live readiness score, enrolled courses, and open skill gaps—so every future reply builds on what you already mastered. You can inspect or clear memory anytime.",
  },
  {
    prompt: "Which engineering tracks are included?",
    answer:
      "QbitX maps university CS fundamentals (DSA, OOP, DBMS, OS, Networks) directly to **Full-Stack Software**, **Backend Systems**, **AI & ML**, and **Cloud Engineering** capstones reviewed by senior mentors.",
  },
];
