'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X, ArrowRight } from 'lucide-react';

const WHATSAPP_NUMBER = '916357200505';
const WHATSAPP_BASE_URL = `https://wa.me/${WHATSAPP_NUMBER}`;
const WELCOME_STORAGE_KEY = 'varni_wa_welcome_seen_v1';

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.002 2.667C8.64 2.667 2.667 8.64 2.667 16c0 2.352.616 4.648 1.787 6.667L2.667 29.333l6.835-1.792A13.28 13.28 0 0 0 16.002 29.333c7.36 0 13.331-5.973 13.331-13.333 0-7.36-5.971-13.333-13.331-13.333Zm7.781 18.891c-.328.923-1.915 1.76-2.64 1.872-.688.107-1.563.152-2.523-.155-.581-.187-1.328-.432-2.288-.848-4.027-1.739-6.656-5.803-6.859-6.075-.203-.272-1.643-2.187-1.643-4.171 0-1.984 1.04-2.96 1.408-3.365.368-.405.805-.507 1.072-.507.267 0 .533.003.768.014.245.011.576-.093.901.688.328.795 1.12 2.741 1.219 2.941.099.2.165.432.032.699-.133.267-.2.432-.4.667-.2.235-.421.523-.6.704-.2.2-.408.416-.176.816.235.4 1.04 1.717 2.232 2.781 1.533 1.365 2.827 1.787 3.227 1.987.4.2.632.168.867-.101.235-.267 1.003-1.168 1.269-1.568.267-.4.533-.333.896-.2.368.133 2.336 1.101 2.736 1.301.4.2.667.3.768.467.099.168.099.968-.229 1.891Z" />
    </svg>
  );
}

function trackAssistantEvent(eventName: string, params?: Record<string, string>) {
  try {
    const w = window as any;
    if (typeof w?.gtag === 'function') {
      w.gtag('event', eventName, params || {});
    }
    if (Array.isArray(w?.dataLayer)) {
      w.dataLayer.push({ event: eventName, ...(params || {}) });
    }
  } catch {
    // Ignore analytics errors
  }
}

function buildContextAwareMessage(pathname: string, docTitle: string): string {
  const path = (pathname || '/').toLowerCase();

  if (path.includes('/flight')) {
    return 'Hello Varni Holidays, I need help with flight booking.';
  }
  if (path.includes('/hotel')) {
    return 'Hello Varni Holidays, I need help with hotel booking.';
  }
  if (path.includes('/visa')) {
    return 'Hello Varni Holidays, I need help with visa assistance.';
  }
  if (path.includes('/insurance')) {
    return 'Hello Varni Holidays, I need help with travel insurance.';
  }
  if (path.startsWith('/packages/')) {
    const parts = pathname.split('/').filter(Boolean);
    const lastSlug = parts[parts.length - 1] || '';
    const cleanedTitle = (docTitle || '')
      .replace(/\|.*$/i, '')
      .replace(/-\s*Varni Holidays.*$/i, '')
      .trim();
    const pkgLabel =
      cleanedTitle && !/^(group|personal|customized|tour packages)/i.test(cleanedTitle)
        ? cleanedTitle
        : lastSlug
            .replace(/-/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());

    if (pkgLabel && !['group', 'personal', 'customized', 'india', 'international'].includes(pkgLabel.toLowerCase())) {
      return `Hello Varni Holidays, I would like to enquire about the ${pkgLabel} tour package.`;
    }
    return 'Hello Varni Holidays, I need help finding the right tour package.';
  }
  if (path.startsWith('/packages')) {
    return 'Hello Varni Holidays, I need help finding the right tour package.';
  }
  if (path.includes('/contact')) {
    return 'Hello Varni Holidays, I would like to speak with your travel desk.';
  }
  return 'Hello Varni Holidays, I would like travel assistance.';
}

