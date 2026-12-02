# RudraPDF — handover notes

Written when work stopped so whoever picks this up can carry on without re-deriving context.

## What this project is

RudraPDF (folder `OpenPDF`, app id `local.rudrapdf.toolkit`) is a private, offline-first PDF toolkit: React + TypeScript + Vite front end, PDF.js for rendering, pdf-lib / `@cantoo/pdf-lib` for editing, JSZip, xlsx, and an Electron shell for the desktop build.

- Entry: `index.html` → `src/main.tsx` → `src/App.tsx` (shell: theme + hash routing)
- Landing page: `src/components/LandingPage.tsx`, routing in `src/lib/route.ts`
- Studio (the editor): `src/StudioApp.tsx`, lazy-loaded from `App`
- PDF engine: `src/lib/pdf.ts`, page rendering in `src/components/PageView.tsx`
- Tools: compress, convert, export, sign, security, form builder, sample doc (`src/lib/*.ts`)
- Saved copies: `src/lib/sync.ts` (IndexedDB store) + `src/components/SyncDialog.tsx`; `supabase/schema.sql` is left over from the old cloud sync and is no longer used
- Electron: `electron/main.cjs`, `electron/preload.cjs`, bridge typings in `src/electron.d.ts`
- Tests: `tests/core.test.ts`, `tests/copyStore.test.ts`, `tests/themes.test.ts`, `tests/handover.test.ts`, `tests/route.test.ts` (vitest)
- Handover view: `src/lib/handover.ts` + `src/components/HandoverDialog.tsx` (see below)

## State right now (verified before the last change)

- `npm run build` passes (tsc + vite). Non-blocking warnings only: `pdf-lib` is dynamically imported in `src/lib/sign.ts` but statically imported from `src/StudioApp.tsx` and elsewhere; `src/lib/security.ts` likewise; chunks over 500 kB (`StudioApp`, `ToolkitDialog`).
- `npx vitest run` passes: 27 tests across 5 files.
- `run_app` was up at `http://localhost:3000/` (title `RudraPDF — private PDF toolkit`) with no console errors, and `/#/studio` loaded with none either.
- Git: branch `main`, **no commits yet**, no remotes. Everything is untracked/uncommitted — nothing was ever committed or pushed in this session.

## What changed in this session

### Look and feel

- New `src/lib/theme.ts`: nine full palettes (`studio`, `aura`, `sunset`, `ocean`, `mint`, `rosegold`, `midnight`, `chroma`, `graphite`). Each is a `ThemePalette` of 40 semantic colour keys; `Theme` wraps it with id, name, mode and a premium flag. Exports `DEFAULT_THEME_ID = 'studio'`, `themeById`, `cssVarName`, `readStoredThemeId` / `storeThemeId` (key `rudrapdf.theme`), and `applyTheme`, which sets `data-theme`, `data-theme-mode`, `style.colorScheme`, every `--rp-*` CSS variable on `<html>`, and the `meta[name="theme-color"]`.
- New `src/theme.css`: `:root` fallbacks plus `[data-theme]`-prefixed overrides for header, toolbar, panels, thumbnails, editor, toasts, dialogs, toolkit, sync dialog, forms and inputs; styling for the theme trigger and the theme dialog. Only variables change between themes — no per-theme markup — so a new palette needs no CSS edits.
- New `src/components/ThemeDialog.tsx`: gallery of all nine themes with mini previews, a PLUS badge on the six premium-looking ones (all free), `aria-pressed` selection, calls `onSelect(id)`.
- `src/App.tsx` holds `themeId` now (see the landing page section below); its header `theme-trigger` button shows the current theme name and opens `ThemeDialog`.
- `src/main.tsx` applies the stored theme before first render and imports `./styles.css` then `./theme.css`.

### Faster startup

- `ToolkitDialog`, `ExportDialog` and `SignatureDialog` are now `React.lazy` imports behind one `<Suspense fallback={null}>`, so the PDF engine and tool code leave the first paint. `SyncDialog` and `ThemeDialog` stayed static (small, and the theme button is always visible).

