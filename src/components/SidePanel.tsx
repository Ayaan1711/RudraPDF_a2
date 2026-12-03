import { useEffect, useRef, useState } from 'react';
import type { PdfHandle } from '../lib/pdf';
import { renderPageToCanvas, searchDocument } from '../lib/pdf';
import { extractiveSummary, readAISettings, saveAISettings, askProvider, type AISettings } from '../lib/ai';
import { lineEnds } from '../lib/annotations';
import type { Annotation, FormFieldSpec } from '../lib/types';

/** The marks a page carries, drawn over its thumbnail so a marked page looks marked. */
function ThumbMarks({ annotations }: { annotations: Annotation[] }) {
  if (!annotations.length) return null;
  return <span className="thumb-marks" aria-hidden="true">{annotations.map((item) => {
    if (item.kind === 'line' || item.kind === 'arrow') {
      const [start, end] = lineEnds(item);
      const place = (point: { x: number; y: number }) => ({ x: `${((point.x - item.x) / Math.max(item.w, 0.001)) * 100}%`, y: `${((point.y - item.y) / Math.max(item.h, 0.001)) * 100}%` });
      const from = place(start); const to = place(end);
      const marker = `thumb-arrow-${item.id}`;
      return <svg className="thumb-line" key={item.id}><defs><marker id={marker} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill={item.color} /></marker></defs><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={item.color} strokeWidth={Math.max(1, item.strokeWidth)} markerEnd={item.kind === 'arrow' ? `url(#${marker})` : undefined} /></svg>;
    }
    if (item.kind === 'ink' && item.points?.length) {
      const points = item.points.map((point) => `${((point.x - item.x) / Math.max(item.w, 0.001)) * 100},${((point.y - item.y) / Math.max(item.h, 0.001)) * 100}`).join(' ');
      return <svg className="thumb-line" key={item.id}><polyline points={points} fill="none" stroke={item.color} strokeWidth={Math.max(1, item.strokeWidth)} /></svg>;
    }
    const solid = item.kind === 'redact' || item.kind === 'highlight' || item.kind === 'note';
    return <span key={item.id} className={`thumb-mark thumb-mark-${item.kind}`} style={{
      left: `${item.x * 100}%`, top: `${item.y * 100}%`, width: `${Math.max(item.w, 0.01) * 100}%`, height: `${Math.max(item.h, 0.01) * 100}%`,
      background: item.kind === 'redact' ? '#111' : item.kind === 'highlight' ? item.color : item.kind === 'note' ? '#ffe88c' : 'transparent',
      opacity: item.kind === 'redact' ? 0.9 : 0.5,
      borderColor: item.color, borderStyle: item.kind === 'ellipse' ? 'solid' : solid ? 'none' : 'dashed', borderRadius: item.kind === 'ellipse' ? '50%' : 2,
    }} />;
  })}</span>;
}

export type SideTab = 'pages' | 'forms' | 'comments' | 'search' | 'ai';

/** Rendered at about twice the 200 px preview width, so the text stays legible. */
const THUMB_SCALE = 0.62;

/** Letter size, the shape a thumbnail keeps until its page has been rendered. */
const DEFAULT_ASPECT = 612 / 792;

const thumbImage = (canvas: HTMLCanvasElement) => {
  const webp = canvas.toDataURL('image/webp', 0.96);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
};

interface Props {
  doc: PdfHandle | null;
  pageCount: number;
  currentPage: number;
  onPage: (page: number) => void;
  annotations: Annotation[];
  forms: FormFieldSpec[];
  onFormSelect: (field: FormFieldSpec) => void;
  onReorder: (order: number[]) => void;
  onRotate: (page: number) => void;
  onDuplicate: (page: number) => void;
  onDeletePage: (page: number) => void;
  onBlank: () => void;
  onExtract: (page: number) => void;
  onToolkit: (tab?: 'pages' | 'forms') => void;
  onSearchResult: (page: number) => void;
}

