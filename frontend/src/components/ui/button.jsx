import { forwardRef } from 'react';
import { cn } from '@/lib/utils.js';

const VARIANT_CLASSES = {
  default:
    'bg-primary text-primary-foreground shadow-xs hover:opacity-92 active:scale-[0.99]',
  secondary:
    'bg-secondary text-secondary-foreground border border-border hover:bg-muted/80',
  outline:
    'border border-border bg-card text-foreground shadow-xs hover:bg-secondary',
  ghost:
    'text-muted-foreground hover:bg-secondary hover:text-foreground',
  destructive:
    'bg-destructive text-destructive-foreground shadow-xs hover:opacity-92',
};

const SIZE_CLASSES = {
  xs: 'h-7 rounded-md px-2.5 text-xs gap-1',
  sm: 'h-8 rounded-lg px-3 text-xs gap-1.5',
  md: 'h-9 rounded-lg px-4 text-sm gap-2',
  lg: 'h-10 rounded-lg px-5 text-sm gap-2',
  icon: 'h-9 w-9 rounded-lg',
  'icon-sm': 'h-8 w-8 rounded-lg',
};

export const Button = forwardRef(function Button(
  { className, variant = 'default', size = 'md', type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap font-medium transition-all cursor-pointer disabled:pointer-events-none disabled:opacity-50 select-none',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.default,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      {...props}
    />
  );
});
