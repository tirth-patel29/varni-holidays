'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCrm } from '@/components/crm/CrmContext';
import { formatServiceLabel } from '@/lib/crm/lead-labels';
import {
  Search,
  Bell,
  Volume2,
  VolumeX,
  CheckCheck,
  MapPin,
  Menu,
  ChevronDown,
  User,
  Shield,
  LogOut,
  ExternalLink,
  Layers,
  Users,
  Compass,
  X,
  Plus,
  BookmarkCheck,
  CreditCard,
  Clock,
  Sparkles,
} from 'lucide-react';
import QuickActionModal, { QuickActionType } from './QuickActionModal';
import AdminVisitorCounter from './AdminVisitorCounter';

interface AdminHeaderProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  onToggleMobileMenu?: () => void;
}

export default function AdminHeader({
  title,
  subtitle,
  actions,
  onToggleMobileMenu,
}: AdminHeaderProps) {
  const router = useRouter();
  const { currentUser, allUsers, setCurrentUserId } = useCrm();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickActionOpen, setQuickActionOpen] = useState(false);
  const [quickActionInitial, setQuickActionInitial] = useState<QuickActionType>('enquiry');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  // Real-time New Enquiry Notifications + Sound Preference
  const [notifications, setNotifications] = useState<Array<{
    id: string;
    leadId: string;
    referenceId: string;
    serviceType: string;
    contactName: string;
    createdAt: string;
    isRead: boolean;
  }>>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(false);

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('varni_notif_sound');
      if (saved === 'on') setSoundEnabled(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const playNotificationChime = useCallback(() => {
    if (!soundEnabledRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const playTone = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur);
      };
      playTone(880, now, 0.16);
      playTone(1174.66, now + 0.14, 0.24);
    } catch {
      // Ignore audio restrictions if browser has not unlocked AudioContext yet
    }
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEnabledRef.current = next;
    try {
      window.localStorage.setItem('varni_notif_sound', next ? 'on' : 'off');
    } catch {
      // Ignore
    }
    if (next) {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx && !audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        audioCtxRef.current?.resume().catch(() => {});
        playNotificationChime();
      } catch {
        // Ignore
      }
    }
  };

  const fetchNotifications = useCallback(async (notifyOnNew = false) => {
    try {
      const res = await fetch('/api/admin/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.notifications) ? data.notifications : [];
      let hasBrandNew = false;
      for (const n of list) {
        if (!seenIdsRef.current.has(n.id)) {
          if (seenIdsRef.current.size > 0 && notifyOnNew && !n.isRead) {
            hasBrandNew = true;
          }
          seenIdsRef.current.add(n.id);
        }
      }
      setNotifications(list);
      setUnreadCount(Number(data.unreadCount || 0));
      if (hasBrandNew) {
        playNotificationChime();
      }
    } catch {
      // Ignore transient network failures
    }
  }, [playNotificationChime]);

  useEffect(() => {
    fetchNotifications(false);

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/admin/notifications/stream');
      es.addEventListener('connected', () => setSseConnected(true));
      es.addEventListener('new_enquiry', (evt) => {
        try {
          const item = JSON.parse((evt as MessageEvent).data);
          if (!item?.id || seenIdsRef.current.has(item.id)) return;
          seenIdsRef.current.add(item.id);
          setNotifications((prev) => [item, ...prev.slice(0, 24)]);
          setUnreadCount((c) => c + 1);
          playNotificationChime();
        } catch {
          // Ignore malformed event
        }
      });
      es.onerror = () => {
        setSseConnected(false);
      };
    } catch {
      setSseConnected(false);
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Lightweight fallback poll if SSE is disconnected
    const fallbackTimer = setInterval(() => {
      fetchNotifications(true);
    }, 30000);

    return () => {
      es?.close();
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(fallbackTimer);
    };
  }, [fetchNotifications, playNotificationChime]);

  const handleOpenNotification = async (item: { id: string; leadId: string; isRead: boolean }) => {
    setNotificationsOpen(false);
    if (!item.isRead) {
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId: item.id }),
      }).catch(() => {});
    }
    router.push(`/admin/leads/${item.leadId}`);
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await fetch('/api/admin/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/admin/enquiries?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const openQuickAction = (type: QuickActionType = 'enquiry') => {
    setQuickActionInitial(type);
    setQuickActionOpen(true);
  };

  return (
    <>
      <header className="bg-[#FFFFFF] border-b border-[#E5E8ED] sticky top-0 z-20 shrink-0 select-none">
        <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-4">
          
          {/* Left: Mobile Toggle & Search */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="lg:hidden w-9 h-9 flex items-center justify-center text-[#172B45] hover:bg-[#F4F6F9] border border-[#E5E8ED] rounded-none transition-colors"
              aria-label="Open mobile navigation"
            >
              <Menu size={18} />
            </button>

            {/* Optional Title in Header */}
            {title && (
              <div className="min-w-0 mr-2 hidden md:block">
                <h1 className="text-base font-bold text-[#153650] truncate font-headline leading-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-[11px] text-[#718096] truncate">{subtitle}</p>
                )}
              </div>
            )}

            {/* Global Search Bar (Sharp 0–3px Geometry) */}
            <form
              onSubmit={handleSearchSubmit}
              className="relative flex-1 max-w-md hidden sm:block"
            >
              <Search
                size={14}
                className={`absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
                  searchFocused ? 'text-[#24689B]' : 'text-[#718096]'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search customers, enquiries, reference IDs, bookings..."
                className="w-full h-9 pl-9 pr-8 text-xs bg-[#F7F8FA] border border-[#E5E8ED] text-[#172B45] placeholder-[#718096] rounded-none focus:outline-none focus:bg-[#FFFFFF] focus:border-[#24689B] transition-all font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#172B45]"
                >
                  <X size={12} />
                </button>
              )}
            </form>
          </div>

          {/* Right: Visitor Counter, Quick Action, Badge, Notifications & Profile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Custom Page Actions */}
            {actions && <div className="hidden sm:flex items-center gap-2">{actions}</div>}

            {/* LIVE PUBLIC WEBSITE VISITOR COUNTER */}
            <AdminVisitorCounter enabled={Boolean(currentUser?.id)} />

            {/* GLOBAL QUICK ACTION BUTTON (PHASE 3) */}
            {currentUser?.id ? (
              <button
                type="button"
                onClick={() => openQuickAction('enquiry')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#153650] hover:bg-[#24689B] text-[#FFFFFF] text-xs font-bold rounded-none shadow-xs transition-colors"
                title="Create new enquiry, booking, payment or follow-up"
              >
                <Plus size={14} className="text-[#E9B95E]" />
                <span className="hidden sm:inline">Quick Action</span>
              </button>
            ) : null}

            {/* Anand HQ Office Badge */}
            <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F7F8FA] border border-[#E5E8ED] text-xs font-semibold text-[#153650] rounded-none">
              <span className="w-2 h-2 bg-[#168653] inline-block" />
              <MapPin size={12} className="text-[#24689B]" />
              <span>Anand HQ</span>
            </div>

            {/* Notifications Dropdown */}
            <div className="relative flex items-center gap-1.5" ref={notifMenuRef}>
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? 'Mute enquiry alert sound' : 'Enable enquiry alert sound'}
                aria-label={soundEnabled ? 'Mute enquiry alert sound' : 'Enable enquiry alert sound'}
                className={`w-9 h-9 flex items-center justify-center border rounded-none transition-colors ${
                  soundEnabled
                    ? 'bg-[#FEF6E6] border-[#E9B95E] text-[#8F6111]'
                    : 'bg-white border-[#E5E8ED] text-[#718096] hover:text-[#153650]'
                }`}
              >
                {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>

              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="relative w-9 h-9 flex items-center justify-center text-[#172B45] hover:bg-[#F4F6F9] border border-[#E5E8ED] rounded-none transition-colors"
                title="Live Enquiry Notifications"
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#D54747] text-white text-[10px] font-bold flex items-center justify-center rounded-none">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-11 w-80 sm:w-96 bg-[#FFFFFF] border border-[#E5E8ED] shadow-xl z-50 text-xs text-[#172B45] rounded-none">
                  <div className="p-3 border-b border-[#E5E8ED] flex items-center justify-between bg-[#F8FAFC]">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#153650] uppercase tracking-wider text-[11px]">
                        New Enquiries
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          sseConnected ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {sseConnected ? 'Live SSE' : 'Sync'}
                      </span>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-[#24689B] hover:underline inline-flex items-center gap-1"
                      >
                        <CheckCheck size={12} /> Mark all read
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-[#E5E8ED] max-h-72 overflow-y-auto crm-scrollbar">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-[#718096]">
                        No recent enquiry notifications.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleOpenNotification(item)}
                          className={`w-full text-left p-3 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-2 ${
                            !item.isRead ? 'bg-[#EBF3F9]/50' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {!item.isRead && <span className="w-2 h-2 bg-[#24689B] shrink-0" />}
                              <span className="font-mono font-bold text-[#153650] text-[11px]">
                                {item.referenceId}
                              </span>
                              <span className="px-1.5 py-0.5 bg-slate-100 border border-[#E5E8ED] text-[9px] font-bold text-[#4A5568]">
                                {formatServiceLabel(item.serviceType)}
                              </span>
                            </div>
                            <p className="font-semibold text-[#002037] text-xs mt-1 truncate">
                              {item.contactName}
                            </p>
                            <span className="text-[10px] text-[#718096] mt-0.5 block">
                              {new Date(item.createdAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="p-2 border-t border-[#E5E8ED] flex items-center justify-between bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={toggleSound}
                      className="text-[11px] font-semibold text-[#153650] hover:underline"
                    >
                      {soundEnabled ? '🔊 Sound On' : '🔇 Enable Alert Sound'}
                    </button>
                    <Link
                      href="/admin/enquiries"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-bold text-[#24689B] hover:text-[#153650]"
                    >
                      View All Enquiries →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                className="flex items-center gap-2 px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#F4F6F9] border border-[#E5E8ED] rounded-none transition-colors"
                aria-label="User profile options"
              >
                <div className="w-6 h-6 bg-[#153650] text-[#E9B95E] flex items-center justify-center font-bold text-xs rounded-none border border-[#153650]">
                  {currentUser.fullName.charAt(0)}
                </div>
                <div className="text-left hidden md:block">
                  <span className="text-xs font-bold text-[#153650] block leading-tight truncate max-w-[120px]">
                    {currentUser.fullName}
                  </span>
                  <span className="text-[10px] text-[#718096] uppercase font-mono tracking-wider block">
                    {currentUser.role.replace('_', ' ')}
                  </span>
                </div>
                <ChevronDown size={14} className="text-[#718096]" />
              </button>

              {profileDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-[#FFFFFF] border border-[#E5E8ED] shadow-xl z-50 text-xs text-[#172B45] rounded-none animate-in fade-in duration-150">
                  <div className="p-3 border-b border-[#E5E8ED] bg-[#F8FAFC]">
                    <p className="font-bold text-[#153650] text-xs">{currentUser.fullName}</p>
                    <p className="text-[11px] text-[#718096]">{currentUser.email}</p>
                    <span className="inline-block mt-1.5 px-2 py-0.5 bg-[#153650] text-[#E9B95E] text-[10px] font-mono font-bold uppercase rounded-none">
                      {currentUser.role}
                    </span>
                  </div>

                  {/* Security & Settings Links */}
                  <div className="p-1 space-y-0.5 border-b border-[#E5E8ED]">
                    <Link
                      href="/admin/settings/security"
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-[#F4F6F9] text-[#172B45] rounded-none"
                      onClick={() => setProfileDropdownOpen(false)}
                    >
                      <Shield size={14} className="text-[#153650]" />
                      <span>Security & Active Sessions</span>
                    </Link>
                    <Link
                      href="/admin/users"
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-[#F4F6F9] text-[#172B45] rounded-none"
                      onClick={() => setProfileDropdownOpen(false)}
                    >
                      <Users size={14} className="text-[#153650]" />
                      <span>Team & Permissions</span>
                    </Link>
                  </div>

                  {/* Links */}
                  <div className="p-1 space-y-0.5">
                    <Link
                      href="/"
                      target="_blank"
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-[#F4F6F9] text-[#172B45] rounded-none"
                      onClick={() => setProfileDropdownOpen(false)}
                    >
                      <ExternalLink size={14} className="text-[#718096]" />
                      <span>View Public Website</span>
                    </Link>

                    <button
                      type="button"
                      onClick={async () => {
                        const { logoutAction } = await import('@/app/actions/auth');
                        await logoutAction();
                        router.push('/admin/login');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[#FEE2E2] text-[#DC2626] font-bold rounded-none text-left transition-colors"
                    >
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>

        </div>
      </header>

      {/* Global Quick Action Modal */}
      <QuickActionModal
        isOpen={quickActionOpen}
        onClose={() => setQuickActionOpen(false)}
        initialAction={quickActionInitial}
      />
    </>
  );
}
