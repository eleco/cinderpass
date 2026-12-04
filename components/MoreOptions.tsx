'use client';

import { useId, useState, type ReactNode } from 'react';

// Optional fields, folded away until asked for. Once opened it stays open for the visit,
// so nothing someone typed there disappears from view.
export function MoreOptions({ defaultOpen = false, children }: { defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className="more-options"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(true)}
      >
        More options <span aria-hidden="true">▾</span>
      </button>
      {open ? <div id={id} className="options-panel">{children}</div> : null}
    </>
  );
}
