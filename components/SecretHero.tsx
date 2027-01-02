'use client';

import { useEffect, useState } from 'react';

// SecretReader announces the moment the message is shown; the heading then says what
// happened, instead of still inviting the recipient to open it.
export const SECRET_OPENED_EVENT = 'cinderpass:secret-opened';

export function SecretHero() {
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const onOpened = () => setOpened(true);
    window.addEventListener(SECRET_OPENED_EVENT, onOpened);
    return () => window.removeEventListener(SECRET_OPENED_EVENT, onOpened);
  }, []);

  return (
    <section className="hero hero-tight">
      {opened ? (
        <>
          <h1>Here&rsquo;s your secret</h1>
          <p className="lede">It&rsquo;s been deleted, so this link won&rsquo;t work again. Copy what you need before you leave this page.</p>
        </>
      ) : (
        <>
          <h1>Someone sent you a secret</h1>
          <p className="lede">It opens once, then it&rsquo;s deleted. Keep this page open until you&rsquo;ve noted it.</p>
        </>
      )}
    </section>
  );
}
