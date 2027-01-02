'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

const INTRO_DURATION_MS = 4200;
const TRANSITION_DURATION_MS = 1000;

export default function CinematicBaliIntro() {
  const [phase, setPhase] = useState<'playing' | 'transitioning' | 'done'>('playing');
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dismissedRef = useRef(false);

  const triggerTransition = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setPhase('transitioning');
    window.setTimeout(() => {
      setPhase('done');
    }, TRANSITION_DURATION_MS);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Respect prefers-reduced-motion: skip automated cinematic playback immediately
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      dismissedRef.current = true;
      setPhase('done');
      return;
    }

    const autoTimer = window.setTimeout(() => {
      triggerTransition();
    }, INTRO_DURATION_MS);

    const onScrollOrWheel = () => {
      triggerTransition();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        triggerTransition();
      }
    };

    window.addEventListener('wheel', onScrollOrWheel, { passive: true, once: true });
    window.addEventListener('touchmove', onScrollOrWheel, { passive: true, once: true });
    window.addEventListener('scroll', onScrollOrWheel, { passive: true, once: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(autoTimer);
      window.removeEventListener('wheel', onScrollOrWheel);
      window.removeEventListener('touchmove', onScrollOrWheel);
      window.removeEventListener('scroll', onScrollOrWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [triggerTransition]);

  if (phase === 'done') {
    return null;
  }

  const isTransitioning = phase === 'transitioning';

  return (
    <section
      aria-label="Cinematic Bali Introduction"
      className={`fixed inset-0 z-40 w-screen h-screen supports-[height:100svh]:h-[100svh] overflow-hidden bg-[#0A1926] select-none transition-all duration-[1000ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isTransitioning
          ? 'opacity-0 scale-[0.97] blur-[3px] pointer-events-none'
          : 'opacity-100 scale-100 blur-0 pointer-events-auto'
      }`}
    >
      {/* Background 4K Bali Video (cropped cleanly without framing/controls) */}
      {!videoFailed ? (
        <video
          ref={videoRef}
          src="/videos/bali-opening-4k.mp4#t=0,6"
          poster="/images/packages/bali/bali-nusa-penida.jpg"
          autoPlay
          muted
          playsInline
          preload="metadata"
          onError={() => setVideoFailed(true)}
          onTimeUpdate={(e) => {
            if (e.currentTarget.currentTime >= 5.2) {
              triggerTransition();
            }
          }}
          className="absolute inset-0 w-full h-full object-cover object-[58%_center] sm:object-center"
        />
      ) : (
        <img
          src="/images/packages/bali/bali-nusa-penida.jpg"
          alt="Nusa Penida coastline in Bali"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}

      {/* Subtle directional gradient scrims for crisp readability without obscuring Bali scenery */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#071622]/80 via-[#071622]/35 to-transparent pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#071622]/85 via-transparent to-[#071622]/45 pointer-events-none" />

      {/* Content overlay in open left/lower-left safe zone (respecting fixed Header above) */}
      <div className="relative z-10 max-w-[1380px] mx-auto h-full px-5 sm:px-8 md:px-12 pt-28 sm:pt-32 pb-10 sm:pb-14 flex flex-col justify-end sm:justify-center">
        <div className="max-w-xl">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.26em] text-[#E9882A] mb-3">
            VARNI HOLIDAYS PRESENTS
          </p>

          <h2 className="font-headline text-4xl sm:text-6xl lg:text-7xl font-bold text-[#FAF6EE] tracking-tight leading-[1.03] drop-shadow-md">
            BALI IS CALLING.
          </h2>

          <p className="mt-3 text-lg sm:text-2xl font-serif italic text-[#FAF6EE]/90">
            Are you ready to escape?
          </p>

          <p className="mt-3 text-xs sm:text-base text-[#FAF6EE]/85 max-w-md leading-relaxed">
            Discover breathtaking islands, tropical experiences and unforgettable moments in Bali.
          </p>

          <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/packages/bali-air-inclusive-group-tour"
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#E9882A] hover:bg-[#d6781d] text-white text-xs sm:text-sm font-bold tracking-wider uppercase shadow-xl transition-all duration-300 hover:translate-x-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white min-h-[44px]"
            >
              <span>EXPLORE BALI</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Non-intrusive Skip Intro control */}
      <button
        type="button"
        onClick={triggerTransition}
        aria-label="Skip Bali introduction"
        className="absolute bottom-6 right-5 sm:bottom-8 sm:right-8 z-20 px-4 py-2 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/25 text-[11px] font-semibold uppercase tracking-widest text-[#FAF6EE] transition-colors cursor-pointer min-h-[40px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9882A]"
      >
        Skip Intro
      </button>
    </section>
  );
}
