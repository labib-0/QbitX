"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeEventEnvelope, RealtimeEventType } from "@/server/realtime/broker";

interface UseRealtimeEventsOptions {
  eventTypes?: RealtimeEventType[];
  lessonId?: string;
  enabled?: boolean;
  pollFallbackMs?: number;
  onEvent: (event: RealtimeEventEnvelope) => void;
  onPollFallback?: () => void;
}

export type RealtimeConnectionStatus = "connecting" | "live" | "polling" | "closed";

const DEFAULT_TYPES: RealtimeEventType[] = [
  "notification:new",
  "message:new",
  "announcement:new",
  "session:qa",
];

export function useRealtimeEvents({
  eventTypes = DEFAULT_TYPES,
  lessonId,
  enabled = true,
  pollFallbackMs = 20_000,
  onEvent,
  onPollFallback,
}: UseRealtimeEventsOptions) {
  const [status, setStatus] = useState<RealtimeConnectionStatus>("connecting");
  const onEventRef = useRef(onEvent);
  const onPollRef = useRef(onPollFallback);
  const typesKey = eventTypes.join(",");

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onPollRef.current = onPollFallback;
  }, [onPollFallback]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    const supported = typeof EventSource !== "undefined";
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;
    let attempt = 0;

    const watchedTypes = typesKey
      ? (typesKey.split(",") as RealtimeEventType[])
      : DEFAULT_TYPES;

    const startPollingFallback = () => {
      if (pollTimer || !onPollRef.current) return;
      pollTimer = setInterval(() => {
        if (!disposed && document.visibilityState === "visible") {
          onPollRef.current?.();
        }
      }, pollFallbackMs);
    };

    const stopPollingFallback = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const closeSource = () => {
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      if (document.visibilityState === "hidden") {
        setStatus("polling");
        return;
      }

      if (!supported) {
        setStatus("polling");
        startPollingFallback();
        return;
      }

      setStatus("connecting");
      const streamUrl = lessonId
        ? `/api/realtime/stream?lessonId=${encodeURIComponent(lessonId)}`
        : "/api/realtime/stream";

      eventSource = new EventSource(streamUrl);

      eventSource.addEventListener("connected", () => {
        if (disposed) return;
        attempt = 0;
        setStatus("live");
        stopPollingFallback();
      });

      for (const evtType of watchedTypes) {
        eventSource.addEventListener(evtType, (rawEvt) => {
          if (disposed) return;
          try {
            const parsed = JSON.parse((rawEvt as MessageEvent<string>).data) as RealtimeEventEnvelope;
            onEventRef.current(parsed);
          } catch {
            // Ignore malformed SSE payload
          }
        });
      }

      eventSource.onerror = () => {
        if (disposed) return;
        closeSource();
        setStatus("polling");
        startPollingFallback();

        const backoffMs = Math.min(30_000, 1000 * Math.pow(2, attempt));
        attempt += 1;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          connect();
        }, backoffMs);
      };
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        closeSource();
        setStatus("polling");
        startPollingFallback();
      } else {
        stopPollingFallback();
        attempt = 0;
        connect();
      }
    };

    const initTimer = setTimeout(() => connect(), 0);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      disposed = true;
      clearTimeout(initTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      stopPollingFallback();
      closeSource();
    };
  }, [enabled, lessonId, pollFallbackMs, typesKey]);

  return { status };
}
