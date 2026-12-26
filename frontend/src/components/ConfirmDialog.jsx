import { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalDialog } from './ModalDialog.jsx';
import { Button } from './ui/button.jsx';

/**
 * Accessible confirmation modal dialog built on ModalDialog (<dialog>).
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
  const titleId = useId();

  return (
    <ModalDialog
      open={open}
      titleId={titleId}
      title={title}
      maxWidthClass="w-[min(92vw,27rem)]"
      disableBackdropDismiss={loading}
      onClose={onCancel}
      icon={
        destructive ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/12 text-red-500">
            <AlertTriangle className="h-5 w-5" />
          </div>
        ) : null
      }
    >
      <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{description}</p>

      <div className="mt-6 flex items-center justify-end gap-2.5">
        <Button
          type="button"
          variant="outline"
          autoFocus={destructive}
          disabled={loading}
          onClick={onCancel}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={destructive ? 'destructive' : 'default'}
          disabled={loading}
          onClick={onConfirm}
        >
          {loading ? 'Working...' : confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  );
}
