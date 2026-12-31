/**
 * What the browser knows about the sign-in session. The API decides when it ends, see
 * docs/specs/sessions.md. Kept in localStorage, so that all tabs warn at the same time.
 */

import type { SessionLimits } from '@/types/user.types';

const LIMITS = 'session_ends';
const REASON = 'signed_out_reason';

export type SignedOutReason = 'idle' | 'maximum' | 'ended';

interface SessionEnds {
  idle: number;
  maximum: number;
}

export function saveLimits({ idleSecondsLeft, secondsLeft }: SessionLimits): void {
  const now = Date.now();
  const ends: SessionEnds = {
    idle: now + idleSecondsLeft * 1000,
    maximum: now + secondsLeft * 1000,
  };
  localStorage.setItem(LIMITS, JSON.stringify(ends));
}

export function readEnds(): SessionEnds | null {
  try {
    return JSON.parse(localStorage.getItem(LIMITS) ?? 'null') as SessionEnds | null;
  } catch {
    return null;
  }
}

/** Why the session is over, or null if it should still be open. */
export function reasonForEnd(): SignedOutReason | null {
  const ends = readEnds();
  if (!ends) return null;
  if (Date.now() >= ends.maximum) return 'maximum';
  return Date.now() >= ends.idle ? 'idle' : null;
}

/** Forget the session in this browser. Give a reason if the person did not ask for it. */
export function clearSession(reason?: SignedOutReason): void {
  // First, because the other tabs read it when the token goes away
  if (reason) localStorage.setItem(REASON, reason);
  else localStorage.removeItem(REASON);
  for (const key of ['access_token', 'user', LIMITS]) localStorage.removeItem(key);
  // Written by versions before 2026-12-31
  localStorage.removeItem('refresh_token');
}

export function readSignedOutReason(): SignedOutReason | null {
  return localStorage.getItem(REASON) as SignedOutReason | null;
}

export function forgetSignedOutReason(): void {
  localStorage.removeItem(REASON);
}
