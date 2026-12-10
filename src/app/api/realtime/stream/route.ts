import { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { db, schema } from "@/server/db";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import {
  eventMatchesRecipient,
  formatSseFrame,
  subscribeRealtimeEvents,
  type RealtimeEventEnvelope,
} from "@/server/realtime/broker";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const lessonIdFilter = searchParams.get("lessonId")?.trim() || null;

    const encoder = new TextEncoder();
    const seenIds = new Set<string>();
    let lastWatermark = new Date();
    let closed = false;
    let unsubscribe: (() => void) | null = null;
    let dbPollTimer: ReturnType<typeof setInterval> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      if (dbPollTimer) {
        clearInterval(dbPollTimer);
        dbPollTimer = null;
      }
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const enqueueText = (raw: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(raw));
          } catch {
            cleanup();
          }
        };

        const emitEnvelope = (env: RealtimeEventEnvelope) => {
          if (seenIds.has(env.id)) return;
          if (!eventMatchesRecipient(env, user, lessonIdFilter)) return;
          seenIds.add(env.id);
          if (seenIds.size > 500) {
            const firstKey = seenIds.values().next().value;
            if (firstKey) seenIds.delete(firstKey);
          }
          enqueueText(formatSseFrame(env.type, env, env.id));
        };

        enqueueText(
          formatSseFrame("connected", {
            status: "connected",
            userId: user.id,
            role: user.role,
            connectedAt: lastWatermark.toISOString(),
          })
        );

        unsubscribe = subscribeRealtimeEvents(emitEnvelope);

        // Short-interval DB change check for cross-worker / serverless consistency
        dbPollTimer = setInterval(async () => {
          if (closed) return;
          const nextWatermark = new Date();
          try {
            const [newNotifs, newMsgs, newAnns] = await Promise.all([
              db
                .select()
                .from(schema.notifications)
                .where(
                  and(
                    eq(schema.notifications.userId, user.id),
                    gt(schema.notifications.createdAt, lastWatermark)
                  )
                )
                .orderBy(desc(schema.notifications.createdAt))
                .limit(10),
              db
                .select()
                .from(schema.directMessages)
                .where(
                  and(
                    eq(schema.directMessages.recipientId, user.id),
                    gt(schema.directMessages.createdAt, lastWatermark)
                  )
                )
                .orderBy(desc(schema.directMessages.createdAt))
                .limit(10),
              db
                .select()
                .from(schema.announcements)
                .where(
                  and(
                    gt(schema.announcements.createdAt, lastWatermark),
                    inArray(schema.announcements.audience, [
                      "all",
                      user.role === "student" ? "students" : "mentors",
                      "cohort",
                    ])
                  )
                )
                .orderBy(desc(schema.announcements.createdAt))
                .limit(5),
            ]);

            for (const n of newNotifs) {
              emitEnvelope({
                id: `notif-${n.id}`,
                type: "notification:new",
                targetUserId: user.id,
                payload: {
                  id: n.id,
                  title: n.title,
                  description: n.message,
                  type: n.type,
                  read: n.isRead,
                  time: n.createdAt.toISOString(),
                },
                createdAt: n.createdAt.toISOString(),
              });
            }

            for (const m of newMsgs) {
              emitEnvelope({
                id: `dm-${m.id}`,
                type: "message:new",
                targetUserId: user.id,
                payload: {
                  id: m.id,
                  senderId: m.senderId,
                  senderName: m.senderName,
                  recipientId: m.recipientId,
                  content: m.content,
                  createdAt: m.createdAt.toISOString(),
                },
                createdAt: m.createdAt.toISOString(),
              });
            }

            for (const a of newAnns) {
              emitEnvelope({
                id: `ann-${a.id}`,
                type: "announcement:new",
                targetRole: a.audience,
                payload: {
                  id: a.id,
                  title: a.title,
                  message: a.message,
                  authorName: a.authorName,
                  priority: a.priority,
                  isPinned: a.isPinned,
                  createdAt: a.createdAt.toISOString(),
                },
                createdAt: a.createdAt.toISOString(),
              });
            }

            if (lessonIdFilter) {
              const newQs = await db
                .select()
                .from(schema.workspaceDiscussions)
                .where(
                  and(
                    eq(schema.workspaceDiscussions.lessonId, lessonIdFilter),
                    gt(schema.workspaceDiscussions.createdAt, lastWatermark)
                  )
                )
                .orderBy(desc(schema.workspaceDiscussions.createdAt))
                .limit(10);

              for (const q of newQs) {
                emitEnvelope({
                  id: `qa-${q.id}`,
                  type: "session:qa",
                  lessonId: q.lessonId,
                  payload: {
                    id: q.id,
                    authorName: q.authorName,
                    title: q.title,
                    content: q.content,
                    createdAt: q.createdAt.toISOString(),
                  },
                  createdAt: q.createdAt.toISOString(),
                });
              }
            }

            lastWatermark = nextWatermark;
          } catch {
            // Keep stream open transparently on transient DB poll errors
          }
        }, 3500);

        heartbeatTimer = setInterval(() => {
          enqueueText(`: heartbeat ${Date.now()}\n\n`);
        }, 15000);

        request.signal.addEventListener("abort", cleanup);
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/realtime/stream GET");
  }
}
