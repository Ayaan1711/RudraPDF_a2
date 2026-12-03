import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Toolbar from './components/Toolbar';
import PageView from './components/PageView';
import SidePanel from './components/SidePanel';
import RightPanel from './components/RightPanel';
import { createWelcomePdf } from './lib/sample';
import { deletePage, duplicatePage, insertBlankPage, loadPdf, pageRotation, reorderPdf, rotatePage, extractPages, type PdfHandle } from './lib/pdf';
import { addFormFields } from './lib/formBuilder';
import { DEFAULT_EXPORT_OPTIONS, deliverBytes, downloadBytes, exportPdf } from './lib/export';
import { normalizeRotation, turnAnnotation, turnViewRect } from './lib/rotation';
import type { Annotation, DocumentMetadata, ExportOptions, FormFieldSpec, FontChoice, ToolKind } from './lib/types';
import SyncDialog from './components/SyncDialog';
import ThemeDialog from './components/ThemeDialog';
import HandoverDialog from './components/HandoverDialog';
import FirstRunCard from './components/FirstRunCard';
import { base64ToBytes, type StoredCopy } from './lib/sync';
import { themeById } from './lib/theme';
import { takePendingDocument, subscribeToPendingDocument, type StudioIntent } from './lib/route';
import { fitZoomForWidth } from './lib/zoom';

const ToolkitDialog = lazy(() => import('./components/ToolkitDialog'));
const ExportDialog = lazy(() => import('./components/ExportDialog'));
const SignatureDialog = lazy(() => import('./components/SignatureDialog'));

interface Snapshot { bytes: Uint8Array; annotations: Annotation[]; forms: FormFieldSpec[]; filename: string }
const EMPTY_METADATA: DocumentMetadata = { title: '', author: '', subject: '', keywords: '' };

// One key per tool, as a document tool offers them; each one is shown in its tooltip.
const TOOL_KEYS: Record<string, ToolKind> = {
  v: 'select', h: 'highlight', t: 'text', n: 'note', i: 'ink',
  r: 'rect', e: 'ellipse', l: 'line', a: 'arrow',
  g: 'image', s: 'signature', d: 'redact',
};
// Widths a document tool offers: a few usable sizes rather than every integer, so
// [ and ] can step through them without the hand leaving the page.
const WIDTH_STEPS = [1, 2, 3, 4, 6, 8, 12];
const stepWidth = (current: number, direction: number) => {
  const first = WIDTH_STEPS.findIndex((step) => step >= current);
  const at = first < 0 ? WIDTH_STEPS.length - 1 : first;
  return WIDTH_STEPS[Math.min(WIDTH_STEPS.length - 1, Math.max(0, at + direction))];
};

const makeSnapshot = (bytes: Uint8Array, annotations: Annotation[], forms: FormFieldSpec[], filename: string): Snapshot => ({ bytes: bytes.slice(), annotations: annotations.map((item) => ({ ...item, points: item.points?.map((point) => ({ ...point })) })), forms: forms.map((field) => ({ ...field, options: field.options?.slice() })), filename });
const baseName = (name: string) => name.replace(/\.[^.]+$/, '');

type ToolkitTab = 'pages' | 'convert' | 'compress' | 'security' | 'forms' | 'sign';
const TAB_FOR_INTENT: Partial<Record<StudioIntent, ToolkitTab>> = { create: 'convert', convert: 'convert', organize: 'pages', compress: 'compress', secure: 'security', sign: 'sign' };

interface Props {
  themeId: string;
  onTheme: (id: string) => void;
  intent: StudioIntent | null;
  active: boolean;
  onHome: () => void;
}

