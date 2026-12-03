# Architecture

A map of the code for the next person to change it. Everything runs in the tab (or
in the Electron shell); there is no application server and nothing to deploy besides
static files.

## Where a request goes

- `index.html` loads `src/main.tsx`, which applies the remembered theme, starts the
  dialog focus trap from `src/lib/focus.ts`, and registers the file handler that
  hands a PDF opened from Files or Mail to the studio.
- `src/App.tsx` owns the view: `#/` is the landing page, `#/studio/<intent>` is the
  editor. The studio is `React.lazy`-loaded and stays mounted once opened, hidden with
  `studio-host-hidden` when the home page is shown, so going home never throws away
  the open document.
- `src/lib/route.ts` reads and writes the hash, and carries a document handed over
  from another app (`holdPendingDocument` / `takePendingDocument`).
- `src/StudioApp.tsx` is the studio: the open document, its marks, its forms, its
  metadata, the selection, undo history, export and save, and the keyboard shortcuts.

## The document model

One component holds the state, and everything else is a view of it:

- `bytes` — the PDF as it is on disk, never edited in place.
- `doc` — the pdf.js handle used for rendering and text.
- `annotations` — every mark-up, in one array.
- `forms` — AcroForm fields to be written on export.
- `metadata`, `filename`, `currentPage`, `zoom`, the tool and its style.

Undo is snapshot-based: `past` and `future` refs hold copies of
`{ bytes, annotations, forms, filename }`. A page operation re-reads the bytes
through pdf.js, so history costs memory rather than complexity; the stack is capped
at 80 entries.

**Mark coordinates are fractions of the page (0–1), not pixels.** That is what lets
a mark survive a zoom change and a different screen. When a page is turned,
`src/lib/rotation.ts` re-expresses each mark in the turned page's frame, so the
markers stay over the words they were drawn on in both directions.

## Rendering

`src/components/PageView.tsx` draws a page with pdf.js into a canvas and lays the
marks over it as absolutely positioned elements sized in percentages. Pointer input
is normalised to fractions, and the touch paths (palm rejection, two-finger undo,
long-press palette) live there too, next to the drawing code they belong to.

`src/components/SidePanel.tsx` renders thumbnails only for the pages near the
viewport, watched by an `IntersectionObserver`, and draws each page's marks over its
card. It also records each page's aspect ratio so a card matches the real page.

## Export

`src/lib/export.ts` writes the file: pdf-lib loads the original bytes, the marks are
drawn as vector shapes (or the pages are rasterised first when a redaction must not
be recoverable), page numbers and the watermark are stamped, metadata is set, and the
result is handed back as bytes. `deliverBytes` chooses between a download and the
share sheet; the Electron shell gets `window.openPdfDesktop.saveFile` instead.

`src/lib/formBuilder.ts` adds AcroForm fields, including signature fields with a
`/Reason` and a dated `/M`. `src/lib/security.ts` handles AES-256 passwords and
fingerprints; `src/lib/convert.ts` and `src/lib/compress.ts` back the toolkit.

## Storage

Nothing is uploaded. What stays on the device:

- **Copies** — IndexedDB `rudrapdf.copies.v1`, object store `documents`
  (`src/lib/sync.ts`). A copy keeps up to eight earlier versions beside it, and
  restoring one writes a new copy rather than replacing the open file.
- **Preferences** — `localStorage`: the theme id (`rudrapdf.theme`), the last export
  options, the kept signatures, the AI endpoint and key you entered, and the
  one-time tour flag. Each is read through its own module.

## Appearance

`src/lib/theme.ts` holds the palettes and applies one as `--rp-*` custom properties on
`<html>`; `src/theme.css` and the themed rules in `src/styles.css` consume only those
variables. A new colour belongs in the palette, not in a component.

## Build and checks

Vite builds the plain static site into `dist/` (`npm run build`, which type-checks
first). pdf.js and pdf-lib are split into their own chunks in `vite.config.ts`, so a
browser caches the engines while the studio's own code is rebuilt.

Tests run under Vitest in `tests/`: geometry and rotation, export options, the copy
store, routing, themes, zoom, the handover notes, an entity scan over the interface
strings, and a budget test that times a 200-page document, a heavily marked-up one
and a damaged file. `npx tsc --noEmit` is part of the build.

## Known shape limits

`StudioApp.tsx` is one large component; splitting it into hooks is the next
structural change worth making, and it is listed in the suggestions sheet rather than
done. There is no end-to-end browser test: drags, rotations, saves and reopens are
covered by hand.
