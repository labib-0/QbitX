"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteByokKey,
  saveByokKey,
  switchByokMode,
  testByokKey,
} from "./chat-api";
import {
  DEFAULT_BYOK_PROVIDERS,
  type ByokProviderId,
  type ByokProviderOption,
  type UserByokSummary,
} from "./types";

interface BYOKSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  summary: UserByokSummary | null;
  providers: ByokProviderOption[];
  loading?: boolean;
  onSummaryChange: (next: UserByokSummary) => void;
}

export function BYOKSettingsModal(props: BYOKSettingsModalProps) {
  if (!props.isOpen) return null;
  return (
    <BYOKSettingsModalContent
      onClose={props.onClose}
      summary={props.summary}
      providers={props.providers}
      loading={props.loading}
      onSummaryChange={props.onSummaryChange}
    />
  );
}

function getInitialModelState(
  providerMeta: ByokProviderOption,
  existingModel: string | null | undefined
): { selectedModel: string; customModel: string; useCustomModel: boolean } {
  const trimmed = existingModel?.trim() || "";
  if (trimmed && !providerMeta.models.includes(trimmed)) {
    return { selectedModel: "__custom__", customModel: trimmed, useCustomModel: true };
  }
  return {
    selectedModel: trimmed || providerMeta.defaultModel,
    customModel: "",
    useCustomModel: false,
  };
}

