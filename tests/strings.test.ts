import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// React decodes HTML entities in JSX text, but not inside a JavaScript string, so an
// entity written in a string reaches the reader exactly as typed. The copies dialog
// once said “this document&rsquo;s copy” for that reason; this test covers the class.
const ENTITY = /^&(?:[a-zA-Z]{2,10}|#\d+|#x[0-9a-fA-F]+);/;
// The five XML escapes are written into generated markup on purpose.
const INTENDED = new Set(['&amp;', '&lt;', '&gt;', '&quot;', '&apos;']);

/** Every entity that sits inside a quoted run of the line, ignoring the XML escapes. */
export const entitiesInStrings = (line: string): string[] => {
  const found: string[] = [];
  let quote: string | null = null;
  let escaped = false;
  for (let at = 0; at < line.length; at += 1) {
    const character = line[at];
    if (escaped) { escaped = false; continue; }
    if (character === '\\') { escaped = true; continue; }
    if (quote) {
      if (character === quote) { quote = null; continue; }
      if (character === '&') {
        const match = line.slice(at).match(ENTITY);
        if (match && !INTENDED.has(match[0])) found.push(match[0]);
      }
      continue;
    }
    // An apostrophe inside a word ("today's") is prose, not the start of a string.
    if ((character === "'" || character === '"') && /[A-Za-z0-9]/.test(line[at - 1] ?? '')) continue;
    if (character === "'" || character === '"' || character === '`') quote = character;
  }
  return found;
};

const root = fileURLToPath(new URL('../src', import.meta.url));
const walk = (directory: string): string[] => readdirSync(directory).flatMap((name) => {
  const path = join(directory, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

describe('Interface text', () => {
  it('decodes no HTML entity inside a string', () => {
    const findings: string[] = [];
    for (const file of walk(root).filter((path) => /\.tsx?$/.test(path))) {
      readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
        for (const entity of entitiesInStrings(line)) findings.push(`${file.slice(root.length + 1)}:${index + 1} ${entity}`);
      });
    }
    expect(findings).toEqual([]);
  });

  it('catches an entity in a plain string and leaves the XML escapes alone', () => {
    expect(entitiesInStrings("update({ text: 'Update this document&rsquo;s copy' })")).toEqual(['&rsquo;']);
    expect(entitiesInStrings('const xml = text.replace(/&/g, "&amp;");')).toEqual([]);
    expect(entitiesInStrings('<p>Password &amp; unlock</p>')).toEqual([]);
  });
});
