'use client';

import React, { useEffect, useRef, useState } from 'react';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const POLL_INTERVAL_MS = 10000;

function OdometerDigit({ digit }: { digit: number }) {
  return (
    <span
      className="inline-block h-[1.15em] overflow-hidden align-bottom leading-[1.15em]"
      aria-hidden="true"
    >
      <span
        className="flex flex-col transition-transform duration-500 ease-out motion-reduce:transition-none will-change-transform"
        style={{ transform: `translateY(-${digit * 10}%)` }}
      >
        {DIGITS.map((d) => (
          <span key={d} className="block h-[1.15em] leading-[1.15em] text-center">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

interface AdminVisitorCounterProps {
  enabled?: boolean;
}

export default function AdminVisitorCounter({ enabled = true }: AdminVisitorCounterProps) {
  const [totalVisits, setTotalVisits] = useState<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    if (!enabled) return;

    const fetchCount = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch('/api/admin/visitors', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (mountedRef.current && typeof data?.totalVisits === 'number') {
          setTotalVisits(data.totalVisits);
        }
      } catch {
        // Keep last known count on temporary network error
      }
    };

    fetchCount();
    const timer = window.setInterval(fetchCount, POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (!document.hidden) fetchCount();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled]);

  if (!enabled || totalVisits === null) {
    return null;
  }

  const formatted = totalVisits.toLocaleString('en-IN');
  const chars = formatted.split('');

  return (
    <div
      className="inline-flex items-center gap-1.5 sm:gap-2 h-9 px-2.5 sm:px-3 bg-[#F7F8FA] border border-[#E5E8ED] text-[#153650] rounded-none shrink-0"
      title={`Live total public website visits: ${formatted}`}
      aria-label={`${formatted} Visitors`}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span className="motion-reduce:hidden animate-ping absolute inline-flex h-full w-full rounded-full bg-[#168653] opacity-60" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#168653]" />
      </span>

      <span className="font-mono text-xs font-bold tabular-nums tracking-tight inline-flex items-center">
        {chars.map((ch, idx) => {
          const num = Number(ch);
          if (ch >= '0' && ch <= '9' && !Number.isNaN(num)) {
            return <OdometerDigit key={`pos-${chars.length - idx}`} digit={num} />;
          }
          return (
            <span key={`sep-${chars.length - idx}`} className="inline-block px-[0.5px]">
              {ch}
            </span>
          );
        })}
      </span>

      <span className="text-[11px] font-semibold text-[#5A6B7C] hidden sm:inline">
        Visitors
      </span>
    </div>
  );
}
