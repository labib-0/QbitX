"use client";

import { ExternalLink, Code2, FolderGit2 } from "lucide-react";
import { GitHubWidget } from "@/components/student-dashboard/GitHubWidget";

interface ShowcaseProject {
  id: string;
  title: string;
  description?: string | null;
  technologies?: string[] | null;
  isFeatured?: boolean;
  githubUrl?: string | null;
  demoUrl?: string | null;
}

interface ProjectShowcaseWidgetProps {
  projects: ShowcaseProject[];
  onRefresh?: () => Promise<void> | void;
}

export function ProjectShowcaseWidget({ projects = [] }: ProjectShowcaseWidgetProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h3 className="text-sm font-extrabold flex items-center gap-2">
          <FolderGit2 className="h-4 w-4 text-sky-500" />
          <span>Imported Portfolio Projects ({projects.length})</span>
        </h3>

        {projects.length === 0 ? (
          <div className="p-6 rounded-3xl bg-card border border-border text-xs text-muted-foreground">
            No GitHub repositories imported yet. Use the GitHub Integration panel below to import repositories directly into your showcase.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((p) => (
              <div key={p.id} className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-extrabold">{p.title}</h4>
                  {p.isFeatured && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[10px] font-extrabold uppercase">
                      Featured
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{p.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(p.technologies || []).map((t: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-muted text-[10px] font-bold">
                      {t}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-2 border-t border-border text-xs font-bold">
                  {p.githubUrl && (
                    <a
                      href={p.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-foreground hover:text-sky-500"
                    >
                      <Code2 className="h-3.5 w-3.5" /> Source Repo
                    </a>
                  )}
                  {p.demoUrl && (
                    <a
                      href={p.demoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sky-500 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Live Link
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live GitHub Repo Importer */}
      <GitHubWidget />
    </div>
  );
}
