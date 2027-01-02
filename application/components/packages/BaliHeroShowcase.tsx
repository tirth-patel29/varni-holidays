'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';

interface BaliScene {
  src: string;
  alt: string;
  location: string;
  panClass: string;
}

const BALI_SCENES: BaliScene[] = [
  {
    src: '/images/packages/bali/bali-nusa-penida.jpg',
    alt: 'Nusa Penida dramatic coastal cliffs and turquoise bay in Bali',
    location: 'Nusa Penida',
    panClass: 'scale-105 translate-x-1 -translate-y-1',
  },
  {
    src: '/images/packages/bali/bali-tegalalang-ubud.jpg',
    alt: 'Lush emerald Tegalalang rice terraces in Ubud, Bali',
    location: 'Ubud Terraces',
    panClass: 'scale-110 -translate-x-1.5 translate-y-1',
  },
  {
    src: '/images/packages/bali/hotels/temuku-villas-ubud.jpg',
    alt: 'Private tropical villa and serene pool retreat in Ubud, Bali',
    location: 'Private Pool Retreat',
    panClass: 'scale-105 translate-x-1 translate-y-1',
  },
  {
    src: '/images/packages/bali/bali-tanah-lot.jpg',
    alt: 'Golden sunset over Tanah Lot ocean temple in Bali',
    location: 'Tanah Lot Sunset',
    panClass: 'scale-110 -translate-x-1 -translate-y-1',
  },
];

const SCENE_DURATION_MS = 4500;

interface BaliHeroShowcaseProps {
  baliPackage?: PackageCardItem;
}

export default function BaliHeroShowcase({ baliPackage }: BaliHeroShowcaseProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const containerRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || !isVisible) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setActiveIdx((prev) => (prev + 1) % BALI_SCENES.length);
    }, SCENE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion, isVisible]);

  if (!baliPackage || baliPackage.isEnquiryOnly) {
    return null;
  }

  const targetHref = `/packages/${baliPackage.slug}`;
  const has6N7D = baliPackage.durationNights === 6 && baliPackage.durationDays === 7;
  const highlights = [
    has6N7D ? '6 Nights / 7 Days' : `${baliPackage.durationNights} Nights / ${baliPackage.durationDays} Days`,
    'Group Holidays',
    'Personal Holidays',
  ];

  return (
    <Link
      ref={containerRef}
      href={targetHref}
      aria-label="Explore Bali — 6 Nights / 7 Days Group and Personal Holidays"
      className="group relative block w-full h-[290px] sm:h-[360px] lg:h-[430px] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-[#0F2438] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9882A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#153650]"
    >
      {/* Cross-dissolving Ken Burns Destination Scenes */}
      {BALI_SCENES.map((scene, idx) => {
        const isActive = idx === activeIdx;
        return (
          <img
            key={scene.src}
            src={scene.src}
            alt={scene.alt}
            loading={idx === 0 ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={idx === 0 ? 'high' : 'low'}
            className={`absolute inset-0 w-full h-full object-cover object-center ${
              reducedMotion
                ? 'transition-none'
                : 'transition-[opacity,transform] duration-[1400ms] ease-out'
            } ${
              isActive
                ? `opacity-100 ${reducedMotion ? 'scale-100' : scene.panClass}`
                : 'opacity-0 scale-100 pointer-events-none'
            }`}
            style={
              !reducedMotion && isActive
                ? { transition: 'opacity 1400ms ease-in-out, transform 5500ms ease-out' }
                : undefined
            }
          />
        );
      })}

      {/* Atmospheric Contrast Gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B2B]/95 via-[#0B1B2B]/35 to-[#0B1B2B]/25 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0B1B2B]/65 via-transparent to-transparent pointer-events-none" />

      {/* Top Row: Featured Destination Label & Subtle Scene Location */}
      <div className="absolute top-4 left-4 right-4 sm:top-5 sm:left-6 sm:right-6 flex items-center justify-between gap-3 z-10">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3A3C3E]/75 backdrop-blur-md border border-white/15 text-[10px] font-bold uppercase tracking-[0.18em] text-white">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E9882A]" />
          Featured Destination
        </span>

        <span className="hidden sm:inline-block text-[11px] font-medium tracking-wide text-white/80 bg-black/30 backdrop-blur-xs px-2.5 py-1 rounded-full border border-white/10">
          {BALI_SCENES[activeIdx].location}
        </span>
      </div>

      {/* Bottom Campaign Overlay */}
      <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-md">
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-[1.08] drop-shadow-sm">
            BALI, YOUR WAY.
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-white/85 font-medium">
            An island escape worth remembering.
          </p>
          <p className="mt-2.5 text-[11px] sm:text-xs font-semibold text-[#E9B95E] tracking-wide">
            {highlights.join('  ·  ')}
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-3 shrink-0">
          <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E9882A] group-hover:bg-[#d97a1f] text-white text-xs sm:text-sm font-bold shadow-lg transition-all duration-300 group-hover:translate-x-0.5">
            <span>Explore Bali</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
          </span>

          {/* Minimal Scene Progress Bars */}
          {!reducedMotion && (
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {BALI_SCENES.map((s, idx) => (
                <span
                  key={s.src}
                  className={`h-0.5 rounded-full transition-all duration-500 ${
                    idx === activeIdx ? 'w-6 bg-[#E9882A]' : 'w-2.5 bg-white/35'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
