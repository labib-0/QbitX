import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth/session";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimit, attachRateLimitHeaders, checkRateLimit } from "@/server/http/rate-limit";
import { getStorageProvider } from "@/server/storage";

const ALLOWED_MIME_TYPES = new Map<string, { ext: string; maxBytes: number }>([
  ["image/png", { ext: "png", maxBytes: 5 * 1024 * 1024 }],
  ["image/jpeg", { ext: "jpg", maxBytes: 5 * 1024 * 1024 }],
  ["image/webp", { ext: "webp", maxBytes: 5 * 1024 * 1024 }],
  ["image/gif", { ext: "gif", maxBytes: 5 * 1024 * 1024 }],
  ["application/pdf", { ext: "pdf", maxBytes: 10 * 1024 * 1024 }],
]);

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

function verifyFileMagicBytes(bytes: Buffer, mimeType: string): boolean {
  if (bytes.length < 4) return false;
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    return bytes.subarray(0, 4).toString("ascii") === "GIF8";
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mimeType === "application/pdf") {
    return bytes.subarray(0, 4).toString("ascii") === "%PDF";
  }
  return false;
}

function sanitizeBaseName(originalName: string): string {
  const base = path.basename(originalName, path.extname(originalName));
  const cleaned = base.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return cleaned || "asset";
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fileParam = searchParams.get("file");

    if (fileParam) {
      const safeFile = path.basename(fileParam);
      if (safeFile !== fileParam || safeFile.includes("..")) {
        return NextResponse.json({ success: false, error: "Invalid filename" }, { status: 400 });
      }

      const ext = path.extname(safeFile).toLowerCase();
      const contentType = CONTENT_TYPE_BY_EXT[ext];
      if (!contentType) {
        return NextResponse.json({ success: false, error: "Unsupported file type" }, { status: 400 });
      }

      const storage = getStorageProvider();
      const data = await storage.get(safeFile);
      if (data) {
        return new NextResponse(new Uint8Array(data), {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      }

      return NextResponse.json({ success: false, error: "File not found" }, { status: 404 });
    }

    const { user } = await requireUser();
    const courseId = searchParams.get("courseId");
    const category = searchParams.get("category");

    const conditions = [];
    if (!["admin", "super_admin", "mentor"].includes(user.role)) {
      conditions.push(eq(schema.uploadedAssets.uploaderId, user.id));
    }
    if (courseId) {
      conditions.push(eq(schema.uploadedAssets.courseId, courseId));
    }
    if (category) {
      conditions.push(eq(schema.uploadedAssets.category, category));
    }

    const assets =
      conditions.length > 0
        ? await db
            .select()
            .from(schema.uploadedAssets)
            .where(and(...conditions))
            .orderBy(desc(schema.uploadedAssets.createdAt))
            .limit(60)
        : await db
            .select()
            .from(schema.uploadedAssets)
            .orderBy(desc(schema.uploadedAssets.createdAt))
            .limit(60);

    return NextResponse.json({ success: true, data: assets });
  } catch (error) {
    return handleApiError(error, "/api/uploads GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const rlOpts = {
      keyPrefix: "uploads:post",
      userId: user.id,
      maxRequests: 25,
      windowMs: 60_000,
    };
    const limited = applyRateLimit(request, rlOpts);
    if (limited) return limited;

    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ success: false, error: "No file uploaded" }, { status: 400 });
    }

    const mimeConfig = ALLOWED_MIME_TYPES.get(fileEntry.type);
    if (!mimeConfig) {
      return NextResponse.json(
        {
          success: false,
          error: "Unsupported file type. Allowed formats: PNG, JPEG, WebP, GIF, and PDF.",
        },
        { status: 400 }
      );
    }

    if (fileEntry.size === 0 || fileEntry.size > mimeConfig.maxBytes) {
      return NextResponse.json(
        {
          success: false,
          error: `File size must be between 1 byte and ${Math.round(mimeConfig.maxBytes / (1024 * 1024))} MB.`,
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    if (!verifyFileMagicBytes(buffer, fileEntry.type)) {
      return NextResponse.json(
        {
          success: false,
          error: "Uploaded file contents do not match the declared file type signature.",
        },
        { status: 400 }
      );
    }

    const rawCategory = String(formData.get("category") || "general").slice(0, 40);
    const courseIdValue = formData.get("courseId");
    const courseId =
      typeof courseIdValue === "string" && courseIdValue.trim() ? courseIdValue.trim() : null;

    if (courseId) {
      await requireCourseOwnership(courseId, user);
    }

    const safeStem = sanitizeBaseName(fileEntry.name || "asset");
    const uniqueFileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeStem}.${mimeConfig.ext}`;

    const storage = getStorageProvider();
    const stored = await storage.put({
      fileName: uniqueFileName,
      body: buffer,
      contentType: fileEntry.type,
    });

    const [asset] = await db
      .insert(schema.uploadedAssets)
      .values({
        id: `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        uploaderId: user.id,
        fileName: uniqueFileName,
        originalName: path.basename(fileEntry.name || uniqueFileName).slice(0, 160),
        mimeType: fileEntry.type,
        sizeBytes: buffer.length,
        url: stored.url,
        category: rawCategory,
        courseId,
        createdAt: new Date(),
      })
      .returning();

    const rlState = checkRateLimit(request, { ...rlOpts, maxRequests: rlOpts.maxRequests + 1 });
    return attachRateLimitHeaders(
      NextResponse.json({ success: true, storageMode: stored.mode, data: asset }, { status: 201 }),
      { ...rlState, limit: rlOpts.maxRequests, remaining: Math.max(0, rlState.remaining - 1) }
    );
  } catch (error) {
    return handleApiError(error, "/api/uploads POST");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ success: false, error: "Asset id is required" }, { status: 400 });
    }

    const [asset] = await db
      .select()
      .from(schema.uploadedAssets)
      .where(eq(schema.uploadedAssets.id, id))
      .limit(1);

    if (!asset) {
      return NextResponse.json({ success: false, error: "Asset not found" }, { status: 404 });
    }

    const isAdmin = ["admin", "super_admin"].includes(user.role);
    if (asset.uploaderId !== user.id && !isAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    await db.delete(schema.uploadedAssets).where(eq(schema.uploadedAssets.id, asset.id));

    const storage = getStorageProvider();
    await storage.delete(asset.fileName);

    return NextResponse.json({ success: true, message: "Asset deleted" });
  } catch (error) {
    return handleApiError(error, "/api/uploads DELETE");
  }
}
