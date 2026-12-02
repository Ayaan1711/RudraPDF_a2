import { describe, expect, it } from 'vitest';
import { parseIntent, parseView, studioHash } from '../src/lib/route';

describe('home page routing', () => {
  it('sends the bare address to the home page', () => {
    expect(parseView('')).toBe('landing');
    expect(parseView('#/')).toBe('landing');
    expect(parseView('#/?theme=aura')).toBe('landing');
  });

  it('recognises the studio and the tool an intent asks for', () => {
    expect(parseView('#/studio')).toBe('studio');
    expect(parseView('#/studio/create')).toBe('studio');
    expect(parseIntent('#/studio')).toBeNull();
    expect(parseIntent('#/studio/create')).toBe('create');
    expect(parseIntent('#/studio/sign')).toBe('sign');
    expect(parseIntent('#/studio/nonsense')).toBeNull();
  });

  it('never reads an intent outside the studio', () => {
    expect(parseIntent('#/create')).toBeNull();
    expect(parseIntent('')).toBeNull();
    expect(parseIntent('#/')).toBeNull();
  });

  it('builds the hash it reads back', () => {
    expect(studioHash()).toBe('#/studio');
    expect(parseView(studioHash())).toBe('studio');
    expect(parseIntent(studioHash('sync'))).toBe('sync');
    expect(studioHash('open')).toBe('#/studio/open');
  });
});
