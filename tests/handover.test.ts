import { describe, expect, it } from 'vitest';
import { HANDOVER_MARKDOWN, buildSections, filterSections, parseHandover, parseInline } from '../src/lib/handover';

describe('handover notes', () => {
  it('reads the repository file', () => {
    expect(HANDOVER_MARKDOWN).toContain('# RudraPDF');
    expect(HANDOVER_MARKDOWN.length).toBeGreaterThan(800);
  });

  it('keeps headings, bullets and code blocks apart', () => {
    const blocks = parseHandover(HANDOVER_MARKDOWN);
    expect(blocks.filter((block) => block.kind === 'heading').length).toBeGreaterThan(5);
    expect(blocks.some((block) => block.kind === 'list')).toBe(true);
    expect(blocks.some((block) => block.kind === 'code')).toBe(true);
  });

  it('groups the notes into titled sections with bodies', () => {
    const sections = buildSections(parseHandover(HANDOVER_MARKDOWN));
    expect(sections.filter((section) => section.title).length).toBeGreaterThan(3);
    expect(sections.every((section) => section.blocks.length > 0)).toBe(true);
  });

  it('leaves the document title to the dialog header', () => {
    const sections = buildSections(parseHandover(HANDOVER_MARKDOWN));
    expect(sections.some((section) => /RudraPDF — handover notes/i.test(section.title))).toBe(false);
    expect(sections[0].title).toBe('');
  });

  it('keeps only the sections that mention a word', () => {
    const sections = buildSections(parseHandover(HANDOVER_MARKDOWN));
    const supabase = filterSections(sections, 'supabase');
    expect(supabase.length).toBeGreaterThan(0);
    expect(supabase.length).toBeLessThan(sections.length);
    expect(filterSections(sections, '  ')).toHaveLength(sections.length);
    expect(filterSections(sections, 'zzzz-nothing-matches')).toHaveLength(0);
  });

  it('splits bold and inline code out of a line', () => {
    const tokens = parseInline('A **bold** word and `code`.');
    expect(tokens.map((token) => token.kind)).toEqual(['text', 'bold', 'text', 'code', 'text']);
    expect(tokens[1].text).toBe('bold');
    expect(tokens[3].text).toBe('code');
  });
});
