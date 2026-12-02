import { describe, expect, it } from 'vitest';
import { copyChanged, deleteStoredCopy, listStoredCopies, memoryCopyStore, readStoredCopy, saveStoredCopy, type CopyPayload, type StoredCopy } from '../src/lib/sync';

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
