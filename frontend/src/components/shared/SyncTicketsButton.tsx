import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface SyncTicketsButtonProps {
  onClick: () => void;
  isPending: boolean;
  size?: 'sm' | 'default' | 'lg' | 'icon';
}

export function SyncTicketsButton({ onClick, isPending, size = 'sm' }: SyncTicketsButtonProps) {
  return (
    <Button onClick={onClick} disabled={isPending} size={size} variant="outline">
      <RefreshCw className={`mr-1.5 h-4 w-4 ${isPending ? 'animate-spin' : ''}`} />
      {isPending ? 'Syncing...' : 'Sync Tickets'}
    </Button>
  );
}
