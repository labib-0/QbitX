import { NextRequest, NextResponse } from "next/server";
import { getServerSession, requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const postGuildActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("join"),
    guildId: z.string().min(1),
  }),
  z.object({
    action: z.literal("leave"),
    guildId: z.string().min(1),
  }),
  z.object({
    action: z.literal("create_post"),
    guildId: z.string().min(1),
    title: z.string().min(3).max(180),
    content: z.string().min(5).max(3000),
  }),
  z.object({
    action: z.literal("reply"),
    postId: z.string().min(1),
    content: z.string().min(1).max(1500),
  }),
  z.object({
    action: z.literal("report"),
    postId: z.string().min(1),
    reason: z.string().min(3).max(500).default("Flagged for community moderation review"),
  }),
]);

const patchPostSchema = z.object({
  postId: z.string().min(1),
  title: z.string().min(3).max(180).optional(),
  content: z.string().min(5).max(3000).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(request.url);
    const guildIdFilter = searchParams.get("guildId")?.trim();

    const allGuilds = await db
      .select()
      .from(schema.guilds)
      .orderBy(asc(schema.guilds.name));

    let joinedGuildIds: string[] = [];
    if (session?.user?.id) {
      const memberships = await db
        .select({ guildId: schema.guildMembers.guildId })
        .from(schema.guildMembers)
        .where(eq(schema.guildMembers.userId, session.user.id));
      joinedGuildIds = memberships.map((m: { guildId: string }) => m.guildId);
    }

    const postRows = guildIdFilter
      ? await db
          .select()
          .from(schema.guildPosts)
          .where(eq(schema.guildPosts.guildId, guildIdFilter))
          .orderBy(desc(schema.guildPosts.createdAt))
          .limit(30)
      : await db
          .select()
          .from(schema.guildPosts)
          .orderBy(desc(schema.guildPosts.createdAt))
          .limit(30);

    const allReplies = await db
      .select()
      .from(schema.guildReplies)
      .orderBy(asc(schema.guildReplies.createdAt));

    const repliesByPost = new Map<string, typeof allReplies>();
    for (const rep of allReplies) {
      const arr = repliesByPost.get(rep.postId) || [];
      arr.push(rep);
      repliesByPost.set(rep.postId, arr);
    }

    const posts = postRows.map((p: typeof schema.guildPosts.$inferSelect) => ({
      ...p,
      replies: repliesByPost.get(p.id) || [],
    }));

    return NextResponse.json({
      success: true,
      data: {
        guilds: allGuilds,
        joinedGuildIds,
        posts,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/community/guilds GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = postGuildActionSchema.parse(body);
    const now = new Date();

    if (validated.action === "join") {
      const guildRows = await db
        .select()
        .from(schema.guilds)
        .where(eq(schema.guilds.id, validated.guildId))
        .limit(1);
      if (guildRows.length === 0) {
        return NextResponse.json({ success: false, error: "Guild not found" }, { status: 404 });
      }

      const existing = await db
        .select()
        .from(schema.guildMembers)
        .where(
          and(
            eq(schema.guildMembers.guildId, validated.guildId),
            eq(schema.guildMembers.userId, user.id)
          )
        )
        .limit(1);

      if (existing.length === 0) {
        await db.insert(schema.guildMembers).values({
          id: `gm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          guildId: validated.guildId,
          userId: user.id,
          role: "member",
          joinedAt: now,
        });
        await db
          .update(schema.guilds)
          .set({ memberCount: sql`${schema.guilds.memberCount} + 1`, updatedAt: now })
          .where(eq(schema.guilds.id, validated.guildId));
      }

      return NextResponse.json({ success: true, joined: true, guildId: validated.guildId });
    }

    if (validated.action === "leave") {
      const existing = await db
        .select()
        .from(schema.guildMembers)
        .where(
          and(
            eq(schema.guildMembers.guildId, validated.guildId),
            eq(schema.guildMembers.userId, user.id)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await db.delete(schema.guildMembers).where(eq(schema.guildMembers.id, existing[0].id));
        await db
          .update(schema.guilds)
          .set({
            memberCount: sql`GREATEST(0, ${schema.guilds.memberCount} - 1)`,
            updatedAt: now,
          })
          .where(eq(schema.guilds.id, validated.guildId));
      }

      return NextResponse.json({ success: true, joined: false, guildId: validated.guildId });
    }

    if (validated.action === "create_post") {
      const guildRows = await db
        .select({ id: schema.guilds.id })
        .from(schema.guilds)
        .where(eq(schema.guilds.id, validated.guildId))
        .limit(1);
      if (guildRows.length === 0) {
        return NextResponse.json({ success: false, error: "Guild not found" }, { status: 404 });
      }

      const [post] = await db
        .insert(schema.guildPosts)
        .values({
          id: `gpost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          guildId: validated.guildId,
          authorId: user.id,
          authorName: user.name,
          authorRole: user.role,
          title: validated.title.trim(),
          content: validated.content.trim(),
          replyCount: 0,
          isReported: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return NextResponse.json({ success: true, data: { ...post, replies: [] } }, { status: 201 });
    }

    if (validated.action === "reply") {
      const posts = await db
        .select()
        .from(schema.guildPosts)
        .where(eq(schema.guildPosts.id, validated.postId))
        .limit(1);
      if (posts.length === 0) {
        return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
      }

      const [reply] = await db
        .insert(schema.guildReplies)
        .values({
          id: `grep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          postId: validated.postId,
          authorId: user.id,
          authorName: user.name,
          content: validated.content.trim(),
          createdAt: now,
        })
        .returning();

      await db
        .update(schema.guildPosts)
        .set({ replyCount: sql`${schema.guildPosts.replyCount} + 1`, updatedAt: now })
        .where(eq(schema.guildPosts.id, validated.postId));

      return NextResponse.json({ success: true, data: reply }, { status: 201 });
    }

    // action === "report" -> integrate directly with Admin Moderation queue
    const targetPosts = await db
      .select()
      .from(schema.guildPosts)
      .where(eq(schema.guildPosts.id, validated.postId))
      .limit(1);
    if (targetPosts.length === 0) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }
    const post = targetPosts[0];

    await db
      .update(schema.guildPosts)
      .set({ isReported: true, updatedAt: now })
      .where(eq(schema.guildPosts.id, post.id));

    const [report] = await db
      .insert(schema.moderationReports)
      .values({
        id: `mod-gpost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetType: "discussion",
        targetId: post.id,
        targetTitle: post.title,
        contentExcerpt: post.content.slice(0, 220),
        reportedUserId: post.authorId,
        reportedUserName: post.authorName,
        reporterId: user.id,
        reporterName: user.name,
        reason: validated.reason,
        severity: "medium",
        status: "pending",
      })
      .returning();

    return NextResponse.json({ success: true, data: report }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/community/guilds POST");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = patchPostSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.guildPosts)
      .where(eq(schema.guildPosts.id, validated.postId))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    const isStaff = ["mentor", "admin", "super_admin"].includes(user.role);
    if (!isStaff && existing[0].authorId !== user.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [updated] = await db
      .update(schema.guildPosts)
      .set({
        ...(validated.title ? { title: validated.title.trim() } : {}),
        ...(validated.content ? { content: validated.content.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.guildPosts.id, validated.postId))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/community/guilds PATCH");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const postId = searchParams.get("postId")?.trim();
    if (!postId) {
      return NextResponse.json({ success: false, error: "postId is required" }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(schema.guildPosts)
      .where(eq(schema.guildPosts.id, postId))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    const isStaff = ["mentor", "admin", "super_admin"].includes(user.role);
    if (!isStaff && existing[0].authorId !== user.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    await db.delete(schema.guildPosts).where(eq(schema.guildPosts.id, postId));
    return NextResponse.json({ success: true, deletedId: postId });
  } catch (error) {
    return handleApiError(error, "/api/community/guilds DELETE");
  }
}
