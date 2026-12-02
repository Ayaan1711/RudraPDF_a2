import { useRef, useState } from 'react';
import ThemeDialog from './ThemeDialog';
import { THEMES, themeById } from '../lib/theme';
import { holdPendingDocument, type StudioIntent } from '../lib/route';

interface Props {
  themeId: string;
  onThemeChange: (id: string) => void;
  onEnter: (intent?: StudioIntent) => void;
}

interface Card { intent: StudioIntent; icon: string; title: string; body: string; action: string }

const DOORS: Card[] = [
  { intent: 'open', icon: '⊞', title: 'Open a PDF', body: 'Pick a document from this device. It is read here, in this browser, and nothing is uploaded.', action: 'Choose a file' },
  { intent: 'create', icon: '✎', title: 'Create a PDF', body: 'Build one from a Word file, spreadsheet, CSV or plain text — or start from the sample document.', action: 'Start creating' },
  { intent: 'sync', icon: '❐', title: 'Saved copies', body: 'Optional. Keep a copy of a PDF, mark-ups included, in this laptop’s own storage and restore it later.', action: 'Open saved copies' },
];

const SERVICES: Card[] = [
  { intent: 'organize', icon: '▤', title: 'Organize pages', body: 'Merge several PDFs, split ranges, reorder, rotate, duplicate or drop pages.', action: 'Organize' },
  { intent: 'convert', icon: '⇄', title: 'Convert both ways', body: 'DOCX, XLSX, CSV and PPTX into PDF, and PDF back into those formats.', action: 'Convert' },
  { intent: 'compress', icon: '⌁', title: 'Compress', body: 'Lossless repacking first; raster pages only when they actually come out smaller.', action: 'Compress' },
  { intent: 'secure', icon: '▣', title: 'Password & security', body: 'AES-256 passwords, reader permissions, unlocking and file fingerprints.', action: 'Secure' },
  { intent: 'sign', icon: '✍', title: 'Sign & share', body: 'Signing packages with a real signature field, plus protected copies and messages.', action: 'Sign' },
  { intent: 'handover', icon: '▦', title: 'Handover notes', body: 'Where the project stands: what changed, the decisions and the open work.', action: 'Read notes' },
];

const PROMISES = [
  { title: 'Private by default', body: 'Rendering, editing and saving all happen in this browser. Nothing leaves the device until you press Upload or send a prompt.' },
  { title: 'Free and open source', body: 'MIT licensed, no paid tier, no watermark, no file-size paywall and no advertising. Fork it, self-host it, read the source.' },
  { title: 'Yours to configure', body: 'Saved copies live in this laptop’s own storage. AI summaries and questions use the endpoint and key you set yourself.' },
];

