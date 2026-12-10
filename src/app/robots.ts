import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://qbitx.vercel.app";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/courses", "/mentors", "/docs", "/community", "/verify-certificate", "/privacy", "/terms"],
        disallow: ["/api/", "/admin/", "/student/", "/mentor/", "/dashboard/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
