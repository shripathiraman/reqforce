import React from 'react';
import { Users, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function EmptyState({ onInviteClick }: { onInviteClick: () => void }) {
  return (
    <div className="text-center py-16">
      <div className="flex justify-center mb-6">
        <div className="p-4 bg-blue-50 rounded-xl">
          <Users className="h-8 w-8 text-blue-600" />
        </div>
      </div>
      <h3 className="text-lg font-semibold text-neutral-900 mb-2">
        No users yet
      </h3>
      <p className="text-sm text-neutral-600 mb-8 max-w-sm mx-auto">
        Start by inviting your first team member to the QA dashboard.
      </p>
      <Button onClick={onInviteClick} className="bg-blue-600 hover:bg-blue-700">
        Invite your first user
      </Button>
    </div>
  );
}

export function LoadingState() {
  return (
    <div className="space-y-4">
      {/* Toolbar skeleton */}
      <div className="bg-neutral-200 motion-safe:animate-pulse rounded-lg h-10" />

      {/* Table rows skeleton - desktop */}
      <div className="hidden lg:space-y-2 space-y-3">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="flex gap-4 p-5 border-b border-neutral-200">
            <div className="h-9 w-9 bg-neutral-200 motion-safe:animate-pulse rounded-lg flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-neutral-200 motion-safe:animate-pulse rounded w-1/3" />
              <div className="h-3 bg-neutral-200 motion-safe:animate-pulse rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>

      {/* Card skeleton - mobile */}
      <div className="lg:hidden space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="p-5 border border-neutral-200 rounded-xl space-y-3">
            <div className="flex gap-3">
              <div className="h-11 w-11 bg-neutral-200 motion-safe:animate-pulse rounded-lg flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-neutral-200 motion-safe:animate-pulse rounded w-2/3" />
                <div className="h-3 bg-neutral-200 motion-safe:animate-pulse rounded w-3/4" />
              </div>
            </div>
            <div className="h-2 bg-neutral-200 motion-safe:animate-pulse rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorState({
  message = 'Unable to load users',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="text-center py-16">
      <div className="flex justify-center mb-6">
        <div className="p-4 bg-rose-50 rounded-xl">
          <AlertCircle className="h-8 w-8 text-rose-600" />
        </div>
      </div>
      <h3 className="text-lg font-semibold text-neutral-900 mb-2">
        {message}
      </h3>
      <p className="text-sm text-neutral-600 mb-8">
        Something went wrong while loading users. Please try again.
      </p>
      {onRetry && (
        <Button onClick={onRetry} variant="outline" className="border-neutral-200">
          Try again
        </Button>
      )}
    </div>
  );
}
