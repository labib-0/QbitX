export type RealtimeEventType =
  | "notification:new"
  | "message:new"
  | "announcement:new"
  | "session:qa";

export interface RealtimeEventEnvelope<T = Record<string, unknown>> {
  id: string;
  type: RealtimeEventType;
  targetUserId?: string | null;
  targetRole?: string | null;
  lessonId?: string | null;
  payload: T;
  createdAt: string;
}

type Subscriber = (event: RealtimeEventEnvelope) => void;

interface GlobalBrokerStore {
  __qbitx_realtime_subscribers?: Set<Subscriber>;
}

function getSubscriberSet(): Set<Subscriber> {
  const g = globalThis as unknown as GlobalBrokerStore;
  if (!g.__qbitx_realtime_subscribers) {
    g.__qbitx_realtime_subscribers = new Set<Subscriber>();
  }
  return g.__qbitx_realtime_subscribers;
}

export function publishRealtimeEvent<T = Record<string, unknown>>(
  event: Omit<RealtimeEventEnvelope<T>, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  }
): RealtimeEventEnvelope<T> {
  const envelope: RealtimeEventEnvelope<T> = {
    id: event.id || `rt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type: event.type,
    targetUserId: event.targetUserId ?? null,
    targetRole: event.targetRole ?? null,
    lessonId: event.lessonId ?? null,
    payload: event.payload,
    createdAt: event.createdAt || new Date().toISOString(),
  };

  for (const listener of getSubscriberSet()) {
    try {
      listener(envelope as RealtimeEventEnvelope);
    } catch {
      // Ignore failing single subscriber
    }
  }

  return envelope;
}

export function subscribeRealtimeEvents(listener: Subscriber): () => void {
  const subs = getSubscriberSet();
  subs.add(listener);
  return () => {
    subs.delete(listener);
  };
}

export function getRealtimeSubscriberCount(): number {
  return getSubscriberSet().size;
}

export function formatSseFrame(eventName: string, data: unknown, id?: string): string {
  const lines: string[] = [];
  if (id) lines.push(`id: ${id}`);
  lines.push(`event: ${eventName}`);
  lines.push(`data: ${JSON.stringify(data)}`);
  return `${lines.join("\n")}\n\n`;
}

export function eventMatchesRecipient(
  event: RealtimeEventEnvelope,
  user: { id: string; role: string },
  lessonIdFilter?: string | null
): boolean {
  if (event.targetUserId && event.targetUserId !== user.id) {
    return false;
  }

  if (event.targetRole && event.targetRole !== "all" && event.targetRole !== "cohort") {
    if (event.targetRole === "students" && user.role !== "student") return false;
    if (event.targetRole === "mentors" && user.role !== "mentor") return false;
    if (
      event.targetRole !== "students" &&
      event.targetRole !== "mentors" &&
      event.targetRole !== user.role
    ) {
      return false;
    }
  }

  if (
    event.type === "session:qa" &&
    lessonIdFilter &&
    event.lessonId &&
    event.lessonId !== lessonIdFilter
  ) {
    return false;
  }

  return true;
}
