/**
 * QbitX LLM-as-a-Judge Evaluator.
 * NOTE: QbitX uses strictly pretrained cloud API models and local Ollama weights
 * paired with Hybrid RAG (no LoRA, QLoRA, full fine-tuning, or distillation).
 */
import { z } from "zod";
import { aiRouter, type UnifiedLLMRouter } from "@/lib/ai/router";
import type { LLMProviderPreference } from "@/lib/ai/types";
import type { JudgeEvaluationResult } from "./types";

export const llmJudgeOutputSchema = z.object({
  faithfulness: z.number().min(1).max(5),
  technicalCorrectness: z.number().min(1).max(5),
  pedagogicalClarity: z.number().min(1).max(5),
  rationale: z.string().min(4).max(1000),
});

export async function evaluateAnswerWithJudge(params: {
  query: string;
  retrievedContext: string;
  referenceKeyPoints: string[];
  candidateAnswer: string;
  router?: UnifiedLLMRouter;
  preferredProvider?: LLMProviderPreference;
}): Promise<JudgeEvaluationResult> {
  const router = params.router ?? aiRouter;

  const judgePrompt = [
    "Grade the candidate QbitX AI tutor response on a 1.0–5.0 scale across:",
    "- faithfulness: grounded strictly in the retrieved curriculum context without hallucinating facts.",
    "- technicalCorrectness: accurately covers the reference key points and software engineering principles.",
    "- pedagogicalClarity: concise, clear, educational structure appropriate for CS students.",
    "",
    `Student Query:\n${params.query}`,
    "",
    `Retrieved Context:\n${params.retrievedContext || "(None retrieved)"}`,
    "",
    `Reference Key Points:\n${params.referenceKeyPoints.map((k, i) => `${i + 1}. ${k}`).join("\n")}`,
    "",
    `Candidate AI Answer:\n${params.candidateAnswer}`,
  ].join("\n");

  const res = await router.generate({
    prompt: judgePrompt,
    systemPrompt:
      "You are an impartial senior engineering AI evaluator. Return strict JSON grading the candidate answer.",
    outputSchema: llmJudgeOutputSchema,
    outputSchemaName: "QbitXLlmJudgeScore",
    preferredProvider: params.preferredProvider ?? "auto",
    allowDemoFallback: false,
    temperature: 0.1,
    maxTokens: 320,
    skipTelemetry: true,
  });

  if (!res.parsed || res.isDemo || !res.configured) {
    return {
      evaluated: false,
      provider: res.configured ? res.provider : "unconfigured",
      model: res.model,
      scores: null,
      reason: "No live LLM judge configured (or unconfigured environment).",
    };
  }

  return {
    evaluated: true,
    provider: res.provider,
    model: res.model,
    scores: res.parsed,
  };
}
