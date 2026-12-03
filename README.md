# RudraPDF

RudraPDF is a free, open-source PDF editor and toolkit. It has no subscription, watermark, file-size paywall, or paid/locked feature. Documents are opened, processed, and saved locally in your browser or optional Electron desktop shell by default. Saved copies live in this laptop's own storage and are written only when you click “Save a copy”; nothing is uploaded or sent anywhere. The optional AI provider call is also explicit; extracted text goes directly from your browser to the endpoint you configure.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3001. To try it on a phone, open `http://<this laptop's IP>:3001` from a phone on the same network; the dev server listens on all interfaces. To make a static production build, run `npm run build`; the output is in `dist/` and needs no application server. Bun users can run `bun install && bun x vite --host 0.0.0.0 --port 3001`. The port is set in one place only, the `dev` script in `package.json`.

Optional desktop shell (Electron downloads its runtime during dependency installation):

```sh
npm run desktop
npm run dist
```

`npm run dist` targets NSIS for Windows, DMG for macOS, and AppImage and DEB for Linux. Packaging cross-platform installers may require the platform's native build tools.

## Run it on GitHub

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) installs the lockfile's dependencies, runs the tests, type-checks and builds, then publishes `dist/` to GitHub Pages on every push to `main`. The build uses relative asset paths, so it works under a project URL such as `https://<account>.github.io/RudraPDF_a2/` as well as at the root, and the hash routing needs no rewrite rules.

Turn it on once: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Only the repository's owner can change that setting, so the workflow does not try to create the site itself; until it is set, the build job still passes and the deploy job stops with `Get Pages site failed`. A private repository needs a plan that includes Pages. The studio still runs entirely in the visitor's browser: the page it serves is static, and publishing it uploads no document.

## Privacy

