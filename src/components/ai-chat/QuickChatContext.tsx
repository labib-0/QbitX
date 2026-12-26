"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { useAuth } from "@/context/authContext";
import { BYOKSettingsModal } from "./BYOKSettingsModal";
import { fetchByokSummary, switchByokMode } from "./chat-api";
import {
  DEFAULT_BYOK_PROVIDERS,
  type ByokProviderOption,
  type UserByokSummary,
} from "./types";

interface QuickChatOpenOptions {
  initialPrompt?: string;
  threadId?: string;
}

interface QuickChatContextValue {
  isOpen: boolean;
  initialPrompt?: string;
  requestedThreadId?: string;
  openQuickChat: (options?: QuickChatOpenOptions) => void;
  closeQuickChat: () => void;
  toggleQuickChat: () => void;
  clearInitialPrompt: () => void;
  byokSummary: UserByokSummary | null;
  byokProviders: ByokProviderOption[];
  byokLoading: boolean;
  isByokModalOpen: boolean;
  openByokModal: () => void;
  closeByokModal: () => void;
  ensureByokLoaded: () => void;
  refreshByokSummary: () => Promise<void>;
  applyByokSummary: (next: UserByokSummary) => void;
  switchToPlatformDefault: () => Promise<UserByokSummary | null>;
}

const QuickChatContext = createContext<QuickChatContextValue | undefined>(undefined);

export function QuickChatProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [isOpen, setIsOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>(undefined);
  const [requestedThreadId, setRequestedThreadId] = useState<string | undefined>(undefined);

  const [byokState, setByokState] = useState<{
    userId: string;
    summary: UserByokSummary;
  } | null>(null);
  const [byokProviders, setByokProviders] =
    useState<ByokProviderOption[]>(DEFAULT_BYOK_PROVIDERS);
  const [byokLoading, setByokLoading] = useState(false);
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);

  const byokSummary =
    userId && byokState?.userId === userId ? byokState.summary : null;
  const effectiveModalOpen = Boolean(userId) && isByokModalOpen;

  const openQuickChat = useCallback((options?: QuickChatOpenOptions) => {
    if (options?.initialPrompt !== undefined) {
      setInitialPrompt(options.initialPrompt);
    }
    if (options?.threadId !== undefined) {
      setRequestedThreadId(options.threadId);
    }
    setIsOpen(true);
  }, []);

  const closeQuickChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleQuickChat = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const clearInitialPrompt = useCallback(() => {
    setInitialPrompt(undefined);
  }, []);

  const refreshByokSummary = useCallback(async () => {
    if (authLoading || !userId) return;
    setByokLoading(true);
    try {
      const { summary, providers } = await fetchByokSummary();
      setByokState({ userId, summary });
      if (providers.length > 0) setByokProviders(providers);
    } catch {
      // keep clean platform default badge if transient error
    } finally {
      setByokLoading(false);
    }
  }, [authLoading, userId]);

  const ensureByokLoaded = useCallback(() => {
    if (authLoading || !userId) return;
    if (byokState?.userId === userId || byokLoading) return;
    void refreshByokSummary();
  }, [authLoading, userId, byokState?.userId, byokLoading, refreshByokSummary]);

  const openByokModal = useCallback(() => {
    if (!userId) return;
    setIsByokModalOpen(true);
    void refreshByokSummary();
  }, [userId, refreshByokSummary]);

  const closeByokModal = useCallback(() => {
    setIsByokModalOpen(false);
  }, []);

  const applyByokSummary = useCallback(
    (next: UserByokSummary) => {
      if (!userId) return;
      setByokState({ userId, summary: next });
    },
    [userId]
  );

  const switchToPlatformDefault = useCallback(async (): Promise<UserByokSummary | null> => {
    if (!userId) return null;
    const updated = await switchByokMode({ mode: "platform" });
    setByokState({ userId, summary: updated });
    return updated;
  }, [userId]);

  const value = useMemo(
    () => ({
      isOpen,
      initialPrompt,
      requestedThreadId,
      openQuickChat,
      closeQuickChat,
      toggleQuickChat,
      clearInitialPrompt,
      byokSummary,
      byokProviders,
      byokLoading,
      isByokModalOpen: effectiveModalOpen,
      openByokModal,
      closeByokModal,
      ensureByokLoaded,
      refreshByokSummary,
      applyByokSummary,
      switchToPlatformDefault,
    }),
    [
      isOpen,
      initialPrompt,
      requestedThreadId,
      openQuickChat,
      closeQuickChat,
      toggleQuickChat,
      clearInitialPrompt,
      byokSummary,
      byokProviders,
      byokLoading,
      effectiveModalOpen,
      openByokModal,
      closeByokModal,
      ensureByokLoaded,
      refreshByokSummary,
      applyByokSummary,
      switchToPlatformDefault,
    ]
  );

  return (
    <QuickChatContext.Provider value={value}>
      {children}
      {userId ? (
        <BYOKSettingsModal
          isOpen={effectiveModalOpen}
          onClose={closeByokModal}
          summary={byokSummary}
          providers={byokProviders}
          loading={byokLoading}
          onSummaryChange={applyByokSummary}
        />
      ) : null}
    </QuickChatContext.Provider>
  );
}

export function useQuickChat(): QuickChatContextValue {
  const ctx = useContext(QuickChatContext);
  if (!ctx) {
    throw new Error("useQuickChat must be used within QuickChatProvider");
  }
  return ctx;
}
