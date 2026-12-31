import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  /** What the person wanted to do. Null while there is nothing to ask. */
  next: (() => void) | null;
  onAnswered: () => void;
}

export function DiscardDialog({ next, onAnswered }: Props) {
  return (
    <ConfirmDialog
      open={!!next}
      onOpenChange={onAnswered}
      title="Discard your changes?"
      description="They are not saved yet."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      variant="destructive"
      onConfirm={() => {
        onAnswered();
        next?.();
      }}
    />
  );
}
