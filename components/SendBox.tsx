'use client';

import { useState } from 'react';
import { SecretCreateForm, SecretRequestForm } from '@/components/forms';

type Tab = 'send' | 'ask';
const TABS: { id: Tab; label: string }[] = [
  { id: 'send', label: 'Send a secret' },
  { id: 'ask', label: 'Ask for one' },
];

// One box, two tabs. Both forms stay mounted, so switching tabs never loses what was typed.
export function SendBox() {
  const [tab, setTab] = useState<Tab>('send');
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
