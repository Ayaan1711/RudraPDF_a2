import { THEMES, type Theme } from '../lib/theme';

interface Props {
  activeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

const Swatch = ({ theme }: { theme: Theme }) => {
  const p = theme.palette;
  return <span className="theme-swatch" style={{ background: p.bg }} aria-hidden="true">
    <span className="theme-swatch-top" style={{ background: p.header, borderColor: p.line }}>
      <span className="theme-swatch-mark" style={{ background: p.brandGradient, borderColor: p.brandBorder }} />
      <span className="theme-swatch-bar" style={{ background: p.lineSoft }} />
      <span className="theme-swatch-pill" style={{ background: p.accentGradient }} />
    </span>
    <span className="theme-swatch-mid">
      <span className="theme-swatch-side" style={{ background: p.panel, borderColor: p.line }} />
      <span className="theme-swatch-stage" style={{ background: p.editor }}>
        <span className="theme-swatch-sheet" />
        <span className="theme-swatch-sheet short" />
      </span>
      <span className="theme-swatch-side" style={{ background: p.panel, borderColor: p.line }} />
    </span>
    <span className="theme-swatch-bot" style={{ background: p.bar, borderColor: p.line }}>
      <span style={{ background: p.accentSoft, borderColor: p.accentLine }} />
      <span style={{ background: p.input, borderColor: p.line }} />
      <span style={{ background: p.accentGradient }} />
    </span>
  </span>;
};

export default function ThemeDialog({ activeId, onSelect, onClose }: Props) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog theme-dialog" role="dialog" aria-modal="true" aria-label="Appearance themes">
      <div className="dialog-header">
        <div>
          <span className="eyebrow">APPEARANCE</span>
          <h2>Make RudraPDF yours</h2>
          <p>Every palette is included — no account, no subscription, nothing locked.</p>
        </div>
        <button className="close-button" onClick={onClose} aria-label="Close themes">×</button>
      </div>
      <div className="dialog-body theme-body">
        <div className="theme-grid">
          {THEMES.map((theme) => <button
            key={theme.id}
            type="button"
            className={`theme-card ${theme.id === activeId ? 'active' : ''}`}
            aria-pressed={theme.id === activeId}
            title={`Apply the ${theme.name} theme`}
            onClick={() => onSelect(theme.id)}
          >
            <Swatch theme={theme} />
            <span className="theme-card-meta">
              <span className="theme-card-title"><b>{theme.name}</b></span>
              <small>{theme.tagline}</small>
            </span>
            <span className="theme-check" aria-hidden="true">✓</span>
          </button>)}
        </div>
      </div>
      <div className="dialog-footer">
        <span className="theme-footer-note">Themes apply instantly and are remembered on this device.</span>
        <button className="quiet-button" onClick={onClose}>Done</button>
      </div>
    </div>
  </div>;
}
