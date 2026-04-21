import React, { useState } from 'react';
import { Copy, Check, KeyRound, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

interface TempPasswordModalProps {
  isOpen: boolean;
  userName: string;
  userEmail: string;
  tempPassword: string;
  onClose: () => void;
  /** 'created' (default) = new user invite; 'reset' = admin-initiated password reset */
  variant?: 'created' | 'reset';
}

export function TempPasswordModal({
  isOpen,
  userName,
  userEmail,
  tempPassword,
  onClose,
  variant = 'created',
}: TempPasswordModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(tempPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // Prevent accidental close via backdrop — only allow explicit Done click
        if (!open) return;
      }}
    >
      <DialogContent
        className="sm:max-w-[460px]"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className={`p-2 rounded-full ${variant === 'reset' ? 'bg-amber-100' : 'bg-green-100'}`}>
              <KeyRound className={`h-5 w-5 ${variant === 'reset' ? 'text-amber-600' : 'text-green-600'}`} />
            </div>
            <DialogTitle className="text-lg">
              {variant === 'reset' ? 'Password Reset' : 'User Created Successfully'}
            </DialogTitle>
          </div>
          <DialogDescription>
            {variant === 'reset' ? (
              <>
                A new temporary password has been generated for{' '}
                <span className="font-medium text-neutral-900">{userName}</span>{' '}
                <span className="text-neutral-500">({userEmail})</span>.
                The previous password has been invalidated. Share it securely — it will not be shown again.
              </>
            ) : (
              <>
                A temporary password has been generated for{' '}
                <span className="font-medium text-neutral-900">{userName}</span>{' '}
                <span className="text-neutral-500">({userEmail})</span>.
                Share it securely — it will not be shown again.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Password display */}
        <div className="my-2">
          <label className="block text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-2">
            Temporary Password
          </label>
          <div className="flex items-center gap-2 p-3 bg-neutral-50 border border-neutral-200 rounded-lg">
            <code className="flex-1 text-sm font-mono text-neutral-900 tracking-widest select-all break-all">
              {tempPassword}
            </code>
            <button
              onClick={handleCopy}
              className="shrink-0 p-2 rounded-md hover:bg-neutral-200 transition-colors text-neutral-600 hover:text-neutral-900"
              title="Copy to clipboard"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
          {copied && (
            <p className="text-xs text-green-600 mt-1.5 font-medium">Copied to clipboard!</p>
          )}
        </div>

        {/* Warning banner */}
        <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <ShieldAlert className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800">
            This password is shown <strong>only once</strong> and cannot be retrieved later.
            The user must change it on first login.
          </p>
        </div>

        <DialogFooter className="mt-2">
          <Button
            onClick={onClose}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium"
          >
            Done — I've copied the password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
