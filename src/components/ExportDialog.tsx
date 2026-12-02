import { useState } from 'react';
import type { DocumentMetadata, ExportOptions, PageNumberCorner, PageNumberFormat, WatermarkPosition } from '../lib/types';
import { DEFAULT_EXPORT_OPTIONS, readExportPrefs, storeExportPrefs } from '../lib/export';

interface Props { metadata: DocumentMetadata; onClose: () => void; onExport: (options: ExportOptions) => Promise<void> }

const positions: { id: WatermarkPosition; label: string }[] = [
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'center', label: 'Centre' },
  { id: 'bottom', label: 'Foot' },
];
const formats: { id: PageNumberFormat; label: string }[] = [
  { id: 'plain', label: '3' },
  { id: 'of', label: '3 of 12' },
];
const corners: { id: PageNumberCorner; label: string }[] = [
  { id: 'bottom-center', label: 'Bottom centre' },
  { id: 'bottom-right', label: 'Bottom right' },
  { id: 'top-right', label: 'Top right' },
];

export default function ExportDialog({ metadata, onClose, onExport }: Props) {
  // The watermark and numbering last chosen come back, so an option changed twice
  // is changed twice in a row rather than in every export.
  const [options, setOptions] = useState<ExportOptions>(() => ({
    ...DEFAULT_EXPORT_OPTIONS,
    ...readExportPrefs(),
    flattenForms: readExportPrefs().flattenForms ?? false,
    metadata,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (patch: Partial<ExportOptions>) => setOptions((current) => ({ ...current, ...patch }));
  const submit = async () => {
    setBusy(true); setError('');
    storeExportPrefs(options);
    try { await onExport(options); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Export failed.'); }
    finally { setBusy(false); }
  };
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="dialog export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-title">
    <header className="dialog-header"><div><span className="eyebrow">EXPORT</span><h2 id="export-title">Export PDF</h2><p>Everything is processed locally in your browser.</p></div><button className="close-button" onClick={onClose} aria-label="Close">×</button></header>
    <div className="dialog-body">
      <div className="option-grid">
        <p className="small-muted">Mark-ups are drawn into the PDF page content when exported.</p>
        <label className="option-card"><input type="checkbox" checked={options.flattenForms} onChange={(event) => update({ flattenForms: event.target.checked })} /><span><b>Flatten form fields</b><small>Keep filled values, remove edit controls</small></span></label>
        <label className="option-card"><input type="checkbox" checked={options.pageNumbers} onChange={(event) => update({ pageNumbers: event.target.checked })} /><span><b>Add page numbers</b><small>{options.pageNumberSkipFirst ? 'Starting on page 2, the cover stays bare' : 'On every page'}</small></span></label>
      </div>
      {options.pageNumbers && <div className="decor-options">
        <div className="decor-row"><span className="decor-label">Number</span><div className="segmented-control" role="group" aria-label="Page number format">{formats.map((item) => <button key={item.id} className={`style-button ${options.pageNumberFormat === item.id ? 'active' : ''}`} aria-pressed={options.pageNumberFormat === item.id} onClick={() => update({ pageNumberFormat: item.id })}>{item.label}</button>)}</div></div>
        <div className="decor-row"><span className="decor-label">Corner</span><div className="select-control"><select aria-label="Page number corner" value={options.pageNumberCorner} onChange={(event) => update({ pageNumberCorner: event.target.value as PageNumberCorner })}>{corners.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div></div>
        <label className="check-control decor-check"><input type="checkbox" checked={options.pageNumberSkipFirst} onChange={(event) => update({ pageNumberSkipFirst: event.target.checked })} /> Skip the cover</label>
      </div>}
      <label className="field-label">Watermark (optional)<input value={options.watermark} onChange={(event) => update({ watermark: event.target.value })} placeholder="Leave empty for none" /></label>
      {options.watermark && <>
        <div className="decor-options">
          <div className="decor-row"><span className="decor-label">Colour</span><input className="decor-color" type="color" aria-label="Watermark colour" value={options.watermarkColor} onChange={(event) => update({ watermarkColor: event.target.value })} /></div>
          <div className="decor-row"><span className="decor-label">Position</span><div className="segmented-control" role="group" aria-label="Watermark position">{positions.map((item) => <button key={item.id} className={`style-button ${options.watermarkPosition === item.id ? 'active' : ''}`} aria-pressed={options.watermarkPosition === item.id} onClick={() => update({ watermarkPosition: item.id })}>{item.label}</button>)}</div></div>
        </div>
        <label className="field-label">Watermark size <output>{percent(options.watermarkSize)}</output><input type="range" min="3" max="16" value={Math.round(options.watermarkSize * 100)} aria-label="Watermark size" aria-valuetext={percent(options.watermarkSize)} onChange={(event) => update({ watermarkSize: Number(event.target.value) / 100 })} /></label>
        <label className="field-label">Watermark opacity <output>{percent(options.watermarkOpacity)}</output><input type="range" min="3" max="80" value={Math.round(options.watermarkOpacity * 100)} aria-label="Watermark opacity" aria-valuetext={percent(options.watermarkOpacity)} onChange={(event) => update({ watermarkOpacity: Number(event.target.value) / 100 })} /></label>
      </>}
      <p className="small-muted decor-remembered">Your watermark and numbering are remembered for the next export.</p>
      <div className="redaction-callout"><b>Redactions are applied, not hidden.</b><p>When a page has a redaction, export rasterizes the document into a fresh PDF and strips metadata, XMP, attachments, bookmarks, layers, forms, and source annotations so covered content cannot be recovered from that file.</p></div>
      {error && <p className="inline-error">{error}</p>}
    </div>
    <footer className="dialog-footer"><button className="quiet-button" onClick={onClose}>Cancel</button><button className="primary-button" onClick={() => void submit()} disabled={busy}>{busy ? 'Preparing PDF…' : 'Save PDF'}</button></footer>
  </section></div>;
}
