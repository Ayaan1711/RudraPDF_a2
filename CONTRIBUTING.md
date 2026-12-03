# Contributing

RudraPDF is a local-first PDF editor: it opens, edits and writes documents in the
browser (or the Electron shell), keeps copies on the device, and sends nothing
anywhere unless you press a button that says so. Changes are judged by that promise
first.

## Run it

```sh
npm install
npm run dev          # http://localhost:3001, listens on all interfaces
```

A phone on the same network can open `http://<this laptop's IP>:3001`.

## Check it

```sh
npx tsc --noEmit     # types, no output
npx vitest run       # unit, geometry, store and budget tests
npm run build        # type-check plus the static build in dist/
```

All three should pass before a change is finished. If a change touches geometry,
rotation, export options or the copy store, add or extend a test in `tests/` rather
than checking it by eye: those are the places a mistake is silent.

## What "done" means here

- The type check, the tests and the build pass.
- The behaviour was tried in the running app, at both a desktop width and a phone
  width (`npm run dev`, then narrow the window to about 400 px).
- Anything the change cannot do is written down in `README.md` under the honest
  limits, rather than left for someone to discover.
- No new dependency, no new network call, and no new storage key without saying so
  in the pull request.

## Conventions

- **One concept per module** in `src/lib/`. A new capability usually belongs there
  and gets a test, rather than growing inside a component.
- **Colours come from the theme.** Add a variable in `src/lib/theme.ts` and use it
  through `src/theme.css`; a hard-coded hex will not survive the nine palettes.
- **Coordinates are fractions of the page.** Marks, forms and hit-testing all use
  0–1 values so zoom and screen size cannot break them.
- **Comments explain why.** The code already says what it does.
- **House style** is one line per idea where it reads clearly, `const` arrows for
  helpers, and named props over positional arguments in components.
- Do not reformat code a change does not touch, and do not edit `dist/`,
  `node_modules/` or `release/`.

## Pull requests

Small, single-purpose, with the checks above run and the reason for the change in the
description. If the change is visual, say what to look at; if it changes a file the
app writes, say what changed in the output.
