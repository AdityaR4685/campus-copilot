import { cn } from '@/lib/utils.js';

export function Skeleton({ className }) {
  return (
    <div
      className={cn('rounded-md bg-muted animate-pulse-subtle', className)}
      aria-hidden="true"
    />
  );
}

export function SkeletonCard({ className = 'h-28' }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card p-5 animate-pulse-subtle',
        className
      )}
      aria-hidden="true"
    >
      <div className="flex items-center justify-between">
        <div className="h-3.5 w-24 rounded bg-secondary" />
        <div className="h-8 w-8 rounded-lg bg-secondary" />
      </div>
      <div className="mt-4 h-7 w-16 rounded bg-secondary" />
      <div className="mt-3 h-3 w-36 rounded bg-secondary/70" />
    </div>
  );
}

export function SkeletonList({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-border bg-card p-4 animate-pulse-subtle flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/3 rounded bg-secondary" />
            <div className="h-3 w-1/2 rounded bg-secondary/70" />
          </div>
          <div className="h-8 w-20 rounded-lg bg-secondary" />
        </div>
      ))}
    </div>
  );
}
