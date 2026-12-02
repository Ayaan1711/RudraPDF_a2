import { useEffect, useState } from 'react';
import type { Annotation, DocumentMetadata } from '../lib/types';
import { fingerprint } from '../lib/security';

interface Props {
  annotation: Annotation | null;
  onAnnotation: (annotation: Annotation) => void;
  metadata: DocumentMetadata;
  onMetadata: (metadata: DocumentMetadata) => void;
  bytes: Uint8Array | null;
  onSecurity: () => void;
  onDelete: () => void;
}

export default function RightPanel(props: Props) {
  const [hash, setHash] = useState('');
  const [hashBusy, setHashBusy] = useState(false);
  useEffect(() => { setHash(''); }, [props.bytes]);
  const updateAnnotation = (patch: Partial<Annotation>) => { if (props.annotation) props.onAnnotation({ ...props.annotation, ...patch }); };
  const getFingerprint = async () => {
    if (!props.bytes) return;
    setHashBusy(true);
    try { setHash(await fingerprint(props.bytes)); } catch { setHash('Fingerprint is not available in this browser context.'); }
    finally { setHashBusy(false); }
  };
  const annotation = props.annotation;
  return <aside className="right-panel">
    <section className="right-section">
      <div className="right-title"><h2>Properties</h2>{annotation && <button className="text-danger" onClick={props.onDelete}>Delete</button>}</div>
      {annotation ? <>
        <div className="property-kind"><span className={`kind-swatch kind-${annotation.kind}`} /> <b>{annotation.kind[0].toUpperCase() + annotation.kind.slice(1)}</b><small>Page {annotation.page + 1}</small></div>
        <label className="property-label">Stroke colour<div className="property-color"><input type="color" value={annotation.color} onChange={(event) => updateAnnotation({ color: event.target.value })} /><span>{annotation.color.toUpperCase()}</span></div></label>
        <label className="property-label">Opacity <output>{Math.round(annotation.opacity * 100)}%</output><input aria-label="Opacity" aria-valuetext={`${Math.round(annotation.opacity * 100)} percent`} type="range" min="10" max="100" value={Math.round(annotation.opacity * 100)} onChange={(event) => updateAnnotation({ opacity: Number(event.target.value) / 100 })} /></label>
        <label className="property-label">Stroke width <output>{annotation.strokeWidth}px</output><input aria-label="Stroke width" aria-valuetext={`${annotation.strokeWidth} pixels`} type="range" min="1" max="12" value={annotation.strokeWidth} onChange={(event) => updateAnnotation({ strokeWidth: Number(event.target.value) })} /></label>
        {(annotation.kind === 'text' || annotation.kind === 'note' || annotation.kind === 'signature') && <label className="property-label">Text<textarea value={annotation.text ?? ''} onChange={(event) => updateAnnotation({ text: event.target.value })} rows={4} /></label>}
        {annotation.kind === 'note' && <label className="property-label">Comment<textarea value={annotation.comment ?? ''} onChange={(event) => updateAnnotation({ comment: event.target.value })} rows={3} placeholder="Add a comment" /></label>}
        {['rect', 'ellipse'].includes(annotation.kind) && <label className="check-control property-check"><input type="checkbox" checked={!!annotation.fill} onChange={(event) => updateAnnotation({ fill: event.target.checked })} /> Filled shape</label>}
        {annotation.kind === 'redact' && <p className="security-note">This redaction becomes irreversible pixels when exported. Keep the original if you still need the covered content.</p>}
      </> : <p className="empty-note">Select a mark-up on the page to edit its properties.</p>}
    </section>
    <section className="right-section metadata-section">
      <div className="right-title"><h2>Metadata</h2></div>
      {(['title', 'author', 'subject', 'keywords'] as const).map((key) => <label className="property-label" key={key}>{key[0].toUpperCase() + key.slice(1)}<input value={props.metadata[key]} onChange={(event) => props.onMetadata({ ...props.metadata, [key]: event.target.value })} placeholder={key === 'keywords' ? 'Separate with commas' : `Document ${key}`} /></label>)}
      <p className="small-muted">Written into a regular export. Redacted exports strip source metadata for safety.</p>
    </section>
    <section className="right-section">
      <div className="right-title"><h2>Security</h2></div>
      <p className="small-muted">AES-256 passwords and reader permission flags. Only the correct password can unlock a protected file.</p>
      <button className="quiet-button full-width" onClick={props.onSecurity}>Password &amp; unlock</button>
      <button className="text-button" onClick={() => void getFingerprint()} disabled={hashBusy || !props.bytes}>{hashBusy ? 'Calculating…' : 'SHA-256 fingerprint'}</button>
      {hash && <code className="fingerprint">{hash}</code>}
    </section>
    <div className="privacy-badge"><span className="privacy-lock">▣</span><span><b>Offline by default</b><small>Copies stay on this laptop</small></span></div>
  </aside>;
}
