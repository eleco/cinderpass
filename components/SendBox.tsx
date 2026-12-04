'use client';

import { useState, type KeyboardEvent } from 'react';
import { SecretCreateForm, SecretRequestForm } from '@/components/forms';

type Tab = 'send' | 'ask';
const TABS: { id: Tab; label: string }[] = [
  { id: 'send', label: 'Send a secret' },
  { id: 'ask', label: 'Ask for one' },
];

// One box, two tabs. Both forms stay mounted, so switching tabs never loses what was typed.
export function SendBox() {
  const [tab, setTab] = useState<Tab>('send');

  // Left/Right move between the tabs, as for any tab list.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = TABS.findIndex((item) => item.id === tab);
    const next = TABS[(index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    setTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }
  return (
    <section className="send-box" aria-label="Create a link">
      <div className="tabs" role="tablist" aria-label="What do you want to do?">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={tab === item.id}
            tabIndex={tab === item.id ? 0 : -1}
            onKeyDown={onKeyDown}
            aria-controls={`panel-${item.id}`}
            className="tab"
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="panel-send" aria-labelledby="tab-send" hidden={tab !== 'send'}>
        <SecretCreateForm />
      </div>
      <div role="tabpanel" id="panel-ask" aria-labelledby="tab-ask" hidden={tab !== 'ask'}>
        <SecretRequestForm />
      </div>
    </section>
  );
}
