import rawMarkdown from '../../HANDOVER.md?raw';

/** The notes are read straight from the repository file, so the dialog and the file can never drift. */
export const HANDOVER_SOURCE = 'HANDOVER.md';
export const HANDOVER_MARKDOWN: string = rawMarkdown;

export type HandoverBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'code'; lines: string[] };

export type HandoverInline = { kind: 'text' | 'bold' | 'code'; text: string };

export interface HandoverSection { title: string; blocks: HandoverBlock[] }

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`)/g;
const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^-\s+(.*)$/;
const NUMBERED = /^\d+[.)]\s+(.*)$/;
const INDENTED = /^\s{2,}\S/;

export const parseInline = (text: string): HandoverInline[] => {
  const tokens: HandoverInline[] = [];
  for (const piece of text.split(INLINE_PATTERN)) {
    if (!piece) continue;
    if (piece.length > 4 && piece.startsWith('**') && piece.endsWith('**')) tokens.push({ kind: 'bold', text: piece.slice(2, -2) });
    else if (piece.length > 2 && piece.startsWith('`') && piece.endsWith('`')) tokens.push({ kind: 'code', text: piece.slice(1, -1) });
    else tokens.push({ kind: 'text', text: piece });
  }
  return tokens;
};

export const parseHandover = (markdown: string): HandoverBlock[] => {
  const blocks: HandoverBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  let code: string[] | null = null;

  const flush = () => {
    if (paragraph.length) { blocks.push({ kind: 'paragraph', text: paragraph.join(' ').trim() }); paragraph = []; }
    if (list.length) { blocks.push({ kind: 'list', items: list.slice() }); list = []; }
  };

  for (const line of markdown.split(/\r?\n/)) {
    if (code) {
      if (line.trim().startsWith('```')) { blocks.push({ kind: 'code', lines: code }); code = null; }
      else code.push(line);
      continue;
    }
    if (line.trim().startsWith('```')) { flush(); code = []; continue; }
    if (!line.trim()) { flush(); continue; }

    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const level = heading[1].length === 1 ? 1 : heading[1].length === 2 ? 2 : 3;
      blocks.push({ kind: 'heading', level, text: heading[2].trim() });
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      if (paragraph.length) { blocks.push({ kind: 'paragraph', text: paragraph.join(' ').trim() }); paragraph = []; }
      list.push(bullet[1].trim());
      continue;
    }

    const numbered = NUMBERED.exec(line);
    if (numbered) {
      if (paragraph.length) { blocks.push({ kind: 'paragraph', text: paragraph.join(' ').trim() }); paragraph = []; }
      list.push(line.trim());
      continue;
    }

    if (list.length && INDENTED.test(line)) { list[list.length - 1] = `${list[list.length - 1]} ${line.trim()}`; continue; }
    if (list.length) flush();
    paragraph.push(line.trim());
  }

  if (code) blocks.push({ kind: 'code', lines: code });
  flush();
  return blocks;
};

/** Groups the notes per `##` section, keeping `###` headings inside the body.
    The document's own title is left to the dialog header, so a level-1 heading is dropped,
    and whatever leads the file before the first `##` becomes an untitled opening section. */
export const buildSections = (blocks: HandoverBlock[]): HandoverSection[] => {
  const sections: HandoverSection[] = [];
  for (const block of blocks) {
    if (block.kind === 'heading' && block.level <= 2) {
      if (block.level === 2) sections.push({ title: block.text, blocks: [] });
      continue;
    }
    if (!sections.length) sections.push({ title: '', blocks: [] });
    sections[sections.length - 1].blocks.push(block);
  }
  return sections.filter((section) => section.title || section.blocks.length);
};

const blockText = (block: HandoverBlock): string => block.kind === 'list'
  ? block.items.join(' ')
  : block.kind === 'code' ? block.lines.join(' ') : block.text;

/** The sections whose title or body mention `query`, in reading order; every section for an empty query. */
export const filterSections = (sections: HandoverSection[], query: string): HandoverSection[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) return sections;
  return sections.filter((section) => `${section.title} ${section.blocks.map(blockText).join(' ')}`.toLowerCase().includes(needle));
};
