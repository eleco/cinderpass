import { describe, expect, it } from 'vitest';
import { resolveTheme, THEME_INIT_SCRIPT, THEME_KEY } from '@/lib/theme';

describe('resolveTheme', () => {
  it('uses a stored choice over the device setting', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('follows the device when nothing is stored', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });

  it('ignores a stored value it does not know', () => {
    expect(resolveTheme('purple', false)).toBe('light');
  });
});

// The inline script runs before React, in the page's <head>.
function runInitScript(storage: { getItem: (key: string) => string | null }, prefersDark: boolean) {
  const root = { dataset: {} as Record<string, string> };
  const fakeWindow = { matchMedia: (query: string) => ({ matches: prefersDark && query.includes('dark') }) };
  new Function('document', 'localStorage', 'window', THEME_INIT_SCRIPT)({ documentElement: root }, storage, fakeWindow);
  return root.dataset.theme;
}

describe('THEME_INIT_SCRIPT', () => {
  it('applies the stored theme before the page draws', () => {
    expect(runInitScript({ getItem: (key) => (key === THEME_KEY ? 'dark' : null) }, false)).toBe('dark');
  });

  it('falls back to the device setting when storage is blocked', () => {
    const blocked = { getItem: () => { throw new Error('SecurityError'); } };
    expect(runInitScript(blocked, true)).toBe('dark');
    expect(runInitScript(blocked, false)).toBe('light');
  });
});
