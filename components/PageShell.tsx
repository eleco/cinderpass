import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader, type ColumnWidth } from '@/components/SiteHeader';

// Every page: the top bar, one centred column, the one-line footer.
export function PageShell({ width = 'narrow', children }: { width?: ColumnWidth; children: ReactNode }) {
  return (
    <>
      <SiteHeader width={width} />
      <main className={`column column-${width}`}>{children}</main>
      <div className={`column column-${width}`}>
        <SiteFooter />
      </div>
    </>
  );
}
