export default function DashboardLoading() {
  return (
    <div
      className="max-w-6xl mx-auto space-y-6 animate-pulse"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-52 rounded-xl bg-bg-card border border-border" />
          <div className="h-4 w-72 max-w-full rounded-lg bg-bg-card/80" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-bg-card border border-border" />
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="studio-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-20 rounded bg-bg-card-hover" />
              <div className="w-8 h-8 rounded-lg bg-bg-card-hover" />
            </div>
            <div className="h-7 w-24 rounded-lg bg-bg-card-hover" />
            <div className="h-3 w-3/4 rounded bg-bg-card-hover/70" />
          </div>
        ))}
      </div>

      {/* Content panels skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div key={idx} className="studio-card p-5 space-y-4">
            <div className="h-5 w-40 rounded-lg bg-bg-card-hover" />
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((__, rowIdx) => (
                <div
                  key={rowIdx}
                  className="p-3.5 rounded-xl bg-bg-card/70 border border-border/60 space-y-2"
                >
                  <div className="h-4 w-2/3 rounded bg-bg-card-hover" />
                  <div className="h-3 w-1/2 rounded bg-bg-card-hover/70" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
