"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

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
}

const QuickChatContext = createContext<QuickChatContextValue | undefined>(undefined);

export function QuickChatProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>(undefined);
  const [requestedThreadId, setRequestedThreadId] = useState<string | undefined>(undefined);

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

  const value = useMemo(
    () => ({
      isOpen,
      initialPrompt,
      requestedThreadId,
      openQuickChat,
      closeQuickChat,
      toggleQuickChat,
      clearInitialPrompt,
    }),
    [isOpen, initialPrompt, requestedThreadId, openQuickChat, closeQuickChat, toggleQuickChat, clearInitialPrompt]
  );

  return <QuickChatContext.Provider value={value}>{children}</QuickChatContext.Provider>;
}

export function useQuickChat(): QuickChatContextValue {
  const ctx = useContext(QuickChatContext);
  if (!ctx) {
    throw new Error("useQuickChat must be used within QuickChatProvider");
  }
  return ctx;
}