export default function SidePanel(props: Props) {
  const [tab, setTab] = useState<SideTab>('pages');
  const [dragPage, setDragPage] = useState<number | null>(null);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  // The page's own width over its height, so the preview box takes the page's shape
  // and its image fills that box: the marks over it then line up with the page.
  const [aspects, setAspects] = useState<Record<number, number>>({});
  // A long document fills the pane with cards; only the ones on screen are rendered,
  // four or six at a time, so a 300-page file does not render 300 pages at once.
  const [visiblePages, setVisiblePages] = useState<number[]>([]);
  const observer = useRef<IntersectionObserver | null>(null);
  const cards = useRef(new Map<number, Element>());
  const rendered = useRef<Record<number, string>>({});
  const [density, setDensity] = useState(() => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ page: number; text: string }[]>([]);
  // “No matches found” waits until a search has actually run, so typing alone
  // never claims there is nothing in the document.
  const [searched, setSearched] = useState(false);
  const [summary, setSummary] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [settings, setSettings] = useState<AISettings>(() => readAISettings());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const sync = () => setDensity(window.devicePixelRatio || 1);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  useEffect(() => {
    rendered.current = {};
    setThumbs({});
    setAspects({});
  }, [props.doc, props.pageCount, density]);

  // The cards tell the renderer which pages are worth drawing; the pane itself
  // scrolls, so its content is the observer's root.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setVisiblePages(Array.from({ length: props.pageCount }, (_, index) => index + 1));
      return;
    }
    const panel = document.querySelector('.panel-content');
    const instance = new IntersectionObserver((entries) => {
      setVisiblePages((current) => {
        const next = new Set(current);
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.page ?? 0);
          if (!page) continue;
          if (entry.isIntersecting) next.add(page); else next.delete(page);
        }
        const sorted = [...next].sort((a, b) => a - b);
        return sorted.length === current.length && sorted.every((page, index) => page === current[index]) ? current : sorted;
      });
    }, { root: panel instanceof HTMLElement ? panel : null, rootMargin: '280px 0px', threshold: 0 });
    observer.current = instance;
    cards.current.forEach((node) => instance.observe(node));
    return () => { instance.disconnect(); observer.current = null; };
  }, [props.pageCount]);

  const watchPage = (page: number, node: HTMLDivElement | null) => {
    const previous = cards.current.get(page);
    if (previous && observer.current) observer.current.unobserve(previous);
    if (!node) { cards.current.delete(page); return; }
    cards.current.set(page, node);
    observer.current?.observe(node);
  };

  useEffect(() => {
    const doc = props.doc;
    if (!doc || !visiblePages.length) return;
    let alive = true;
    void (async () => {
      for (const page of visiblePages) {
        if (!alive) return;
        if (rendered.current[page]) continue;
        try {
          const { canvas } = await renderPageToCanvas(doc, page, THUMB_SCALE, undefined, { auto: true, extra: 1 });
          if (!alive) return;
          rendered.current = { ...rendered.current, [page]: thumbImage(canvas) };
          setThumbs(rendered.current);
          if (canvas.width > 0 && canvas.height > 0) {
            const aspect = canvas.width / canvas.height;
            setAspects((current) => current[page] === aspect ? current : { ...current, [page]: aspect });
          }
        } catch { /* a page that will not render keeps its skeleton */ }
      }
    })();
    return () => { alive = false; };
  }, [props.doc, visiblePages, density, props.pageCount]);

  const find = async () => {
    if (!props.doc || !query.trim()) return;
    setBusy(true); setError('');
    try {
      let matches = await searchDocument(props.doc, query);
      // A page's text is read the first time it is asked for, so a search made the
      // moment a document opens can come back empty; ask once more when it does.
      if (!matches.length) {
        await new Promise((done) => window.setTimeout(done, 220));
        matches = await searchDocument(props.doc, query);
      }
      setResults(matches); setSearched(true);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Search failed.'); }
    finally { setBusy(false); }
  };

  const summarize = async () => {
    if (!props.doc) return;
    setBusy(true); setError('');
    try { setSummary(await extractiveSummary(props.doc)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Summary failed.'); }
    finally { setBusy(false); }
  };

  const ask = async () => {
    if (!props.doc) return;
    setBusy(true); setError('');
    try { setAnswer(await askProvider(props.doc, settings, question || 'Summarize this document.')); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Provider request failed.'); }
    finally { setBusy(false); }
  };

  const saveSettings = (value: AISettings) => { setSettings(value); saveAISettings(value); };
  const comments = props.annotations.filter((item) => item.kind === 'note' || item.comment);
  const tabs: { id: SideTab; label: string }[] = [{ id: 'pages', label: 'Pages' }, { id: 'forms', label: 'Forms' }, { id: 'comments', label: 'Comments' }, { id: 'search', label: 'Search' }, { id: 'ai', label: 'AI' }];

  return <aside className="side-panel">
    <div className="panel-tabs">{tabs.map((item) => <button className={tab === item.id ? 'selected' : ''} key={item.id} onClick={() => setTab(item.id)}>{item.label}</button>)}</div>
    <div className="panel-content">
      {tab === 'pages' && <>
        <div className="panel-heading"><div><h2>Pages</h2><span>{props.pageCount} {props.pageCount === 1 ? 'page' : 'pages'}</span></div><button className="small-add" onClick={props.onBlank} title="Insert blank page">+</button></div>
        <div className="page-thumbnails">{Array.from({ length: props.pageCount }, (_, i) => i + 1).map((page) => <div key={page} ref={(node) => watchPage(page, node)} data-page={page} draggable onDragStart={() => setDragPage(page)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragPage !== null && dragPage !== page) { const order = Array.from({ length: props.pageCount }, (_, i) => i); const [item] = order.splice(dragPage - 1, 1); order.splice(page - 1, 0, item); props.onReorder(order); setDragPage(null); } }} className={`page-thumb-card ${page === props.currentPage ? 'current' : ''}`}>
          <button className="thumbnail-open" onClick={() => props.onPage(page)}><span className="thumb-preview" style={{ aspectRatio: String(aspects[page] ?? aspects[1] ?? DEFAULT_ASPECT) }}>{thumbs[page] ? <img src={thumbs[page]} alt={`Page ${page} preview`} /> : <span className="thumb-skeleton" />}<ThumbMarks annotations={props.annotations.filter((item) => item.page === page - 1)} /></span><span className="thumb-page-number">{page}</span></button>
          <div className="thumb-actions"><button title="Rotate page" aria-label={`Rotate page ${page}`} onClick={() => props.onRotate(page - 1)}>↻</button><button title="Duplicate page" aria-label={`Duplicate page ${page}`} onClick={() => props.onDuplicate(page - 1)}>⧉</button><button title="Extract page" aria-label={`Extract page ${page}`} onClick={() => props.onExtract(page - 1)}>⇧</button><button title="Delete page" aria-label={`Delete page ${page}`} onClick={() => props.onDeletePage(page - 1)}>×</button></div>
        </div>)}</div>
        <button className="full-width quiet-button" onClick={() => props.onToolkit('pages')}>Open toolkit</button>
      </>}
      {tab === 'forms' && <>
        <div className="panel-heading"><div><h2>Forms</h2><span>AcroForm fields</span></div></div>
        <div className="form-tool-list">{[['form-text', 'Text field'], ['form-checkbox', 'Checkbox'], ['form-dropdown', 'Dropdown'], ['form-radio', 'Radio group']].map(([key, label]) => <button key={key} onClick={() => { props.onToolkit('forms'); }}>{label}<span>+</span></button>)}</div>
        <h3 className="subheading">On this document</h3>
        {props.forms.length ? props.forms.map((field) => <button className="list-row" key={field.id} onClick={() => props.onFormSelect(field)}><span className="field-icon">□</span><span>{field.name}</span><small>p. {field.page + 1}</small></button>) : <p className="empty-note">No form fields yet. Use Form builder in the toolkit to place real fillable fields.</p>}
      </>}
      {tab === 'comments' && <>
        <div className="panel-heading"><div><h2>Comments</h2><span>{comments.length} mark-ups</span></div></div>
        {comments.length ? comments.map((item) => <button className="comment-card" key={item.id} onClick={() => props.onPage(item.page + 1)}><span className="comment-dot" /><span><b>{item.kind === 'note' ? 'Sticky note' : 'Comment'} · p. {item.page + 1}</b><small>{item.text || item.comment || 'No comment text'}</small></span></button>) : <p className="empty-note">Add a sticky note to leave a comment on the page.</p>}
      </>}
      {tab === 'search' && <>
        <div className="panel-heading"><div><h2>Search</h2><span>Search selectable PDF text</span></div></div>
        <div className="search-box"><input value={query} onChange={(event) => { setQuery(event.target.value); setResults([]); setSearched(false); }} onKeyDown={(event) => event.key === 'Enter' && void find()} placeholder="Find in document" /><button onClick={() => void find()} disabled={busy}>⌕</button></div>
        <p className="privacy-hint">Search runs on this device. Scanned pages need OCR; OCR models are not bundled.</p>
        {results.map((result, index) => <button className="search-result" key={`${result.page}-${index}`} onClick={() => props.onSearchResult(result.page)}><b>Page {result.page}</b><span>{result.text}</span></button>)}
        {!results.length && searched && !busy && <p className="empty-note">No matches found.</p>}
      </>}
      {tab === 'ai' && <>
        <div className="panel-heading"><div><h2>AI assistant</h2><span>Optional, per request</span></div></div>
        <div className="ai-option-card"><b>On-device summary</b><p>Extractive sentence scoring. No key and no network request.</p><button className="quiet-button full-width" onClick={() => void summarize()} disabled={busy}>Create local summary</button>{summary && <div className="ai-answer">{summary}</div>}</div>
        <div className="ai-settings">
          <h3>Bring your own provider</h3><p>Only the button below sends extracted text directly to the endpoint you set.</p>
          <label>OpenAI-compatible endpoint<input value={settings.endpoint} onChange={(event) => saveSettings({ ...settings, endpoint: event.target.value })} placeholder="https://provider.example/v1/chat/completions" /></label>
          <label>Model<input value={settings.model} onChange={(event) => saveSettings({ ...settings, model: event.target.value })} placeholder="model name" /></label>
          <label>API key<input type="password" value={settings.apiKey} onChange={(event) => saveSettings({ ...settings, apiKey: event.target.value })} placeholder="Stored in this browser only" autoComplete="off" /></label>
          <label>Question<input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about this document" /></label>
          <button className="primary-button full-width" onClick={() => void ask()} disabled={busy}>Send text to provider</button>
          {answer && <div className="ai-answer">{answer}</div>}
        </div>
      </>}
      {error && <p className="inline-error">{error}</p>}
    </div>
  </aside>;
}
