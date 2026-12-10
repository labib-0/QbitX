import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { publishRealtimeEvent } from "@/server/realtime/broker";

const sendMessageSchema = z.object({
  recipientId: z.string().min(1),
  content: z.string().min(1).max(2000),
});

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const peerId = searchParams.get("peerId")?.trim();

    const allMessages = await db
      .select()
      .from(schema.directMessages)
      .where(
        or(
          eq(schema.directMessages.senderId, user.id),
          eq(schema.directMessages.recipientId, user.id)
        )
      )
      .orderBy(asc(schema.directMessages.createdAt));

    // Discover contacts based on role so users can start new threads seamlessly
    const targetRoles = user.role === "student" ? ["mentor", "admin", "super_admin"] : ["student"];
    const contacts = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        role: schema.users.role,
        image: schema.users.image,
      })
      .from(schema.users)
      .where(inArray(schema.users.role, targetRoles))
      .orderBy(asc(schema.users.name));

    // Group into threads keyed by peer user ID
    const threadMap = new Map<
      string,
      {
        peerId: string;
        peerName: string;
        peerRole: string;
        peerImage?: string | null;
        lastMessage: string;
        lastAt: Date;
        unreadCount: number;
        messages: typeof allMessages;
      }
    >();

    for (const c of contacts) {
      threadMap.set(c.id, {
        peerId: c.id,
        peerName: c.name,
        peerRole: c.role,
        peerImage: c.image,
        lastMessage: "",
        lastAt: new Date(0),
        unreadCount: 0,
        messages: [],
      });
    }

    for (const msg of allMessages) {
      const isMeSender = msg.senderId === user.id;
      const otherId = isMeSender ? msg.recipientId : msg.senderId;
      const otherName = isMeSender ? msg.recipientName : msg.senderName;
      const otherRole = isMeSender ? (user.role === "student" ? "mentor" : "student") : msg.senderRole;

      if (!threadMap.has(otherId)) {
        threadMap.set(otherId, {
          peerId: otherId,
          peerName: otherName,
          peerRole: otherRole,
          lastMessage: "",
          lastAt: new Date(0),
          unreadCount: 0,
          messages: [],
        });
      }

      const thread = threadMap.get(otherId)!;
      thread.messages.push(msg);
      thread.lastMessage = msg.content;
      thread.lastAt = msg.createdAt;
      if (!isMeSender && !msg.isRead) {
        thread.unreadCount += 1;
      }
    }

    if (peerId) {
      const selected = threadMap.get(peerId);
      if (selected && selected.unreadCount > 0) {
        await db
          .update(schema.directMessages)
          .set({ isRead: true })
          .where(
            and(
              eq(schema.directMessages.recipientId, user.id),
              eq(schema.directMessages.senderId, peerId)
            )
          );
        selected.unreadCount = 0;
      }
    }

    const threads = Array.from(threadMap.values()).sort(
      (a, b) => b.lastAt.getTime() - a.lastAt.getTime()
    );

    return NextResponse.json({
      success: true,
      data: {
        currentUser: { id: user.id, name: user.name, role: user.role },
        threads,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/mentor/messages");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = sendMessageSchema.parse(body);

    const recipients = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        role: schema.users.role,
      })
      .from(schema.users)
      .where(eq(schema.users.id, validated.recipientId))
      .limit(1);

    if (recipients.length === 0) {
      return NextResponse.json({ success: false, error: "Recipient not found" }, { status: 404 });
    }

    const recipient = recipients[0];
    const threadId = [user.id, recipient.id].sort().join("::");

    const [created] = await db
      .insert(schema.directMessages)
      .values({
        id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        threadId,
        senderId: user.id,
        senderName: user.name,
        senderRole: user.role,
        recipientId: recipient.id,
        recipientName: recipient.name,
        content: validated.content.trim(),
        isRead: false,
      })
      .returning();

    const [notifRow] = await db
      .insert(schema.notifications)
      .values({
        id: `notif-dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: recipient.id,
        title: `New message from ${user.name}`,
        message: validated.content.trim().slice(0, 120),
        type: "info",
        linkUrl: recipient.role === "student" ? "/student/dashboard" : "/mentor/messages",
        isRead: false,
      })
      .returning();

    publishRealtimeEvent({
      type: "message:new",
      targetUserId: recipient.id,
      payload: created,
    });
    publishRealtimeEvent({
      type: "message:new",
      targetUserId: user.id,
      payload: created,
    });
    if (notifRow) {
      publishRealtimeEvent({
        type: "notification:new",
        targetUserId: recipient.id,
        payload: {
          id: notifRow.id,
          title: notifRow.title,
          description: notifRow.message,
          type: notifRow.type,
          read: notifRow.isRead,
          time: notifRow.createdAt.toISOString(),
        },
      });
    }

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/mentor/messages");
  }
}
