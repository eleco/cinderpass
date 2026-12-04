import { useId } from 'react';

// The flame with a keyhole cut out. The hole takes the page colour (--logo-hole), so it reads
// as a cut-out on both themes.
export function Logo({ size = 24 }: { size?: number }) {
  const id = `flame-${useId().replace(/:/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="logo-mark">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#e5483b" />
          <stop offset=".6" stopColor="#ff7a45" />
          <stop offset="1" stopColor="#ffb35c" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M12 22.5c-4.6 0-7.8-3.2-7.8-7.6 0-3.7 2.4-6 4.2-8.3.3 1.8 1.2 3.1 2.7 3.7-.1-3.9 1.4-7 3.9-8.8-.3 3.1 1.3 5.2 2.9 7.4 1 1.5 1.9 3.3 1.9 5.9 0 4.4-3.2 7.7-7.8 7.7z"
      />
      <circle cx="12" cy="14.3" r="2.1" style={{ fill: 'var(--logo-hole, var(--bg))' }} />
      <path d="M10.9 15.4h2.2l.7 4.2h-3.6z" style={{ fill: 'var(--logo-hole, var(--bg))' }} />
    </svg>
  );
}
