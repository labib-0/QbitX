import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { GitHubService } from "@/services/GitHubService";
import { handleApiError } from "@/server/http/api-error";

const postGitHubSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("connect"),
    username: z.string().min(1).max(80),
  }),
  z.object({
    action: z.literal("sync"),
  }),
  z.object({
    action: z.literal("import_repo"),
    repoId: z.string().min(1),
  }),
  z.object({
    action: z.literal("disconnect"),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const shouldRefresh = searchParams.get("refresh") === "true";

    const existing = await db
      .select()
      .from(schema.githubConnections)
      .where(eq(schema.githubConnections.userId, user.id))
      .limit(1);

    let connection = existing[0] || null;

    if (connection && shouldRefresh) {
      try {
        const snapshot = await GitHubService.fetchProfileAndRepos(connection.githubUsername);
        const [updated] = await db
          .update(schema.githubConnections)
          .set({
            avatarUrl: snapshot.avatarUrl,
            profileUrl: snapshot.profileUrl,
            bio: snapshot.bio,
            publicRepos: snapshot.publicRepos,
            followers: snapshot.followers,
            totalStars: snapshot.totalStars,
            topLanguages: snapshot.topLanguages,
            cachedRepos: snapshot.repos,
            lastSyncedAt: new Date(),
          })
          .where(eq(schema.githubConnections.id, connection.id))
          .returning();
        connection = updated;
      } catch {
        // Keep cached connection on refresh failure
      }
    }

    const portfolioRows = await db
      .select()
      .from(schema.portfolioItems)
      .where(eq(schema.portfolioItems.userId, user.id));

    return NextResponse.json({
      success: true,
      data: {
        connected: Boolean(connection),
        connection,
        portfolioItemsCount: portfolioRows.length,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/github");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = postGitHubSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.githubConnections)
      .where(eq(schema.githubConnections.userId, user.id))
      .limit(1);

    if (validated.action === "disconnect") {
      if (existing.length > 0) {
        await db.delete(schema.githubConnections).where(eq(schema.githubConnections.id, existing[0].id));
      }
      return NextResponse.json({ success: true, data: { connected: false } });
    }

    if (validated.action === "import_repo") {
      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: "Connect a GitHub account first" }, { status: 400 });
      }
      const conn = existing[0];
      const repo = (conn.cachedRepos || []).find(
        (r: { id: string; name: string }) =>
          r.id === validated.repoId || r.name === validated.repoId
      );
      if (!repo) {
        return NextResponse.json({ success: false, error: "Repository not found in synced GitHub repos" }, { status: 404 });
      }

      const importedSet = new Set(conn.importedRepoIds || []);
      const portfolioId = `pf-gh-${user.id}-${repo.id}`.slice(0, 64);

      const existingPf = await db
        .select()
        .from(schema.portfolioItems)
        .where(eq(schema.portfolioItems.id, portfolioId))
        .limit(1);

      const techStack = Array.from(
        new Set([repo.language, ...(repo.topics || [])].filter((x): x is string => Boolean(x)))
      );

      let portfolioItem;
      if (existingPf.length === 0) {
        const [inserted] = await db
          .insert(schema.portfolioItems)
          .values({
            id: portfolioId,
            userId: user.id,
            title: repo.name,
            description: repo.description || `Open-source repository ${repo.fullName} imported from GitHub.`,
            githubUrl: repo.htmlUrl,
            projectUrl: repo.htmlUrl,
            techStack,
            featured: true,
            orderIndex: importedSet.size + 1,
          })
          .returning();
        portfolioItem = inserted;
      } else {
        portfolioItem = existingPf[0];
      }

      importedSet.add(repo.id);
      const [updatedConn] = await db
        .update(schema.githubConnections)
        .set({ importedRepoIds: Array.from(importedSet) })
        .where(eq(schema.githubConnections.id, conn.id))
        .returning();

      return NextResponse.json({
        success: true,
        data: {
          connection: updatedConn,
          portfolioItem,
        },
      });
    }

    // connect or sync
    const targetUsername =
      validated.action === "connect"
        ? validated.username
        : existing[0]?.githubUsername;

    if (!targetUsername) {
      return NextResponse.json({ success: false, error: "No connected GitHub username to sync" }, { status: 400 });
    }

    let snapshot;
    try {
      snapshot = await GitHubService.fetchProfileAndRepos(targetUsername);
    } catch (err: unknown) {
      return NextResponse.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Failed to look up GitHub user",
        },
        { status: 404 }
      );
    }

    const now = new Date();
    let saved;
    if (existing.length === 0) {
      const [inserted] = await db
        .insert(schema.githubConnections)
        .values({
          id: `gh-${user.id}`,
          userId: user.id,
          githubUsername: snapshot.username,
          avatarUrl: snapshot.avatarUrl,
          profileUrl: snapshot.profileUrl,
          bio: snapshot.bio,
          publicRepos: snapshot.publicRepos,
          followers: snapshot.followers,
          totalStars: snapshot.totalStars,
          topLanguages: snapshot.topLanguages,
          cachedRepos: snapshot.repos,
          importedRepoIds: [],
          lastSyncedAt: now,
          createdAt: now,
        })
        .returning();
      saved = inserted;
    } else {
      const [updated] = await db
        .update(schema.githubConnections)
        .set({
          githubUsername: snapshot.username,
          avatarUrl: snapshot.avatarUrl,
          profileUrl: snapshot.profileUrl,
          bio: snapshot.bio,
          publicRepos: snapshot.publicRepos,
          followers: snapshot.followers,
          totalStars: snapshot.totalStars,
          topLanguages: snapshot.topLanguages,
          cachedRepos: snapshot.repos,
          lastSyncedAt: now,
        })
        .where(eq(schema.githubConnections.id, existing[0].id))
        .returning();
      saved = updated;
    }

    // Keep student profile githubUrl synced
    await db
      .update(schema.studentProfiles)
      .set({ githubUrl: snapshot.profileUrl, updatedAt: now })
      .where(eq(schema.studentProfiles.userId, user.id));

    return NextResponse.json({
      success: true,
      data: {
        connected: true,
        connection: saved,
        source: snapshot.source,
        warning: snapshot.warning,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/github");
  }
}
