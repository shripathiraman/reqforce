import { useState } from 'react';
import type { RefObject } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useReturnFocus } from '@/hooks/useReturnFocus';

export interface NewPassword {
  name: string;
  password: string;
}

interface Props extends NewPassword {
  fallbackFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
}

export function PasswordDialog({ name, password, fallbackFocus, onClose }: Props) {
  const returnFocus = useReturnFocus(fallbackFocus);
  const [message, setMessage] = useState('');

  const copy = () =>
    navigator.clipboard.writeText(password).then(
      () => setMessage('Copied'),
      () => setMessage('Your browser did not allow copying. Select the password instead.'),
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md"
        // A click next to the dialog would lose the password
        onInteractOutside={(event) => event.preventDefault()}
        {...returnFocus}
      >
        <DialogHeader>
          <DialogTitle>Temporary password for {name}</DialogTitle>
          <DialogDescription>
            Pass it on now, because it is shown only once. {name} signs in with it, and must then
            choose their own.
          </DialogDescription>
        </DialogHeader>
        <p className="select-all break-all rounded-lg border bg-muted px-4 py-3 font-mono text-base">
          {password}
        </p>
        <p role="status" className="min-h-5 text-sm">
          {message}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            Copy password
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
