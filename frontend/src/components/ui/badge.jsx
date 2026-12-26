import { cn } from '@/lib/utils.js';

const BADGE_VARIANTS = {
  default: 'border-transparent bg-primary/12 text-primary',
  secondary: 'border-border bg-secondary text-secondary-foreground',
  outline: 'border-border bg-transparent text-foreground',
  success: 'border-emerald-500/25 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  warning: 'border-amber-500/25 bg-amber-500/12 text-amber-600 dark:text-amber-400',
  destructive: 'border-red-500/25 bg-red-500/12 text-red-600 dark:text-red-400',
  violet: 'border-violet-500/25 bg-violet-500/12 text-violet-600 dark:text-violet-400',
};

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-colors',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}
