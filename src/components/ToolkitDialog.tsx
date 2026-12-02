import { useRef, useState } from 'react';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { parsePageRanges, extractPages } from '../lib/pdf';
import { convertOfficeToPdf, convertPdfToOffice, type OfficeFormat } from '../lib/convert';
import { compressPdf } from '../lib/compress';
import { downloadBytes } from '../lib/export';
import { fingerprint, protectPdf, unlockPdf } from '../lib/security';
import { buildSigningPackage, openEmailDraft, shareFile } from '../lib/sign';
import type { ToolKind } from '../lib/types';

type Tab = 'pages' | 'convert' | 'compress' | 'security' | 'forms' | 'sign';
interface Props {
  bytes: Uint8Array | null;
  filename: string;
  pageCount: number;
  currentPage: number;
  onClose: () => void;
  onReplace: (bytes: Uint8Array, name: string) => Promise<void>;
  onTool: (tool: ToolKind) => void;
  onFormOptions: (options: string[]) => void;
  onNotice: (message: string) => void;
  initialTab?: Tab;
}
const titleFor: Record<Tab, string> = { pages: 'Merge & split', convert: 'Convert documents', compress: 'Compress PDF', security: 'Password & permissions', forms: 'Form builder', sign: 'Sign & share' };

export default function ToolkitDialog(props: Props) {
  const [tab, setTab] = useState<Tab>(props.initialTab ?? 'pages');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ranges, setRanges] = useState(`1-${props.pageCount}`);
  const [separateRanges, setSeparateRanges] = useState('1-2; 3-4');
  const [format, setFormat] = useState<OfficeFormat>('docx');
  const [dpi, setDpi] = useState(120);
  const [quality, setQuality] = useState(0.62);
  const [grayscale, setGrayscale] = useState(false);
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [permissions, setPermissions] = useState({ printing: 'highResolution' as boolean | 'lowResolution' | 'highResolution', copying: true, modifying: true, annotating: true, fillingForms: true });
  const [fingerprintText, setFingerprintText] = useState('');
  const [radioOptions, setRadioOptions] = useState('Agree, Decline');
  const mergeInput = useRef<HTMLInputElement>(null);
  const officeInput = useRef<HTMLInputElement>(null);
  const unlockInput = useRef<HTMLInputElement>(null);
  const available = !!props.bytes;

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The operation failed.'); }
    finally { setBusy(false); }
  };

  const mergePdfs = async (files: FileList | null) => {
    if (!files?.length) return;
    await run(async () => {
      const output = await PDFDocument.create({ updateMetadata: false });
      for (const file of Array.from(files)) {
        const donor = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
        const pages = await output.copyPages(donor, donor.getPageIndices());
        pages.forEach((page) => output.addPage(page));
      }
      const merged = await output.save();
      await props.onReplace(merged, 'merged-document.pdf');
      props.onNotice(`${files.length} PDFs merged locally.`);
      props.onClose();
    });
  };

  const split = async (mode: 'ranges' | 'current') => {
    if (!props.bytes) return;
    const sourceBytes = props.bytes;
    await run(async () => {
      if (mode === 'current') {
        const part = await extractPages(sourceBytes, [props.currentPage - 1]);
        downloadBytes(part, `${props.filename.replace(/\.pdf$/i, '')}-page-${props.currentPage}.pdf`);
        return;
      }
      const rangesList = separateRanges.split(';').map((part) => part.trim()).filter(Boolean);
      if (rangesList.length > 1) {
        const zip = new JSZip();
        for (let i = 0; i < rangesList.length; i += 1) {
          const indices = parsePageRanges(rangesList[i], props.pageCount);
          zip.file(`split-${i + 1}.pdf`, await extractPages(sourceBytes, indices));
        }
        downloadBytes(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), 'split-pdfs.zip', 'application/zip');
      } else {
        const indices = parsePageRanges(ranges, props.pageCount);
        downloadBytes(await extractPages(sourceBytes, indices), `${props.filename.replace(/\.pdf$/i, '')}-split.pdf`);
      }
      props.onNotice('Split copy saved locally.');
    });
  };

  const convert = async (file?: File) => {
    await run(async () => {
      if (file) {
        const pdf = await convertOfficeToPdf(file);
        await props.onReplace(pdf, `${file.name.replace(/\.[^.]+$/, '')}.pdf`);
        props.onNotice('Converted Office document opened in the editor.'); props.onClose(); return;
      }
      if (!props.bytes) throw new Error('Open a PDF first.');
      const result = await convertPdfToOffice(props.bytes, format);
      const extension = format;
      const output = typeof result === 'string' ? new TextEncoder().encode(result) : result;
      const mime = format === 'csv' ? 'text/csv' : format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      downloadBytes(output, `${props.filename.replace(/\.pdf$/i, '')}.${extension}`, mime);
      props.onNotice(`Created ${extension.toUpperCase()} copy locally.`);
    });
  };

  const compress = async () => {
    if (!props.bytes) return;
    await run(async () => {
      const result = await compressPdf(props.bytes!, { dpi, quality, grayscale });
      downloadBytes(result.bytes, `${props.filename.replace(/\.pdf$/i, '')}-compressed.pdf`);
      props.onNotice(result.mode === 'raster' ? `Raster compression saved ${Math.round(result.saved / 1024)} KB.` : result.mode === 'lossless' ? `Lossless repack saved ${Math.round(result.saved / 1024)} KB.` : 'The original is already smaller; saved an unchanged copy.');
    });
  };

  const protect = async () => {
    if (!props.bytes) return;
    await run(async () => {
      const protectedBytes = await protectPdf(props.bytes!, { userPassword, ownerPassword, ...permissions });
      downloadBytes(protectedBytes, `${props.filename.replace(/\.pdf$/i, '')}-protected.pdf`);
      const hash = await fingerprint(protectedBytes);
      setFingerprintText(hash);
      const message = `I’m sharing an AES-256 protected PDF. Password: ${userPassword || ownerPassword}\nSHA-256: ${hash}`;
      try { await navigator.clipboard.writeText(message); props.onNotice('Protected copy saved and share message copied to clipboard.'); }
      catch { props.onNotice('Protected copy saved. Copy the share message below manually.'); }
    });
  };

  const unlock = async (file?: File) => {
    if (!file) return;
    await run(async () => {
      const clean = await unlockPdf(new Uint8Array(await file.arrayBuffer()), unlockPassword);
      await props.onReplace(clean, file.name.replace(/-protected(?=\.pdf$)/i, ''));
      props.onNotice('Unlocked copy opened in the editor. The source file was not changed.'); props.onClose();
    });
  };

  const signPackage = async () => {
    if (!props.bytes) return;
    await run(async () => {
      const zip = await buildSigningPackage(props.bytes!, props.filename.replace(/\.pdf$/i, ''));
      const zipBuffer = new ArrayBuffer(zip.byteLength);
      new Uint8Array(zipBuffer).set(zip);
      const file = new File([zipBuffer], `${props.filename.replace(/\.pdf$/i, '')}-signing-package.zip`, { type: 'application/zip' });
      let shared = false;
      try { shared = await shareFile(file, 'Please complete the signature fields in the enclosed PDF and return the saved copy.'); } catch { shared = false; }
      if (!shared) downloadBytes(zip, file.name, 'application/zip');
      props.onNotice('Local signing package prepared. It is not hosted or tracked.');
    });
  };

  const secureShare = async () => {
    if (!props.bytes) return;
    await run(async () => {
      const protectedBytes = await protectPdf(props.bytes!, { userPassword, ownerPassword, ...permissions });
      downloadBytes(protectedBytes, `${props.filename.replace(/\.pdf$/i, '')}-protected.pdf`);
      const hash = await fingerprint(protectedBytes); setFingerprintText(hash);
      const message = `Protected PDF attached.\nPassword: ${userPassword || ownerPassword}\nSHA-256 fingerprint: ${hash}`;
      try { await navigator.clipboard.writeText(message); props.onNotice('AES-256 copy saved; message copied. It is not hosted.'); }
      catch { props.onNotice('AES-256 copy saved. The message is shown below.'); }
    });
  };

  const chooseFormTool = (tool: ToolKind) => {
    if (tool === 'form-dropdown' || tool === 'form-radio') {
      const options = radioOptions.split(',').map((option) => option.trim()).filter(Boolean);
      props.onFormOptions(options.length ? options : ['Option 1', 'Option 2']);
    }
    props.onTool(tool);
    props.onClose();
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && props.onClose()}><section className="dialog toolkit-dialog" role="dialog" aria-modal="true" aria-label="PDF toolkit">
    <header className="dialog-header toolkit-header"><div><span className="eyebrow">LOCAL PDF TOOLKIT</span><h2>{titleFor[tab]}</h2><p>All document operations run on this device.</p></div><button className="close-button" onClick={props.onClose} aria-label="Close">×</button></header>
    <div className="toolkit-layout">
      <nav className="toolkit-nav">{(['pages', 'convert', 'compress', 'security', 'forms', 'sign'] as Tab[]).map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => { setTab(item); setError(''); }}><span>{item === 'pages' ? '▤' : item === 'convert' ? '⇄' : item === 'compress' ? '⌁' : item === 'security' ? '▣' : item === 'forms' ? '□' : '✍'}</span>{titleFor[item]}</button>)}</nav>
      <div className="toolkit-content">
        {tab === 'pages' && <div className="tool-panel"><h3>Organize PDF pages</h3><p>Reordering and single-page changes are available from the page thumbnails. Merge or extract ranges here.</p><div className="tool-card"><div><b>Merge several PDFs</b><small>Combine selected files in order. Files are read locally.</small></div><button className="quiet-button" onClick={() => mergeInput.current?.click()}>Choose PDFs</button><input ref={mergeInput} className="visually-hidden" type="file" accept="application/pdf,.pdf" multiple onChange={(event) => { void mergePdfs(event.target.files); event.target.value = ''; }} /></div><div className="tool-card"><div><b>Split into one PDF per range</b><small>Separate ranges with semicolons, e.g. 1-3; 4-8.</small></div><input className="field-input range-input" value={separateRanges} onChange={(event) => setSeparateRanges(event.target.value)} /></div><div className="tool-card"><div><b>Extract selected pages</b><small>Use page numbers and inclusive ranges, e.g. 1, 3-5, 8.</small></div><input className="field-input range-input" value={ranges} onChange={(event) => setRanges(event.target.value)} /></div><div className="tool-inline-actions"><button className="quiet-button" disabled={!available || busy} onClick={() => void split('ranges')}>Split / extract</button><button className="quiet-button" disabled={!available || busy} onClick={() => void split('current')}>Extract current page ({props.currentPage})</button></div></div>}
        {tab === 'convert' && <div className="tool-panel"><h3>Convert content offline</h3><p>Text-first conversion groups fragments into readable lines and table-like rows. Office layout, imagery, and complex effects are not reproduced.</p><label className="field-label">PDF export format<select value={format} onChange={(event) => setFormat(event.target.value as OfficeFormat)}><option value="docx">Word document (.docx)</option><option value="xlsx">Excel workbook (.xlsx)</option><option value="csv">CSV table (.csv)</option><option value="pptx">PowerPoint slides (.pptx)</option></select></label><button className="primary-button full-width" disabled={!available || busy} onClick={() => void convert()}>Convert current PDF</button><div className="tool-separator">OR</div><div className="tool-card"><div><b>Office / text to PDF</b><small>DOCX, XLSX, CSV, or PPTX. Result opens in the editor.</small></div><button className="quiet-button" onClick={() => officeInput.current?.click()}>Choose file</button><input ref={officeInput} className="visually-hidden" type="file" accept=".docx,.xlsx,.xls,.csv,.pptx" onChange={(event) => { const file = event.target.files?.[0]; if (file) void convert(file); event.target.value = ''; }} /></div></div>}
        {tab === 'compress' && <div className="tool-panel"><h3>Compress PDF</h3><p>Lossless repacking is preferred. Raster compression is kept only when it reduces the best non-raster output by at least 10%; otherwise content stays unchanged.</p><label className="field-label">Raster target DPI <output>{dpi} DPI</output><input type="range" min="72" max="220" step="12" value={dpi} onChange={(event) => setDpi(Number(event.target.value))} /></label><label className="field-label">JPEG quality <output>{Math.round(quality * 100)}%</output><input type="range" min="25" max="94" value={Math.round(quality * 100)} onChange={(event) => setQuality(Number(event.target.value) / 100)} /></label><label className="check-control"><input type="checkbox" checked={grayscale} onChange={(event) => setGrayscale(event.target.checked)} /> Convert raster candidate to grayscale</label><button className="primary-button full-width" disabled={!available || busy} onClick={() => void compress()}>Compress and save copy</button></div>}
        {tab === 'security' && <div className="tool-panel"><h3>AES-256 protection</h3><p>Uses the standard PDF security handler. Viewer permission flags are advisory; some readers do not enforce them.</p><label className="field-label">Open password<input type="password" value={userPassword} onChange={(event) => setUserPassword(event.target.value)} autoComplete="new-password" placeholder="Required for a protected copy" /></label><label className="field-label">Owner password (optional)<input type="password" value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)} autoComplete="new-password" placeholder="Defaults to open password" /></label><div className="permission-grid"><label>Printing<select value={permissions.printing === false ? 'false' : permissions.printing === true ? 'highResolution' : permissions.printing} onChange={(event) => setPermissions({ ...permissions, printing: event.target.value === 'false' ? false : event.target.value as 'lowResolution' | 'highResolution' })}><option value="false">Not allowed</option><option value="lowResolution">Low resolution</option><option value="highResolution">High resolution</option></select></label>{(['copying', 'modifying', 'annotating', 'fillingForms'] as const).map((key) => <label key={key}><input type="checkbox" checked={permissions[key]} onChange={(event) => setPermissions({ ...permissions, [key]: event.target.checked })} /> {key === 'fillingForms' ? 'Fill forms' : key[0].toUpperCase() + key.slice(1)}</label>)}</div><button className="primary-button full-width" disabled={!available || busy || (!userPassword && !ownerPassword)} onClick={() => void protect()}>Protect and save copy</button><div className="tool-separator">UNLOCK A COPY</div><label className="field-label">Document password<input type="password" value={unlockPassword} onChange={(event) => setUnlockPassword(event.target.value)} autoComplete="current-password" /></label><button className="quiet-button full-width" disabled={busy || !unlockPassword} onClick={() => unlockInput.current?.click()}>Choose protected PDF and unlock</button><input ref={unlockInput} className="visually-hidden" type="file" accept="application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void unlock(file); event.target.value = ''; }} />{fingerprintText && <div className="redaction-callout"><b>Protected-copy SHA-256</b><code className="fingerprint">{fingerprintText}</code><button className="text-button" onClick={() => openEmailDraft('Protected PDF', `The PDF is protected. Password: ${userPassword || ownerPassword}\nSHA-256: ${fingerprintText}`)}>Open email draft</button></div>}</div>}
        {tab === 'forms' && <div className="tool-panel"><h3>Create fillable fields</h3><p>Choose a field type, then draw its placement rectangle on the page. Fields are standard AcroForm controls.</p><div className="form-builder-options"><button onClick={() => chooseFormTool('form-text')}>□ <span><b>Text field</b><small>Single-line field</small></span></button><button onClick={() => chooseFormTool('form-checkbox')}>☑ <span><b>Checkbox</b><small>True / false input</small></span></button><button onClick={() => chooseFormTool('form-dropdown')}>⌄ <span><b>Dropdown</b><small>Editable option list</small></span></button><button onClick={() => chooseFormTool('form-radio')}>◉ <span><b>Radio group</b><small>Single-choice options</small></span></button></div><label className="field-label">Default dropdown / radio options<input value={radioOptions} onChange={(event) => setRadioOptions(event.target.value)} /></label><p className="small-muted">On placement, choose a field name. Options default to: {radioOptions || 'Option 1, Option 2'}.</p></div>}
        {tab === 'sign' && <div className="tool-panel"><h3>Local signature request</h3><p>Build an offline ZIP with a standard empty PDF signature field, date/initial fields, instructions, and a request manifest. RudraPDF does not apply a certificate-based signature.</p><button className="primary-button full-width" disabled={!available || busy} onClick={() => void signPackage()}>Build signing package</button><div className="tool-separator">SECURE SHARE</div><label className="field-label">PDF open password<input type="password" value={userPassword} onChange={(event) => setUserPassword(event.target.value)} placeholder="Set password before sharing" autoComplete="new-password" /></label><button className="quiet-button full-width" disabled={!available || busy || !userPassword} onClick={() => void secureShare()}>Create protected copy + message</button><p className="small-muted">Copy the protected PDF and the message to the recipient yourself. RudraPDF does not create hosted links.</p></div>}
        {error && <p className="inline-error">{error}</p>}
        {busy && <p className="busy-note">Working locally…</p>}
      </div>
    </div>
  </section></div>;
}