### Copies on this laptop

- `src/lib/sync.ts`: the cloud path is gone. `CopyStore` (`all`, `get`, `put`, `remove`) with two implementations — `localCopyStore` over IndexedDB (`rudrapdf.copies.v1` › `documents`, keyPath `id`, one transaction per call, `onblocked` reported as a message) and `memoryCopyStore` for tests. On top: `listStoredCopies` (summaries sorted newest first, `bytes` from the base64 length), `saveStoredCopy` (stamps `new Date().toISOString()` and writes the sync mark), `readStoredCopy` (validates the payload, writes the mark) and `deleteStoredCopy` (clears the mark). `copyChanged(storedUpdatedAt, mark)` replaced `cloudCopyChanged`. Still no upload anywhere and no network call at all.
- `src/components/SyncDialog.tsx`: now "Copies on this laptop" — storage note, the open document row (Save / Update / Replace stored copy, with the newer-copy confirm), the copy list with Restore and Delete, and the size total. No URL, key, sign-in or Supabase wording; the `sync-*` CSS classes are reused as they were.
- The studio header button reads `Copies` (❐), the landing door card and header link read "Saved copies", and the studio notice says "Copy restored from this laptop."

### Rename to RudraPDF

Display-level only: `index.html` title, `src/App.tsx`, `SyncDialog`, `ToolkitDialog`, `src/lib/sign.ts`, `electron/main.cjs`, `README.md`, `.freemilk/launch.json`, and `package.json` (`name: rudrapdf`, `appId: local.rudrapdf.toolkit`, `productName: RudraPDF`).

Deliberately **not** renamed, so existing data keeps working: the `openPdfDesktop` preload bridge, the `OPENPDF_DEV_URL` env var, the `openpdf.*` localStorage keys, and the `openpdf_documents` Supabase table (left over from the old cloud sync; the app no longer reads it).

### Tests added

- `tests/copyStore.test.ts` (8 tests): the conflict guard around the sync mark, plus the store round trip (save → list → read), re-saving one document keeps a single row, newest first, delete then missing, and a copy with incomplete editing data is refused.
- `tests/themes.test.ts` (4 tests): unique theme ids, at least eight themes, dark mode present with at least four premium, every palette complete, `cssVarName` mapping and fallback.
- `tests/handover.test.ts` (6 tests): the notes file is read, headings / bullets / code blocks stay apart, sections are grouped and filtered, the document title is dropped, bold and inline code split.
- `tests/route.test.ts` (4 tests): bare / `#/` / `#/?theme=aura` read as the landing page, `#/studio` and `#/studio/create` as the studio, `parseIntent` for `#/studio`, `create`, `sign`, junk, wrong prefixes and empty strings, and `studioHash()` / `studioHash('sync')` / `studioHash('open')` round-trip.

### Handover view

- `src/lib/handover.ts` imports `HANDOVER.md?raw`, so the dialog always shows the file as it is in the repository. A small parser turns it into headings, paragraphs, lists and code blocks; `buildSections` groups per `##` section (a level-1 heading is dropped — the dialog header carries it) and leaves the leading text as an untitled opening section; `filterSections` is a word filter over titles and bodies.
- `src/components/HandoverDialog.tsx`: section rail with a `#`-free nav, search field (autofocused, Escape closes the dialog), scroll-spy highlight as the body scrolls, jump-to-section, an “Open issue” section styled as a warning, a count footer and `Copy notes` to the clipboard. Styling lives at the end of `src/styles.css`, including a single-column layout under 640px.

### Landing page and studio split

