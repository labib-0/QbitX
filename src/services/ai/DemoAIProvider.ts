/**
 * src/services/ai/DemoAIProvider.ts
 * Implementation of IAIProvider using DemoKnowledgeBase, context-aware pedagogical modes, and fast server fallback
 */

import { IAIProvider, AIContext, AIMessagePayload } from "./IAIProvider";
import { DEMO_KNOWLEDGE_ITEMS } from "./DemoKnowledgeBase";

function buildSocraticDebugResponse(prompt: string, context?: AIContext): AIMessagePayload {
  const code = context?.codeContext || "";
  const err = context?.testError || prompt || "";
  const lesson = context?.lessonTitle || "Current Coding Lab";

  const observations: string[] = [];
  if (!/return\b/.test(code) && code.trim().length > 0) {
    observations.push("Your function may be missing an explicit `return` statement on at least one branch.");
  }
  if (/for\s*\([^)]*<=/.test(code) || /length\b/.test(code)) {
    observations.push("Check loop bounds (`< length` vs `<= length - 1`) to avoid off-by-one boundary reads.");
  }
  if (/timeout|infinite/i.test(err)) {
    observations.push("The sandbox timed out—verify that your `while` / recursive loop state strictly moves toward a base case.");
  }
  if (/expected|got|undefined|null/i.test(err)) {
    observations.push("Notice the mismatch between expected output and `undefined`/`null` on edge inputs.");
  }
  if (observations.length === 0) {
    observations.push(
      `Trace what happens in \`${lesson}\` when given an empty array, boundary input, or negative value.`
    );
  }

  const text = [
    `### Socratic Debugging Guide (${lesson})`,
    `Rather than spoiling the full solution, let's narrow down the bug together:`,
    ...observations.map((o) => `- **Observation:** ${o}`),
    err
      ? `- **Observed Failure Signal:** \`${err.split("\n")[0].slice(0, 140)}\``
      : "",
    `\n**Guiding Question:** Before editing, what exact value does your main variable hold right before the failing assertion? Try logging that single value and let me know what you see!`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    id: `ai-msg-${Date.now()}`,
    sender: "ai",
    text,
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    thinkingSteps: ["Analyzing workspace code & test failure output (Socratic Mode)..."],
    suggestedFollowUps: [
      "What edge case should I test first?",
      "Explain why my return type or loop condition failed",
    ],
  };
}

function buildCareerCoachResponse(prompt: string, context?: AIContext): string {
  const role = context?.targetRole || "Full-Stack Software Engineer";
  const lesson = context?.lessonTitle || context?.courseTitle || "software engineering";
  return `### Career & Interview Bridge (${role})\n\nMastering **${lesson}** directly strengthens how you answer mid-level system and algorithmic interviews for **${role}** roles:\n\n- **How to pitch this in an interview:** Explain the *tradeoff* you made (latency vs consistency, O(N) vs O(log N), or typed schema validation) rather than just syntax.\n- **Portfolio evidence:** Link a working PR or unit test suite demonstrating edge-case resilience on GitHub.\n- **Your prompt focus:** *"${prompt.slice(0, 120)}"* — want me to quiz you with a 2-minute mock interview follow-up?`;
}

export class DemoAIProvider implements IAIProvider {
  getProviderName(): string {
    return "QbitX AI Mentor Engine (Interactive Demo)";
  }

  getSuggestedPrompts(): string[] {
    return [
      "Explain Binary Search algorithm step-by-step",
      "Teach me React Hooks (useState & useEffect)",
      "Help debug my failing edge case without spoiling the answer",
      "Create a SQL query with INNER JOIN",
      "How does this concept show up in technical interviews?",
    ];
  }

  async sendMessage(
    prompt: string,
    context?: AIContext,
    onThinkingStage?: (stage: string) => void,
    onChunk?: (chunkText: string) => void
  ): Promise<AIMessagePayload> {
    const thinkingStages = [
      "Analyzing user question & workspace context...",
      "Selecting pedagogical strategy...",
      "Structuring concise explanation & Big-O summary...",
    ];

    if (onThinkingStage) {
      for (const stage of thinkingStages) {
        onThinkingStage(stage);
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }

    // Mode-aware pedagogical branching
    if (context?.mode === "socratic_debug") {
      return buildSocraticDebugResponse(prompt, context);
    }

    const lowerPrompt = prompt.toLowerCase().trim();
    const matchedItem = DEMO_KNOWLEDGE_ITEMS.find((item) =>
      item.keywords.some((kw) => lowerPrompt.includes(kw))
    );

    let responseText = "";
    let codeSnippet: string | undefined = undefined;
    let followUps: string[] = [];

    const userName = context?.userName || "Student";
    const courseTitle = context?.courseTitle || "CS Fundamentals";
    const lessonTitle = context?.lessonTitle;

    if (context?.mode === "career_coach") {
      responseText = buildCareerCoachResponse(prompt, context);
      followUps = [
        "Give me a mock interview follow-up question on this topic",
        "How should I describe this project on my resume?",
      ];
    } else if (matchedItem) {
      let formattedText = matchedItem.response;
      if (matchedItem.codeSnippet && context?.mode !== "code_review") {
        const lang =
          matchedItem.codeSnippet.includes("def ") || matchedItem.codeSnippet.includes("# ")
            ? "python"
            : matchedItem.codeSnippet.includes("SELECT ")
            ? "sql"
            : "typescript";
        formattedText += `\n\n\`\`\`${lang}\n${matchedItem.codeSnippet}\n\`\`\``;
      }
      responseText = formattedText;
      codeSnippet = matchedItem.codeSnippet;
      followUps = matchedItem.suggestedFollowUps || [];
    } else if (context?.mode === "code_review" && context?.codeContext) {
      responseText = `### Quick Code Review (${lessonTitle || courseTitle})\n\n- **Structure:** Your snippet has clean readability; ensure boundary checks guard empty or \`null\` inputs.\n- **Complexity Check:** Confirm nested loops don't create accidental O(N^2) bottlenecks on large inputs.\n- **Next Step:** Run unit assertions against at least 1 boundary case and verify explicit return types.`;
      followUps = ["Switch to Socratic Debug to test an edge case", "Show Big-O tradeoff"];
    } else {
      responseText = `Hi ${userName}! Focusing on **${lessonTitle || courseTitle}**${
        context?.targetRole ? ` for your **${context.targetRole}** track` : ""
      }:\n\nI can walk through core intuition, analyze time/space complexity, or run **Socratic Debug** if you share your code snippet or failing test output.`;
      followUps = [
        "Explain Binary Search algorithm and its Big-O complexity",
        "Teach me React Hooks (useState & useEffect)",
        "Switch to Socratic Debug mode on my code",
      ];
    }

    if (onChunk) {
      const words = responseText.split(" ");
      let currentAcc = "";
      for (let i = 0; i < words.length; i++) {
        currentAcc += (i === 0 ? "" : " ") + words[i];
        onChunk(currentAcc);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }

    return {
      id: `ai-msg-${Date.now()}`,
      sender: "ai",
      text: responseText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      codeSnippet,
      thinkingSteps: thinkingStages,
      suggestedFollowUps: followUps,
    };
  }
}