export default function LandingPage({ themeId, onThemeChange, onEnter }: Props) {
  const [showThemes, setShowThemes] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const theme = themeById(themeId);

  const openFile = async (file?: File) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('That is not a PDF. Choose a .pdf file to open it in the studio.');
      return;
    }
    try {
      holdPendingDocument({ bytes: new Uint8Array(await file.arrayBuffer()), name: file.name });
      onEnter('open');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read that file.');
    }
  };

  const useCard = (card: Card) => {
    if (card.intent === 'open') fileInput.current?.click();
    else onEnter(card.intent);
  };

  return <div className="landing-page">
    <div className="landing-aurora" aria-hidden="true"><span /><span /><span /></div>
    <div className="landing-mesh" aria-hidden="true" />

    <header className="landing-bar">
      <div className="brand-lockup landing-brand"><div className="brand-mark"><span>PDF</span></div><div><b>RudraPDF</b><small>Private PDF toolkit</small></div></div>
      <nav className="landing-bar-actions" aria-label="RudraPDF">
        <button className="theme-trigger" onClick={() => setShowThemes(true)} aria-haspopup="dialog" title={`Appearance themes — ${theme.name}`}><span aria-hidden="true">◐</span><span>{theme.name}</span></button>
        <button className="quiet-button" onClick={() => onEnter('sync')}>Saved copies</button>
        <button className="primary-button" onClick={() => onEnter()}>Open the studio</button>
      </nav>
    </header>

    <main className="landing-main">
      <section className="landing-hero">
        <span className="landing-eyebrow">LOCAL · FREE · MIT LICENSED</span>
        <h1>Your PDFs, <em>handled on your own device</em>.</h1>
        <p className="landing-lead">Open, mark up, sign, protect, compress and convert PDFs without uploading a byte. Saved copies and AI are optional, and keep everything on your own device.</p>
        <div className="landing-actions">
          <button className="primary-button landing-primary" onClick={() => fileInput.current?.click()}>Open a PDF</button>
          <button className="quiet-button landing-secondary" onClick={() => onEnter('create')}>Create a PDF</button>
          <button className="landing-link" onClick={() => onEnter()}>or just walk into the studio →</button>
        </div>
        <ul className="landing-chips">
          <li>No uploads until you click</li>
          <li>No watermark, no account needed</li>
          <li>Nine themes that follow you in</li>
        </ul>
      </section>

      <section className="landing-doors" aria-label="Start here">
        {DOORS.map((card) => <button key={card.title} className="landing-door" onClick={() => useCard(card)}>
          <span className="landing-door-icon" aria-hidden="true">{card.icon}</span>
          <b>{card.title}</b>
          <p>{card.body}</p>
          <span className="landing-door-action">{card.action} <span aria-hidden="true">→</span></span>
        </button>)}
      </section>

      <section className="landing-services" aria-label="Other services">
        <div className="landing-section-head">
          <h2>Everything else is one click away</h2>
          <p>The studio opens on the tool you pick. Every one of them runs offline.</p>
        </div>
        <div className="landing-service-grid">
          {SERVICES.map((card) => <button key={card.title} className="landing-service" onClick={() => onEnter(card.intent)}>
            <span className="landing-service-icon" aria-hidden="true">{card.icon}</span>
            <span className="landing-service-text">
              <b>{card.title}</b>
              <small>{card.body}</small>
            </span>
            <span className="landing-service-action" aria-hidden="true">{card.action}</span>
          </button>)}
        </div>
      </section>

      <section className="landing-themes" aria-label="Themes">
        <div className="landing-section-head">
          <h2>One palette for the whole page</h2>
          <p>This background, the cards and the studio all read the same theme, so switching it here switches it everywhere.</p>
        </div>
        <div className="landing-swatch-row">
          {THEMES.map((item) => <button
            key={item.id}
            className={`landing-swatch${item.id === themeId ? ' active' : ''}`}
            aria-pressed={item.id === themeId}
            title={item.tagline}
            onClick={() => onThemeChange(item.id)}
          >
            <span className="landing-swatch-colors" style={{ background: item.palette.bg, borderColor: item.palette.line }}>
              <i style={{ background: item.palette.accent }} />
              <i style={{ background: item.palette.accentSoft, borderColor: item.palette.accentLine }} />
              <i style={{ background: item.palette.panel, borderColor: item.palette.line }} />
            </span>
            <span className="landing-swatch-name">{item.name}</span>
          </button>)}
          <button className="landing-swatch landing-swatch-more" onClick={() => setShowThemes(true)}>
            <span className="landing-swatch-colors landing-swatch-all" aria-hidden="true">⋯</span>
            <span className="landing-swatch-name">All themes</span>
          </button>
        </div>
      </section>

      <section className="landing-promises" aria-label="How it works">
        {PROMISES.map((item) => <div key={item.title} className="landing-promise">
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </div>)}
      </section>
    </main>

    <footer className="landing-footer">
      <span><b>RudraPDF</b> · private PDF toolkit</span>
      <span className="landing-footer-links">
        <button className="landing-link" onClick={() => onEnter()}>Studio</button>
        <button className="landing-link" onClick={() => onEnter('handover')}>Notes</button>
        <button className="landing-link" onClick={() => setShowThemes(true)}>Themes</button>
      </span>
      <span className="landing-footer-note">Documents stay on this device unless you send them.</span>
    </footer>

    {error && <div className="toast toast-error" role="alert"><span>{error}</span><button onClick={() => setError('')}>×</button></div>}
    {showThemes && <ThemeDialog activeId={themeId} onSelect={onThemeChange} onClose={() => setShowThemes(false)} />}
    <input ref={fileInput} className="visually-hidden" type="file" accept="application/pdf,.pdf" onChange={(event) => { void openFile(event.target.files?.[0]); event.target.value = ''; }} />
  </div>;
}
