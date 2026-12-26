'use client';

import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { REPO_URL } from '@/lib/source';

export type ColumnWidth = 'narrow' | 'reading' | 'wide';

const NAV = [
  { href: '/#how', label: 'How it works' },
  { href: '/secret-sharing-tools', label: 'Compare' },
];

// The top bar sits on the page's own column, so the logo lines up with the headline.
// On phones the links move into a ☰ panel.
export function SiteHeader({ width }: { width: ColumnWidth }) {
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPress = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [open]);

  return (
    <header ref={header} className={`topbar column-${width}`}>
      <a href="/" className="brand" aria-label="Cinderpass">
        <Logo size={26} />
        <span aria-hidden="true">Cinderpass</span>
      </a>
      <nav className="topnav" aria-label="Main">
        {NAV.map((item) => (
          <a key={item.href} href={item.href}>{item.label}</a>
        ))}
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
      </nav>
      <div className="topbar-actions">
        <ThemeToggle />
        <button
          type="button"
          className="icon-button menu-button"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true">{open ? '✕' : '☰'}</span>
        </button>
      </div>
      {open ? (
        <nav id="site-menu" className="menu-panel" aria-label="Menu" onClick={() => setOpen(false)}>
          <a href="/#how">How it works</a>
          <a href="/secret-sharing-tools">Compare tools</a>
          <a href="/password-generator">Password generator</a>
          <a href="/faq">FAQ</a>
          <a href="/blog">Blog</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </nav>
      ) : null}
    </header>
  );
}
