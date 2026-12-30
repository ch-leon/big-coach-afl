# BAK-204 — Add PWA support (installable, offline play)
**Linear:** https://linear.app/bakinglions/issue/BAK-204/add-pwa-support-installable-offline-play | **Priority:** Medium | **Work unit:** WU-16

## Problem
The game only runs as a normal browser tab. We want it installable to the home screen on iOS
Safari and Android Chrome, playable offline after first load, and launched full-screen without
browser chrome. Per ARCHITECTURE §4 (no binary assets in repo) even the required PWA icons must
be generated at build time rather than committed.

## Initial proposal
Add `vite-plugin-pwa` (dev dependency) configured with the `generateSW` strategy and
`registerType:'prompt'`, precaching the app shell (HTML/JS/CSS incl. the Phaser chunk,
which is large — raise `maximumFileSizeToCacheInBytes`). A Web App Manifest (name, icons, theme
colour, standalone display, landscape orientation) is emitted by the plugin. Icons (192/512
PNG) are produced by a tiny zero-dependency Node script `scripts/gen-icons.mjs` run via a
`prebuild` npm script. Install UX: capture `beforeinstallprompt` for an "Install" button in the
settings popup (Android/desktop); on install-incapable iOS Safari, show a one-time instruction
toast. Registration is handled by the plugin's injected code, invoked from `main.ts`.

## Affected files
- Create: `scripts/gen-icons.mjs`
- Create: `src/fx/pwa.ts` — install-prompt capture, install button binding, iOS toast helper
- Modify: `vite.config.ts` — add `VitePWA({...})`
- Modify: `package.json` — add `vite-plugin-pwa` devDep, `"prebuild": "node scripts/gen-icons.mjs"`, ensure `build` runs after prebuild
- Modify: `src/main.ts` — call `initPwa()` (integration note; orchestrator-owned)
- Modify: `src/fx/audio.ts` settings popup — mount Install button container (integration note; WU-13 owned)
- Test: `tests/fx/pwa.test.ts` (icon generator output validity; iOS/standalone detection helpers)

## Key interfaces & behaviour
```ts
// src/fx/pwa.ts
export function initPwa(): void;              // captures install offers and checks for updates
export function maybeShowIosHint(): void;      // called once the club is ready, after opening week
export function canInstall(): boolean;        // a deferred prompt is available
export function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'>;
export function isStandalone(): boolean;      // display-mode:standalone || navigator.standalone
export function isIosSafari(): boolean;
```

`vite.config.ts`:
```ts
VitePWA({
  registerType: 'prompt',
  strategies: 'generateSW',
  manifest: {
    name: 'NRL Sim', short_name: 'NRLSim',
    display: 'standalone', orientation: 'landscape',
    theme_color: '#1a1a2e', background_color: '#1a1a2e',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  },
  workbox: { globPatterns: ['**/*.{js,css,html,png}'], maximumFileSizeToCacheInBytes: 6_000_000 },
})
```

`scripts/gen-icons.mjs` (Node, only `node:fs`, `node:zlib`, `node:path` — no deps): writes a
minimal valid PNG for each size to `public/icons/icon-192.png` and `public/icons/icon-512.png`.
Draws a solid `#1a1a2e` background with a light-tinted rugby-ball ellipse motif into a raw
RGBA pixel buffer, encodes PNG manually: 8-byte signature, `IHDR`, `IDAT` (filter-byte-0 rows
`zlib.deflateSync`-compressed), `IEND`, with correct CRC32 per chunk. Idempotent (overwrites).

`initPwa()`:
- `window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; })`.
- Install button (in settings popup) calls `promptInstall()` → `deferred.prompt()`, awaits
  `userChoice`, clears `deferred`. Hide the button unless `canInstall()`.
- `maybeShowIosHint()` offers a one-time **Tap Share → Add to Home Screen** toast on iOS
  Safari outside standalone mode. The club invokes it after opening week.

## Applying web updates

The web app checks for updates from the title and club screens. Players can accept an
update from the bar or Guide. A worker may activate across tabs. Each tab needs its own
consent before reloading. The update bar and any accepted reload wait until the match
screen closes.

Immediately before reloading, the game uses the same verified career checkpoint as
**Save & quit**. A write must read back successfully. If the week is still held, the slot
is occupied in another tab, or the save cannot be verified, the game stays open with
**Retry update** and **Keep playing**. A quarantined week can be reopened through the
separate **Save & quit** recovery confirmation. An empty title screen can reload without
saving a career. [#2123](https://github.com/ch-leon/nrl-sim/issues/2123)

## Edge cases & risks
- Phaser bundle exceeds Workbox default 2MB precache limit → set `maximumFileSizeToCacheInBytes`.
- iOS Safari fires no `beforeinstallprompt`; rely on the manual toast + Apple meta tags.
- Dev mode: keep PWA disabled in `serve` (`devOptions.enabled:false`) to avoid caching churn.
- Icon script must emit spec-valid PNG (correct CRCs) or install silently fails.

## Acceptance criteria (automatable + documented manual QA)
- After `npm run build`, `dist/` contains `sw.js`, `manifest.webmanifest`, and
  `icons/icon-192.png` + `icons/icon-512.png` (valid PNG signature/size).
- `tests/fx/pwa.test.ts`: generated PNGs parse (signature + IHDR dims); iOS/standalone
  detection helpers behave per mocked UA/matchMedia.
- Manual QA (documented, not headless-testable): install to home screen on Android Chrome and
  iOS Safari; relaunch offline (airplane mode) loads the game; launches full-screen (no chrome).

## Out of scope
- Push notifications, background sync, custom offline fallback page, app-store packaging.

## Shipped web update behaviour

- Updates use tab-local Reload consent. The worker can switch across tabs while
  each tab waits for its own match and player consent before reloading.
- **29 December 2026 · Accepted · [#2124](https://github.com/ch-leon/nrl-sim/issues/2124).**
  The web build supplies Workbox's manifest to `src/sw.ts`. The worker leaves
  the UK league chunks out of the ordinary precache and stores them in a
  separate cache for each hosting path. A cached UK chunk signals prior UK use.
  For those installs, the incoming worker downloads any missing UK chunks for
  its own build before it can wait for Reload. If the server cannot supply a
  valid pack, the current worker stays in control and a later update check can retry.
- Browser eviction can remove the pack before or after update preparation.
  Continue explains how to reconnect and retry, and the other careers remain
  available. For the two-build browser check see [PWA QA](../QA-pwa.md#uk-career-updates-in-chromium-2124).
