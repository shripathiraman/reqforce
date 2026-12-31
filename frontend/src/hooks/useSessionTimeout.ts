/**
 * Reports activity to the API, and says when to warn that the session ends.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/providers/AuthProvider';
import { authService } from '@/services/auth.service';
import { readEnds, reasonForEnd, saveLimits } from '@/utils/session';

const WARN_IDLE_SECONDS = 2 * 60;
const WARN_MAXIMUM_SECONDS = 5 * 60;
const REPORT_EVERY_MS = 30 * 1000;
const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'];

interface SessionTimeout {
  /** Seconds until the end, once it is time to warn about a lack of activity */
  idleSecondsLeft: number | null;
  /** The time of the end, once it is time to warn about the maximum */
  maximumEndsAt: number | null;
  /** Throws if the API cannot be reached */
  extend: () => Promise<void>;
}

const NO_WARNING = { idleSecondsLeft: null, maximumEndsAt: null };

export function useSessionTimeout(): SessionTimeout {
  const { isAuthenticated, logout } = useAuth();
  const [warning, setWarning] = useState<Omit<SessionTimeout, 'extend'>>(NO_WARNING);
  const isWarning = useRef(false);

  const show = useCallback(() => {
    const ends = readEnds();
    const secondsTo = (end: number) => Math.ceil((end - Date.now()) / 1000);
    const idle = ends && ends.idle < ends.maximum ? secondsTo(ends.idle) : Infinity;
    const next = {
      idleSecondsLeft: idle <= WARN_IDLE_SECONDS ? idle : null,
      maximumEndsAt:
        ends && secondsTo(ends.maximum) <= WARN_MAXIMUM_SECONDS ? ends.maximum : null,
    };
    isWarning.current = next.idleSecondsLeft !== null;
    setWarning((shown) =>
      shown.idleSecondsLeft === next.idleSecondsLeft && shown.maximumEndsAt === next.maximumEndsAt
        ? shown
        : next,
    );
  }, []);

  const extend = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    const limits = await authService.reportActivity();
    // The person may have signed out in the meantime
    if (localStorage.getItem('access_token') !== token) return;
    saveLimits(limits);
    show();
  }, [show]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let isActive = false;
    let isReporting = false;
    let reportedAt = Date.now();

    const check = async () => {
      const reason = reasonForEnd();
      if (reason) {
        logout(reason);
        return;
      }
      if (isActive && !isReporting && Date.now() - reportedAt >= REPORT_EVERY_MS) {
        isActive = false;
        isReporting = true;
        reportedAt = Date.now();
        try {
          await extend();
        } catch {
          // Try again after the next interval. A session that ended is handled by the API client.
          isActive = true;
        } finally {
          isReporting = false;
        }
      } else if (!isReporting) {
        show();
      }
    };
    const onActivity = () => {
      // Once the warning is there, only its buttons count. Otherwise it would go away unread.
      if (!isWarning.current) isActive = true;
    };
    const onVisible = () => void check();

    const timer = setInterval(() => void check(), 1000);
    document.addEventListener('visibilitychange', onVisible);
    for (const name of ACTIVITY) {
      window.addEventListener(name, onActivity, { capture: true, passive: true });
    }
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      for (const name of ACTIVITY) window.removeEventListener(name, onActivity, { capture: true });
      isWarning.current = false;
      setWarning(NO_WARNING);
    };
  }, [isAuthenticated, logout, extend, show]);

  return { ...warning, extend };
}
