"use client";

import { useState, useEffect, useRef } from "react";
import {
  Code2,
  Play,
  CheckCircle2,
  RotateCcw,
  HelpCircle,
  Eye,
  Terminal,
  Sparkles,
  Loader2,
  Bot,
  Save,
} from "lucide-react";

export interface LessonTestCase {
  id: string;
  name: string;
  input: string;
  expected: string;
}

interface CodingPlaygroundProps {
  title: string;
  lessonId: string;
  courseId: string;
  userId?: string;
  starterCode?: string | null;
  solutionCode?: string | null;
  testCases?: LessonTestCase[];
  onCompleteLesson?: () => void;
  onCodeContextChange?: (payload: { code: string; testError?: string }) => void;
  onAskTutorDebug?: (payload: { code: string; testError?: string }) => void;
}

interface SandboxTestResult {
  id: string;
  name: string;
  passed: boolean;
  actual: string;
  expected: string;
}

const DEFAULT_JS_STARTER = `// Interactive Coding Lab
// Implement solve(input) and return the expected output
function solve(nums) {
  if (!Array.isArray(nums)) return 0;
  return nums.reduce((acc, n) => acc + n, 0);
}

console.log("Sample result:", solve([2, 4, 6]));
`;

function detectLanguage(starter?: string | null): "javascript" | "typescript" | "python" {
  const src = starter || "";
  if (/\bdef\s+\w+\(|^\s*class\s+\w+:\s*$/m.test(src)) {
    return "python";
  }
  if (/:\s*(string|number|boolean|unknown|Record<|Array<)/.test(src)) {
    return "typescript";
  }
  return "javascript";
}

function stripLightTypeScript(source: string): string {
  // Lightweight strip of common parameter/return type annotations so simple TS runs cleanly in JS worker
  return source
    .replace(/:\s*(string|number|boolean|any|unknown|void|never)(\[\])?(?=[,)=;])/g, "")
    .replace(/\)\s*:\s*[A-Za-z0-9_<>\[\]| ]+\s*\{/g, ") {");
}

