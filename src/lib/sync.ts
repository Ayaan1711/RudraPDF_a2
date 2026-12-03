import type { Annotation, DocumentMetadata, FormFieldSpec } from './types';

const MARK_PREFIX = 'rudrapdf.sync.mark.v1.';
const DB_NAME = 'rudrapdf.copies.v1';
const STORE_NAME = 'documents';
const DB_VERSION = 1;

/** Where the copies live, shown in the dialog and the README. */
export const COPY_STORE_LOCATION = `${DB_NAME} › ${STORE_NAME}`;

export interface CopyPayload {
  id: string;
  filename: string;
  content_base64: string;
  annotations: Annotation[];
  forms: FormFieldSpec[];
  metadata: DocumentMetadata;
}

export interface CopyVersion {
  /** When this version was written, and the document's fingerprint at that time. */
  at: string;
  content_base64: string;
  annotations: Annotation[];
  forms: FormFieldSpec[];
  metadata: DocumentMetadata;
}

export interface StoredCopy extends CopyPayload {
  updated_at: string;
  /** Earlier versions, newest first, kept beside the copy they belong to. */
  versions?: CopyVersion[];
  /** A short note the reader wrote about this copy, and whether it is starred. */
  note?: string;
  favourite?: boolean;
}

export interface VersionSummary {
  at: string;
  bytes: number;
}

export interface CopySummary {
  id: string;
  filename: string;
  updated_at: string;
  bytes: number;
  note?: string;
  favourite?: boolean;
  /** How many earlier versions are kept beside this copy. */
  versions?: number;
}

export interface CopyStore {
  all(): Promise<StoredCopy[]>;
  get(id: string): Promise<StoredCopy | null>;
  put(copy: StoredCopy): Promise<void>;
  remove(id: string): Promise<void>;
}

export function readSyncMark(id: string): string {
  try { return localStorage.getItem(MARK_PREFIX + id) ?? ''; } catch { return ''; }
}

export function writeSyncMark(id: string, updatedAt: string) {
  if (!updatedAt) return;
  try { localStorage.setItem(MARK_PREFIX + id, updatedAt); } catch { /* storage can be unavailable in private contexts */ }
}

export function clearSyncMark(id: string) {
  try { localStorage.removeItem(MARK_PREFIX + id); } catch { /* ignore */ }
}

/** True when the stored copy is newer than the copy this laptop last wrote or read. */
export function copyChanged(copyUpdatedAt: string | null | undefined, mark: string): boolean {
  if (!copyUpdatedAt || !mark) return false;
  const stored = Date.parse(copyUpdatedAt);
  const known = Date.parse(mark);
  if (!Number.isFinite(stored)) return false;
  if (!Number.isFinite(known)) return true;
  return stored > known + 1000;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function copyBytes(copy: Pick<CopyPayload, 'content_base64'>): number {
  return Math.floor((copy.content_base64.length * 3) / 4);
}

function request<T>(value: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    value.onsuccess = () => resolve(value.result);
    value.onerror = () => reject(value.error ?? new Error("This laptop's copy store could not be read."));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser cannot keep copies on this laptop.'));
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      const database = open.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error("This laptop's copy store could not be opened."));
    open.onblocked = () => reject(new Error("Close the other RudraPDF tabs to finish opening this laptop's copy store."));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, mode);
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("This laptop's copy store could not be written."));
      transaction.onabort = () => reject(transaction.error ?? new Error("This laptop's copy store could not be written."));
    });
    const result = await run(transaction.objectStore(STORE_NAME));
    await finished;
    return result;
  } finally {
    database.close();
  }
}

/** IndexedDB in this browser's profile; the desktop build keeps it in the app's data folder. */
export const localCopyStore: CopyStore = {
  all: () => withStore('readonly', (store) => request(store.getAll() as IDBRequest<StoredCopy[]>)),
  get: async (id) => (await withStore('readonly', (store) => request(store.get(id) as IDBRequest<StoredCopy | undefined>))) ?? null,
  put: (copy) => withStore('readwrite', async (store) => { await request(store.put(copy)); }),
  remove: (id) => withStore('readwrite', async (store) => { await request(store.delete(id)); }),
};

