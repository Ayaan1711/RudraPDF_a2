# Changelog

Notable changes, newest first, written for the person using the app rather than for
the person reading the diff. The project version lives in `package.json`; this file
starts now and records what is in the working tree.

## Unreleased

### Interface

- The header now says whether the open document holds unsaved work: a small chip
  reads **Unsaved changes** once you mark a page up or edit the metadata, and returns
  to **No changes** after a save or export. On a phone the chip shrinks to its dot so
  the document name keeps the room.
- `[` and `]` step the stroke width through 1, 2, 3, 4, 6, 8 and 12 px without leaving
  the page; a notice confirms the size and the toolbar slider follows.
- <kbd>⌘/Ctrl</kbd> + <kbd>D</kbd> duplicates the selected mark-up, or else the last
  one on the page, a little down and to the right, ready to drag.

### Copies on this laptop

- The saved-copies library can be searched by name or note, sorted by newest, name or
  size, and filtered to starred copies. Each copy takes a one-line note and a star,
  and both survive saving the document again; neither counts as a new version.
- A storage bar shows how much the copies take up against the room the browser
  reports, naming the largest, so the limit is visible before it is reached.
- **Ask the browser to keep them** requests persistent storage, with a plain sentence
  about what the browser may otherwise do and what it answers.

### Checks

- A new test scans the interface strings for HTML entities, so a literal
  `&rsquo;`-style slip cannot reach the reader again. The five XML escapes used when
  generating markup are left alone.
- `ARCHITECTURE.md`, `CONTRIBUTING.md`, this changelog and the issue/PR templates were
  added, so the shape of the code and the definition of done are written down.

## Earlier, already in the tree

- Mark-up toolbar redesigned; export dialog gained page-number and watermark options
  that are remembered; copies keep eight versions and restore as a new copy; typed or
  drawn signatures place a real `/Sig` field with a `/Reason` and `/M`; phone layout
  with panes, dock, pinch zoom and the long-press palette; thumbnails render only near
  the screen and match each page's shape.