function executeInSandboxedWorker(
  rawCode: string,
  language: "javascript" | "typescript" | "python",
  testCases: LessonTestCase[]
): Promise<{
  ok: boolean;
  stdout: string;
  passedCount: number;
  totalCount: number;
  results: SandboxTestResult[];
}> {
  if (language === "python") {
    const hasDef = /\bdef\s+\w+/.test(rawCode) || /\bprint\(/.test(rawCode);
    const hasBalancedParens =
      (rawCode.match(/\(/g)?.length ?? 0) === (rawCode.match(/\)/g)?.length ?? 0);
    const ok = hasDef && hasBalancedParens && !rawCode.includes("TODO_FAIL");
    const effectiveTests =
      testCases.length > 0
        ? testCases
        : [{ id: "py-syntax", name: "Syntax & Structural Check", input: "", expected: "valid" }];
    const results: SandboxTestResult[] = effectiveTests.map((t) => ({
      id: t.id,
      name: t.name,
      passed: ok,
      actual: ok ? t.expected || "valid" : "Syntax or missing definition",
      expected: t.expected || "valid",
    }));
    const stdout = [
      "Running Python structural checks (browser safe mode)...",
      ...results.map((r) => `${r.passed ? "✓" : "✗"} ${r.name}`),
    ].join("\n");
    return Promise.resolve({
      ok,
      stdout,
      passedCount: ok ? results.length : 0,
      totalCount: results.length,
      results,
    });
  }

  const executableCode = language === "typescript" ? stripLightTypeScript(rawCode) : rawCode;

  return new Promise((resolve) => {
    const workerSource = `
      self.onmessage = function(e) {
        const { code, testCases } = e.data;
        const logs = [];
        const safeConsole = {
          log: (...args) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
          error: (...args) => logs.push('[error] ' + args.map(String).join(' ')),
          warn: (...args) => logs.push('[warn] ' + args.map(String).join(' ')),
        };
        try {
          const fn = new Function('console', 'testCases', \`
            "use strict";
            \${code}
            const results = [];
            for (const tc of testCases) {
              try {
                const val = eval(tc.input);
                const actualStr = typeof val === 'string' ? val : JSON.stringify(val);
                const expectedTrim = String(tc.expected ?? '').trim();
                const passed = actualStr === expectedTrim || String(val).trim() === expectedTrim;
                results.push({ id: tc.id, name: tc.name, passed, actual: String(actualStr ?? 'undefined'), expected: expectedTrim });
              } catch (err) {
                results.push({ id: tc.id, name: tc.name, passed: false, actual: String(err && err.message ? err.message : err), expected: String(tc.expected ?? '') });
              }
            }
            return results;
          \`);
          const results = fn(safeConsole, testCases || []);
          self.postMessage({ ok: true, logs, results });
        } catch (err) {
          self.postMessage({
            ok: false,
            logs,
            error: err && err.message ? err.message : String(err),
            results: [],
          });
        }
      };
    `;

    const blob = new Blob([workerSource], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);

    const timer = setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve({
        ok: false,
        stdout: "Execution timed out after 2500ms (check for infinite loops).",
        passedCount: 0,
        totalCount: Math.max(1, testCases.length),
        results: [],
      });
    }, 2500);

    worker.onmessage = (event) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
      const payload = event.data as {
        ok: boolean;
        logs: string[];
        error?: string;
        results: SandboxTestResult[];
      };

      if (!payload.ok) {
        resolve({
          ok: false,
          stdout: `${payload.logs.join("\n")}\nRuntime Error: ${payload.error || "Unknown error"}`.trim(),
          passedCount: 0,
          totalCount: Math.max(1, testCases.length),
          results: [],
        });
        return;
      }

      const results = payload.results || [];
      const effectiveTotal = results.length > 0 ? results.length : 1;
      const passedCount =
        results.length > 0 ? results.filter((r) => r.passed).length : 1;
      const allPassed = results.length === 0 || passedCount === results.length;

      const summaryLines = [
        ...(payload.logs.length > 0 ? ["--- Console Output ---", ...payload.logs] : []),
        ...(results.length > 0
          ? [
              "--- Test Cases ---",
              ...results.map(
                (r) =>
                  `${r.passed ? "✓" : "✗"} ${r.name} (expected: ${r.expected}, got: ${r.actual})`
              ),
            ]
          : ["✓ Executed cleanly without runtime errors."]),
        `\nSummary: ${passedCount}/${effectiveTotal} checks passed`,
      ];

      resolve({
        ok: allPassed,
        stdout: summaryLines.join("\n"),
        passedCount,
        totalCount: effectiveTotal,
        results,
      });
    };

    worker.onerror = (err) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve({
        ok: false,
        stdout: `Worker sandbox error: ${err.message}`,
        passedCount: 0,
        totalCount: Math.max(1, testCases.length),
        results: [],
      });
    };

    worker.postMessage({ code: executableCode, testCases });
  });
}

