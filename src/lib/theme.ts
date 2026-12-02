export interface ThemePalette {
  bg: string;
  header: string;
  headerShadow: string;
  panel: string;
  panelSoft: string;
  editor: string;
  bar: string;
  surface: string;
  input: string;
  hover: string;
  line: string;
  lineSoft: string;
  text: string;
  textStrong: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  accentLine: string;
  accentInk: string;
  accentText: string;
  accentGradient: string;
  brandGradient: string;
  brandBorder: string;
  focusRing: string;
  pillBg: string;
  pillText: string;
  badgeBg: string;
  badgeLine: string;
  badgeInk: string;
  scrim: string;
  pageShadow: string;
  dialogShadow: string;
  danger: string;
  dangerSoft: string;
  dangerLine: string;
  warnInk: string;
  warnSoft: string;
  warnLine: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  premium?: boolean;
  dark?: boolean;
  palette: ThemePalette;
}

const STUDIO: ThemePalette = {
  bg: '#f3f5f8', header: '#ffffff', headerShadow: '0 2px 12px rgba(28, 40, 60, .05)',
  panel: '#ffffff', panelSoft: '#fafbfd', editor: '#edf0f5', bar: '#f8f9fb', surface: '#f6f8fb',
  input: '#ffffff', hover: '#f2f5fa', line: '#e3e8ef', lineSoft: '#eceef1',
  text: '#202a3a', textStrong: '#17202e', textMuted: '#6f7b8c', textFaint: '#98a3b3',
  accent: '#385fe8', accentStrong: '#2a4fd0', accentSoft: '#eef2ff', accentLine: '#c3cefb',
  accentInk: '#2f52cf', accentText: '#ffffff', accentGradient: 'linear-gradient(135deg, #4169f0, #3157dc)',
  brandGradient: 'linear-gradient(145deg, #ffffff, #edf2ff)', brandBorder: '#cfd9f8',
  focusRing: 'rgba(56, 95, 232, .2)', pillBg: '#edf5f0', pillText: '#3f7f61',
  badgeBg: '#f7fbf8', badgeLine: '#e3ece7', badgeInk: '#538b6d',
  scrim: 'rgba(17, 24, 39, .4)', pageShadow: '0 12px 34px rgba(28, 39, 58, .16), 0 2px 6px rgba(28, 39, 58, .12)',
  dialogShadow: '0 30px 80px rgba(22, 34, 56, .22)',
  danger: '#b0454f', dangerSoft: '#fff1f2', dangerLine: '#f2d5d9',
  warnInk: '#846129', warnSoft: '#fff8e8', warnLine: '#f0e0bf',
};