PDF.js renders and searches documents in the browser. PDF-lib and @cantoo/pdf-lib edit, create, secure, and write files on the same machine. There is no analytics, telemetry, remote logging, or RudraPDF document-processing server. Optional AI is per request: the on-device extractive summary needs no key; provider-based summaries/questions use the endpoint, model, and key you configure in this browser's local storage. When you press the provider action, the selected document text is sent directly to that provider and nowhere through RudraPDF. Saved copies stay on this laptop: they are written to this browser's own storage (or, in the desktop build, the app's data folder) and never leave the device. Treat your AI provider's privacy policy as applying to those explicit requests.

## Ethics and security

This is a local document tool, not legal advice, and its controls are not a substitute for reviewing a final document. Redaction export rasterizes document pages and applies the redaction pixels before writing a fresh PDF; this prevents covered text or page objects from being recovered from that output, at the cost of a selectable text layer on rasterized pages. Password encryption uses the PDF AES-256 security handler. PDF reader permission flags are advisory and some readers may not enforce them. Always verify sensitive output in a separate viewer before sharing.

## Copies on this laptop

Copies are off the network: they live in this laptop's own storage and are written only when you ask. Open **Saved copies** in the studio header (or visit the saved copies card on the home page), then click “Save a copy” to keep the PDF open now, together with its mark-ups, form placements, and metadata.

The store is the browser's IndexedDB database `rudrapdf.copies.v1`, object store `documents`; the Electron build keeps that profile in the app's data folder. The library has a search over names and notes, a sort by newest, name or size, and a star that filters it to the handful you actually use; each copy takes a short note of its own. A storage bar under the library shows what the copies take up against the room the browser reports, and a button asks the browser to keep them rather than clear them when space runs short. Restoring and deleting copies are explicit actions too, and a copy that changed since you last saved or restored it asks before it is replaced. Clearing this browser's site data removes every copy, so keep your originals somewhere else as well. Older builds wrote copies to a Supabase project of your own; [`supabase/schema.sql`](supabase/schema.sql) is kept for those copies but is no longer used by the app.

## Why it is free

RudraPDF is MIT-licensed software. There is no paid tier, trial, watermark, advertising, or monetization of documents. Saved copies use this laptop's own storage, not a paid RudraPDF service, and nothing is hosted. You may inspect, fork, and redistribute the source under the MIT license. Contributions and self-hosted builds are welcome.

## Features

- PDF.js page viewing and text search; page thumbnails, reorder, rotate, duplicate, delete, blank-page insertion, extraction, merge, and range-based split.
- Local mark-ups: highlights, redaction, rectangles, ellipses, lines, arrows, ink, text, notes/comments, images, and signatures; annotation style controls and undo/redo. `[` and `]` step the stroke width through the preset sizes, and <kbd>⌘/Ctrl</kbd> + <kbd>D</kbd> duplicates the selected mark-up (or the last one on the page) a little down and to the right.
- The header says whether the open document holds unsaved work — **Unsaved changes** once you mark a page up or edit the metadata, **No changes** after a save or export — so nothing is closed by mistake thinking it was written out.
- Export with flattened mark-ups, flattened AcroForms, page numbers (format, corner, skipping the cover), a watermark with a colour, size, opacity and position, and metadata editing; the last choices are remembered for the next export. Redaction exports are rasterized and metadata/document structure is rebuilt cleanly.
- AcroForm text, checkbox, dropdown, and radio fields; local signing packages with a real empty PDF signature field, signing instructions, and email/share helpers.
- PDF-to-DOCX/XLSX/CSV and office/text-to-PDF conversion; lossless repacking and conditional raster compression.
- AES-256 PDF passwords, permission flags, correct-password unlock, and SHA-256 fingerprints.
- Optional BYO-key OpenAI-compatible AI summary/questions, plus manual, per-document copies kept on this laptop. Each copy keeps up to eight earlier versions beside it (with a time and the document's fingerprint) and restoring one writes a new dated copy rather than replacing the open file. If a copy changed since this device last saved or restored it, saving asks before replacing it.
- Signatures typed or drawn once and kept for reuse; a placed signature is a real AcroForm `/Sig` field with a `/Reason` and a dated `/M`.
- Nine appearance themes, including premium and dark sets; the picker is remembered on each device.
- A phone layout: one pane at a time (Pages, Document, Tools) with a bottom dock, pages fitted to the screen, full-screen dialogs, a header that keeps Save and Export reachable and names the open document, pinch to zoom on the page, and a Fit button in the zoom controls. A long press on the page offers the last five colours and widths, a two-finger tap takes back the last mark-up, and drawing rejects a palm. Exports on a phone go to the share sheet (Messages, Mail, Files) instead of a download.
- Installable: a web app manifest and icon let the studio be added to a home screen, and a PDF opened from another app or the file manager lands in the editor.

## Honest known limits

- Office fidelity is content-first: text, basic styles, sheet cells, and slide text are preserved as practical, not pixel-perfect layout, fonts, embedded images, or complex shapes. Office-to-PDF renders text, headings, slide text, and table rows; images and advanced effects are not reproduced.
- Characters outside the standard PDF font set (including CJK and emoji) become `?` in PDF text output. Latin text, accents, and smart punctuation are retained where the source font encoding permits.
- Scanned PDFs need OCR before their text can be searched, summarized, or converted. OCR is not bundled in this build and no OCR model is fetched, because the app promises to download nothing: the app does not download OCR models or send scans anywhere. Search reads a page's own text layer only.
- The panels are tested by unit tests (`npx vitest run`) and by a budget test that times a 200-page book, a 4,000-mark-up document and a damaged file, but there is no end-to-end browser test: no Playwright run of a drag, a rotate, a save and a reopen. Add Playwright (a new dev dependency) to cover that.
- Saved copies live in one place on one laptop: this browser's storage, or the desktop app's data folder. They are not synced to other devices, they disappear when that browser's site data is cleared, and they share the browser profile's size limit, so a very large library can be refused.
- Mark-up text uses standard PDF fonts (WinAnsi) when possible. Unsupported scripts are represented with `?` in PDF exports; existing system fonts are not downloaded or embedded.
- Signing packages are created locally and include a standard empty PDF /Sig field, but RudraPDF does not create certificate-based digital signatures or validate signatures. The recipient must use a trusted PDF signing tool. Hosted/tracked e-signatures are not included. Secure share creates a password-protected file and message; it does not host a link.
- Unlocking requires the real password; there is no cracking. Unsupported encryption schemes can fail. Editing an encrypted document works on a decrypted in-memory copy; the original file on disk is never changed.
- Desktop packaging downloads Electron during `npm install`; if that is blocked, the web app can still be installed and built.
- Thumbnails are rendered only for the pages near the screen, a few at a time, with the page's marks drawn over each card; a very long document fills its thumbnail pane as you scroll rather than all at once.
- The phone layout is checked in a desktop browser at a phone-sized window, not on a real phone or in iOS Safari: touch drawing, pinch zoom and the safe-area insets still need a device test. A phone also renders pages more slowly than a laptop, so a very large or image-heavy PDF can take a moment to open.

## License

MIT. See [LICENSE](LICENSE).
