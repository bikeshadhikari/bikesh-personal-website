'use client';

import { useEffect } from 'react';

/**
 * Counts one view from the reader's browser instead of while the server
 * renders the page. Crawlers mostly do not run scripts, so they no longer
 * count as readers or wake the database, and the page itself can be served
 * from the cache. One count per page per browser session.
 */
export default function ViewBeacon({ kind, id }: { kind: 'post' | 'tech' | 'political'; id?: number }) {
  useEffect(() => {
    const key = `viewed:${kind}:${id ?? ''}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* private mode: count anyway */ }
    const body = JSON.stringify({ kind, id });
    try {
      if (!navigator.sendBeacon?.('/api/views', new Blob([body], { type: 'application/json' }))) {
        void fetch('/api/views', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } });
      }
    } catch { /* a missed count is never worth an error */ }
  }, [kind, id]);
  return null;
}
