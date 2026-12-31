# Sign-in sessions

How long a person stays signed in. Shripathi set the limits on 2026-12-31, because everybody was signed out 15 minutes after signing in, also in the middle of work.

## Rules

- A session ends after **30 minutes without activity**, and always **8 hours** after the sign-in.
- Activity is a click, a tap, a key, scrolling or a mouse movement in any tab. An open page that loads news in the background is not activity.
- **Two minutes before the 30 minutes are over**, a dialog asks "Are you still there?". "Stay signed in", Escape and the close button give another 30 minutes. While the dialog is open, nothing else does, so that it does not go away unread.
- **Five minutes before the 8 hours are over**, a message says when the session ends. It cannot be extended. It is not a dialog, because the person may be typing.
- The sign-in page says why the session ended.
- All tabs of a browser share one session. Signing out in one tab signs out the others. Another browser or computer has a session of its own.
- When an admin suspends, deactivates or deletes a person or resets their password, their sessions end at once. A new role counts at once as well.

## How it works

The API decides. Each sign-in is a row in `user_sessions`, and each request checks it. The access token only names the row, so there is no refresh token and no `/auth/refresh`.

- Sign-in, registration and the forced password change return `session`: `idleSecondsLeft` and `secondsLeft`.
- `POST /api/v1/auth/session/activity` extends the session and returns the same two numbers. No other request extends it. The web app calls it at most every 30 seconds, so a session can end up to 30 seconds late.
- `POST /api/v1/auth/logout` deletes the row. Rows of sessions that ended are deleted when the person signs in again.
- The limits are `SESSION_IDLE_MINUTES` and `SESSION_MAX_MINUTES`, with defaults in `identity/sessions/config.py`. The warning times are in `useSessionTimeout.ts`.

## Accessibility

The 30-minute limit meets WCAG 2.2.1 (Timing Adjustable), because people are warned and can extend it as often as they like. The 8-hour limit cannot be extended. It relies on the exception for limits that are essential, here for security.

## Not included

- An admin page for the limits. It is planned with Application settings.
- Saving unfinished work before the session ends, and going back to the same page after signing in again.
- "Remember me" on the sign-in page. It did nothing before and does nothing now.
