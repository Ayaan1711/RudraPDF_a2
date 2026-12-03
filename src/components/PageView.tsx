import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { renderPageToCanvas, type PdfHandle } from '../lib/pdf';
import { lineEnds } from '../lib/annotations';
import { clampZoom, fitZoomForWidth } from '../lib/zoom';
import type { Annotation, FormFieldSpec, ToolKind } from '../lib/types';

interface Props {
  doc: PdfHandle | null;
  pageNumber: number;
  annotations: Annotation[];
  formFields: FormFieldSpec[];
  formOptions: string[];
  activeTool: ToolKind;
  styleColor: string;
  opacity: number;
  strokeWidth: number;
  fill: boolean;
  font: Annotation['font'];
  bold: boolean;
  italic: boolean;
  selectedId: string | null;
  zoom: number;
  onZoom: (value: number) => void;
  onAdd: (annotation: Annotation) => void;
  onUpdate: (annotation: Annotation) => void;
  onSelect: (id: string | null) => void;
  onFormAdd: (field: FormFieldSpec) => void;
  onSignatureRequest: (geometry: { x: number; y: number; w: number; h: number }) => void;
  /** A two-finger tap takes back the last mark-up. */
  onUndo: () => void;
  /** The last few colours and widths chosen, offered by a long press on the page. */
  recentStyles: { color: string; strokeWidth: number }[];
  /** A choice from that palette becomes the style of the next mark. */
  onStyle: (style: { color: string; strokeWidth: number }) => void;
}

interface DragState {
  id?: string;
  mode: 'draw' | 'move' | 'resize';
  startX: number;
  startY: number;
  initial?: Annotation;
  kind?: ToolKind;
  points?: { x: number; y: number }[];
  /** True once the pointer has travelled far enough to draw a real mark. */
  moved?: boolean;
}

const uid = () => crypto.randomUUID();
const isFormTool = (tool: ToolKind) => tool.startsWith('form-');

/** A note's box grows so every line of its text has room, as the preview wraps it. */
function noteHeight(text: string, widthPx: number, pageHeightPx: number): number {
  const ctx = document.createElement('canvas').getContext('2d');
  const room = Math.max(24, widthPx - 8);
  let lines = 0;
  if (ctx) {
    ctx.font = '12px sans-serif';
    for (const paragraph of text.split(/\r?\n/)) {
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(candidate).width > room) { lines += 1; line = word; } else line = candidate;
      }
      lines += 1;
    }
  } else lines = 1;
  return Math.min(0.9, Math.max(0.04, (lines * 15 + 10) / Math.max(pageHeightPx, 1)));
}

/** A finger draws a little wider than a stylus, whose point is fine. */
function penWidth(pointerType: string, width: number): number {
  if (pointerType === 'pen') return width;
  if (pointerType === 'mouse') return Math.max(1, width * 0.8);
  return Math.max(1.5, width * 1.7);
}

function annotationStyle(annotation: Annotation): React.CSSProperties {
  const common: React.CSSProperties = {
    position: 'absolute', left: `${annotation.x * 100}%`, top: `${annotation.y * 100}%`,
    width: `${Math.max(annotation.w, 0.009) * 100}%`, height: `${Math.max(annotation.h, 0.009) * 100}%`,
    opacity: annotation.kind === 'redact' ? 1 : annotation.opacity, borderColor: annotation.color,
    borderWidth: `${Math.max(1, annotation.strokeWidth)}px`, boxSizing: 'border-box',
  };
  if (annotation.kind === 'redact') return { ...common, background: '#111', borderStyle: 'solid', borderColor: '#111' };
  if (annotation.kind === 'highlight') return { ...common, background: annotation.color, opacity: annotation.opacity * 0.38 };
  if (annotation.kind === 'note') return { ...common, background: '#fff0ad', borderStyle: 'solid', color: '#333', fontSize: 12, padding: 4 };
  if (annotation.kind === 'ellipse') return { ...common, borderStyle: 'solid', borderRadius: '50%', background: annotation.fill ? `${annotation.color}33` : 'transparent' };
  if (annotation.kind === 'line' || annotation.kind === 'arrow') return { ...common, border: 0, background: 'transparent' };
  if (annotation.kind === 'ink') return { ...common, border: 0, overflow: 'visible' };
  if (annotation.kind === 'text' || annotation.kind === 'signature') return { ...common, borderStyle: 'dashed', background: 'transparent', color: annotation.color, fontFamily: annotation.font === 'Courier' ? 'monospace' : annotation.font === 'TimesRoman' ? 'serif' : 'Arial', fontSize: 15, fontWeight: annotation.bold ? 700 : 400, fontStyle: annotation.italic ? 'italic' : 'normal', whiteSpace: 'pre-wrap', padding: 2, overflow: 'hidden' };
  if (annotation.kind === 'image') return { ...common, backgroundImage: `url(${annotation.imageData})`, backgroundPosition: 'center', backgroundRepeat: 'no-repeat', backgroundSize: 'contain', borderStyle: 'dashed' };
  return { ...common, borderStyle: 'solid', background: annotation.fill ? `${annotation.color}22` : 'transparent' };
}

