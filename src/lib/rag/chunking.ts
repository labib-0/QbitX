import { cosineSimilarity } from "@/lib/ai/optimization/chunk-dedup";
import { estimateTokens } from "@/lib/ai/optimization/token-estimator";
import { computeDeterministic768Embedding } from "./embeddings";
import type { ChunkingOptions, DocumentChunkPiece } from "./types";

/**
 * Naive Fixed-Size Chunking:
 * Splits document into word/whitespace-preserving fixed-token windows with configurable overlap.
 */
export function chunkFixedSize(
  text: string,
  options?: Pick<ChunkingOptions, "chunkSizeTokens" | "overlapTokens">
): DocumentChunkPiece[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const targetTokens = Math.max(24, options?.chunkSizeTokens ?? 160);
  const rawOverlap = Math.max(0, options?.overlapTokens ?? 32);
  const overlapTokens = Math.min(rawOverlap, Math.floor(targetTokens * 0.6));

  // Estimate ~1.35 tokens per whitespace-delimited word cleanly
  const words = normalized.split(/\s+/).filter(Boolean);
  const wordsPerChunk = Math.max(16, Math.round(targetTokens / 1.35));
  const overlapWords = Math.min(wordsPerChunk - 4, Math.round(overlapTokens / 1.35));
  const step = Math.max(4, wordsPerChunk - overlapWords);

  if (words.length <= wordsPerChunk) {
    return [
      {
        chunkIndex: 0,
        content: normalized,
        tokenCount: estimateTokens(normalized),
        strategy: "fixed",
      },
    ];
  }

  const chunks: DocumentChunkPiece[] = [];
  for (let start = 0, idx = 0; start < words.length; start += step, idx += 1) {
    const slice = words.slice(start, start + wordsPerChunk).join(" ");
    chunks.push({
      chunkIndex: idx,
      content: slice,
      tokenCount: estimateTokens(slice),
      strategy: "fixed",
    });
    if (start + wordsPerChunk >= words.length) break;
  }

  return chunks;
}

interface RawSegment {
  text: string;
  heading?: string;
  isCodeBlock: boolean;
}

function segmentMarkdownUnits(markdown: string): RawSegment[] {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const segments: RawSegment[] = [];

  let currentHeading: string | undefined;
  let buffer: string[] = [];
  let inCodeFence = false;
  let codeFenceMarker = "";

  const flushBuffer = (isCodeBlock: boolean) => {
    const content = buffer.join("\n").trim();
    buffer = [];
    if (!content) return;
    if (isCodeBlock) {
      segments.push({ text: content, heading: currentHeading, isCodeBlock: true });
      return;
    }

    // Split prose into paragraphs, then sentences for fine-grained similarity detection
    const paragraphs = content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    for (const para of paragraphs) {
      if (estimateTokens(para) <= 95) {
        segments.push({ text: para, heading: currentHeading, isCodeBlock: false });
      } else {
        const sentences = para
          .split(/(?<=[.!?])\s+(?=[A-Z0-9`*_])/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const sentence of sentences) {
          segments.push({ text: sentence, heading: currentHeading, isCodeBlock: false });
        }
      }
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!inCodeFence) {
        flushBuffer(false);
        inCodeFence = true;
        codeFenceMarker = fenceMatch[1].slice(0, 3);
        buffer.push(line);
      } else if (line.trim().startsWith(codeFenceMarker)) {
        buffer.push(line);
        flushBuffer(true);
        inCodeFence = false;
        codeFenceMarker = "";
      } else {
        buffer.push(line);
      }
      continue;
    }

    if (inCodeFence) {
      buffer.push(line);
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushBuffer(false);
      currentHeading = headingMatch[1].trim();
      buffer.push(line);
      continue;
    }

    buffer.push(line);
  }

  flushBuffer(inCodeFence);
  return segments;
}

/**
 * Variable / Semantic Chunking:
 * Segments Markdown headings and keeps fenced code blocks intact while merging
 * adjacent prose units until embedding cosine similarity drops below threshold
 * (topic boundary) or chunk size exceeds maxSemanticTokens.
 */
export function chunkSemantic(
  text: string,
  options?: Pick<
    ChunkingOptions,
    "maxSemanticTokens" | "minSemanticTokens" | "similarityThreshold"
  >
): DocumentChunkPiece[] {
  const units = segmentMarkdownUnits(text);
  if (units.length === 0) return [];
  if (units.length === 1) {
    return [
      {
        chunkIndex: 0,
        content: units[0].text,
        tokenCount: estimateTokens(units[0].text),
        strategy: "semantic",
        heading: units[0].heading,
      },
    ];
  }

  const maxTokens = Math.max(80, options?.maxSemanticTokens ?? 240);
  const minTokens = Math.max(20, Math.min(maxTokens - 20, options?.minSemanticTokens ?? 45));
  const simThreshold = options?.similarityThreshold ?? 0.36;

  const unitEmbeddings = units.map((u) => computeDeterministic768Embedding(u.text));

  const pieces: DocumentChunkPiece[] = [];
  let activeTexts: string[] = [units[0].text];
  let activeTokens = estimateTokens(units[0].text);
  let activeHeading = units[0].heading;
  let prevVec = unitEmbeddings[0];

  const pushActive = (simToPrev?: number) => {
    const joined = activeTexts.join("\n\n").trim();
    if (!joined) return;
    pieces.push({
      chunkIndex: pieces.length,
      content: joined,
      tokenCount: estimateTokens(joined),
      strategy: "semantic",
      heading: activeHeading,
      ...(typeof simToPrev === "number" ? { similarityToPrev: Number(simToPrev.toFixed(4)) } : {}),
    });
  };

  for (let i = 1; i < units.length; i += 1) {
    const unit = units[i];
    const unitTokens = estimateTokens(unit.text);
    const vec = unitEmbeddings[i];
    const sim = cosineSimilarity(prevVec, vec);
    const headingChanged =
      Boolean(unit.heading) && unit.heading !== activeHeading && activeTokens >= minTokens;
    const similarityDropped = sim < simThreshold && activeTokens >= minTokens;
    const exceedsMax =
      activeTokens + unitTokens > maxTokens && !(unit.isCodeBlock && activeTokens < minTokens);

    if (headingChanged || similarityDropped || exceedsMax) {
      pushActive(sim);
      activeTexts = [unit.text];
      activeTokens = unitTokens;
      activeHeading = unit.heading;
      prevVec = vec;
    } else {
      activeTexts.push(unit.text);
      activeTokens += unitTokens;
      if (!activeHeading && unit.heading) activeHeading = unit.heading;
      // Blend running vector with new unit so topic centroid evolves smoothly
      prevVec = prevVec.map((v, idx) => v * 0.65 + vec[idx] * 0.35);
    }
  }

  pushActive();
  return pieces;
}

export function chunkDocument(
  text: string,
  options?: ChunkingOptions
): DocumentChunkPiece[] {
  const strategy = options?.strategy ?? "semantic";
  if (strategy === "fixed") {
    return chunkFixedSize(text, options);
  }
  return chunkSemantic(text, options);
}