- `src/lib/route.ts`: `View = 'landing' | 'studio'`, `StudioIntent` (`open`, `create`, `organize`, `convert`, `compress`, `secure`, `sign`, `sync`, `handover`), `parseView`, `parseIntent`, `studioHash`, `readView`, `readIntent`, `goToStudio`, `goToLanding`, `subscribeToView` (`hashchange`), and `holdPendingDocument` / `takePendingDocument` to hand a file the home page has already read over to the studio. Hash routing because the published build serves static files, where only `/` exists.
- `src/components/LandingPage.tsx`: brand bar with Sign in, Open the studio and the theme button; hero with `Open a PDF` (own hidden file input, `.pdf` check) and `Create a PDF`; three door cards (Open / Create / Sign in); six service cards (Organize, Convert, Compress, Password & security, Sign & share, Handover notes); the nine theme swatches with an “All themes” button; promises and footer links. Styling at the end of `src/theme.css` (aurora background, doors, services, swatches, `@media` at 900px and 640px).
- `src/StudioApp.tsx` is the old `src/App.tsx`, now taking `themeId`, `intent`, `active` and `onHome`. It opens the matching dialog for the intent on arrival, uses a file handed over by the landing page before making the welcome PDF, keeps its keyboard shortcuts behind `active`, and the RudraPDF lockup in the header is the button that goes home (`.brand-home`, no separate Home button any more).
- `src/App.tsx` is the shell: it decides landing vs studio, applies and stores the theme once for both, and keeps the studio mounted (`.studio-host-hidden`, `display: none`) after the first visit so returning home never discards the open document. `StudioApp` is `React.lazy`, so the PDF engine stays off the home page's first paint.

### Sharper page preview

- `src/lib/pdf.ts`: `renderPageToCanvas(doc, page, scale, canvas, quality)` takes `RenderQuality` (`pixelRatio`, `auto`, `extra`) and draws the page at `scale × pixelRatio` device pixels while still reporting the CSS layout size, so the browser downsamples instead of upscaling. `previewPixelRatio(width, height, extra = 1.25)` picks the screen density times a little extra (capped at 3×, and by `PREVIEW_MAX_PIXELS = 12M` so a deep zoom stays around 48 MB of pixels). It renders into a private buffer canvas and blits once, so an overlapping render (fast zooming) can no longer hit PDF.js' "same canvas during multiple render() operations" error. Defaults keep `pixelRatio` 1, so compress and export (which divide by `scale`) are unchanged.
- `src/components/PageView.tsx`: renders with `{ auto: true }`, re-renders when `window.devicePixelRatio` changes (window `resize`, e.g. moving to another display), zooms 0.4×–4× with a 25% step past 200%, and the zoom control's tooltip states the sampling.
- `src/components/SidePanel.tsx`: thumbnails render one page at a time at 0.62 scale with the screen density (`thumbImage` prefers lossless WebP at 0.96, falling back to PNG — JPEG made the text mushy), all pages rather than only the first six, and again whenever the document or the display density changes. The preview box is now the panel's full width at 232 px tall instead of a 138×99 thumbnail, so page text is readable.

### Phones

