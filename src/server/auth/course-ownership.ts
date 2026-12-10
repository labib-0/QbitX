import { db, schema } from "@/server/db";
import { ForbiddenError } from "@/server/auth/session";
import { eq, or } from "drizzle-orm";

export class NotFoundError extends Error {
  constructor(message = "Resource not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export async function requireCourseOwnership(
  courseIdOrSlug: string,
  user: { id: string; role: string }
) {
  const courses = await db
    .select()
    .from(schema.courses)
    .where(or(eq(schema.courses.id, courseIdOrSlug), eq(schema.courses.slug, courseIdOrSlug)))
    .limit(1);

  const course = courses[0];
  if (!course) {
    throw new NotFoundError("Course not found");
  }

  const isAdmin = user.role === "admin" || user.role === "super_admin";
  if (!isAdmin && course.instructorId && course.instructorId !== user.id) {
    throw new ForbiddenError("You can only modify courses that you own.");
  }

  return course;
}
