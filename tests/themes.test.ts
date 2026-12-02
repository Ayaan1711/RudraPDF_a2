import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME_ID, THEMES, cssVarName, themeById, type ThemePalette } from '../src/lib/theme';

const paletteKeys = Object.keys(THEMES[0].palette) as (keyof ThemePalette)[];
const paletteOf = (theme: (typeof THEMES)[number]) => theme.palette as unknown as Record<string, string>;

describe('Appearance themes', () => {
  it('ships unique ids with light, dark and premium choices', () => {
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length);
    expect(THEMES.length).toBeGreaterThanOrEqual(8);
    expect(THEMES.some((theme) => theme.dark)).toBe(true);
    expect(THEMES.filter((theme) => theme.premium).length).toBeGreaterThanOrEqual(4);
    expect(THEMES.some((theme) => theme.id === DEFAULT_THEME_ID)).toBe(true);
  });

  it('defines every palette colour for every theme', () => {
    THEMES.forEach((theme) => {
      const palette = paletteOf(theme);
      expect(Object.keys(palette).sort()).toEqual([...paletteKeys].sort());
      paletteKeys.forEach((key) => {
        expect(typeof palette[key]).toBe('string');
        expect(palette[key].trim().length).toBeGreaterThan(0);
      });
    });
  });

  it('maps palette keys to the CSS variables the stylesheet reads', () => {
    expect(cssVarName('accentSoft')).toBe('--rp-accent-soft');
    expect(cssVarName('bg')).toBe('--rp-bg');
    expect(cssVarName('pageShadow')).toBe('--rp-page-shadow');
  });

  it('falls back to the first theme for unknown or missing ids', () => {
    expect(themeById('not-a-theme').id).toBe(DEFAULT_THEME_ID);
    expect(themeById(null).id).toBe(DEFAULT_THEME_ID);
    expect(themeById('midnight').dark).toBe(true);
  });
});
