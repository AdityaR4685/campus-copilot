import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils.js';

/**
 * Reusable accessible modal dialog built on the native <dialog> element,
 * with progressive-enhancement light-dismiss fallback for browsers lacking `closedby`.
 */
export function ModalDialog({
  open,
  titleId,
  title,
  subtitle,
  icon,
  maxWidthClass = 'w-[min(94vw,36rem)]',
  disableBackdropDismiss = false,
  onClose,
  children,
}) {
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const isOutside = (e, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      closedby={disableBackdropDismiss ? 'none' : 'any'}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (disableBackdropDismiss) {
          e.preventDefault();
        }
      }}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose?.();
      }}
      onPointerDown={(e) => {
        if (dialogRef.current) {
          pressedOutsideRef.current = isOutside(e, dialogRef.current);
        }
      }}
      onPointerUp={(e) => {
        if (
          !disableBackdropDismiss &&
          dialogRef.current &&
          pressedOutsideRef.current &&
          isOutside(e, dialogRef.current)
        ) {
          dialogRef.current.close();
        }
      }}
      className={cn(
        'm-auto rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl',
        maxWidthClass
      )}
    >
      {title && (
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            {icon}
            <div className="min-w-0">
              <h1 id={titleId} className="text-base sm:text-lg font-semibold leading-snug break-words">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={disableBackdropDismiss}
            onClick={() => dialogRef.current?.close()}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition disabled:opacity-40 shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {children}
    </dialog>
  );
}
