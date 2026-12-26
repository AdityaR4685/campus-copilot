import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

/**
 * Accessible modal dialog built on the native <dialog> element.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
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
      closedby="any"
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onCancel?.();
      }}
      onPointerDown={(e) => {
        if (dialogRef.current) {
          pressedOutsideRef.current = isOutside(e, dialogRef.current);
        }
      }}
      onPointerUp={(e) => {
        if (
          !loading &&
          dialogRef.current &&
          pressedOutsideRef.current &&
          isOutside(e, dialogRef.current)
        ) {
          dialogRef.current.close();
        }
      }}
      className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {destructive && (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-500">
              <AlertTriangle className="h-5 w-5" />
            </div>
          )}
          <h1 id={titleId} className="text-lg font-semibold leading-snug">
            {title}
          </h1>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close dialog"
          className="rounded-lg p-1.5 text-muted hover:bg-slate-500/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-3 text-sm text-muted leading-relaxed">{description}</p>

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          autoFocus={destructive}
          disabled={loading}
          onClick={onCancel}
          className="rounded-xl px-4 py-2 text-sm font-medium surface-elevated hover:opacity-90 disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50 ${
            destructive
              ? 'bg-red-600 hover:bg-red-500'
              : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {loading ? 'Working...' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
