export default function ToolsLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading tool">
      <div className="space-y-3 max-w-2xl">
        <div className="h-6 w-36 rounded-full bg-bg-card border border-border" />
        <div className="h-9 w-3/4 rounded-xl bg-bg-card border border-border" />
        <div className="h-4 w-full max-w-lg rounded-lg bg-bg-card/80" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="studio-card p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-bg-card-hover flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-bg-card-hover" />
                <div className="h-3 w-1/2 rounded bg-bg-card-hover/70" />
              </div>
            </div>
            <div className="h-3 w-full rounded bg-bg-card-hover/70" />
            <div className="h-3 w-4/5 rounded bg-bg-card-hover/60" />
          </div>
        ))}
      </div>
    </div>
  );
}