export const THEMES: Theme[] = [
  {
    id: 'studio', name: 'Studio', tagline: 'The calm blue workbench. Balanced and dependable.',
    palette: STUDIO,
  },
  {
    id: 'aura', name: 'Aura', tagline: 'Violet lavender with a soft premium glow.', premium: true,
    palette: {
      ...STUDIO,
      bg: '#f5f1fc', panelSoft: '#faf7ff', editor: '#eee8fa', bar: '#f9f6ff', surface: '#f7f3ff',
      input: '#ffffff', hover: '#f1ebff', line: '#e6def5', lineSoft: '#efe9fa',
      text: '#241f33', textStrong: '#191428', textMuted: '#6f6586', textFaint: '#9d93b3',
      accent: '#7a4dff', accentStrong: '#6534ea', accentSoft: '#f2ecff', accentLine: '#d3c2ff',
      accentInk: '#6236e0', accentGradient: 'linear-gradient(135deg, #8b5bff, #6a3bf0)',
      brandGradient: 'linear-gradient(145deg, #ffffff, #f1e9ff)', brandBorder: '#d5c5fb',
      focusRing: 'rgba(122, 77, 255, .2)', headerShadow: '0 2px 14px rgba(88, 54, 150, .07)',
      pillBg: '#f3edff', pillText: '#6a48c0', badgeBg: '#faf6ff', badgeLine: '#e8ddfb', badgeInk: '#7c5bc6',
      scrim: 'rgba(32, 20, 56, .44)', pageShadow: '0 14px 36px rgba(60, 38, 110, .16), 0 2px 6px rgba(60, 38, 110, .1)',
      dialogShadow: '0 30px 80px rgba(50, 30, 90, .25)',
      danger: '#a9405a', dangerSoft: '#fdecf1', dangerLine: '#f2d3dd',
      warnInk: '#7d5b8c', warnSoft: '#f8f1fd', warnLine: '#e8dcf2',
    },
  },
  {
    id: 'sunset', name: 'Sunset', tagline: 'Warm coral light for evening reading.', premium: true,
    palette: {
      ...STUDIO,
      bg: '#fdf3ee', header: '#fffdfb', panelSoft: '#fff8f4', editor: '#f8e9e0', bar: '#fdf6f1', surface: '#fdf7f3',
      hover: '#fbeade', line: '#f1ded4', lineSoft: '#f7e9e1',
      text: '#2f231d', textStrong: '#241a15', textMuted: '#7d685d', textFaint: '#ab948a',
      accent: '#e2562f', accentStrong: '#c8431f', accentSoft: '#ffefe7', accentLine: '#f8c8b4',
      accentInk: '#bf4522', accentGradient: 'linear-gradient(135deg, #f4713f, #dd4626)',
      brandGradient: 'linear-gradient(145deg, #ffffff, #ffefe6)', brandBorder: '#f6cdb9',
      focusRing: 'rgba(226, 86, 47, .2)', headerShadow: '0 2px 12px rgba(120, 60, 30, .06)',
      pillBg: '#eef7f1', pillText: '#4c8062', badgeBg: '#f8fbf5', badgeLine: '#e6ecdf', badgeInk: '#6d8a5f',
      scrim: 'rgba(48, 26, 16, .42)', pageShadow: '0 14px 34px rgba(96, 54, 34, .15), 0 2px 6px rgba(96, 54, 34, .1)',
      dialogShadow: '0 30px 80px rgba(80, 40, 24, .22)',
      danger: '#b0443a', dangerSoft: '#fdeeea', dangerLine: '#f2d8cf',
      warnInk: '#94602a', warnSoft: '#fff6e6', warnLine: '#f1dcbc',
    },
  },
  {
    id: 'ocean', name: 'Ocean', tagline: 'Cool cyan depth with crisp edges.', premium: true,
    palette: {
      ...STUDIO,
      bg: '#eef6fb', panelSoft: '#f6fbfe', editor: '#e3f0f8', bar: '#f3fafd', surface: '#f2f9fd',
      hover: '#e9f4fa', line: '#d8e8f1', lineSoft: '#e6f1f7',
      text: '#122630', textStrong: '#0b1c25', textMuted: '#56707e', textFaint: '#88a2b0',
      accent: '#0b82b8', accentStrong: '#0a6c9a', accentSoft: '#e4f4fb', accentLine: '#b6dff0',
      accentInk: '#0a6f9f', accentGradient: 'linear-gradient(135deg, #12a0d4, #0a76ab)',
      brandGradient: 'linear-gradient(145deg, #ffffff, #e6f5fc)', brandBorder: '#c3e2f1',
      focusRing: 'rgba(11, 130, 184, .2)', headerShadow: '0 2px 12px rgba(10, 80, 110, .07)',
      pillBg: '#e8f6f1', pillText: '#3d7f68', badgeBg: '#f4fbfd', badgeLine: '#d9ecf4', badgeInk: '#5a8496',
      scrim: 'rgba(8, 32, 44, .44)', pageShadow: '0 14px 34px rgba(20, 60, 80, .15), 0 2px 6px rgba(20, 60, 80, .1)',
      dialogShadow: '0 30px 80px rgba(12, 40, 56, .24)',
      danger: '#b04050', dangerSoft: '#fdedef', dangerLine: '#f2d7db',
      warnInk: '#7d6a3a', warnSoft: '#fffaea', warnLine: '#efe6c9',
    },
  },
  {
    id: 'mint', name: 'Mint', tagline: 'Fresh eucalyptus calm for long sessions.',
    palette: {
      ...STUDIO,
      bg: '#eff7f4', panelSoft: '#f6fcfa', editor: '#e4f1ec', bar: '#f2faf7', surface: '#f2f9f6',
      hover: '#e9f5f0', line: '#dcece5', lineSoft: '#e8f3ee',
      text: '#16261f', textStrong: '#0d1c15', textMuted: '#5b756a', textFaint: '#8fa89d',
      accent: '#14946f', accentStrong: '#0d7a5b', accentSoft: '#e3f6ef', accentLine: '#b3e2d1',
      accentInk: '#0f7d5d', accentGradient: 'linear-gradient(135deg, #1aa87d, #0f8464)',
      brandGradient: 'linear-gradient(145deg, #ffffff, #e4f7ef)', brandBorder: '#c2e6d8',
      focusRing: 'rgba(20, 148, 111, .2)', headerShadow: '0 2px 12px rgba(20, 70, 55, .06)',
      pillBg: '#e6f6ef', pillText: '#357e63', badgeBg: '#f5fcf9', badgeLine: '#dcefe7', badgeInk: '#4d8871',
      scrim: 'rgba(12, 36, 28, .42)', pageShadow: '0 14px 34px rgba(20, 60, 46, .15), 0 2px 6px rgba(20, 60, 46, .1)',
      dialogShadow: '0 30px 80px rgba(14, 44, 34, .22)',
      danger: '#ad4a4a', dangerSoft: '#fdeeee', dangerLine: '#f2d8d8',
      warnInk: '#82692f', warnSoft: '#fffaea', warnLine: '#eee5c6',
    },
  },
  {
    id: 'rosegold', name: 'Rose Gold', tagline: 'Blush and gold with a jewellery finish.', premium: true,
    palette: {
      ...STUDIO,
      bg: '#fdf1f5', header: '#fffdfe', panelSoft: '#fff7fa', editor: '#f9e7ee', bar: '#fdf5f8', surface: '#fdf6f9',
      hover: '#fbe8ef', line: '#f2dde5', lineSoft: '#f9eaf0',
      text: '#2f2029', textStrong: '#241820', textMuted: '#7f6471', textFaint: '#ae94a1',
      accent: '#c94f80', accentStrong: '#ac3a68', accentSoft: '#fdecf3', accentLine: '#f5c4d8',
      accentInk: '#b8446f', accentGradient: 'linear-gradient(135deg, #e0608f, #c14474)',
      brandGradient: 'linear-gradient(145deg, #ffffff, #fdeef4)', brandBorder: '#f3cddb',
      focusRing: 'rgba(201, 79, 128, .2)', headerShadow: '0 2px 12px rgba(140, 50, 85, .06)',
      pillBg: '#fceef3', pillText: '#9a4c6c', badgeBg: '#fff7fa', badgeLine: '#f3e0e8', badgeInk: '#9c6379',
      scrim: 'rgba(48, 24, 34, .44)', pageShadow: '0 14px 34px rgba(90, 40, 60, .16), 0 2px 6px rgba(90, 40, 60, .1)',
      dialogShadow: '0 30px 80px rgba(70, 28, 44, .24)',
      danger: '#a83a52', dangerSoft: '#fdeaf0', dangerLine: '#f2d3dd',
      warnInk: '#8a6438', warnSoft: '#fdf6ec', warnLine: '#eedfc8',
    },
  },
  {
    id: 'midnight', name: 'Midnight', tagline: 'Deep navy with icy blue accents.', premium: true, dark: true,
    palette: {
      ...STUDIO,
      bg: '#0c1220', header: '#121a2b', headerShadow: '0 2px 18px rgba(0, 0, 0, .5)',
      panel: '#111927', panelSoft: '#0f1725', editor: '#080d17', bar: '#0f1726', surface: '#121c2c',
      input: '#16202f', hover: '#1a2537', line: '#1f2b3f', lineSoft: '#1a2434',
      text: '#dde7f6', textStrong: '#f2f7ff', textMuted: '#91a2bb', textFaint: '#6c7f99',
      accent: '#5b9bff', accentStrong: '#3d80f0', accentSoft: '#152741', accentLine: '#2b4a75',
      accentInk: '#8fbaff', accentText: '#071022', accentGradient: 'linear-gradient(135deg, #6fa8ff, #3a7ff0)',
      brandGradient: 'linear-gradient(145deg, #1a2a44, #101a2b)', brandBorder: '#2c4a74',
      focusRing: 'rgba(91, 155, 255, .32)', pillBg: '#11243a', pillText: '#7fb7f0',
      badgeBg: '#101c2c', badgeLine: '#1e3049', badgeInk: '#7fa6cf',
      scrim: 'rgba(4, 8, 16, .66)', pageShadow: '0 18px 44px rgba(0, 0, 0, .55), 0 2px 8px rgba(0, 0, 0, .4)',
      dialogShadow: '0 30px 90px rgba(0, 0, 0, .62)',
      danger: '#ff9aa5', dangerSoft: '#2a1520', dangerLine: '#4a2430',
      warnInk: '#e5c07b', warnSoft: '#2a2318', warnLine: '#453a24',
    },
  },
  {
    id: 'chroma', name: 'Chroma', tagline: 'Neon violet on deep space black.', premium: true, dark: true,
    palette: {
      ...STUDIO,
      bg: '#0d0918', header: '#150f26', headerShadow: '0 2px 20px rgba(0, 0, 0, .55)',
      panel: '#130e22', panelSoft: '#120d20', editor: '#090612', bar: '#120d21', surface: '#171029',
      input: '#1b1330', hover: '#211738', line: '#2a1e42', lineSoft: '#221838',
      text: '#eadffb', textStrong: '#f9f4ff', textMuted: '#a192c2', textFaint: '#7d6f9c',
      accent: '#b45cff', accentStrong: '#9a3ff0', accentSoft: '#241535', accentLine: '#4b2a72',
      accentInk: '#d3a6ff', accentText: '#100619', accentGradient: 'linear-gradient(135deg, #c46dff, #8f3cf0)',
      brandGradient: 'linear-gradient(145deg, #2a1846, #150c26)', brandBorder: '#4d2b77',
      focusRing: 'rgba(180, 92, 255, .34)', pillBg: '#1b1230', pillText: '#c39bff',
      badgeBg: '#140e23', badgeLine: '#2c1d45', badgeInk: '#b498d8',
      scrim: 'rgba(6, 3, 14, .7)', pageShadow: '0 18px 44px rgba(0, 0, 0, .6), 0 2px 8px rgba(0, 0, 0, .45)',
      dialogShadow: '0 30px 90px rgba(0, 0, 0, .66)',
      danger: '#ff8fa8', dangerSoft: '#291322', dangerLine: '#4a2340',
      warnInk: '#e9c98a', warnSoft: '#241d2f', warnLine: '#3d3150',
    },
  },
  {
    id: 'graphite', name: 'Graphite', tagline: 'Low-glare charcoal with warm amber.', premium: true, dark: true,
    palette: {
      ...STUDIO,
      bg: '#131518', header: '#1a1d21', headerShadow: '0 2px 16px rgba(0, 0, 0, .45)',
      panel: '#171a1e', panelSoft: '#15181c', editor: '#0f1114', bar: '#16191d', surface: '#1b1f24',
      input: '#20242a', hover: '#23272d', line: '#2a2f36', lineSoft: '#23272d',
      text: '#e4e7ea', textStrong: '#f5f7f9', textMuted: '#9aa3ad', textFaint: '#767f8a',
      accent: '#e0a83e', accentStrong: '#c8912c', accentSoft: '#2a2318', accentLine: '#4d3d22',
      accentInk: '#f0c069', accentText: '#14100a', accentGradient: 'linear-gradient(135deg, #eebd57, #d19a30)',
      brandGradient: 'linear-gradient(145deg, #252a31, #171a1f)', brandBorder: '#3b3324',
      focusRing: 'rgba(224, 168, 62, .3)', pillBg: '#1e2a24', pillText: '#86b79a',
      badgeBg: '#181c20', badgeLine: '#262c33', badgeInk: '#93a8a0',
      scrim: 'rgba(6, 7, 9, .68)', pageShadow: '0 18px 44px rgba(0, 0, 0, .55), 0 2px 8px rgba(0, 0, 0, .4)',
      dialogShadow: '0 30px 90px rgba(0, 0, 0, .62)',
      danger: '#f08b91', dangerSoft: '#28171a', dangerLine: '#452428',
      warnInk: '#e5c07b', warnSoft: '#241f16', warnLine: '#3d3420',
    },
  },
];

export const DEFAULT_THEME_ID = 'studio';
const STORAGE_KEY = 'rudrapdf.theme';

export const themeById = (id: string | null | undefined): Theme =>
  THEMES.find((theme) => theme.id === id) ?? THEMES[0];

export const cssVarName = (key: keyof ThemePalette) =>
  `--rp-${key.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`)}`;

export const readStoredThemeId = (): string => {
  try { return localStorage.getItem(STORAGE_KEY) ?? DEFAULT_THEME_ID; } catch { return DEFAULT_THEME_ID; }
};

export const storeThemeId = (id: string) => {
  try { localStorage.setItem(STORAGE_KEY, id); } catch { /* storage can be unavailable in private contexts */ }
};

export const applyTheme = (theme: Theme) => {
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.themeMode = theme.dark ? 'dark' : 'light';
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
  (Object.keys(theme.palette) as (keyof ThemePalette)[]).forEach((key) => {
    root.style.setProperty(cssVarName(key), theme.palette[key]);
  });
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.palette.bg);
};
