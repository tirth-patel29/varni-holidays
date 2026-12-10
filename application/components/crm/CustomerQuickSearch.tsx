'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, UserCheck, X, Loader2, Phone, Mail, MapPin } from 'lucide-react';

export interface QuickSearchCustomer {
  id: string;
  fullName: string;
  email: string;
  maskedEmail: string;
  phoneCountryCode: string;
  phoneNumber: string;
  maskedPhone: string;
  city: string;
  preferredAirlines?: string;
  preferredCabinClass?: string;
  preferredSeat?: string;
  windowOrAisle?: string;
  mealPreference?: string;
  specialAssistance?: string;
  wheelchairRequired?: boolean;
  frequentFlyerAirline?: string;
  frequentFlyerNumber?: string;
}

interface CustomerQuickSearchProps {
  selectedCustomer: QuickSearchCustomer | null;
  onSelect: (customer: QuickSearchCustomer | null) => void;
  placeholder?: string;
  label?: string;
}

export default function CustomerQuickSearch({
  selectedCustomer,
  onSelect,
  placeholder = 'Search existing customer by name, mobile, or email...',
  label = 'Quick Search Existing Customer',
}: CustomerQuickSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QuickSearchCustomer[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/crm/customers/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.customers || []);
          setOpen(true);
          setActiveIndex(-1);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      onSelect(results[activeIndex]);
      setQuery('');
      setOpen(false);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#153650]">
          {label}
        </label>
      )}

      {selectedCustomer ? (
        <div className="flex items-center justify-between gap-2 p-2.5 bg-[#EBF3F9] border border-[#24689B] text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <UserCheck size={15} className="text-[#168653] shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-[#002037] truncate">{selectedCustomer.fullName}</div>
              <div className="text-[11px] font-mono text-[#153650]/80 truncate">
                {selectedCustomer.maskedPhone}
                {selectedCustomer.maskedEmail !== '—' ? ` · ${selectedCustomer.maskedEmail}` : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="px-2 py-1 text-[11px] font-semibold bg-white border border-[#CBD5E1] text-[#153650] hover:bg-slate-50 inline-flex items-center gap-1 shrink-0"
          >
            <X size={12} /> Change
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            placeholder={placeholder}
            aria-label={label}
            aria-expanded={open}
            role="combobox"
            aria-autocomplete="list"
            className="w-full h-9 pl-9 pr-8 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] focus:border-[#24689B]"
          />
          {loading && (
            <Loader2 size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-[#24689B]" />
          )}

          {open && (
            <ul
              role="listbox"
              className="absolute z-50 left-0 right-0 mt-1 bg-white border border-[#CBD5E1] shadow-xl max-h-64 overflow-y-auto divide-y divide-[#E5E8ED]"
            >
              {results.length === 0 ? (
                <li className="px-3 py-2.5 text-xs text-[#718096]">
                  No matching customers found. Fill the fields below to create a new customer.
                </li>
              ) : (
                results.map((c, idx) => (
                  <li
                    key={c.id}
                    role="option"
                    aria-selected={idx === activeIndex}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(c);
                      setQuery('');
                      setOpen(false);
                    }}
                    className={`px-3 py-2 cursor-pointer text-xs transition-colors ${
                      idx === activeIndex ? 'bg-[#EBF3F9]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#002037]">{c.fullName}</span>
                      {c.city && (
                        <span className="text-[10px] text-[#718096] inline-flex items-center gap-0.5">
                          <MapPin size={10} /> {c.city}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#4A5568] font-mono mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Phone size={10} className="text-[#24689B]" /> {c.maskedPhone}
                      </span>
                      {c.maskedEmail !== '—' && (
                        <span className="inline-flex items-center gap-1 font-sans">
                          <Mail size={10} className="text-[#24689B]" /> {c.maskedEmail}
                        </span>
                      )}
                    </div>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
