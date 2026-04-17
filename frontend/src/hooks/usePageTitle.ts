/**
 * usePageTitle Hook
 * Sets the document page title
 */

import { useEffect } from 'react';

export const usePageTitle = (title: string | null, suffix: string = 'AI Agent'): void => {
  useEffect(() => {
    if (!title) {
      document.title = suffix;
      return;
    }

    document.title = `${title} | ${suffix}`;

    return () => {
      document.title = suffix;
    };
  }, [title, suffix]);
};
