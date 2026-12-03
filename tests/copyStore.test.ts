import { describe, expect, it } from 'vitest';
import {
  copyChanged,
  deleteStoredCopy,
  filterCopies,
  listStoredCopies,
  memoryCopyStore,
  readStoredCopy,
  saveStoredCopy,
  setCopyFavourite,
  setCopyNote,
  sortCopies,
  storageReport,
  type CopyPayload,
  type CopySummary,
  type StoredCopy,
} from '../src/lib/sync';

const payload = (overrides: Partial<CopyPayload> = {}): CopyPayload => ({
  id: 'doc-1',
  filename: 'notes.pdf',
  content_base64: 'JVBERi0xLjQ=',
  annotations: [],
  forms: [],
  metadata: { title: '', author: '', subject: '', keywords: '' },
  ...overrides,
});

const stored = (overrides: Partial<StoredCopy> = {}): StoredCopy => ({ ...payload(), updated_at: '2025-12-02T10:00:00.000Z', ...overrides });

describe('Stored copy conflict guard', () => {
  it('flags a stored copy that changed after the last local write', () => {
    expect(copyChanged('2025-12-02T10:05:00.000Z', '2025-12-02T10:00:00.000Z')).toBe(true);
  });

  it('accepts a stored copy that matches or predates the last write', () => {
    expect(copyChanged('2025-12-02T10:00:00.000Z', '2025-12-02T10:00:00.000Z')).toBe(false);
    expect(copyChanged('2025-12-02T09:58:00.000Z', '2025-12-02T10:00:00.000Z')).toBe(false);
  });

  it('never blocks a first save or a missing timestamp', () => {
    expect(copyChanged('2025-12-02T10:05:00.000Z', '')).toBe(false);
    expect(copyChanged(undefined, '2025-12-02T10:00:00.000Z')).toBe(false);
    expect(copyChanged('not-a-date', '2025-12-02T10:00:00.000Z')).toBe(false);
  });
});

describe('Copies on this laptop', () => {
  it('saves a copy, then lists and reads it back', async () => {
    const store = memoryCopyStore();
    const updatedAt = await saveStoredCopy(payload(), store);
    expect(updatedAt).toBeTruthy();

    const summaries = await listStoredCopies(store);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ id: 'doc-1', filename: 'notes.pdf' });
    expect(summaries[0].bytes).toBeGreaterThan(0);

    const copy = await readStoredCopy('doc-1', store);
    expect(copy.filename).toBe('notes.pdf');
    expect(copy.content_base64).toBe('JVBERi0xLjQ=');
  });

  it('replaces the copy of a document that is saved again, keeping one row', async () => {
    const store = memoryCopyStore();
    await saveStoredCopy(payload(), store);
    await saveStoredCopy(payload({ filename: 'renamed.pdf' }), store);

    const copies = await listStoredCopies(store);
    expect(copies).toHaveLength(1);
    expect(copies[0].filename).toBe('renamed.pdf');
  });

  it('lists the newest copy first', async () => {
    const store = memoryCopyStore([stored({ id: 'older', filename: 'older.pdf', updated_at: '2025-12-01T09:00:00.000Z' })]);
    await saveStoredCopy(payload({ id: 'newer', filename: 'newer.pdf' }), store);

    const copies = await listStoredCopies(store);
    expect(copies.map((copy) => copy.id)).toEqual(['newer', 'older']);
  });

  it('deletes a copy and then reports it as missing', async () => {
    const store = memoryCopyStore([stored()]);
    await deleteStoredCopy('doc-1', store);
    expect(await listStoredCopies(store)).toHaveLength(0);
    await expect(readStoredCopy('doc-1', store)).rejects.toThrow(/could not be found/);
  });

  it('refuses a copy whose editing data is incomplete', async () => {
    const broken = { ...stored(), annotations: undefined } as unknown as StoredCopy;
    const store = memoryCopyStore([broken]);
    await expect(readStoredCopy('doc-1', store)).rejects.toThrow(/mark-ups/);
  });
});