function BYOKSettingsModalContent({
  onClose,
  summary,
  providers,
  loading = false,
  onSummaryChange,
}: Omit<BYOKSettingsModalProps, "isOpen">) {
  const catalog = providers.length > 0 ? providers : DEFAULT_BYOK_PROVIDERS;
  const activeMode = summary?.mode ?? "platform";
  const initialProvider: ByokProviderId = summary?.activeProvider ?? "openai";
  const initialProviderMeta =
    catalog.find((p) => p.id === initialProvider) ?? catalog[0];
  const initialSaved =
    summary?.savedProviders.find((p) => p.provider === initialProvider) ?? null;
  const initialModelState = getInitialModelState(
    initialProviderMeta,
    initialSaved?.preferredModel
  );

  const [panelMode, setPanelMode] = useState<"platform" | "byok">(activeMode);
  const [selectedProvider, setSelectedProvider] = useState<ByokProviderId>(initialProvider);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [selectedModel, setSelectedModel] = useState(initialModelState.selectedModel);
  const [customModel, setCustomModel] = useState(initialModelState.customModel);
  const [useCustomModel, setUseCustomModel] = useState(initialModelState.useCustomModel);
  const [replacingExisting, setReplacingExisting] = useState(false);

  const [busyAction, setBusyAction] = useState<
    null | "mode" | "save" | "test" | "test-saved" | "activate" | "delete"
  >(null);
  const [statusNotice, setStatusNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const currentProviderMeta =
    catalog.find((p) => p.id === selectedProvider) ?? catalog[0];
  const savedForSelected =
    summary?.savedProviders.find((p) => p.provider === selectedProvider) ?? null;

  const resolvedModel = useCustomModel
    ? customModel.trim() || currentProviderMeta.defaultModel
    : selectedModel || currentProviderMeta.defaultModel;

  const handleSwitchProviderTab = (provId: ByokProviderId) => {
    const meta = catalog.find((p) => p.id === provId) ?? catalog[0];
    const saved = summary?.savedProviders.find((s) => s.provider === provId) ?? null;
    const modelState = getInitialModelState(meta, saved?.preferredModel);

    setSelectedProvider(provId);
    setSelectedModel(modelState.selectedModel);
    setCustomModel(modelState.customModel);
    setUseCustomModel(modelState.useCustomModel);
    setReplacingExisting(false);
    setApiKeyInput("");
    setShowKeyInput(false);
    setStatusNotice(null);
  };

  const handleSelectPlatform = async () => {
    setPanelMode("platform");
    if (activeMode === "platform") return;
    setBusyAction("mode");
    setStatusNotice(null);
    try {
      const updated = await switchByokMode({ mode: "platform" });
      onSummaryChange(updated);
      setStatusNotice({
        tone: "success",
        text: "Switched to Platform Default Gemini (3.5 Flash-Lite). Saved keys remain encrypted.",
      });
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not switch to Platform Gemini.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAndUse = async () => {
    const trimmed = apiKeyInput.trim();
    if (trimmed.length < 8) {
      setStatusNotice({
        tone: "error",
        text: "Enter a valid API key (at least 8 characters).",
      });
      return;
    }

    setBusyAction("save");
    setStatusNotice(null);
    try {
      const updated = await saveByokKey({
        provider: selectedProvider,
        apiKey: trimmed,
        preferredModel: resolvedModel,
        activate: true,
      });
      onSummaryChange(updated);
      setApiKeyInput("");
      setShowKeyInput(false);
      setReplacingExisting(false);
      setStatusNotice({
        tone: "success",
        text: `${currentProviderMeta.fullName} key encrypted and activated for your account.`,
      });
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save API key.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestUnsaved = async () => {
    const trimmed = apiKeyInput.trim();
    if (trimmed.length < 8) {
      setStatusNotice({
        tone: "error",
        text: "Enter an API key first to test the connection.",
      });
      return;
    }

    setBusyAction("test");
    setStatusNotice(null);
    try {
      const res = await testByokKey({
        provider: selectedProvider,
        apiKey: trimmed,
        model: resolvedModel,
      });
      setStatusNotice({
        tone: res.ok ? "success" : "error",
        text: res.message,
      });
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Connection test failed.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestSaved = async () => {
    setBusyAction("test-saved");
    setStatusNotice(null);
    try {
      const res = await testByokKey({
        provider: selectedProvider,
        useSaved: true,
        model: savedForSelected?.preferredModel || currentProviderMeta.defaultModel,
      });
      setStatusNotice({
        tone: res.ok ? "success" : "error",
        text: res.message,
      });
      if (summary) {
        onSummaryChange({
          ...summary,
          savedProviders: summary.savedProviders.map((p) =>
            p.provider === selectedProvider
              ? {
                  ...p,
                  lastTestedAt: new Date().toISOString(),
                  lastTestStatus: res.ok ? "valid" : "invalid",
                }
              : p
          ),
        });
      }
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Saved key test failed.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleActivateSaved = async () => {
    setBusyAction("activate");
    setStatusNotice(null);
    try {
      const updated = await switchByokMode({
        mode: "byok",
        provider: selectedProvider,
        preferredModel: savedForSelected?.preferredModel || currentProviderMeta.defaultModel,
      });
      onSummaryChange(updated);
      setStatusNotice({
        tone: "success",
        text: `Now using your saved ${currentProviderMeta.fullName} key.`,
      });
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not activate saved key.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteSaved = async () => {
    setBusyAction("delete");
    setStatusNotice(null);
    try {
      const updated = await deleteByokKey(selectedProvider);
      onSummaryChange(updated);
      setReplacingExisting(false);
      setStatusNotice({
        tone: "success",
        text: `${currentProviderMeta.fullName} key permanently removed.${
          updated.mode === "platform" ? " Reverted to Platform Default Gemini." : ""
        }`,
      });
    } catch (err) {
      setStatusNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not remove saved key.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const showKeyForm = !savedForSelected || replacingExisting;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="AI Provider and BYOK Key Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl custom-scrollbar">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
              <KeyRound className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                AI Provider &amp; API Key
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Use QbitX&apos;s built-in Gemini or bring your own API key.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI API key settings"
            className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Top Mode Toggle: 2 Clean Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSelectPlatform()}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                panelMode === "platform" && activeMode === "platform"
                  ? "border-sky-500 bg-sky-50/70 dark:bg-sky-500/10"
                  : panelMode === "platform"
                  ? "border-sky-300 dark:border-sky-600 bg-sky-50/40 dark:bg-sky-500/5"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                  Platform Default (Gemini)
                </span>
                {activeMode === "platform" && (
                  <span className="h-4 w-4 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Built-in QbitX Gemini 3.5 Flash-Lite. Free, ready immediately.
              </p>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setPanelMode("byok")}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                panelMode === "byok" && activeMode === "byok"
                  ? "border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10"
                  : panelMode === "byok"
                  ? "border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/70"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Bring Your Own Key (BYOK)
                </span>
                {activeMode === "byok" && (
                  <span className="h-4 w-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Use your own Gemini, OpenAI, Claude, DeepSeek, or Kimi key.
              </p>
            </button>
          </div>

          {loading && !summary && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-600" />
              <span>Loading encrypted key status...</span>
            </div>
          )}

          {/* Status Feedback Banner */}
          {statusNotice && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                statusNotice.tone === "success"
                  ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  : "border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              {statusNotice.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed break-words">{statusNotice.text}</span>
            </div>
          )}

          {/* Provider Selector & Key Manager */}
          {panelMode === "byok" && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-4">
              {/* Provider Pills */}
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="BYOK Providers">
                {catalog.map((prov) => {
                  const hasSaved = summary?.savedProviders.some(
                    (s) => s.provider === prov.id
                  );
                  const isSelected = selectedProvider === prov.id;
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => handleSwitchProviderTab(prov.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        isSelected
                          ? "bg-white dark:bg-slate-800 border-sky-500 text-slate-900 dark:text-slate-100 shadow-xs"
                          : "bg-white/70 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                      }`}
                    >
                      {hasSaved && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
                          aria-label="Key saved"
                        />
                      )}
                      <span>{prov.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Saved Key Summary Card */}
              {savedForSelected && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                          Saved: {savedForSelected.keyHint}
                        </span>
                        {savedForSelected.isActive ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                            Active
                          </span>
                        ) : null}
                        {savedForSelected.lastTestStatus === "valid" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            Verified
                          </span>
                        )}
                        {savedForSelected.lastTestStatus === "invalid" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300">
                            Test failed
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Model:{" "}
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {savedForSelected.preferredModel || currentProviderMeta.defaultModel}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!savedForSelected.isActive && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleActivateSaved()}
                        className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                      >
                        {busyAction === "activate" ? "Switching..." : "Use This Key"}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleTestSaved()}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {busyAction === "test-saved" ? "Testing..." : "Test Saved Key"}
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setReplacingExisting((v) => !v)}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {replacingExisting ? "Cancel Replace" : "Replace Key"}
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleDeleteSaved()}
                      className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 text-xs font-medium text-red-600 dark:text-red-400 inline-flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{busyAction === "delete" ? "Removing..." : "Remove Key"}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Add / Replace Key Form */}
              {showKeyForm && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="byok-api-key-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {currentProviderMeta.fullName} API Key
                    </label>
                    <div className="relative">
                      <input
                        id="byok-api-key-input"
                        type={showKeyInput ? "text" : "password"}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder={currentProviderMeta.placeholder}
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKeyInput((v) => !v)}
                        aria-label={showKeyInput ? "Hide API key" : "Show API key"}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showKeyInput ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="byok-model-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Model
                    </label>
                    <select
                      id="byok-model-select"
                      value={useCustomModel ? "__custom__" : selectedModel}
                      onChange={(e) => {
                        if (e.target.value === "__custom__") {
                          setUseCustomModel(true);
                        } else {
                          setUseCustomModel(false);
                          setSelectedModel(e.target.value);
                        }
                      }}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                    >
                      {currentProviderMeta.models.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                      <option value="__custom__">Custom model...</option>
                    </select>
                    {useCustomModel && (
                      <input
                        type="text"
                        value={customModel}
                        onChange={(e) => setCustomModel(e.target.value)}
                        placeholder={currentProviderMeta.defaultModel}
                        aria-label="Custom model identifier"
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyAction !== null || !apiKeyInput.trim()}
                      onClick={() => void handleTestUnsaved()}
                      className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                    >
                      {busyAction === "test" && (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Test Connection</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null || !apiKeyInput.trim()}
                      onClick={() => void handleSaveAndUse()}
                      className="h-9 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      {busyAction === "save" && (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Save &amp; Use Key</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Compact Security & Privacy Footnote */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Keys are encrypted with AES-256-GCM on the server, scoped strictly to your account, never returned in API responses, and never used for RAG embeddings.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
