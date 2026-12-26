export function SkeletonCard({ className = 'h-28' }) {
  return (
    <div
      className={`surface-card rounded-2xl p-5 animate-pulse-subtle ${className}`}
      aria-hidden="true"
    >
      <div className="h-3.5 w-24 rounded bg-slate-500/20" />
      <div className="mt-4 h-7 w-16 rounded bg-slate-500/20" />
      <div className="mt-3 h-3 w-36 rounded bg-slate-500/15" />
    </div>
  );
}

export function SkeletonList({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="surface-card rounded-2xl p-4 animate-pulse-subtle flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/3 rounded bg-slate-500/20" />
            <div className="h-3 w-1/2 rounded bg-slate-500/15" />
          </div>
          <div className="h-8 w-20 rounded-xl bg-slate-500/15" />
        </div>
      ))}
    </div>
  );
}
