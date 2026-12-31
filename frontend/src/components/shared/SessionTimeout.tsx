import { useEffect, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSessionTimeout } from '@/hooks/useSessionTimeout';
import { useAuth } from '@/providers/AuthProvider';

const MAXIMUM_TOAST = 'session-maximum';

/** Not every second, because a screen reader would never stop talking. */
function announcement(secondsLeft: number): string {
  if (secondsLeft <= 30) return '30 seconds left';
  return secondsLeft <= 60 ? '1 minute left' : '';
}

/** Warns before the session ends. The rules are in docs/specs/sessions.md. */
export function SessionTimeout() {
  const { logout } = useAuth();
  const { idleSecondsLeft, maximumEndsAt, extend } = useSessionTimeout();
  const [isExtending, setIsExtending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const stayButton = useRef<HTMLButtonElement>(null);

  // A message and not a dialog: people are at work now, and a dialog would take their next key
  useEffect(() => {
    if (maximumEndsAt === null) return;
    const time = new Date(maximumEndsAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    // Not toast.warning, because its orange text has too little contrast
    toast(`You will be signed out at ${time}`, {
      id: MAXIMUM_TOAST,
      icon: <TriangleAlert className="h-4 w-4" aria-hidden="true" />,
      description: 'This session is about to reach its maximum length. Save your work, then sign in again.',
      duration: Infinity,
      closeButton: true,
    });
    return () => {
      toast.dismiss(MAXIMUM_TOAST);
    };
  }, [maximumEndsAt]);

  const stay = async () => {
    setIsExtending(true);
    setHasFailed(false);
    try {
      await extend();
    } catch {
      setHasFailed(true);
    } finally {
      setIsExtending(false);
    }
  };

  const secondsLeft = idleSecondsLeft ?? 0;
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <Dialog
      open={idleSecondsLeft !== null}
      // Escape and the close button also show that somebody is there
      onOpenChange={(open) => {
        if (!open) void stay();
      }}
    >
      <DialogContent
        role="alertdialog"
        aria-modal="true"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          stayButton.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Are you still there?</DialogTitle>
          <DialogDescription>
            There was no activity for a while, so you will be signed out soon. Work that you have
            not saved will be lost.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm">
          Time left: <span className="font-semibold tabular-nums">{clock}</span>
        </p>
        <p className="sr-only" aria-live="polite">
          {idleSecondsLeft !== null && announcement(secondsLeft)}
        </p>
        {hasFailed && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            You are still being signed out, because the server did not answer. Try again.
          </p>
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => logout()}>
            Sign out now
          </Button>
          <Button ref={stayButton} onClick={() => void stay()} aria-disabled={isExtending}>
            Stay signed in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
