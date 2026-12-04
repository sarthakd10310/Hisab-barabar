# Hisab Barabar

Hisab Barabar is a private-by-default expense-splitting and personal-finance PWA. It is a static vanilla JavaScript app and keeps the existing GitHub Pages site address.

## Features

- Split trip expenses, track partial settlements, and keep each trip's currency separate.
- Record personal income and expenses, use voice entry, and review pasted bank messages before saving.
- Plan budgets, SIP contributions, and savings goals.
- Export and restore local backups; data remains under the `hisab-barabar-data-v2` localStorage key.
- Use the app offline after its service worker has cached the current app shell.
- Choose English or Hindi and follow the system light/dark theme.

Money is stored as integer paise. The app does not have accounts or cloud sync; browser speech recognition may use processing provided by the browser or operating system. See [Privacy](./privacy.html).

## Development and tests

Requires Node.js 22 or newer and npm.

```sh
npm ci
npm test
npx playwright install chromium
npm run test:browser
```

`npm test` runs the unit tests. `npm run test:browser` runs Playwright tests at 320px, 390px, and 1280px, including onboarding, expense editing/deletion/undo, settlement, backup restore, service-worker upgrade, and offline loading.

The site is served directly from the repository root; no build step is required. Chart.js and the DM Sans, Manrope, and Noto Sans Devanagari font files are checked in locally so deployed pages do not depend on a CDN. Their upstream licenses are included beside the assets.

## Deployment

Publish the repository root using the existing GitHub Pages configuration. Keep `sw.js`'s cache version in sync whenever shipped app files change. The worker installs a fresh same-origin shell before activation and removes older Hisab Barabar shell caches.

## Cloud sync

Cloud sync is not configured or included. There is no Supabase project URL or anon key in this repository. To add it later:

1. Create a Supabase project, choose an authentication method, and define an explicit public app configuration for its project URL and publishable/anon key. That key is intended for clients; never expose a `service_role` key.
2. Design trip membership and invite flows before enabling shared data. Keep invites restricted and revocable.
3. Add row-level security to every table containing trips, members, expenses, settlements, or related records. Permit reads and writes only when `auth.uid()` is a member of the associated trip.
4. Add authenticated online/offline sync with a documented conflict policy; do not overwrite local records when a sync fails.
5. Test with separate member and outsider accounts. Verify outsiders cannot read, insert, update, or delete another trip's records before deploying.

The static app currently has no Supabase configuration or sync implementation. Do not treat the steps above as working cloud functionality.
