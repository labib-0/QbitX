import Link from "next/link";
import { Compass, Home, BookOpen } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
      <div className="max-w-md w-full text-center space-y-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <Compass className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-widest text-sky-600 dark:text-sky-400">
            404 • Route Not Found
          </p>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The course, track, or workspace URL you requested doesn&apos;t exist or may have moved.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-700 transition-colors"
          >
            <Home className="h-4 w-4" />
            <span>Back Home</span>
          </Link>
          <Link
            href="/docs"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <BookOpen className="h-4 w-4" />
            <span>View Docs</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
