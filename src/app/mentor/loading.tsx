export default function MentorPortalLoading() {
  return (
    <div
      className="min-h-screen student-canvas flex"
      aria-busy="true"
      aria-label="Loading Mentor Portal"
    >
      <aside className="hidden lg:flex flex-col w-[240px] shrink-0 h-screen border-r border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-6">
        <div className="h-8 w-28 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <div
              key={i}
              className="h-9 w-full rounded-lg bg-slate-200/60 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-16 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="h-6 w-44 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-64 max-w-md rounded-lg bg-slate-200/60 dark:bg-slate-800/70 animate-pulse hidden sm:block" />
          <div className="h-8 w-20 rounded-full bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        </div>

        <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6">
            <div className="h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            <div className="space-y-4">
              <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
              <div className="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
