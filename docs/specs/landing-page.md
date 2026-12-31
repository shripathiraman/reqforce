# Landing page and profile icon

The first page after signing in, registering or changing a password (`/apps`) lists the modules. The profile icon is in the header of every page. Shripathi asked for both on 2026-12-30, to follow the design of the Fintech portal prototype.

## Landing page

- One card for each module that the person's role may open: icon, name, description and the number of pages the role may open. The whole card is a link to the first of those pages.
- One column on phones, three from 768 px, four from 1200 px, five from 1600 px.
- "Pick up where you left off" lists the last three module pages, newest first. They are kept in this browser for each person, so they do not follow the person to another computer. A page that the role may no longer open is left out.
- The Admin Console card is for admins, and for lead BAs, who get only [Connector Settings](connector-settings.md) and [User Management](user-management.md). The routes behind it follow the same rule.

## Profile icon

- Shows the person's initials. The menu has name, email, "Theme" (shows the current choice and opens Light, Dark and System), "Profile and settings" and "Sign out".
- The header has no theme button. Search (Ctrl+K) keeps a light/dark command.
- With the `dark_mode` feature flag off, the app is light, offers no theme control and keeps the saved choice. An open page follows the flag when its window regains focus, or at once in the window where an admin changes it.
- With nothing saved, the theme is light. The choice is saved in the browser.

## Name

People see Qyntra with the tagline "Engineering Quality with Intelligence." The screens read both from `frontend/src/config/brand.config.ts`.

## Not included

- From the prototype: the module launcher, search and notifications in the header of the landing page, the language switcher, and the Inter font.
- Application settings and Branding in the Admin Console come after the demo of 2027-01-11.
