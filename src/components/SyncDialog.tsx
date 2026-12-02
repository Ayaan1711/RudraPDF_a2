import { useCallback, useEffect, useState } from 'react';
import type { Annotation, DocumentMetadata, FormFieldSpec } from '../lib/types';
import {
  COPY_STORE_LOCATION,
  bytesToBase64,
  copyChanged,
  deleteStoredCopy,
  listCopyVersions,
  listStoredCopies,
  readStoredCopy,
  readSyncMark,
  restoreCopyVersion,
  saveStoredCopy,
  type CopySummary,
  type StoredCopy,
  type VersionSummary,
} from '../lib/sync';

interface CurrentDocument {
  id: string;
  filename: string;
  bytes: Uint8Array;
  annotations: Annotation[];
  forms: FormFieldSpec[];
  metadata: DocumentMetadata;
}

interface Props {
  currentDocument: CurrentDocument | null;
  onRestore: (document: StoredCopy) => Promise<void>;
  onClose: () => void;
}

const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'This laptop\'s copies could not be read.';

const formatSize = (bytes: number) => bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export default function SyncDialog({ currentDocument, onRestore, onClose }: Props) {
  const [copies, setCopies] = useState<CopySummary[]>([]);
  const [mark, setMark] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<{ id: string; filename: string; versions: VersionSummary[] } | null>(null);
  const kept = currentDocument ? copies.find((item) => item.id === currentDocument.id) ?? null : null;
  const keptMoved = Boolean(kept && copyChanged(kept.updated_at, mark));
  const total = copies.reduce((sum, item) => sum + item.bytes, 0);

  const refresh = useCallback(async () => setCopies(await listStoredCopies()), []);

  useEffect(() => { setMark(currentDocument ? readSyncMark(currentDocument.id) : ''); }, [currentDocument?.id]);

  useEffect(() => {
    let active = true;
    listStoredCopies().then((items) => { if (active) setCopies(items); }).catch((cause: unknown) => { if (active) setError(errorText(cause)); });
    return () => { active = false; };
  }, []);

  const keepCopy = async () => {
    if (!currentDocument) return;
    if (kept && keptMoved && !window.confirm(`“${currentDocument.filename}” has a newer copy on this laptop from ${new Date(kept.updated_at).toLocaleString()}. Replace it with the version open now?`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await saveStoredCopy({
        id: currentDocument.id,
        filename: currentDocument.filename,
        content_base64: bytesToBase64(currentDocument.bytes),
        annotations: currentDocument.annotations,
        forms: currentDocument.forms,
        metadata: currentDocument.metadata,
      });
      setMark(readSyncMark(currentDocument.id));
      await refresh();
      setMessage(kept ? `Updated “${currentDocument.filename}” on this laptop.` : `Saved “${currentDocument.filename}” on this laptop.`);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };

  const restore = async (id: string) => {
    if (currentDocument?.id === id && !window.confirm('Restoring this copy replaces the document open now. Unsaved changes will be lost. Continue?')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const copy = await readStoredCopy(id);
      await onRestore(copy);
      setMark(readSyncMark(id));
      await refresh();
      setMessage(`Restored “${copy.filename}” from this laptop.`);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };

  // A copy keeps its earlier versions beside it; restoring one saves a new copy
  // with a dated name, so the good copy is never written over.
  const showHistory = async (copy: CopySummary) => {
    setBusy(true); setError(''); setMessage('');
    try { setHistory({ id: copy.id, filename: copy.filename, versions: await listCopyVersions(copy.id) }); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };

  const restoreVersion = async (version: VersionSummary) => {
    if (!history) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const restored = await restoreCopyVersion(history.id, version.at);
      await refresh();
      setMessage(`Restored “${restored.filename}” as a new copy beside “${history.filename}”.`);
      setHistory(null);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };

  const remove = async (copy: CopySummary) => {
    if (!window.confirm(`Delete “${copy.filename}” from this laptop? This cannot be undone.`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await deleteStoredCopy(copy.id);
      if (currentDocument?.id === copy.id) setMark('');
      setCopies((items) => items.filter((item) => item.id !== copy.id));
      setMessage(`Deleted “${copy.filename}” from this laptop.`);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="dialog sync-dialog" role="dialog" aria-modal="true" aria-labelledby="sync-title">
      <header className="dialog-header"><div><span className="eyebrow">ON THIS LAPTOP · MANUAL COPIES</span><h2 id="sync-title">Copies on this laptop</h2><p>Keep a copy of a PDF in this laptop&rsquo;s storage and reopen it whenever you need it.</p></div><button className="close-button" onClick={onClose} aria-label="Close">×</button></header>
      <div className="dialog-body sync-body">
        <div className="sync-consent"><b>Stays on this laptop</b><p>Nothing is uploaded. A copy is written only when you click “Save a copy”, and it stays in this browser&rsquo;s storage until you delete it.</p></div>
        <div className="sync-config-card">
          <div className="sync-card-heading"><div><h3>This laptop&rsquo;s store</h3><p>{COPY_STORE_LOCATION} in this browser&rsquo;s profile. The desktop build keeps it in the app&rsquo;s data folder.</p></div></div>
          <p className="sync-key-note">{copies.length ? `${copies.length} ${copies.length === 1 ? 'copy' : 'copies'} · ${formatSize(total)} on this laptop.` : 'No copies yet.'} Clearing this browser&rsquo;s site data removes them, so keep your originals elsewhere too.</p>
        </div>
        <div className="sync-config-card">
          <div className="sync-card-heading"><div><h3>Document open now</h3><p>{currentDocument ? 'Save this version, mark-ups included, into the store on this laptop.' : 'Open a PDF before saving a copy.'}</p></div></div>
          <div className={`sync-upload-row ${keptMoved ? 'sync-upload-conflict' : ''}`}><div><b>{currentDocument ? currentDocument.filename : 'No PDF is open'}</b><small>{!currentDocument ? 'Open a PDF to save a copy of it.' : keptMoved ? `A newer copy from ${new Date(kept!.updated_at).toLocaleString()} is stored. Saving replaces it.` : kept ? 'Update this document&rsquo;s copy on this laptop.' : 'Save this document as a copy on this laptop.'}</small></div><button className="primary-button" onClick={() => void keepCopy()} disabled={busy || !currentDocument}>{keptMoved ? 'Replace stored copy' : kept ? 'Update stored copy' : 'Save a copy'}</button></div>
        </div>
        <div>
          <div className="sync-library-heading"><h3>Copies on this laptop</h3><span>{copies.length} {copies.length === 1 ? 'document' : 'documents'}</span></div>
          {copies.length ? <div className="sync-document-list">{copies.map((copy) => <div className="sync-document-row" key={copy.id}><div className="sync-document-icon">PDF</div><div className="sync-document-info"><b title={copy.filename}>{copy.filename}</b><small>Saved {new Date(copy.updated_at).toLocaleString()} · {formatSize(copy.bytes)}</small></div><button className="quiet-button" onClick={() => void showHistory(copy)} disabled={busy}>History</button><button className="quiet-button" onClick={() => void restore(copy.id)} disabled={busy}>Restore</button><button className="sync-delete-button" onClick={() => void remove(copy)} disabled={busy} aria-label={`Delete ${copy.filename}`} title="Delete this copy">×</button></div>)}</div> : <p className="sync-inline-note">No copies yet. Open a PDF and click “Save a copy” above to start your library on this laptop.</p>}
        </div>
        {history && <div className="sync-history">
          <div className="sync-library-heading"><h3>Earlier versions of “{history.filename}”</h3><span>{history.versions.length} kept</span></div>
          {history.versions.length ? <div className="sync-document-list">{history.versions.map((version) => <div className="sync-document-row" key={version.at}><div className="sync-document-icon">⟲</div><div className="sync-document-info"><b>{new Date(version.at).toLocaleString()}</b><small>{formatSize(version.bytes)}</small></div><button className="quiet-button" onClick={() => void restoreVersion(version)} disabled={busy}>Restore as a new copy</button></div>)}</div> : <p className="sync-inline-note">No earlier versions yet. A version is kept every time this copy is saved again.</p>}
          <button className="quiet-button" onClick={() => setHistory(null)}>Close versions</button>
        </div>}
        {error && <div className="sync-message sync-error" role="alert">{error}</div>}
        {message && <div className="sync-message" role="status">{message}</div>}
        {busy && <p className="sync-busy">Reading this laptop&rsquo;s copy store…</p>}
      </div>
      <footer className="dialog-footer"><span className="sync-footer-note">Copies stay on this laptop. Nothing is uploaded.</span><button className="quiet-button" onClick={onClose}>Done</button></footer>
    </section>
  </div>;
}