export default function PageView(props: Props) {
  const { doc, pageNumber, annotations, formFields, formOptions, activeTool, styleColor, opacity, strokeWidth, fill, font, bold, italic, selectedId, zoom, onZoom, onAdd, onUpdate, onSelect, onFormAdd, onSignatureRequest, onUndo, recentStyles, onStyle } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [renderError, setRenderError] = useState('');
  const [density, setDensity] = useState(() => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
  const imagePlacement = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  // A pinch scales the page with a CSS transform while the fingers move, then commits
  // one zoom on release, so the page is not re-rendered on every touch move.
  const [pinchScale, setPinchScale] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ startDistance: number; startZoom: number } | null>(null);
  const pinchScaleRef = useRef(1);
  // A second finger that lands long after the first is a palm, not a pinch; two
  // fingers that lift without spreading are a tap, which undoes the last mark.
  const lastTouch = useRef(0);
  const tapUndo = useRef<{ at: number } | null>(null);
  // A finger held still on the page offers the last few colours and widths where
  // it rests, as a long press rather than another stray mark.
  const [palette, setPalette] = useState<{ x: number; y: number } | null>(null);
  const holdTimer = useRef<number | null>(null);
  const holdPoint = useRef<{ x: number; y: number } | null>(null);

  const clearHold = () => {
    if (holdTimer.current !== null) { window.clearTimeout(holdTimer.current); holdTimer.current = null; }
  };

  useEffect(() => clearHold, []);

  useEffect(() => {
    const syncDensity = () => setDensity(window.devicePixelRatio || 1);
    syncDensity();
    window.addEventListener('resize', syncDensity);
    return () => window.removeEventListener('resize', syncDensity);
  }, []);

  // Two fingers on the page belong to the pinch below, not to the browser's own page zoom.
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const blockPinch = (event: TouchEvent) => { if (event.touches.length > 1) event.preventDefault(); };
    const blockGesture = (event: Event) => event.preventDefault();
    surface.addEventListener('touchmove', blockPinch, { passive: false });
    surface.addEventListener('gesturestart', blockGesture);
    surface.addEventListener('gesturechange', blockGesture);
    return () => {
      surface.removeEventListener('touchmove', blockPinch);
      surface.removeEventListener('gesturestart', blockGesture);
      surface.removeEventListener('gesturechange', blockGesture);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!doc || !canvasRef.current) return;
    setRenderError('');
    renderPageToCanvas(doc, pageNumber, zoom, canvasRef.current, { auto: true }).then(({ width, height }) => {
      if (!cancelled) setDimensions({ width, height });
    }).catch((error: unknown) => { if (!cancelled) setRenderError(error instanceof Error ? error.message : 'Could not render page.'); });
    return () => { cancelled = true; };
  }, [doc, pageNumber, zoom, density]);

  const toLocal = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = surfaceRef.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
  };

  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const endPinch = () => {
    const started = pinch.current;
    const scale = pinchScaleRef.current;
    pinch.current = null;
    pinchScaleRef.current = 1;
    setPinchScale(1);
    if (started && scale !== 1) onZoom(clampZoom(started.startZoom * scale));
  };

  const fitToWidth = () => {
    const surface = surfaceRef.current;
    const scroller = surface?.closest('.document-scroller') as HTMLElement | null;
    const pageWidth = zoom > 0 ? dimensions.width / zoom : 0;
    if (!scroller || !(pageWidth > 0)) return;
    const styles = window.getComputedStyle(scroller);
    const available = scroller.clientWidth - (parseFloat(styles.paddingLeft) || 0) - (parseFloat(styles.paddingRight) || 0);
    onZoom(fitZoomForWidth(pageWidth, available));
  };

  // A pointer can already be gone by the time a handler runs (a quick tap, or a touch
  // the browser has cancelled), and capturing it then throws. Drawing must go on either
  // way, so the capture is best-effort.
  const capture = (pointerId: number) => {
    try { surfaceRef.current?.setPointerCapture(pointerId); } catch { /* the pointer has already left */ }
  };

  // The box a line occupies is only ever the bounds of its two end points.
  const boxOf = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    return { x, y, w: Math.max(0.002, Math.abs(end.x - start.x)), h: Math.max(0.002, Math.abs(end.y - start.y)) };
  };

  const beginDraw = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!doc || !surfaceRef.current) return;
    // A touch anywhere else puts the palette away before it can draw a mark.
    if (palette) { setPalette(null); return; }
    clearHold();
    holdPoint.current = null;
    if (event.pointerType === 'touch') {
      // A palm is a wide contact, or a finger that landed while another finger was
      // already drawing: both are ignored, so the first mark arrives alone.
      if (event.width > 44 || event.height > 44) return;
      if (pinch.current) return;
      const drawing = dragRef.current;
      if (drawing?.mode === 'draw') {
        // A second finger beside a mark that has not moved is the start of a
        // two-finger tap, not a palm: the mark is taken back, and the pinch (or
        // the undo when both fingers lift) begins instead.
        if (drawing.moved) return;
        dragRef.current = null;
        setDraft(null);
        clearHold();
        holdPoint.current = null;
      }
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.current.size === 2) {
        // Two fingers a moment apart are a pinch; one that arrives later is a palm.
        if (Date.now() - lastTouch.current > 240) { pointers.current.delete(event.pointerId); return; }
        dragRef.current = null;
        setDraft(null);
        pinch.current = { startDistance: spread(), startZoom: zoom };
        tapUndo.current = { at: Date.now() };
        pinchScaleRef.current = 1;
        setPinchScale(1);
        return;
      }
      lastTouch.current = Date.now();
    }
    if (activeTool === 'select') { onSelect(null); return; }
    const point = toLocal(event);
    const width = penWidth(event.pointerType, strokeWidth);
    dragRef.current = { mode: 'draw', startX: point.x, startY: point.y, kind: activeTool, points: [point] };
    const lineEnds: { x: number; y: number }[] = activeTool === 'line' || activeTool === 'arrow' ? [point, point] : [];
    if (activeTool === 'ink') setDraft({ id: 'draft', page: pageNumber - 1, kind: 'ink', x: point.x, y: point.y, w: 0.001, h: 0.001, color: styleColor, opacity, strokeWidth: width, points: [point] });
    else setDraft({ id: 'draft', page: pageNumber - 1, kind: activeTool === 'form-text' || activeTool === 'form-checkbox' || activeTool === 'form-dropdown' || activeTool === 'form-radio' ? 'rect' : activeTool, x: point.x, y: point.y, w: 0.001, h: 0.001, color: styleColor, opacity, strokeWidth: width, fill, font, bold, italic, points: lineEnds });
    capture(event.pointerId);
    // Held still, the mark becomes a palette of the last few styles; the finger
    // moving even a little turns the hold back into an ordinary mark.
    holdPoint.current = point;
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      holdPoint.current = null;
      if (dragRef.current?.mode !== 'draw') return;
      dragRef.current = null;
      setDraft(null);
      setPalette({ x: point.x, y: point.y });
    }, 560);
  };

  const pointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (holdPoint.current && surfaceRef.current) {
      const held = toLocal(event);
      if (Math.hypot(held.x - holdPoint.current.x, held.y - holdPoint.current.y) > 0.012) { clearHold(); holdPoint.current = null; }
    }
    const activePinch = pinch.current;
    if (activePinch && pointers.current.size === 2) {
      if (activePinch.startDistance > 0) {
        const next = Math.min(3, Math.max(0.25, spread() / activePinch.startDistance));
        // Fingers that spread are pinching, not tapping, so the tap-to-undo is off.
        if (Math.abs(next - 1) > 0.06) tapUndo.current = null;
        pinchScaleRef.current = next;
        setPinchScale(next);
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || !surfaceRef.current) return;
    const point = toLocal(event);
    // The mark counts as drawn once the pointer has really travelled, so a tap or a
    // touch that wobbles in place never leaves a mark behind.
    if (!drag.moved && Math.hypot(point.x - drag.startX, point.y - drag.startY) >= 0.006) drag.moved = true;
    // A finger that has not moved yet is a scroll that became a touch, not a mark.
    if (event.pointerType === 'touch' && (drag.points?.length ?? 0) < 3 && Math.hypot(point.x - drag.startX, point.y - drag.startY) < 0.006) return;
    if (drag.mode === 'draw') {
      if (drag.kind === 'ink') {
        drag.points = [...(drag.points ?? []), point];
        setDraft((current) => current ? { ...current, points: drag.points } : current);
      } else if (drag.kind === 'line' || drag.kind === 'arrow') {
        const ends = [{ x: drag.startX, y: drag.startY }, point];
        drag.points = ends;
        setDraft((current) => current ? { ...current, ...boxOf(ends[0], ends[1]), points: ends } : current);
      } else {
        const x = Math.min(drag.startX, point.x); const y = Math.min(drag.startY, point.y);
        setDraft((current) => current ? { ...current, x, y, w: Math.max(0.002, Math.abs(point.x - drag.startX)), h: Math.max(0.002, Math.abs(point.y - drag.startY)) } : current);
      }
      return;
    }
    const original = drag.initial;
    if (!original) return;
    const dx = point.x - drag.startX; const dy = point.y - drag.startY;
    const next: Annotation = drag.mode === 'move'
      ? { ...original, x: Math.max(0, Math.min(1 - original.w, original.x + dx)), y: Math.max(0, Math.min(1 - original.h, original.y + dy)) }
      : { ...original, w: Math.max(0.012, Math.min(1 - original.x, original.w + dx)), h: Math.max(0.012, Math.min(1 - original.y, original.h + dy)) };
    // A line is two end points: moving or resizing its box carries both with it.
    if (original.points?.length) {
      const scaleX = drag.mode === 'resize' && original.w > 0 ? next.w / original.w : 1;
      const scaleY = drag.mode === 'resize' && original.h > 0 ? next.h / original.h : 1;
      next.points = original.points.map((each) => drag.mode === 'move'
        ? { x: each.x + (next.x - original.x), y: each.y + (next.y - original.y) }
        : { x: next.x + (each.x - original.x) * scaleX, y: next.y + (each.y - original.y) * scaleY });
    }
    onUpdate(next);
  };

  const pointerUp = async (event: ReactPointerEvent<HTMLDivElement>) => {
    clearHold();
    holdPoint.current = null;
    if (event.pointerType === 'touch') {
      pointers.current.delete(event.pointerId);
      // Two fingers that lift together without spreading are a tap: take back the
      // last mark-up, as undo does.
      if (pointers.current.size === 0 && tapUndo.current) {
        const tap = tapUndo.current;
        tapUndo.current = null;
        if (Date.now() - tap.at < 420) onUndo();
      }
      if (pinch.current) {
        if (pointers.current.size < 2) endPinch();
        dragRef.current = null;
        setDraft(null);
        return;
      }
    }
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (drag.mode !== 'draw') return;
    if (!drag.moved && drag.kind !== 'text' && drag.kind !== 'note') {
      // A tap that never moved is a scroll or a stray touch, not a mark: nothing
      // is left on the page. A text or a sticky note asks for its words instead.
      setDraft(null);
      return;
    }
    const point = toLocal(event);
    const tool = drag.kind!;
    // A line is its two end points, so a diagonal on a turned page stays that
    // diagonal; every other mark is the box it was dragged out to.
    const isLine = tool === 'line' || tool === 'arrow';
    const ends = isLine ? [drag.points?.[0] ?? { x: drag.startX, y: drag.startY }, point] : null;
    const box = isLine ? boxOf(ends![0], ends![1]) : { x: Math.min(drag.startX, point.x), y: Math.min(drag.startY, point.y), w: Math.max(0.018, Math.abs(point.x - drag.startX)), h: Math.max(0.018, Math.abs(point.y - drag.startY)) };
    const { x, y, w } = box;
    let h = box.h;
    if (tool === 'signature') { onSignatureRequest({ x, y, w: Math.max(w, 0.24), h: Math.max(h, 0.06) }); setDraft(null); return; }
    if (isFormTool(tool)) {
      const type = tool === 'form-text' ? 'text' : tool === 'form-checkbox' ? 'checkbox' : tool === 'form-dropdown' ? 'dropdown' : 'radio';
      const name = window.prompt('Field name', `${type}_${pageNumber}_${Math.round(x * 1000)}`);
      if (name) onFormAdd({ id: uid(), name, type, page: pageNumber - 1, x, y, w: Math.max(w, 0.08), h: Math.max(h, 0.025), options: type === 'dropdown' || type === 'radio' ? formOptions : undefined });
      setDraft(null); return;
    }
    if (tool === 'image') {
      imagePlacement.current = { x, y, w, h };
      imageInputRef.current?.click();
      setDraft(null); return;
    }
    let text: string | undefined;
    if (tool === 'text' || tool === 'note') {
      const input = window.prompt(tool === 'note' ? 'Sticky note' : 'Text to place on the page', tool === 'note' ? 'Add a comment…' : '');
      if (!input) { setDraft(null); return; }
      text = input;
      // A note grows to hold every line its writer saw wrap in the preview.
      if (tool === 'note' && dimensions.width > 0 && dimensions.height > 0) {
        h = Math.max(h, noteHeight(input, w * dimensions.width, dimensions.height));
      }
    }
    const annotation: Annotation = { id: uid(), page: pageNumber - 1, kind: tool as Annotation['kind'], x, y, w, h, color: styleColor, opacity, strokeWidth: penWidth(event.pointerType, strokeWidth), fill, font, bold, italic, text, points: tool === 'ink' ? drag.points : ends ?? undefined };
    onAdd(annotation);
    setDraft(null);
  };

  const cancelPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    clearHold();
    holdPoint.current = null;
    pointers.current.delete(event.pointerId);
    if (pinch.current && pointers.current.size < 2) endPinch();
    dragRef.current = null;
    setDraft(null);
  };

  const onImageChosen = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const place = imagePlacement.current;
    if (!file || !place) return;
    const reader = new FileReader();
    reader.onload = () => onAdd({ id: uid(), page: pageNumber - 1, kind: 'image', ...place, color: styleColor, opacity: 1, strokeWidth: 1, imageData: String(reader.result) });
    reader.readAsDataURL(file); event.target.value = '';
  };

  const beginTransform = (event: ReactPointerEvent<HTMLDivElement>, annotation: Annotation, mode: 'move' | 'resize') => {
    event.stopPropagation(); event.preventDefault();
    const point = toLocal(event);
    onSelect(annotation.id);
    dragRef.current = { id: annotation.id, mode, startX: point.x, startY: point.y, initial: annotation };
    capture(event.pointerId);
  };

  const renderedAnnotations = [...annotations.filter((item) => item.page === pageNumber - 1), ...(draft ? [draft] : [])];
  const offered = recentStyles.length ? recentStyles.slice(0, 5) : [{ color: styleColor, strokeWidth }];
  return <div className="page-stage">
    <div className="page-zoom-controls" title={`Rendered at ${Math.max(1, density).toFixed(1)}× for this screen`}><button onClick={() => onZoom(clampZoom(zoom - 0.1))} aria-label="Zoom out">−</button><span>{Math.round(zoom * 100)}%</span><button onClick={() => onZoom(clampZoom(zoom + (zoom >= 2 ? 0.25 : 0.1)))} aria-label="Zoom in">+</button><button className="zoom-fit" onClick={fitToWidth} aria-label="Fit page to width" title="Fit the page to the window width">Fit</button></div>
    {renderError && <div className="inline-error">{renderError}</div>}
    <div ref={surfaceRef} className={`page-surface ${activeTool === 'select' ? 'cursor-select' : 'cursor-draw'}`} style={dimensions.width > 0 ? { width: dimensions.width, aspectRatio: `${dimensions.width} / ${dimensions.height}`, transform: pinchScale === 1 ? undefined : `scale(${pinchScale})`, transformOrigin: 'center center' } : { width: 'min(82vw, 760px)', height: 940 }} onPointerDown={beginDraw} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelPointer}>
      <canvas ref={canvasRef} className="pdf-canvas" aria-label={`PDF page ${pageNumber}`} />
      <div className="annotation-layer">
        {formFields.filter((field) => field.page === pageNumber - 1).map((field) => <div key={field.id} className="form-field-preview" style={{ left: `${field.x * 100}%`, top: `${field.y * 100}%`, width: `${field.w * 100}%`, height: `${field.h * 100}%` }} title={`${field.type}: ${field.name}`}>{field.type === 'checkbox' ? '☐' : field.name}</div>)}
        {renderedAnnotations.map((annotation) => {
          const style = annotationStyle(annotation);
          const isSelected = selectedId === annotation.id;
          return <div key={annotation.id} className={`annotation-mark ${isSelected ? 'selected' : ''} mark-${annotation.kind}`} style={style} onPointerDown={(event) => annotation.id !== 'draft' && activeTool === 'select' ? beginTransform(event, annotation, 'move') : event.stopPropagation()} onDoubleClick={() => annotation.kind === 'note' && onSelect(annotation.id)} title={annotation.comment ?? annotation.text ?? annotation.kind}>
            {annotation.kind === 'ink' && annotation.points && <svg viewBox="0 0 1000 1000" preserveAspectRatio="none"><polyline points={annotation.points.map((point) => `${((point.x - annotation.x) / Math.max(annotation.w, 0.001)) * 1000},${((point.y - annotation.y) / Math.max(annotation.h, 0.001)) * 1000}`).join(' ')} fill="none" stroke={annotation.color} strokeWidth={Math.max(2, annotation.strokeWidth * 2)} strokeLinecap="round" strokeLinejoin="round" /></svg>}
            {annotation.kind === 'line' || annotation.kind === 'arrow' ? (() => {
              const [start, end] = lineEnds(annotation);
              const place = (point: { x: number; y: number }) => ({ x: `${((point.x - annotation.x) / Math.max(annotation.w, 0.001)) * 100}%`, y: `${((point.y - annotation.y) / Math.max(annotation.h, 0.001)) * 100}%` });
              const from = place(start); const to = place(end);
              const marker = `arrow-${annotation.id}`;
              return <svg className="line-overlay"><defs><marker id={marker} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill={annotation.color} /></marker></defs><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={annotation.color} strokeWidth={annotation.strokeWidth} markerEnd={annotation.kind === 'arrow' ? `url(#${marker})` : undefined} /></svg>;
            })() : null}
            {annotation.kind === 'text' || annotation.kind === 'signature' || annotation.kind === 'note' ? annotation.text : null}
            {isSelected && activeTool === 'select' && <div className="resize-handle" onPointerDown={(event) => beginTransform(event, annotation, 'resize')} />}
          </div>;
        })}
      </div>
      <input ref={imageInputRef} className="visually-hidden" type="file" accept="image/png,image/jpeg" onChange={onImageChosen} />
    </div>
    {palette && <div className="style-palette" role="group" aria-label="Recent colours and widths" style={{ left: `${palette.x * 100}%`, top: `${palette.y * 100}%` }} onPointerDown={(event) => event.stopPropagation()}>
      {offered.map((item, index) => <button key={`${item.color}-${item.strokeWidth}-${index}`} type="button" className="style-swatch" aria-label={`Colour ${item.color}, width ${item.strokeWidth} pixels`} title={`Colour ${item.color}, width ${item.strokeWidth}`} onClick={() => { onStyle({ color: item.color, strokeWidth: item.strokeWidth }); setPalette(null); }}>
        <span className="style-dot" style={{ background: item.color }} aria-hidden="true" />
        <span className="style-line" style={{ height: Math.max(1, item.strokeWidth * 2), background: item.color }} aria-hidden="true" />
      </button>)}
    </div>}
  </div>;
}
