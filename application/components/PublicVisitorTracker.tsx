'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

let lastPingAt = 0;
let inFlightPing: Promise<void> | null = null;

/**
 * Non-blocking public website visitor tracker.
 * Deduplicates React Strict Mode double-effects and defers network work until idle.
 */
export default function PublicVisitorTracker() {
  const pathname = usePathname() || '/';

  useEffect(() => {
    if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/employee') ||
      pathname.startsWith('/api')
    ) {
      return;
    }

    const now = Date.now();
    // Collapse React Strict Mode double-mount or rapid re-renders within 2 seconds
    if (inFlightPing || now - lastPingAt < 2000) {
      return;
    }

    const sendPing = () => {
      if (inFlightPing) return;
      lastPingAt = Date.now();
      inFlightPing = fetch('/api/analytics/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pathname }),
        keepalive: true,
        credentials: 'same-origin',
      })
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          inFlightPing = null;
        });
    };

    const timer = window.setTimeout(sendPing, 120);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
