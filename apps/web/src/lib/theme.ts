import type { ThemeColour, ThemeMode } from './types';

export const THEME_COLOUR_STORAGE_KEY = 'ycomm-theme-colour';
export const THEME_MODE_STORAGE_KEY = 'ycomm-theme-mode';

const VALID_COLOURS = new Set<ThemeColour>(['azure', 'red', 'pink', 'mint', 'orange', 'slate', 'none']);
const VALID_MODES = new Set<ThemeMode>(['auto', 'dark', 'light']);

export function normalizeThemeColour(value: unknown): ThemeColour {
  return typeof value === 'string' && VALID_COLOURS.has(value as ThemeColour)
    ? (value as ThemeColour)
    : 'azure';
}

export function normalizeThemeMode(value: unknown): ThemeMode {
  return typeof value === 'string' && VALID_MODES.has(value as ThemeMode)
    ? (value as ThemeMode)
    : 'auto';
}

export function resolveEffectiveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyThemeToDocument(colour: ThemeColour, mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveEffectiveTheme(mode);
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.classList.toggle('light', resolved === 'light');
  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-accent', colour);
  try {
    localStorage.setItem(THEME_COLOUR_STORAGE_KEY, colour);
    localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export const THEME_INIT_SCRIPT = `(function(){try{var c=localStorage.getItem('${THEME_COLOUR_STORAGE_KEY}')||'azure';var validC=['azure','red','pink','mint','orange','slate','none'];if(validC.indexOf(c)===-1)c='azure';var m=localStorage.getItem('${THEME_MODE_STORAGE_KEY}')||'auto';var r=m==='dark'?'dark':m==='light'?'light':(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var el=document.documentElement;el.classList.remove('dark','light');el.classList.add(r);el.setAttribute('data-theme',r);el.setAttribute('data-accent',c);}catch(e){}})();`;