/** Same contract as the laptop store, in memory: used by the tests. */
export function memoryCopyStore(seed: StoredCopy[] = []): CopyStore {
  const rows = new Map(seed.map((copy) => [copy.id, copy]));
  return {
    all: async () => [...rows.values()],
    get: async (id) => rows.get(id) ?? null,
    put: async (copy) => { rows.set(copy.id, copy); },
    remove: async (id) => { rows.delete(id); },
  };
}

export async function listStoredCopies(store: CopyStore = localCopyStore): Promise<CopySummary[]> {
  const copies = await store.all();
  return copies
    .map((copy) => ({
      id: copy.id,
      filename: copy.filename,
      updated_at: copy.updated_at,
      bytes: copyBytes(copy),
      note: copy.note,
      favourite: Boolean(copy.favourite),
      versions: (copy.versions ?? []).length,
    }))
    .sort((a, b) => timeOf(b.updated_at) - timeOf(a.updated_at));
}

const timeOf = (value: string | undefined): number => {
  const parsed = Date.parse(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
};

/** How many earlier versions a copy keeps beside it. */
export const MAX_VERSIONS = 8;

export async function saveStoredCopy(payload: CopyPayload, store: CopyStore = localCopyStore): Promise<string> {
  const updatedAt = new Date().toISOString();
  const existing = await store.get(payload.id);
  const versions = existing ? [{ at: existing.updated_at, content_base64: existing.content_base64, annotations: existing.annotations, forms: existing.forms, metadata: existing.metadata }, ...(existing.versions ?? [])].slice(0, MAX_VERSIONS) : [];
  // The reader's own note and star belong to the copy, not to its contents, so a
  // new save of the document keeps them.
  const kept = existing ? { note: existing.note, favourite: existing.favourite } : {};
  await store.put({ ...payload, ...kept, updated_at: updatedAt, versions });
  writeSyncMark(payload.id, updatedAt);
  return updatedAt;
}

/** The versions a copy keeps: their times and sizes, newest first. */
export async function listCopyVersions(id: string, store: CopyStore = localCopyStore): Promise<VersionSummary[]> {
  const copy = await store.get(id);
  return (copy?.versions ?? []).map((version) => ({ at: version.at, bytes: copyBytes(version) }));
}

/**
 * Restore a version beside the copy, not in place of it: a new copy is saved
 * with a name of its own, so the copy that was good stays where it is.
 */
export async function restoreCopyVersion(id: string, at: string, store: CopyStore = localCopyStore): Promise<{ id: string; filename: string }> {
  const copy = await store.get(id);
  if (!copy) throw new Error("That copy could not be found in this laptop's store.");
  const version = (copy.versions ?? []).find((item) => item.at === at);
  if (!version) throw new Error('That version is no longer kept beside this copy.');
  const stamp = new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const nextId = crypto.randomUUID();
  const filename = copy.filename.replace(/\.pdf$/i, '') + ` (${stamp}).pdf`;
  await saveStoredCopy({ id: nextId, filename, content_base64: version.content_base64, annotations: version.annotations, forms: version.forms, metadata: version.metadata }, store);
  return { id: nextId, filename };
}

export async function readStoredCopy(id: string, store: CopyStore = localCopyStore): Promise<StoredCopy> {
  const copy = await store.get(id);
  if (!copy || typeof copy.content_base64 !== 'string') throw new Error("That copy could not be found in this laptop's store.");
  if (!Array.isArray(copy.annotations) || !Array.isArray(copy.forms) || !copy.metadata) throw new Error('That copy is missing its mark-ups, form fields or metadata.');
  writeSyncMark(id, copy.updated_at);
  return copy;
}

export async function deleteStoredCopy(id: string, store: CopyStore = localCopyStore): Promise<void> {
  await store.remove(id);
  clearSyncMark(id);
}


async function patchCopy(id: string, patch: Pick<StoredCopy, 'note' | 'favourite'>, store: CopyStore): Promise<void> {
  const copy = await store.get(id);
  if (!copy) throw new Error("That copy could not be found in this laptop's store.");
  // A note or a star is not a new version of the document: neither the save
  // time nor the kept versions change, so the history stays about the file.
  await store.put({ ...copy, ...patch });
}

export async function setCopyNote(id: string, note: string, store: CopyStore = localCopyStore): Promise<void> {
  await patchCopy(id, { note: note.trim().slice(0, 180) }, store);
}

export async function setCopyFavourite(id: string, favourite: boolean, store: CopyStore = localCopyStore): Promise<void> {
  await patchCopy(id, { favourite }, store);
}

export type CopySort = 'recent' | 'name' | 'size';

export const COPY_SORT_LABELS: Record<CopySort, string> = {
  recent: 'Newest first',
  name: 'Name A–Z',
  size: 'Largest first',
};

/** The copies whose name or note contains the search, and that are starred if asked. */
export function filterCopies(copies: CopySummary[], query: string, favouritesOnly = false): CopySummary[] {
  const needle = query.trim().toLowerCase();
  return copies.filter((copy) => {
    if (favouritesOnly && !copy.favourite) return false;
    if (!needle) return true;
    return copy.filename.toLowerCase().includes(needle) || (copy.note ?? '').toLowerCase().includes(needle);
  });
}

export function sortCopies(copies: CopySummary[], sort: CopySort): CopySummary[] {
  const rows = [...copies];
  if (sort === 'name') {
    return rows.sort((a, b) => a.filename.localeCompare(b.filename, undefined, { sensitivity: 'base' }) || timeOf(b.updated_at) - timeOf(a.updated_at));
  }
  if (sort === 'size') return rows.sort((a, b) => b.bytes - a.bytes || timeOf(b.updated_at) - timeOf(a.updated_at));
  return rows.sort((a, b) => timeOf(b.updated_at) - timeOf(a.updated_at));
}

export interface StorageReport {
  copies: number;
  used: number;
  /** Room this browser offers this site, in bytes; 0 when it will not say. */
  quota: number;
  /** Used share of that room, 0 to 100, to one decimal; 0 when the room is unknown. */
  percent: number;
  largest: { filename: string; bytes: number } | null;
}

/** What the copies take up, measured against the room the browser reports. */
export function storageReport(copies: CopySummary[], quota = 0): StorageReport {
  const used = copies.reduce((sum, copy) => sum + copy.bytes, 0);
  const largest = copies.reduce<{ filename: string; bytes: number } | null>(
    (best, copy) => (!best || copy.bytes > best.bytes ? { filename: copy.filename, bytes: copy.bytes } : best),
    null,
  );
  const percent = quota > 0 ? Math.min(100, Math.round((used / quota) * 1000) / 10) : 0;
  return { copies: copies.length, used, quota, percent, largest };
}

/** The browser's estimate of room left for this site, in bytes; 0 when it will not say. */
export async function estimateQuota(): Promise<number> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return 0;
    const estimate = await navigator.storage.estimate();
    return typeof estimate.quota === 'number' ? estimate.quota : 0;
  } catch { return 0; }
}

export async function storageIsPersistent(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return false;
    return await navigator.storage.persisted();
  } catch { return false; }
}

export type PersistState = 'persisted' | 'denied' | 'unsupported';

/**
 * Ask the browser not to clear these copies when space runs short. It may say
 * no, or ask the reader; either way nothing about the copies changes.
 */
export async function requestPersistentStorage(): Promise<PersistState> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return 'unsupported';
    return (await navigator.storage.persist()) ? 'persisted' : 'denied';
  } catch { return 'denied'; }
}
