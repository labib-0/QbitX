import { z } from "zod";

export type JsonSchemaNode = Record<string, unknown>;

/**
 * Lightweight, dependency-free Zod -> JSON Schema converter compatible with
 * Gemini `responseJsonSchema`, OpenAI `response_format.json_schema`, and Claude JSON prompts.
 */
export function zodToJsonSchema(schema: z.ZodTypeAny): JsonSchemaNode {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault || schema instanceof z.ZodNullable) {
    return zodToJsonSchema(schema._def.innerType);
  }

  if (schema instanceof z.ZodEffects) {
    return zodToJsonSchema(schema.innerType());
  }

  if (schema instanceof z.ZodString) {
    return { type: "string" };
  }

  if (schema instanceof z.ZodNumber) {
    return { type: "number" };
  }

  if (schema instanceof z.ZodBoolean) {
    return { type: "boolean" };
  }

  if (schema instanceof z.ZodLiteral) {
    return { enum: [schema.value] };
  }

  if (schema instanceof z.ZodEnum) {
    return { type: "string", enum: [...schema.options] };
  }

  if (schema instanceof z.ZodArray) {
    return {
      type: "array",
      items: zodToJsonSchema(schema.element),
    };
  }

  if (schema instanceof z.ZodRecord) {
    return {
      type: "object",
      additionalProperties: zodToJsonSchema(schema.valueSchema),
    };
  }

  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    const properties: Record<string, JsonSchemaNode> = {};
    const required: string[] = [];

    for (const [key, field] of Object.entries(shape)) {
      properties[key] = zodToJsonSchema(field);
      const isOptional =
        field instanceof z.ZodOptional ||
        field instanceof z.ZodDefault ||
        (field instanceof z.ZodNullable && field.isOptional());
      if (!isOptional) {
        required.push(key);
      }
    }

    return {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    };
  }

  return { type: "string" };
}

export function stripMarkdownJsonFences(rawText: string): string {
  return rawText.replace(/```json\s*/gi, "").replace(/```/g, "").trim();
}

export function parseStructuredOutput<TSchema extends z.ZodTypeAny>(
  rawText: string,
  schema: TSchema
): z.infer<TSchema> {
  const cleaned = stripMarkdownJsonFences(rawText);
  try {
    const parsed = JSON.parse(cleaned);
    return schema.parse(parsed);
  } catch (err) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const sliced = cleaned.slice(firstBrace, lastBrace + 1);
      return schema.parse(JSON.parse(sliced));
    }
    throw err;
  }
}

export const TutoringStepSchema = z.object({
  concept: z.string(),
  explanation: z.string(),
  complexitySummary: z.string().optional(),
  guidingQuestion: z.string().optional(),
  suggestedNextStep: z.string().optional(),
});

export const CodeReviewOutputSchema = z.object({
  summary: z.string(),
  findings: z.array(
    z.object({
      category: z.string(),
      severity: z.enum(["critical", "warning", "info"]),
      message: z.string(),
    })
  ),
  suggestions: z.array(z.string()),
});

export const QuizGenerationOutputSchema = z.object({
  questions: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      correctIndex: z.number().int().min(0),
      explanation: z.string(),
    })
  ),
});

export const EvalJudgeOutputSchema = z.object({
  faithfulness: z.number().min(0).max(5),
  technicalCorrectness: z.number().min(0).max(5),
  pedagogicalClarity: z.number().min(0).max(5),
  rationale: z.string(),
});
