import { useRef } from 'react';
import type { RefObject } from 'react';

/**
 * For a dialog that opens without a Radix trigger. Spread the result on its content, so that the
 * focus goes back to what opened it, or to `fallback` if that is gone.
 */
export function useReturnFocus(fallback?: RefObject<HTMLElement | null>) {
  const opener = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement;
    },
    onCloseAutoFocus: () => {
      const target = opener.current?.isConnected ? opener.current : fallback?.current;
      if (target instanceof HTMLElement) target.focus();
    },
  };
}