describe('Notes and stars on a copy', () => {
  it('keeps the note and the star when the document is saved again', async () => {
    const store = memoryCopyStore([stored({ note: 'signed copy', favourite: true })]);
    await saveStoredCopy(payload({ filename: 'resaved.pdf' }), store);

    const [copy] = await listStoredCopies(store);
    expect(copy.filename).toBe('resaved.pdf');
    expect(copy.note).toBe('signed copy');
    expect(copy.favourite).toBe(true);
  });

  it('writes a note without touching the save time or adding a version', async () => {
    const store = memoryCopyStore([stored()]);
    await setCopyNote('doc-1', '  for the tax file  ', store);

    const copy = await store.get('doc-1');
    expect(copy?.note).toBe('for the tax file');
    expect(copy?.updated_at).toBe('2025-12-02T10:00:00.000Z');
    expect(copy?.versions ?? []).toHaveLength(0);
    expect((await listStoredCopies(store))[0].note).toBe('for the tax file');
  });

  it('limits a note to 180 characters', async () => {
    const store = memoryCopyStore([stored()]);
    await setCopyNote('doc-1', 'x'.repeat(400), store);
    expect((await store.get('doc-1'))?.note).toHaveLength(180);
  });

  it('stars and unstars a copy', async () => {
    const store = memoryCopyStore([stored()]);
    await setCopyFavourite('doc-1', true, store);
    expect((await listStoredCopies(store))[0].favourite).toBe(true);
    await setCopyFavourite('doc-1', false, store);
    expect((await listStoredCopies(store))[0].favourite).toBe(false);
  });

  it('reports a note for a copy that has gone', async () => {
    await expect(setCopyNote('missing', 'note', memoryCopyStore())).rejects.toThrow(/could not be found/);
  });
});

const summary = (overrides: Partial<CopySummary>): CopySummary => ({
  id: 'doc',
  filename: 'doc.pdf',
  updated_at: '2025-12-02T10:00:00.000Z',
  bytes: 2048,
  versions: 0,
  ...overrides,
});

describe('Finding copies in the library', () => {
  const copies = [
    summary({ id: 'a', filename: 'Invoice March.pdf', note: 'paid', bytes: 300, updated_at: '2025-12-01T09:00:00.000Z' }),
    summary({ id: 'b', filename: 'Annual report.pdf', note: 'Board reading', bytes: 900, updated_at: '2025-12-03T09:00:00.000Z', favourite: true }),
    summary({ id: 'c', filename: 'notes.pdf', bytes: 100, updated_at: '2025-12-02T09:00:00.000Z' }),
  ];

  it('matches the name, ignoring case, and trims the search', () => {
    expect(filterCopies(copies, '  INVOICE ').map((copy) => copy.id)).toEqual(['a']);
  });

  it('matches a note as well as a name', () => {
    expect(filterCopies(copies, 'board').map((copy) => copy.id)).toEqual(['b']);
  });

  it('returns everything for an empty search, and only starred copies when asked', () => {
    expect(filterCopies(copies, '')).toHaveLength(3);
    expect(filterCopies(copies, '', true).map((copy) => copy.id)).toEqual(['b']);
    expect(filterCopies(copies, 'notes', true)).toHaveLength(0);
  });

  it('sorts newest, by name, or largest first without changing the list given', () => {
    expect(sortCopies(copies, 'recent').map((copy) => copy.id)).toEqual(['b', 'c', 'a']);
    expect(sortCopies(copies, 'name').map((copy) => copy.id)).toEqual(['b', 'a', 'c']);
    expect(sortCopies(copies, 'size').map((copy) => copy.id)).toEqual(['b', 'a', 'c']);
    expect(copies.map((copy) => copy.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps a copy with an unreadable date out of the way rather than breaking the order', () => {
    const rows = [summary({ id: 'broken', updated_at: 'not-a-date' }), summary({ id: 'fine' })];
    expect(sortCopies(rows, 'recent').map((copy) => copy.id)).toEqual(['fine', 'broken']);
  });
});

describe('How much of the store is used', () => {
  const copies = [
    summary({ filename: 'small.pdf', bytes: 1024 }),
    summary({ filename: 'large.pdf', bytes: 3 * 1024 * 1024 }),
  ];

  it('adds up the copies and names the largest', () => {
    const report = storageReport(copies, 100 * 1024 * 1024);
    expect(report.copies).toBe(2);
    expect(report.used).toBe(3 * 1024 * 1024 + 1024);
    expect(report.largest).toEqual({ filename: 'large.pdf', bytes: 3 * 1024 * 1024 });
    expect(report.percent).toBeCloseTo(3, 1);
  });

  it('reports no share when the browser will not say how much room there is', () => {
    const report = storageReport(copies, 0);
    expect(report.quota).toBe(0);
    expect(report.percent).toBe(0);
    expect(report.used).toBe(3 * 1024 * 1024 + 1024);
  });

  it('never claims more than the whole store', () => {
    expect(storageReport(copies, 2048).percent).toBe(100);
  });

  it('says nothing useful about an empty store', () => {
    expect(storageReport([], 1024)).toMatchObject({ copies: 0, used: 0, percent: 0, largest: null });
  });
});
