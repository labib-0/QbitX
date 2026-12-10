import type { MetadataRoute } from "next";
import { getSitemapPublicEntities } from "@/server/catalog/public-catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://qbitx.vercel.app";
  const now = new Date();

  const staticPaths = [
    { path: "", priority: 1.0, changeFrequency: "weekly" as const },
    { path: "/courses", priority: 0.95, changeFrequency: "daily" as const },
    { path: "/mentors", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/docs", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/community", priority: 0.8, changeFrequency: "daily" as const },
    { path: "/verify-certificate", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/register/student", priority: 0.6, changeFrequency: "monthly" as const },
    { path: "/register/mentor", priority: 0.5, changeFrequency: "monthly" as const },
    { path: "/privacy", priority: 0.3, changeFrequency: "yearly" as const },
    { path: "/terms", priority: 0.3, changeFrequency: "yearly" as const },
  ];

  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${baseUrl}${p.path}`,
    lastModified: now,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));

  const { courses, portfolioHandles } = await getSitemapPublicEntities();

  for (const course of courses) {
    entries.push({
      url: `${baseUrl}/courses/${encodeURIComponent(course.id)}`,
      lastModified: course.updatedAt || now,
      changeFrequency: "weekly",
      priority: 0.85,
    });
  }

  for (const handle of portfolioHandles) {
    entries.push({
      url: `${baseUrl}/portfolio/${encodeURIComponent(handle)}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    });
  }

  return entries;
}
