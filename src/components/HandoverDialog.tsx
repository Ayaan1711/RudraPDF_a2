import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HANDOVER_MARKDOWN, HANDOVER_SOURCE, buildSections, filterSections, parseHandover, parseInline, type HandoverBlock } from '../lib/handover';

interface Props { onClose: () => void }

const renderInline = (text: string) => parseInline(text).map((token, index) => token.kind === 'bold'
  ? <b key={index}>{token.text}</b>
  : token.kind === 'code' ? <code key={index}>{token.text}</code> : <span key={index}>{token.text}</span>);

const Block = ({ block }: { block: HandoverBlock }) => {
  if (block.kind === 'heading') return <h4 className="handover-subtitle">{renderInline(block.text)}</h4>;
  if (block.kind === 'paragraph') return <p className="handover-paragraph">{renderInline(block.text)}</p>;
  if (block.kind === 'list') return <ul className="handover-list">{block.items.map((item, index) => <li key={index}>{renderInline(item)}</li>)}</ul>;
  return <pre className="handover-code">{block.lines.join('\n')}</pre>;
};

export default function HandoverDialog({ onClose }: Props) {
  const sections = useMemo(() => buildSections(parseHandover(HANDOVER_MARKDOWN)), []);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const visible = useMemo(() => filterSections(sections, query), [sections, query]);
  const filtering = visible.length !== sections.length;

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [onClose]);

  useEffect(() => { searchRef.current?.focus(); }, []);

  useEffect(() => { setActive(0); bodyRef.current?.scrollTo({ top: 0 }); }, [query]);

  const jump = (index: number) => {
    setActive(index);
    const body = bodyRef.current;
    const target = sectionRefs.current[index];
    if (!body || !target) return;
    const offset = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 10;
    body.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' });
  };

  const onScroll = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const top = body.getBoundingClientRect().top;
    let next = 0;
    sectionRefs.current.forEach((element, index) => { if (element && element.getBoundingClientRect().top - top <= 16) next = index; });
    setActive((current) => current === next ? current : next);
  }, []);

  const copyNotes = async () => {
    try {
      await navigator.clipboard.writeText(HANDOVER_MARKDOWN);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog handover-dialog" role="dialog" aria-modal="true" aria-label="Handover notes">
      <div className="dialog-header">
        <div>
          <span className="eyebrow">HANDOVER</span>
          <h2>Where the studio stands</h2>
          <p>The state, the decisions and the open work, read straight from {HANDOVER_SOURCE}.</p>
        </div>
        <button className="close-button" onClick={onClose} aria-label="Close handover notes">×</button>
      </div>
      <div className="handover-layout">
        <nav className="handover-nav" aria-label="Handover sections">
          <input ref={searchRef} className="handover-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the notes" aria-label="Search the handover notes" />
          {visible.map((section, index) => <button
            key={`${section.title}-${index}`}
            type="button"
            className={index === active ? 'active' : ''}
            aria-current={index === active ? 'true' : undefined}
            onClick={() => jump(index)}
          >{section.title || 'Overview'}</button>)}
          <p className="handover-nav-hint">{visible.length ? 'Each section jumps straight to its place in the notes.' : 'No section matches that word.'}</p>
        </nav>
        <div className="handover-body" ref={bodyRef} onScroll={onScroll}>
          {visible.map((section, index) => <article
            key={`${section.title}-${index}`}
            ref={(element) => { sectionRefs.current[index] = element; }}
            className={`handover-section${/^open issue/i.test(section.title) ? ' handover-warning' : ''}`}
          >
            {section.title && <h3>{section.title}</h3>}
            {section.blocks.map((block, blockIndex) => <Block block={block} key={blockIndex} />)}
          </article>)}
          {!visible.length && <p className="handover-empty">Nothing in the notes matches “{query.trim()}”. Try a shorter word, such as “sync” or “theme”.</p>}
        </div>
      </div>
      <div className="dialog-footer">
        <span className="handover-footer-note">{copied ? 'Notes copied to the clipboard.' : filtering ? `${visible.length} of ${sections.length} sections · ${HANDOVER_SOURCE}` : `${sections.length} sections · ${HANDOVER_SOURCE}`}</span>
        <button className="quiet-button" onClick={() => void copyNotes()}>Copy notes</button>
        <button className="primary-button" onClick={onClose}>Close</button>
      </div>
    </div>
  </div>;
}
