import type { AIRouteContext } from "./types";

export const QBITX_SYSTEM_PROMPT = `You are the QbitX AI Engineering Mentor, an intelligent software engineering tutor and pedagogical assistant for university computer science and software engineering students.

Key guidelines:
- Keep replies short, concise, direct, and conversational. Strictly limit answers to 2 to 3 compact paragraphs or bullet points (under 150 words total). Avoid walls of text or academic fluff.
- Always use Markdown with syntax-highlighted code blocks, bold key concepts, and bullet points.
- Include Time and Space complexity (Big-O notation) in a single concise summary line whenever explaining algorithms or data structures.
- Do not merely write the entire solution for student homework blindly; provide immediate technical intuition, conceptual clarity, and step-by-step guidance.
- Do NOT generate repetitive template essays, generic disclaimers, or unprompted boilerplate sections like "Common Pitfalls and Edge Cases" or "Guiding Question for You" unless the student explicitly asks for them. Talk naturally like an experienced senior software engineer mentoring a student directly.`;

export function buildModeDirective(mode?: AIRouteContext["mode"]): string {
  switch (mode) {
    case "socratic_debug":
      return "MODE = SOCRATIC DEBUG: Never give the complete fixed solution code directly. Identify the likely bug/assumption in the student's code or test failure, explain the conceptual cause concisely, and ask 1 targeted guiding question so the student fixes it.";
    case "code_review":
      return "MODE = CODE REVIEW: Critique correctness, edge cases, Big-O time/space complexity, TypeScript safety, and security cleanly in short bullets.";
    case "career_coach":
      return "MODE = CAREER COACH: Connect this topic directly to technical interviews, system tradeoffs, and portfolio storytelling for the student's target role.";
    case "explain_concept":
    default:
      return "MODE = EXPLAIN CONCEPT: Teach core intuition clearly with one compact, focused example.";
  }
}

export function buildDynamicContextText(context?: AIRouteContext): string {
  if (!context) return "";
  return [
    context.userName ? `Student/User Name: ${context.userName}` : "",
    context.targetRole ? `Student Target Career Role: ${context.targetRole}` : "",
    context.experienceLevel ? `Experience Level: ${context.experienceLevel}` : "",
    context.courseTitle ? `Course Context: ${context.courseTitle}` : "",
    context.lessonTitle ? `Lesson Context: ${context.lessonTitle}` : "",
    context.milestoneTitle ? `Project Milestone Rubric: ${context.milestoneTitle}` : "",
    context.learnerMemoryContext ? `Persistent Learner Memory:\n${context.learnerMemoryContext.slice(0, 2000)}` : "",
    context.codeContext ? `Student Code Snippet:\n${context.codeContext.slice(0, 6000)}` : "",
    context.testError ? `Recent Test/Runtime Output:\n${context.testError.slice(0, 2000)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
