import { useEffect, useRef, useState } from 'react';

/** A signature kept for reuse: the name typed, written down when it was signed. */
interface KeptSignature { id: string; text: string; at: string }

const KEEP_KEY = 'rudrapdf.signatures';
const readKept = (): KeptSignature[] => {
  try {
    const held = localStorage.getItem(KEEP_KEY);
    return held ? (JSON.parse(held) as KeptSignature[]) : [];
  } catch { return []; }
};
const writeKept = (value: KeptSignature[]) => {
  try { localStorage.setItem(KEEP_KEY, JSON.stringify(value)); } catch { /* storage can be unavailable */ }
};

export interface PlacedSignature { text?: string; imageData?: string }

interface Props { onClose: () => void; onUse: (signature: PlacedSignature) => void }

export default function SignatureDialog({ onClose, onUse }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [mode, setMode] = useState<'type' | 'draw'>('type');
  const [name, setName] = useState('');
  const [kept, setKept] = useState<KeptSignature[]>(() => readKept());
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.lineWidth = 3; context.lineCap = 'round'; context.lineJoin = 'round'; context.strokeStyle = '#17233a';
  }, [mode]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
  };
  const start = (event: React.PointerEvent<HTMLCanvasElement>) => { drawing.current = true; event.currentTarget.setPointerCapture(event.pointerId); const p = point(event); const ctx = event.currentTarget.getContext('2d'); ctx?.beginPath(); ctx?.moveTo(p.x, p.y); };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const p = point(event); const ctx = event.currentTarget.getContext('2d'); ctx?.lineTo(p.x, p.y); ctx?.stroke(); setHasInk(true); };
  const clear = () => { const canvas = canvasRef.current; const ctx = canvas?.getContext('2d'); if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height); setHasInk(false); };

  // A typed signature is text in a real appearance stream, so it stays selectable
  // and sharp at any zoom, unlike a picture of a squiggle.
  const placeTyped = () => {
    const text = name.trim();
    if (!text) return;
    const next = [{ id: crypto.randomUUID(), text, at: new Date().toISOString() }, ...kept.filter((item) => item.text !== text)].slice(0, 5);
    setKept(next); writeKept(next);
    onUse({ text });
  };
  const placeDrawn = () => {
    const data = canvasRef.current?.toDataURL('image/png');
    if (data) onUse({ imageData: data });
  };

  return <div className="modal-backdrop"><section className="dialog signature-dialog" role="dialog" aria-modal="true" aria-labelledby="signature-title">
    <header className="dialog-header"><div><span className="eyebrow">LOCAL SIGNATURE</span><h2 id="signature-title">Sign this page</h2><p>Kept on this device; each placement is a real mark-up on the page.</p></div><button className="close-button" onClick={onClose} aria-label="Close">×</button></header>
    <div className="dialog-body">
      <div className="segmented-control signature-modes" role="group" aria-label="How to sign">
        <button className={`style-button ${mode === 'type' ? 'active' : ''}`} aria-pressed={mode === 'type'} onClick={() => setMode('type')}>Type</button>
        <button className={`style-button ${mode === 'draw' ? 'active' : ''}`} aria-pressed={mode === 'draw'} onClick={() => setMode('draw')}>Draw</button>
      </div>
      {mode === 'type' ? <>
        <label className="field-label">Your name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="The name to sign with" autoComplete="name" /></label>
        <div className="signature-preview" aria-live="polite">{name.trim() || 'Your name, written in a signature face'}</div>
        <p className="small-muted">Placed as text, with an empty signature field, today&rsquo;s date and this name as its reason, so a reader can select it and a signing tool can fill it.</p>
        {kept.length > 0 && <div className="signature-kept"><h3>Kept signatures</h3>{kept.map((item) => <button className="quiet-button" key={item.id} onClick={() => setName(item.text)} title={`Signed ${new Date(item.at).toLocaleString()}`}>{item.text}</button>)}</div>}
      </> : <>
        <div className="signature-pad-wrap"><canvas ref={canvasRef} width={900} height={260} className="signature-pad" onPointerDown={start} onPointerMove={move} onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }} /><div className="signature-baseline" /></div>
        <p className="small-muted">A drawn signature is a transparent picture on this page, so it will not be selectable text.</p>
      </>}
    </div>
    <footer className="dialog-footer"><button className="quiet-button" onClick={mode === 'type' ? () => setName('') : clear}>Clear</button><div className="toolbar-spacer" /><button className="quiet-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={mode === 'type' ? !name.trim() : !hasInk} onClick={() => { if (mode === 'type') placeTyped(); else placeDrawn(); }}>Place signature</button></footer>
  </section></div>;
}