export default function WhatsAppAssistantWidget() {
  const pathname = usePathname() || '/';
  const [mounted, setMounted] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [pageTitle, setPageTitle] = useState('');

  useEffect(() => {
    setMounted(true);
    setPageTitle(typeof document !== 'undefined' ? document.title : '');
  }, [pathname]);

  // First-visit welcome popup: show once per visitor using localStorage after a gentle delay
  useEffect(() => {
    if (!mounted) return;
    let alreadySeen = false;
    try {
      alreadySeen = Boolean(window.localStorage.getItem(WELCOME_STORAGE_KEY));
    } catch {
      alreadySeen = false;
    }

    if (alreadySeen) return;

    const timer = window.setTimeout(() => {
      setShowWelcome(true);
      trackAssistantEvent('varni_wa_popup_impression', { page_path: pathname });
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [mounted]);

  const markWelcomeSeen = () => {
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // Fail gracefully when storage is blocked
    }
  };

  const dismissWelcome = (reason: 'close' | 'explore' | 'whatsapp') => {
    markWelcomeSeen();
    setIsClosing(true);
    if (reason !== 'whatsapp') {
      trackAssistantEvent('varni_wa_popup_dismiss', { page_path: pathname, reason });
    }
    window.setTimeout(() => {
      setShowWelcome(false);
      setIsClosing(false);
    }, 180);
  };

  if (!mounted) return null;

  const message = buildContextAwareMessage(pathname, pageTitle);
  const whatsappHref = `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(message)}`;

  return (
    <aside
      aria-label="Varni 24/7 WhatsApp Travel Assistant"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end pointer-events-none max-w-[calc(100vw-2rem)]"
    >
      {/* First-Visit Welcome Popup */}
      {showWelcome && (
        <div
          role="dialog"
          aria-label="Meet Varni Assistant"
          className={`pointer-events-auto mb-3 w-[320px] sm:w-[348px] max-w-full bg-white text-[#153650] border border-[#E5E8ED] rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 ${
            isClosing
              ? 'opacity-0 translate-y-2 scale-95'
              : 'opacity-100 translate-y-0 scale-100 animate-in fade-in slide-in-from-bottom-4 duration-300'
          }`}
        >
          {/* Top Accent Bar */}
          <div className="h-1 w-full bg-[#E9882A]" />

          <div className="p-4 sm:p-5">
            {/* Header Row */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative w-11 h-11 rounded-full bg-[#F8FAFC] border border-[#E5E8ED] overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src="/bot.png"
                    alt="Varni Assistant"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/favicon.png';
                    }}
                  />
                  <span
                    className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#168653] border-2 border-white"
                    title="Online 24/7"
                  />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#153650] leading-tight">
                    Meet Varni Assistant
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#168653]" />
                    <span className="text-[11px] font-medium text-[#4A5568]">
                      Online · Available 24/7
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismissWelcome('close')}
                aria-label="Close welcome popup"
                className="w-7 h-7 rounded-full text-[#718096] hover:text-[#153650] hover:bg-[#F4F6F9] flex items-center justify-center transition-colors shrink-0"
              >
                <X size={15} />
              </button>
            </div>

            {/* Body */}
            <div className="mt-3.5 space-y-1.5">
              <p className="text-xs font-bold text-[#153650]">
                Your next journey starts here.
              </p>
              <p className="text-xs text-[#4A5568] leading-relaxed">
                Need help booking flights, planning a holiday or finding the right travel package?
              </p>
            </div>

            {/* Actions */}
            <div className="mt-4 flex flex-col gap-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  trackAssistantEvent('varni_wa_popup_cta_click', { page_path: pathname });
                  dismissWelcome('whatsapp');
                }}
                className="w-full h-10 px-4 bg-[#168653] hover:bg-[#126b42] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>Chat on WhatsApp</span>
                <ArrowRight size={13} className="opacity-85" />
              </a>

              <button
                type="button"
                onClick={() => dismissWelcome('explore')}
                className="w-full h-9 px-3 bg-[#F8FAFC] hover:bg-[#EEF2F6] text-[#153650] border border-[#E5E8ED] text-xs font-semibold rounded-xl transition-colors"
              >
                Explore Website
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Floating WhatsApp Assistant Button */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Varni on WhatsApp (+91 63572 00505)"
        onClick={() => {
          markWelcomeSeen();
          if (showWelcome) setShowWelcome(false);
          trackAssistantEvent('varni_wa_assistant_click', { page_path: pathname });
        }}
        className="pointer-events-auto group inline-flex items-center gap-2.5 bg-[#153650] hover:bg-[#1D486B] text-white border border-white/20 rounded-full pl-2.5 pr-3.5 sm:pl-3 sm:pr-4 py-2 shadow-xl hover:shadow-2xl active:scale-[0.98] transition-all duration-200 focus:outline-none focus:ring-4 focus:ring-[#E9882A]/30"
      >
        <span className="relative w-9 h-9 rounded-full bg-[#168653] flex items-center justify-center shrink-0 shadow-xs">
          <WhatsAppIcon className="w-5 h-5 text-white" />
          <span
            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#22C55E] border-2 border-[#153650]"
            aria-hidden="true"
          />
        </span>
        <span className="flex flex-col text-left leading-tight">
          <span className="text-xs font-bold tracking-tight text-white">
            Chat with Varni
          </span>
          <span className="text-[10px] font-medium text-[#E9B95E] hidden sm:inline">
            24/7 WhatsApp Desk
          </span>
        </span>
      </a>
    </aside>
  );
}
