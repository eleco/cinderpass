// Light and dark mode. The choice is stored in localStorage; without one, the device's
// setting decides. THEME_INIT_SCRIPT runs inline in <head>, before the page draws, so a
// returning visitor never sees a flash of the other theme.

export const THEME_KEY = 'cinderpass:theme';
export type Theme = 'light' | 'dark';

export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return prefersDark ? 'dark' : 'light';
}

// Self-contained: it cannot import anything, and storage may throw (private browsing).
export const THEME_INIT_SCRIPT = `(function(){var s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}
var d=false;try{d=window.matchMedia('(prefers-color-scheme: dark)').matches}catch(e){}
document.documentElement.dataset.theme=(s==='light'||s==='dark')?s:(d?'dark':'light')})();`;
