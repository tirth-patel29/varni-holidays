'use client';

import React, { useEffect, useState } from 'react';

/**
 * VARNI HOLIDAYS — NON-BLOCKING BRAND PROGRESS BAR
 *
 * Renders a lightweight, non-blocking top brand shimmer (pointer-events: none)
 * without hiding page content, locking scroll, or waiting on window.load / fonts.
 */
export default function VarniLoader() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    document.body.classList.remove('loader-active', 'go');
    document.body.classList.add('page-ready');

    const timer = setTimeout(() => {
      setVisible(false);
    }, 650);

    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[3px] z-[9999] pointer-events-none overflow-hidden"
    >
      <div
        className="h-full w-full origin-left bg-gradient-to-r from-[#002037] via-[#E9B95E] to-[#002037]"
        style={{ animation: 'varniTopBar 0.6s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
      />
    </div>
  );
}
