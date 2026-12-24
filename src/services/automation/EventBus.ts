/**
 * src/services/automation/EventBus.ts
 * Unified Publisher/Subscriber event bus for QbitX platform & workflow automation actions.
 */

import type { EventPayload, EventType } from "@/types/automation";

export type EventListener = (event: EventPayload) => Promise<void> | void;

export class EventBus {
  private static listeners: Map<EventType | "*", EventListener[]> = new Map();

  /**
   * Subscribe to a platform event type (or "*" wildcard for all events).
   * Returns an unsubscribe cleanup callback.
   */
  static subscribe(eventType: EventType | "*", listener: EventListener): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, []);
    }
    const list = this.listeners.get(eventType)!;
    if (!list.includes(listener)) {
      list.push(listener);
    }

    return () => {
      const current = this.listeners.get(eventType);
      if (!current) return;
      this.listeners.set(
        eventType,
        current.filter((item) => item !== listener)
      );
    };
  }

  static clearListeners(eventType?: EventType | "*"): void {
    if (eventType) {
      this.listeners.delete(eventType);
      return;
    }
    this.listeners.clear();
  }

  static getSubscriberCount(eventType?: EventType | "*"): number {
    if (eventType) {
      return (this.listeners.get(eventType) || []).length;
    }
    let total = 0;
    for (const arr of this.listeners.values()) {
      total += arr.length;
    }
    return total;
  }

  /**
   * Publish a platform event to matching & wildcard subscribers sequentially.
   */
  static async publish(
    event: Omit<EventPayload, "eventId" | "timestamp">
  ): Promise<EventPayload> {
    const fullEvent: EventPayload = {
      ...event,
      eventId: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
    };

    const targetedListeners = this.listeners.get(event.eventType) || [];
    const wildcardListeners = this.listeners.get("*") || [];
    const combined = [...targetedListeners, ...wildcardListeners];

    for (const listener of combined) {
      try {
        await listener(fullEvent);
      } catch (error) {
        console.error(`[EventBus] Error handling event ${event.eventType}:`, error);
      }
    }

    return fullEvent;
  }
}