export default function StudioApp({ themeId, onTheme, intent, active, onHome }: Props) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [doc, setDoc] = useState<PdfHandle | null>(null);
  const [filename, setFilename] = useState('welcome.pdf');
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [forms, setForms] = useState<FormFieldSpec[]>([]);
  const [formOptions, setFormOptions] = useState<string[]>(['Agree', 'Decline']);
  const [metadata, setMetadata] = useState<DocumentMetadata>(EMPTY_METADATA);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [mobilePane, setMobilePane] = useState<'pages' | 'document' | 'tools'>('document');
  const [activeTool, setActiveTool] = useState<ToolKind>('select');
  const [color, setColor] = useState('#2463eb');
  const [opacity, setOpacity] = useState(0.82);
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [fill, setFill] = useState(false);
  const [font, setFont] = useState<FontChoice>('Helvetica');
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The styles most recently chosen, so a long press on the page can offer them
  // back without a trip to the toolbar for a paragraph marked in three colours.
  const [recentStyles, setRecentStyles] = useState<{ color: string; strokeWidth: number }[]>([]);
  const [showToolkit, setShowToolkit] = useState(false);
  const [toolkitTab, setToolkitTab] = useState<ToolkitTab>('pages');
  const [showExport, setShowExport] = useState(false);
  const [showSync, setShowSync] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const [showHandover, setShowHandover] = useState(false);
  // On a phone the header folds its secondary actions into one ⋯ menu, so the
  // header stays short and the page keeps most of the screen.
  const [mobileMenu, setMobileMenu] = useState(false);
  const [syncDocumentId, setSyncDocumentId] = useState<string>(() => crypto.randomUUID());
  const [signatureRequest, setSignatureRequest] = useState<{ page: number; x: number; y: number; w: number; h: number } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  // Marks and page changes live in this tab only until they are written out, so the
  // header says whether the document in front of you has unsaved work in it.
  const [dirty, setDirty] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const headerActions = useRef<HTMLDivElement>(null);
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const motionRecorded = useRef(false);
  const motionTimer = useRef<number | null>(null);
  const selectedAnnotation = useMemo(() => annotations.find((item) => item.id === selectedId) ?? null, [annotations, selectedId]);

  useEffect(() => {
    if (!mobileMenu) return;
    const close = (event: PointerEvent) => {
      if (!headerActions.current?.contains(event.target as Node)) setMobileMenu(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [mobileMenu]);

  // A notice is news, not a control: it steps out of the way on its own, so on a phone
  // it never sits over the page or the panel for long. Errors stay until they are closed.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setRecentStyles((held) => [{ color, strokeWidth }, ...held.filter((item) => item.color !== color || item.strokeWidth !== strokeWidth)].slice(0, 5));
  }, [color, strokeWidth]);

  // On a phone the page opens at the width of the screen, so a document is readable
  // without pinching, and every page is visible without scrolling sideways. A phone
  // turned on its side is wide but short, and counts as a phone too.
  useEffect(() => {
    if (!doc) return;
    const room = typeof window === 'undefined' ? 0 : window.innerWidth;
    const short = typeof window === 'undefined' ? 0 : window.innerHeight;
    if (room === 0 || (room > 720 && short > 520)) return;
    let cancelled = false;
    void doc.getPage(1).then((page) => {
      if (cancelled) return;
      const pageWidth = page.getViewport({ scale: 1 }).width;
      if (pageWidth > 0) setZoom(fitZoomForWidth(pageWidth, room - 28));
    }).catch(() => { /* keep the current zoom */ });
    return () => { cancelled = true; };
  }, [doc]);

  const refreshHistory = () => { setCanUndo(past.current.length > 0); setCanRedo(future.current.length > 0); };
  const recordHistory = useCallback(() => {
    if (bytes) past.current.push(makeSnapshot(bytes, annotations, forms, filename));
    if (past.current.length > 80) past.current.shift();
    future.current = [];
    refreshHistory();
    setDirty(true);
  }, [annotations, bytes, filename, forms]);

  const replaceDocument = useCallback(async (
    nextBytes: Uint8Array,
    name: string,
    remember = false,
    syncState?: Pick<StoredCopy, 'id' | 'annotations' | 'forms' | 'metadata'>,
  ) => {
    if (remember) recordHistory();
    setError('');
    try {
      const loaded = await loadPdf(nextBytes);
      setBytes(nextBytes.slice()); setDoc(loaded); setFilename(name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`);
      setAnnotations(syncState?.annotations ?? []); setForms(syncState?.forms ?? []); setSyncDocumentId(syncState?.id ?? crypto.randomUUID()); setSelectedId(null); setCurrentPage(1); setZoom(1);
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.load(nextBytes, { updateMetadata: false });
      setMetadata(syncState?.metadata ?? { title: pdf.getTitle() ?? '', author: pdf.getAuthor() ?? '', subject: pdf.getSubject() ?? '', keywords: pdf.getKeywords() ?? '' });
      past.current = []; future.current = []; refreshHistory();
      setDirty(false);
      setNotice(syncState ? 'Copy restored from this laptop.' : 'Document loaded locally.');
      return true;
    } catch (cause) {
      if (cause instanceof Error && /password|encrypted/i.test(cause.message)) {
        const password = window.prompt('This PDF is password-protected. Enter its password to open a decrypted in-memory copy.');
        if (password) {
          try {
            await loadPdf(nextBytes, password);
            const unlocked = await import('./lib/security').then((module) => module.unlockPdf(nextBytes, password));
            return await replaceDocument(unlocked, name, remember, syncState);
          } catch { setError('The password was incorrect or this encryption method is unsupported.'); return false; }
        }
      }
      setError(cause instanceof Error ? cause.message : 'Could not open this document.');
      return false;
    }
  }, [recordHistory]);

  useEffect(() => {
    const pending = takePendingDocument();
    if (pending) { void replaceDocument(pending.bytes, pending.name); return; }
    let alive = true;
    createWelcomePdf().then(async (sample) => {
      if (alive) await replaceDocument(sample, 'welcome.pdf');
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not create sample document.'));
    return () => { alive = false; };
  }, []);

  // A PDF handed over from Files or another app opens here, in the document the
  // studio already shows, rather than waiting for a later visit.
  useEffect(() => subscribeToPendingDocument((document) => { void replaceDocument(document.bytes, document.name); }), [replaceDocument]);

  useEffect(() => {
    if (!intent) return;
    if (intent === 'sync') setShowSync(true);
    else if (intent === 'handover') setShowHandover(true);
    else if (intent === 'open') showNotice('Drop a PDF on the page, or choose Open PDF in the header.');
    else {
      const tab = TAB_FOR_INTENT[intent];
      if (tab) { setToolkitTab(tab); setShowToolkit(true); }
    }
  }, [intent]);

  const openBytes = async (fileBytes: Uint8Array, name: string) => replaceDocument(fileBytes, name);
  const openSelectedFile = async (file?: File) => {
    if (!file) return;
    const fileBytes = new Uint8Array(await file.arrayBuffer());
    await openBytes(fileBytes, file.name);
  };

  const addAnnotation = (annotation: Annotation) => {
    // The tool stays armed for the next mark: a paragraph marked in three places is
    // three drags, not three trips back to the toolbar. Select ends the run.
    recordHistory(); setAnnotations((items) => [...items, annotation]); setSelectedId(annotation.id);
  };
  const updateAnnotation = (annotation: Annotation) => {
    if (!motionRecorded.current) { recordHistory(); motionRecorded.current = true; }
    if (motionTimer.current !== null) window.clearTimeout(motionTimer.current);
    motionTimer.current = window.setTimeout(() => { motionRecorded.current = false; }, 500);
    setAnnotations((items) => items.map((item) => item.id === annotation.id ? annotation : item));
  };
  const deleteSelected = () => {
    if (!selectedId) return;
    recordHistory(); setAnnotations((items) => items.filter((item) => item.id !== selectedId)); setSelectedId(null);
  };
  // The selected mark-up, or else the last one drawn on this page, is copied a little
  // down and to the right, ready to be dragged where it is wanted.
  const duplicateLast = () => {
    const source = selectedAnnotation ?? [...annotations].reverse().find((item) => item.page === currentPage - 1);
    if (!source) return;
    const shift = 0.02;
    const copy: Annotation = {
      ...source,
      id: crypto.randomUUID(),
      x: source.x + shift,
      y: source.y + shift,
      points: source.points?.map((point) => ({ x: point.x + shift, y: point.y + shift })),
    };
    recordHistory();
    setAnnotations((items) => [...items, copy]);
    setSelectedId(copy.id);
    showNotice(`${source.kind[0].toUpperCase() + source.kind.slice(1)} duplicated — drag it where you want it.`);
  };

  const installBytes = async (nextBytes: Uint8Array, nextAnnotations = annotations, nextForms = forms, nextName = filename) => {
    const nextDoc = await loadPdf(nextBytes);
    setBytes(nextBytes.slice()); setDoc(nextDoc); setAnnotations(nextAnnotations); setForms(nextForms); setFilename(nextName); setCurrentPage((page) => Math.min(page, nextDoc.numPages)); setSelectedId(null);
  };

  const performPageOperation = async (
    operation: () => Promise<Uint8Array>,
    annotationTransform?: (items: Annotation[]) => Annotation[],
    formTransform?: (items: FormFieldSpec[]) => FormFieldSpec[],
  ) => {
    if (!bytes) return;
    try {
      recordHistory();
      const changed = await operation();
      const nextAnnotations = annotationTransform ? annotationTransform(annotations) : annotations;
      const nextForms = formTransform ? formTransform(forms) : forms;
      await installBytes(changed, nextAnnotations, nextForms);
      setNotice('Page operation applied.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Page operation failed.'); }
  };

  const reorderPages = async (order: number[]) => {
    const remappedAnnotations = annotations.map((item) => ({ ...item, page: order.indexOf(item.page) })).filter((item) => item.page >= 0);
    const remappedForms = forms.map((field) => ({ ...field, page: order.indexOf(field.page) })).filter((field) => field.page >= 0);
    await performPageOperation(() => reorderPdf(bytes!, order), () => remappedAnnotations, () => remappedForms);
    setCurrentPage(order.indexOf(currentPage - 1) + 1);
  };
  // Turning a page turns the content under every mark on it, so the marks turn with
  // it and stay over the words they were drawn on, in the preview and in the file.
  const rotate = async (page: number) => {
    if (!bytes || !doc) return;
    try {
      const before = await pageRotation(doc, page);
      const after = normalizeRotation(before + 90);
      await performPageOperation(
        () => rotatePage(bytes!, page),
        (items) => items.map((item) => item.page === page ? turnAnnotation(item, before, after) : item),
        (fields) => fields.map((field) => field.page === page ? { ...field, ...turnViewRect(field, before, after) } : field),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Page rotation failed.');
    }
  };
  const duplicate = (page: number) => {
    const annotationCopies = annotations.filter((item) => item.page === page).map((item) => ({ ...item, id: crypto.randomUUID(), page: page + 1 }));
    const formCopies = forms.filter((field) => field.page === page).map((field) => ({ ...field, id: crypto.randomUUID(), page: page + 1, options: field.options?.slice() }));
    void performPageOperation(
      () => duplicatePage(bytes!, page),
      (items) => items.map((item) => ({ ...item, page: item.page > page ? item.page + 1 : item.page })).concat(annotationCopies),
      (items) => items.map((field) => ({ ...field, page: field.page > page ? field.page + 1 : field.page })).concat(formCopies),
    );
  };
  const removePage = (page: number) => {
    void performPageOperation(
      () => deletePage(bytes!, page),
      (items) => items.filter((item) => item.page !== page).map((item) => ({ ...item, page: item.page > page ? item.page - 1 : item.page })),
      (items) => items.filter((field) => field.page !== page).map((field) => ({ ...field, page: field.page > page ? field.page - 1 : field.page })),
    );
    setCurrentPage((current) => Math.max(1, current > page + 1 ? current - 1 : Math.min(current, (doc?.numPages ?? 1) - 1)));
  };
  const addBlankPage = () => { void performPageOperation(() => insertBlankPage(bytes!, doc?.numPages ?? 0)); setCurrentPage((doc?.numPages ?? 0) + 1); };
  const extractPage = async (page: number) => {
    if (!bytes) return;
    try { downloadBytes(await extractPages(bytes, [page]), `${baseName(filename)}-page-${page + 1}.pdf`); setNotice(`Page ${page + 1} extracted.`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Page extraction failed.'); }
  };

  const addForm = (field: FormFieldSpec) => {
    if (!bytes) return;
    recordHistory();
    setForms((items) => [...items, field]);
    setActiveTool('select'); setNotice(`Fillable field “${field.name}” will be written as an AcroForm field on export.`);
  };

  const exportCopy = async (options: ExportOptions) => {
    if (!bytes) return;
    let finalBytes = bytes;
    if (forms.length && !annotations.some((item) => item.kind === 'redact')) finalBytes = await addFormFields(finalBytes, forms);
    const output = await exportPdf(finalBytes, annotations, options);
    const outName = `${baseName(filename)}-edited.pdf`;
    if (window.openPdfDesktop) {
      const saved = await window.openPdfDesktop.saveFile(output, outName);
      if (!saved) return;
    } else {
      // A phone hands the file to Messages, Mail or Files; a laptop downloads it.
      const delivery = await deliverBytes(output, outName, typeof window !== 'undefined' && (window.matchMedia('(max-width: 720px)').matches || window.innerWidth <= 720));
      if (delivery === 'shared') { setDirty(false); setNotice('Export ready in the share sheet.'); return; }
    }
    setDirty(false);
    setNotice('Export saved. No watermark or branding is added unless you choose one.');
  };

  const saveCurrent = async () => {
    if (!bytes) return;
    try {
      let finalBytes = bytes;
      if (forms.length && !annotations.some((item) => item.kind === 'redact')) finalBytes = await addFormFields(finalBytes, forms);
      const output = await exportPdf(finalBytes, annotations, { ...DEFAULT_EXPORT_OPTIONS, metadata });
      if (window.openPdfDesktop) await window.openPdfDesktop.saveFile(output, filename);
      else downloadBytes(output, filename);
      setDirty(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Save failed.'); }
  };

  const undo = async () => {
    const previous = past.current.pop();
    if (!previous || !bytes) return;
    future.current.push(makeSnapshot(bytes, annotations, forms, filename)); refreshHistory();
    await installBytes(previous.bytes, previous.annotations, previous.forms, previous.filename);
  };
  const redo = async () => {
    const next = future.current.pop();
    if (!next || !bytes) return;
    past.current.push(makeSnapshot(bytes, annotations, forms, filename)); refreshHistory();
    await installBytes(next.bytes, next.annotations, next.forms, next.filename);
  };

  const openToolkit = (tab: ToolkitTab = 'pages') => { setToolkitTab(tab); setShowToolkit(true); };
  const showNotice = (message: string) => setNotice(message);

  useEffect(() => {
    if (!active) return;
    const keydown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === 'o') { event.preventDefault(); fileInputRef.current?.click(); }
      else if (modifier && event.key.toLowerCase() === 's') { event.preventDefault(); void saveCurrent(); }
      else if (modifier && event.key.toLowerCase() === 'z' && !event.shiftKey) { event.preventDefault(); void undo(); }
      else if (modifier && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))) { event.preventDefault(); void redo(); }
      else if (event.key === 'Delete' || event.key === 'Backspace') { if (!['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement)?.tagName)) deleteSelected(); }
      else if (modifier && event.key.toLowerCase() === 'p') { event.preventDefault(); window.print(); }
      else if (modifier && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicateLast(); }
      else if (!modifier && !event.altKey && (event.key === '[' || event.key === ']') && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) {
        event.preventDefault();
        const next = stepWidth(strokeWidth, event.key === ']' ? 1 : -1);
        setStrokeWidth(next); showNotice(`Stroke width ${next}.`);
      }
      else if (!modifier && !event.altKey && event.key === 'Escape') { setActiveTool('select'); setSelectedId(null); setMobileMenu(false); }
      else if (!modifier && !event.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) {
        const tool = TOOL_KEYS[event.key.toLowerCase()];
        if (tool) { event.preventDefault(); setActiveTool(tool); }
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [active, bytes, annotations, currentPage, forms, filename, metadata, selectedId, canUndo, canRedo, strokeWidth, selectedAnnotation]);

  useEffect(() => {
    const desktop = window.openPdfDesktop;
    if (!desktop) return;
    const removeOpen = desktop.onOpen(() => { void desktop.openFile().then((file) => { if (file) void openBytes(new Uint8Array(file.bytes), file.name); }); });
    const removeSave = desktop.onSave(() => { void saveCurrent(); });
    return () => { removeOpen(); removeSave(); };
  }, [bytes, annotations, forms, filename, metadata]);

  const onDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) await openSelectedFile(file);
  };
  const existingFields = useMemo(() => forms, [forms]);
  const pageCount = doc?.numPages ?? 0;

  return <main className={`app-shell mobile-pane-${mobilePane}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => void onDrop(event)}>
    <header className="app-header">
      <button className="brand-lockup brand-home" onClick={onHome} title="Home: the RudraPDF landing page" aria-label="RudraPDF home"><span className="brand-mark"><span>PDF</span></span><span className="brand-text"><b>RudraPDF</b><small>Private PDF toolkit</small></span></button>
      <div className="header-document"><span className="document-status-dot" /> <span className="document-name" title={filename}>{filename}</span><span className="local-pill">LOCAL</span><span className={`save-state ${dirty ? 'is-dirty' : ''}`} title={dirty ? 'Marks and page changes are in this tab only until you save or export' : 'Nothing has changed since this document was opened or written out'}><i aria-hidden="true" /><span>{dirty ? 'Unsaved changes' : 'No changes'}</span></span></div>
      <div className="header-actions" ref={headerActions}><div className={`header-secondary ${mobileMenu ? 'open' : ''}`}><button className="theme-trigger" onClick={() => { setMobileMenu(false); setShowThemes(true); }} aria-haspopup="dialog" aria-label={`Appearance themes — ${themeById(themeId).name}`} title={`Appearance themes — ${themeById(themeId).name}`}><span aria-hidden="true">◐</span><span>{themeById(themeId).name}</span></button><button className="quiet-button handover-trigger" onClick={() => { setMobileMenu(false); setShowHandover(true); }} aria-haspopup="dialog" title="Handover notes: the state, the decisions and the open work">Handover</button><button className="sync-trigger" onClick={() => { setMobileMenu(false); setShowSync(true); }} aria-haspopup="dialog" title="Copies on this laptop: save a version here and restore it later"><span aria-hidden="true">❐</span><span>Copies</span></button><button className="quiet-button" onClick={() => { setMobileMenu(false); fileInputRef.current?.click(); }}>Open PDF</button></div><button className="quiet-button" onClick={() => void saveCurrent()} disabled={!bytes}>Save</button><button className="primary-button" onClick={() => setShowExport(true)} disabled={!bytes}>Export</button><button className="icon-action mobile-more" aria-label="More actions" aria-haspopup="menu" aria-expanded={mobileMenu} onClick={() => setMobileMenu((open) => !open)}>⋯</button><input ref={fileInputRef} className="visually-hidden" type="file" accept="application/pdf,.pdf" onChange={(event) => { void openSelectedFile(event.target.files?.[0]); event.target.value = ''; }} /></div>
    </header>
    <Toolbar activeTool={activeTool} onTool={setActiveTool} color={color} onColor={setColor} opacity={opacity} onOpacity={setOpacity} strokeWidth={strokeWidth} onStrokeWidth={setStrokeWidth} fill={fill} onFill={setFill} font={font} onFont={setFont} bold={bold} onBold={setBold} italic={italic} onItalic={setItalic} selected={selectedAnnotation} onDelete={deleteSelected} onUndo={() => void undo()} onRedo={() => void redo()} canUndo={canUndo} canRedo={canRedo} onToolkit={() => openToolkit()} onExport={() => setShowExport(true)} onPrint={() => window.print()} />
    <div className={`workspace mobile-pane-${mobilePane}`}>
      <SidePanel doc={doc} pageCount={pageCount} currentPage={currentPage} onPage={(page) => { setCurrentPage(page); setMobilePane('document'); }} annotations={annotations} forms={existingFields} onFormSelect={(field) => { setCurrentPage(field.page + 1); setActiveTool('select'); setMobilePane('document'); }} onReorder={(order) => void reorderPages(order)} onRotate={rotate} onDuplicate={duplicate} onDeletePage={removePage} onBlank={addBlankPage} onExtract={(page) => void extractPage(page)} onToolkit={(tab) => openToolkit(tab)} onSearchResult={(page) => { setCurrentPage(page); setMobilePane('document'); }} />
      <section className="editor-center">
        <div className="editor-topline"><div className="page-navigation"><button onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage <= 1}>‹</button><input aria-label="Current page" type="number" min="1" max={pageCount} value={currentPage} onChange={(event) => setCurrentPage(Math.max(1, Math.min(pageCount, Number(event.target.value) || 1)))} /><span>of {pageCount}</span><button onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage >= pageCount}>›</button></div><div className="editor-hints"><span>⌘/Ctrl + S to save</span><button onClick={() => openToolkit('pages')}>Organize pages</button></div></div>
        <div className="document-scroller">
          {doc ? <PageView doc={doc} pageNumber={currentPage} annotations={annotations} formFields={forms} formOptions={formOptions} activeTool={activeTool} styleColor={color} opacity={opacity} strokeWidth={strokeWidth} fill={fill} font={font} bold={bold} italic={italic} selectedId={selectedId} zoom={zoom} onZoom={setZoom} onAdd={addAnnotation} onUpdate={updateAnnotation} onSelect={setSelectedId} onFormAdd={addForm} onUndo={() => void undo()} recentStyles={recentStyles} onStyle={(style) => { setColor(style.color); setStrokeWidth(style.strokeWidth); }} onSignatureRequest={(geometry) => setSignatureRequest({ page: currentPage - 1, ...geometry })} /> : <div className="loading-page">Opening document…</div>}
          {!bytes && <button className="open-drop-hint" onClick={() => fileInputRef.current?.click()}>Drop a PDF here or open a file</button>}
        </div>
        <div className="editor-footer"><span><i className="footer-lock" /> PDF processing is local · uploads are always manual</span><span>{doc ? `${Math.round((bytes?.length ?? 0) / 1024)} KB · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : 'Preparing sample'}</span></div>
      </section>
      <RightPanel annotation={selectedAnnotation} onAnnotation={updateAnnotation} metadata={metadata} onMetadata={(next) => { setMetadata(next); setDirty(true); }} bytes={bytes} onSecurity={() => openToolkit('security')} onDelete={deleteSelected} />
    </div>
    <nav className="mobile-dock" aria-label="Studio panes">
      <button className={mobilePane === 'pages' ? 'active' : ''} onClick={() => setMobilePane('pages')} aria-pressed={mobilePane === 'pages'}><span aria-hidden="true">▤</span>Pages</button>
      <button className={mobilePane === 'document' ? 'active' : ''} onClick={() => setMobilePane('document')} aria-pressed={mobilePane === 'document'}><span aria-hidden="true">◧</span>Document</button>
      <button className={mobilePane === 'tools' ? 'active' : ''} onClick={() => setMobilePane('tools')} aria-pressed={mobilePane === 'tools'}><span aria-hidden="true">⚙</span>Tools</button>
    </nav>
    {active && <FirstRunCard />}
    {error && <div className="toast toast-error" role="alert"><span>{error}</span><button onClick={() => setError('')}>×</button></div>}
    {notice && <div className="toast" role="status"><span>{notice}</span><button onClick={() => setNotice('')}>×</button></div>}
    <Suspense fallback={null}>
    {showToolkit && <ToolkitDialog bytes={bytes} filename={filename} pageCount={pageCount} currentPage={currentPage} onClose={() => setShowToolkit(false)} onReplace={async (nextBytes, name) => { await replaceDocument(nextBytes, name, true); }} onTool={setActiveTool} onFormOptions={setFormOptions} onNotice={showNotice} initialTab={toolkitTab} />}
    {showExport && <ExportDialog metadata={metadata} onClose={() => setShowExport(false)} onExport={exportCopy} />}
    {showSync && <SyncDialog currentDocument={bytes ? { id: syncDocumentId, filename, bytes, annotations, forms, metadata } : null} onRestore={async (document) => { const restored = await replaceDocument(base64ToBytes(document.content_base64), document.filename, false, document); if (!restored) throw new Error('Could not restore this copy.'); }} onClose={() => setShowSync(false)} />}
    {showThemes && <ThemeDialog activeId={themeId} onSelect={onTheme} onClose={() => setShowThemes(false)} />}
    {showHandover && <HandoverDialog onClose={() => setShowHandover(false)} />}
    {signatureRequest && <SignatureDialog onClose={() => setSignatureRequest(null)} onUse={(signature) => { const request = signatureRequest; if (signature.text) { addAnnotation({ id: crypto.randomUUID(), page: request.page, kind: 'signature', x: request.x, y: request.y, w: request.w, h: request.h, color, opacity: 1, strokeWidth, font: 'TimesRoman', italic: true, text: signature.text }); setForms((items) => [...items, { id: crypto.randomUUID(), name: `Signature_${items.length + 1}`, type: 'signature', page: request.page, x: request.x, y: request.y, w: request.w, h: request.h, reason: signature.text }]); } else if (signature.imageData) { addAnnotation({ id: crypto.randomUUID(), page: request.page, kind: 'image', x: request.x, y: request.y, w: request.w, h: request.h, color, opacity: 1, strokeWidth: 1, imageData: signature.imageData }); } setSignatureRequest(null); }} />}
    </Suspense>
  </main>;
}
