import { describe, expect, it } from 'vitest';
import { ASSET_RELOAD_KEY, ASSET_RELOAD_SCRIPT } from '@/lib/asset-reload';

// Runs the inline script against a fake window and returns a way to fire load errors at it.
function setup(options: { storage?: Map<string, string> | 'blocked'; now?: number } = {}) {
  const store = options.storage ?? new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => { if (store === 'blocked') throw new Error('SecurityError'); return store.get(key) ?? null; },
    setItem: (key: string, value: string) => { if (store === 'blocked') throw new Error('SecurityError'); store.set(key, value); },
  };
  let listener: ((event: { target: unknown }) => void) | null = null;
  let capture = false;
  let reloads = 0;
  const fakeWindow = {
    addEventListener: (type: string, fn: typeof listener, useCapture: boolean) => {
      if (type === 'error') { listener = fn; capture = useCapture; }
    },
    sessionStorage,
    location: { origin: 'https://www.cinderpass.com', reload: () => { reloads++; } },
  };
  const fakeDate = { now: () => options.now ?? 1_000_000 };
  new Function('window', 'Date', ASSET_RELOAD_SCRIPT)(fakeWindow, fakeDate);
  return {
    fail: (target: unknown) => listener?.({ target }),
    reloads: () => reloads,
    capture: () => capture,
    store,
  };
}

const chunk = { tagName: 'SCRIPT', src: 'https://www.cinderpass.com/_next/static/chunks/0a1b2c.js' };
const stylesheet = { tagName: 'LINK', href: 'https://www.cinderpass.com/_next/static/css/9f8e.css' };

describe('ASSET_RELOAD_SCRIPT', () => {
  it('listens in the capture phase, since load errors do not bubble', () => {
    expect(setup().capture()).toBe(true);
  });

  it('reloads the page once when a site script fails to load', () => {
    const page = setup();
    page.fail(chunk);
    expect(page.reloads()).toBe(1);
  });

  it('reloads when a site stylesheet fails to load', () => {
    const page = setup();
    page.fail(stylesheet);
    expect(page.reloads()).toBe(1);
  });

  it('does not reload again right after a reload, so a real outage cannot loop', () => {
    const store = new Map<string, string>();
    setup({ storage: store, now: 1_000_000 }).fail(chunk);
    const again = setup({ storage: store, now: 1_005_000 });
    again.fail(chunk);
    expect(again.reloads()).toBe(0);
  });

  it('may reload again once the earlier reload is a minute old', () => {
    const store = new Map<string, string>([[ASSET_RELOAD_KEY, '1000000']]);
    const later = setup({ storage: store, now: 1_061_000 });
    later.fail(chunk);
    expect(later.reloads()).toBe(1);
  });

  it('only reloads once for several failures on the same page', () => {
    const page = setup();
    page.fail(chunk);
    page.fail(stylesheet);
    expect(page.reloads()).toBe(1);
  });

  it('ignores files that are not the site\'s own build output', () => {
    const page = setup();
    page.fail({ tagName: 'SCRIPT', src: 'https://elsewhere.example/_next/static/x.js' });
    page.fail({ tagName: 'IMG', src: 'https://www.cinderpass.com/_next/static/media/logo.png' });
    page.fail({ tagName: 'SCRIPT', src: 'https://www.cinderpass.com/other.js' });
    expect(page.reloads()).toBe(0);
  });

  it('ignores script errors thrown while running (their target is the window)', () => {
    const page = setup();
    page.fail({});
    page.fail(null);
    expect(page.reloads()).toBe(0);
  });

  it('does nothing when storage is blocked, because it could not stop a loop', () => {
    const page = setup({ storage: 'blocked' });
    page.fail(chunk);
    expect(page.reloads()).toBe(0);
  });
});
