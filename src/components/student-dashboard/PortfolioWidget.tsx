"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, ExternalLink, FileCode2, Award, GitBranch, Download } from "lucide-react";

interface PortfolioDashboardData {
  user?: { email?: string | null };
  profile?: { university?: string | null };
  githubConnection?: { githubUsername?: string | null } | null;
}

interface PortfolioCareerData {
  stats?: { readinessScore?: number };
  portfolioItems?: Array<{ id: string }>;
  certificates?: Array<{ id: string }>;
}

export function PortfolioWidget() {
  const [dashboard, setDashboard] = useState<PortfolioDashboardData | null>(null);
  const [career, setCareer] = useState<PortfolioCareerData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/student/dashboard"), fetch("/api/career")])
      .then(async ([dRes, cRes]) => {
        const dJson = await dRes.json();
        const cJson = await cRes.json();
        if (!active) return;
        if (dJson.success) setDashboard(dJson.data);
        if (cJson.success) setCareer(cJson.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="h-64 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  const user = dashboard?.user;
  const profile = dashboard?.profile;
  const gh = dashboard?.githubConnection;
  const portfolioItems = career?.portfolioItems || [];
  const certs = career?.certificates || [];
  const handleSlug =
    gh?.githubUsername ||
    (user?.email ? user.email.split("@")[0].replace(/[^a-zA-Z0-9-]/g, "") : "jeifergomes");

  return (
    <div className="rounded-3xl bg-card border border-border p-5 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-sky-500" />
            <span>Public Engineering Portfolio &amp; LaTeX CV</span>
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {profile?.university || "QbitX Academy"} • Readiness Score: {career?.stats?.readinessScore ?? 0}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/portfolio/${encodeURIComponent(handleSlug)}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Public Page</span>
          </Link>
          <a
            href="/api/portfolio/cv/latex"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted hover:bg-muted/80 border border-border text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            <span>LaTeX CV</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-background/70 border border-border">
          <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
            <FileCode2 className="h-3.5 w-3.5 text-sky-500" /> Showcased Repos/Projects
          </div>
          <div className="text-xl font-extrabold mt-1">{portfolioItems.length}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-background/70 border border-border">
          <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
            <Award className="h-3.5 w-3.5 text-amber-500" /> Verified Certificates
          </div>
          <div className="text-xl font-extrabold mt-1">{certs.length}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-background/70 border border-border">
          <div className="flex items-center gap-1.5 text-muted-foreground font-semibold">
            <GitBranch className="h-3.5 w-3.5" /> GitHub Sync
          </div>
          <div className="text-sm font-extrabold mt-1.5 truncate">
            {gh ? `@${gh.githubUsername}` : "Not connected"}
          </div>
        </div>
      </div>
    </div>
  );
}