- A pinch on the page scales it with a CSS transform while the fingers move, then commits one zoom on release (`PageView`'s `pinch` ref), so the page is not re-rendered on every touch move; the surface blocks the browser's own pinch (`touchmove` with `preventDefault`, `gesturestart`/`gesturechange` for Safari) so the header and toolbar stay put. The zoom controls gained a `Fit` button that measures the `.document-scroller` and fits the page's width.
- `src/lib/zoom.ts` holds `MIN_ZOOM` 0.4, `MAX_ZOOM` 4, `MAX_FIT_ZOOM` 1.5, `clampZoom` (1% steps) and `fitZoomForWidth(pageWidth, availableWidth, margin)`; the studio's phone fit and the Fit button both use it, and `tests/zoom.test.ts` covers the range, the fit and the unmeasurable fallback (31 tests in 6 files).
- `src/styles.css` ends with a `@media (max-width: 720px)` block: the body loses its 760 px minimum width, the workspace shows one pane at a time, and a `.mobile-dock` (Pages / Document / Tools) switches between the page thumbnails, the document and the properties panel. `src/StudioApp.tsx` holds `mobilePane` and renders the dock; choosing a page in the Pages pane (thumbnail, form field, search result) returns to the document.
- The page fits the screen: on load with a phone-width window, `StudioApp` reads the first page's unzoomed width and sets the zoom to the screen width, so a page needs no pinching and no sideways scrolling. `PageView` sizes the page surface by width plus `aspect-ratio`, and CSS caps it at `max-width: 100%`, so a narrower window shrinks the page instead of clipping it; the canvas keeps its device-pixel resolution.
- Touching the page scrolls it with the Select tool (`touch-action: pan-y`) and belongs to the drawing only while a draw tool is active (`touch-action: none`); a two-finger pinch is the page's own zoom above. The selected mark-up's resize handle is 18 px on a phone. Dialogs take the whole screen, their footers wrap, the toolkit navigation moves to the top, and inputs are 16 px on phones so iOS does not zoom the page when one gets focus. The header actions become a three-column grid so Save and Export stay on screen, and `index.html`'s viewport carries `viewport-fit=cover` for the safe-area padding on the header, dock and dialog footers.
- Between 921 and 1380 px the toolbar wraps onto a second row (`.toolbar-spacer` is hidden, `.document-actions` go right). At 1280 px Export PDF used to be clipped off the right edge; now every action is visible without horizontal scrolling. Phones keep the single swipeable row.
- Notices clear themselves after 4.2 s in one effect in `StudioApp` (`showNotice` only sets the text), so a toast no longer sits over the page on a phone until it is closed; errors still wait for their ×.
- Not checked on a real phone or in iOS Safari: only a 393×852 desktop-browser viewport (landing, document, pages, tools and the toolkit dialog). Touch drawing, pinch zoom and the safe-area insets still need a device.

## Decisions worth keeping

- Copies stay opt-in and local: nothing is written, restored or deleted without an explicit click, and nothing leaves the laptop. Storage is the browser's IndexedDB, so the desktop build keeps it in the app profile; a very large library can hit the profile's quota.
- All themes are free; the PLUS badge is presentation only.
- Theme data lives in TypeScript, not CSS files, so adding a palette is one object.
- Lazy dialogs were chosen over lazy-loading the PDF engine itself: the engine is needed on first render, so deferring it would only move the cost.

## Open issue (unresolved)

Run failed once with:

> `npm run dev`, from `.freemilk/launch.json`, stopped by itself, with exit code 0.

Not reproduced or diagnosed. At the time of checking, nothing was listening on port 3000 (`lsof -nP -iTCP:3000 -sTCP:LISTEN` empty), no vite/node process was running, Node `v26.12.1`, npm `11.20.0`. Current `.freemilk/launch.json`:

```json
{"version":"0.0.1","configurations":[{"name":"RudraPDF","runtimeExecutable":"npm","runtimeArgs":["run","dev"],"port":3000}]}
```

`package.json` dev script: `vite --host 0.0.0.0 --port 3000`.

Suggested next steps:

1. Reproduce: run `npm run dev` with `run_in_background` and read the output — a clean exit 0 usually means the command never really started a server (wrong script, port already held by a stale server, or a non-interactive exit).
2. Check for a stale server or a second launch configuration shadowing `.freemilk/launch.json`.
3. If the command is the problem, write the corrected one to `.freemilk/launch.json` (it is read before `.claude/launch.json` and Codex's config) and verify with `run_app`, using `restart: true`.
4. Report the cause and fix back, then leave it for review.

## Ideas discussed but not started

- Show explicitly which copy is newer (stored vs the one open) on restore, with a timestamp comparison.
- Encrypt stored copies at rest with a passphrase (WebCrypto before writing to IndexedDB).
- Version history and rollback in the copy list, and a "back up copies to a folder" export.
- A real-device test of the IndexedDB store in the Electron build.

## Housekeeping

- `Report 2Dec.pdf` lives only at `/scratchpad/Report 2Dec.pdf`. The copy to `/Users/ayaan/Desktop/Report 2Dec.pdf` never got approval and timed out; re-copy it if the Desktop copy is still wanted.
- `dist/`, `node_modules/` and a stray `.npm-cache/` exist in the folder and are ignored by git.
