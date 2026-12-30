# Branding

An admin sets one look for everyone on `/admin/branding`: icon, app name, tagline and main colour. Shripathi asked for it on 2026-12-30, for the demo of 2027-01-11. The page follows the Branding screen of the Fintech portal prototype.

## Rules

| Setting | Rule |
|---|---|
| App name | 1 to 40 characters |
| Tagline | Up to 80 characters. Empty shows the name alone. |
| Main colour | `#rrggbb`. Refused if text in it has less than 4.5:1 contrast in the light theme, on the page or on a highlighted menu item. |
| Icon | A square PNG from 64 to 1024 px, up to 200 KB. The API refuses a damaged file. Without one, the first letter of the name is shown. |

- The page shows a preview in the light and the dark theme. Nothing changes for other people before Save. They see the new look the next time they load the app, or when they come back to its tab after two minutes or more.
- The dark theme uses a lighter shade of the main colour, calculated so that it reaches 4.5:1 as well.
- If a colour is too light, the page offers the nearest darker shade that passes.
- If two admins edit at the same time, fields that one did not touch follow what the other saved, once the page has loaded it again.
- "Use the Qyntra look" fills in the original values. They count after Save.
- The look is used in the header, sidebar, mobile menu, landing page, sign-in pages and browser tab.

## API

- `GET /api/v1/settings/branding` is public, because the sign-in page needs it. It returns nothing but the four settings.
- `PUT /api/v1/settings/branding` is for admins, replaces all four settings and is in the audit log. The log has a short fingerprint of the icon and not the picture.

The settings are in the `branding` row of `app_configs`.

## Not included

- An SVG icon, because an SVG file can contain scripts. A second icon for the dark theme.
- Parts of the prototype: different looks for different clients, footer, name size, page backgrounds and change history. The audit log has the history.
- The assistant's name is in its prompt, and some charts and badges have fixed colours. They do not follow the branding.