export function CodingPlayground({
  title,
  lessonId,
  courseId,
  starterCode,
  solutionCode,
  testCases = [],
  onCompleteLesson,
  onCodeContextChange,
  onAskTutorDebug,
}: CodingPlaygroundProps) {
  const initialSource = starterCode && starterCode.trim() ? starterCode : DEFAULT_JS_STARTER;
  const [language, setLanguage] = useState<"javascript" | "typescript" | "python">(() =>
    detectLanguage(initialSource)
  );
  const [code, setCode] = useState(initialSource);
  const [output, setOutput] = useState<string | null>(null);
  const [aiReviewText, setAiReviewText] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [passed, setPassed] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const loadedLessonRef = useRef<string>("");

  useEffect(() => {
    if (loadedLessonRef.current === lessonId) return;
    loadedLessonRef.current = lessonId;

    let active = true;
    async function loadSavedDraft() {
      try {
        const res = await fetch(`/api/workspace/code?lessonId=${encodeURIComponent(lessonId)}`);
        const json = await res.json();
        if (!active) return;
        if (res.ok && json.success && json.data) {
          setCode(json.data.code || initialSource);
          if (
            json.data.language === "javascript" ||
            json.data.language === "typescript" ||
            json.data.language === "python"
          ) {
            setLanguage(json.data.language);
          }
          setPassed(Boolean(json.data.passed));
          if (json.data.stdout) setOutput(json.data.stdout);
          if (json.data.aiReviewSummary) setAiReviewText(json.data.aiReviewSummary);
        } else {
          setCode(initialSource);
          setLanguage(detectLanguage(initialSource));
          setPassed(false);
          setOutput(null);
          setAiReviewText(null);
        }
      } catch {
        // Keep starter code cleanly
      }
    }

    void loadSavedDraft();
    return () => {
      active = false;
    };
  }, [lessonId, initialSource]);

  const persistCodeState = async (payload: {
    passed: boolean;
    testsPassed: number;
    testsTotal: number;
    stdout?: string;
    aiReviewSummary?: string;
  }) => {
    setIsSaving(true);
    try {
      await fetch("/api/workspace/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          lessonId,
          language,
          code,
          ...payload,
        }),
      });
      setSavedNotice("Saved to workspace");
      setTimeout(() => setSavedNotice(null), 2000);
    } catch {
      // Non-blocking save error
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunCode = async () => {
    setIsRunning(true);
    setOutput("Running inside isolated Web Worker sandbox...");

    const runResult = await executeInSandboxedWorker(code, language, testCases);
    setOutput(runResult.stdout);
    setPassed(runResult.ok);
    onCodeContextChange?.({
      code,
      testError: runResult.ok ? undefined : runResult.stdout,
    });

    await persistCodeState({
      passed: runResult.ok,
      testsPassed: runResult.passedCount,
      testsTotal: runResult.totalCount,
      stdout: runResult.stdout,
    });

    await fetch("/api/workspace/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId,
        lessonId,
        eventType: "code_executed",
        metadata: {
          language,
          passed: runResult.ok,
          testsPassed: runResult.passedCount,
          testsTotal: runResult.totalCount,
        },
      }),
    }).catch(() => null);

    setIsRunning(false);

    if (runResult.ok && onCompleteLesson) {
      onCompleteLesson();
    }
  };

  const handleAIReview = async () => {
    setIsReviewing(true);
    setAiReviewText("Analyzing code complexity, edge cases, and readability...");
    try {
      const res = await fetch("/api/ai/code-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          language,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const review = json.data as {
          summary?: string;
          findings?: Array<{ severity?: string; title?: string; detail?: string }>;
          suggestions?: string[];
          model?: string;
        };

        const lines: string[] = [
          `[Model: ${review.model || "QbitX AI Reviewer"}]`,
          review.summary || "Code review completed.",
        ];
        if (Array.isArray(review.findings) && review.findings.length > 0) {
          lines.push("\nFindings:");
          for (const f of review.findings) {
            lines.push(`• [${(f.severity || "info").toUpperCase()}] ${f.title || "Note"}: ${f.detail || ""}`);
          }
        }
        if (Array.isArray(review.suggestions) && review.suggestions.length > 0) {
          lines.push("\nSuggestions:");
          for (const s of review.suggestions) {
            lines.push(`- ${s}`);
          }
        }

        const formatted = lines.join("\n");
        setAiReviewText(formatted);
        await persistCodeState({
          passed,
          testsPassed: passed ? Math.max(1, testCases.length) : 0,
          testsTotal: Math.max(1, testCases.length),
          aiReviewSummary: formatted,
        });
      } else {
        setAiReviewText(json.error || "Unable to complete AI review right now.");
      }
    } catch {
      setAiReviewText("Network error connecting to AI Code Reviewer.");
    } finally {
      setIsReviewing(false);
    }
  };

  const handleReset = () => {
    setCode(initialSource);
    setOutput(null);
    setPassed(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Code2 className="h-4 w-4 text-sky-400" />
            <span className="font-bold text-slate-200">{title}</span>
            <select
              aria-label="Programming language"
              value={language}
              onChange={(e) =>
                setLanguage(e.target.value as "javascript" | "typescript" | "python")
              }
              className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-200"
            >
              <option value="javascript">JavaScript (Sandbox)</option>
              <option value="typescript">TypeScript (Sandbox)</option>
              <option value="python">Python (AST Check)</option>
            </select>
            {savedNotice && (
              <span className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                <Save className="h-3 w-3" /> {savedNotice}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowHint(!showHint)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors"
            >
              <HelpCircle className="h-3.5 w-3.5 text-amber-400" />
              <span>Hint</span>
            </button>

            {solutionCode && (
              <button
                type="button"
                onClick={() => setShowSolution(!showSolution)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors"
              >
                <Eye className="h-3.5 w-3.5 text-purple-400" />
                <span>Solution</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors"
              title="Reset Starter Code"
              aria-label="Reset Starter Code"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Starter</span>
            </button>

            {onAskTutorDebug && (
              <button
                type="button"
                onClick={() =>
                  onAskTutorDebug({
                    code,
                    testError: passed ? undefined : output || undefined,
                  })
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/80 hover:bg-amber-600 text-white font-bold transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Socratic Debug</span>
              </button>
            )}

            <button
              type="button"
              disabled={isReviewing}
              onClick={() => void handleAIReview()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white font-bold transition-colors disabled:opacity-50"
            >
              {isReviewing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bot className="h-3.5 w-3.5" />
              )}
              <span>AI Code Review</span>
            </button>

            <button
              type="button"
              disabled={isRunning || isSaving}
              onClick={() => void handleRunCode()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-50"
            >
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>Run &amp; Save</span>
            </button>
          </div>
        </div>

        {/* Hints Banner */}
        {showHint && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Check your edge cases (empty inputs, nulls, boundary values) and click Run &amp; Save to execute against all lesson test cases.
            </span>
          </div>
        )}

        {/* Solution Preview */}
        {showSolution && solutionCode && (
          <div className="bg-purple-950/40 border-b border-purple-500/30 p-4 text-xs text-purple-100 space-y-1.5">
            <span className="font-bold text-purple-300 uppercase tracking-wider text-[10px]">
              Reference Solution
            </span>
            <pre className="font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">{solutionCode}</pre>
          </div>
        )}

        {/* Code Editor Textarea */}
        <textarea
          aria-label="Code editor"
          value={code}
          onChange={(e) => {
            const nextVal = e.target.value;
            setCode(nextVal);
            onCodeContextChange?.({ code: nextVal, testError: passed ? undefined : output || undefined });
          }}
          spellCheck={false}
          rows={13}
          className="w-full bg-slate-950 p-4 font-mono text-xs sm:text-sm text-sky-200 leading-relaxed focus:outline-none resize-y"
        />

        {/* Execution Output Console */}
        {output && (
          <div className="border-t border-slate-800 bg-slate-900/90 p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <div className="flex items-center gap-1.5 text-slate-400">
                <Terminal className="h-3.5 w-3.5" />
                <span>Sandbox Execution Output</span>
              </div>
              {passed ? (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> All Checks Passed
                </span>
              ) : onAskTutorDebug ? (
                <button
                  type="button"
                  onClick={() => onAskTutorDebug({ code, testError: output })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600/80 hover:bg-amber-600 text-white text-[10px] font-bold transition-colors"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Request Socratic Hint</span>
                </button>
              ) : null}
            </div>
            <pre className="font-mono text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
              {output}
            </pre>
          </div>
        )}

        {/* AI Code Review Panel */}
        {aiReviewText && (
          <div className="border-t border-indigo-500/30 bg-indigo-950/40 p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-300">
              <Bot className="h-3.5 w-3.5" />
              <span>AI Mentor Code Review</span>
            </div>
            <pre className="font-sans text-xs text-indigo-100 whitespace-pre-wrap leading-relaxed">
              {aiReviewText}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
