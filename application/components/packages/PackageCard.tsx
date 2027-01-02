'use client';

import React from 'react';
import Link from 'next/link';
import {
  MapPin,
  Clock,
  Calendar,
  PlaneTakeoff,
  Utensils,
  Car,
  BedDouble,
  Download,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';

interface PackageCardProps {
  pkg: PackageCardItem;
  mode?: 'GROUP' | 'PERSONAL';
  onQuickEnquire?: (pkg: PackageCardItem) => void;
}

export function formatInrPrice(amount: number | null, currency = 'INR'): string {
  if (amount === null || amount <= 0) return 'Price on Request';
  if (currency === 'USD') {
    return `$${Math.round(amount).toLocaleString('en-US')} USD`;
  }
  const symbol = currency === 'INR' || !currency ? '₹' : `${currency} `;
  return `${symbol}${Math.round(amount).toLocaleString('en-IN')}`;
}

export default function PackageCard({
  pkg,
  mode,
  onQuickEnquire,
}: PackageCardProps) {
  const effectiveMode =
    mode || (pkg.tourType === 'GROUP' ? 'GROUP' : 'PERSONAL');
  const detailHref =
    pkg.slug === 'bali-air-inclusive-group-tour'
      ? '/packages/bali-air-inclusive-group-tour'
      : pkg.slug === 'kailash-mansarovar-yatra-2027' || pkg.slug.startsWith('kailash-')
      ? '/packages/kailash'
      : pkg.slug === 'ayodhya-varanasi-3n4d'
      ? '/packages/ayodhya-varanasi-3n4d'
      : pkg.slug === 'andaman-winter-island-escape'
      ? '/packages/andaman-winter-island-escape'
      : effectiveMode === 'GROUP'
      ? `/packages/group/${pkg.slug}`
      : `/packages/personal/${pkg.slug}`;

  const hasValidDiscount =
    typeof pkg.originalPrice === 'number' &&
    typeof pkg.startingPrice === 'number' &&
    pkg.originalPrice > pkg.startingPrice;

  return (
    <article className="group min-w-0 w-full bg-white rounded-2xl border border-[#E5E8ED] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col">
      {/* Image Header */}
      <Link href={detailHref} className="relative block aspect-[16/10] overflow-hidden bg-[#F1F5F9]">
        <img
          src={pkg.heroImageUrl}
          alt={`${pkg.title} — ${pkg.destination}`}
          loading="lazy"
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F2438]/80 via-[#0F2438]/15 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#153650]/90 text-white backdrop-blur-sm shrink-0">
            {effectiveMode === 'GROUP' ? 'Group Tour' : 'Personal Holiday'}
          </span>
          {pkg.offerLabel ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#E9B95E] text-[#153650] truncate max-w-[140px]">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="truncate">{pkg.offerLabel}</span>
            </span>
          ) : null}
        </div>

        {/* Bottom Duration & Destination */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white text-xs font-semibold min-w-0">
          <span className="inline-flex items-center gap-1.5 bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-full min-w-0 flex-1 max-w-[70%]">
            <MapPin className="w-3.5 h-3.5 text-[#E9B95E] shrink-0" />
            <span className="truncate">{pkg.destination}</span>
          </span>
          <span className="inline-flex items-center gap-1 bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-full shrink-0">
            <Clock className="w-3.5 h-3.5 text-[#E9B95E] shrink-0" />
            {pkg.durationNights}N / {pkg.durationDays}D
          </span>
        </div>
      </Link>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col min-w-0">
        <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#24689B] truncate">
            {pkg.category}
          </span>
          {effectiveMode === 'GROUP' && pkg.nextDepartureDate && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#168653] bg-[#ECFDF5] px-2 py-0.5 rounded-full shrink-0">
              <Calendar className="w-3 h-3" />
              Next: {pkg.nextDepartureDate}
            </span>
          )}
        </div>

        <Link href={detailHref} className="block group-hover:text-[#24689B] transition-colors">
          <h3 className="text-base sm:text-[17px] font-extrabold text-[#153650] line-clamp-2 leading-snug min-h-[2.75rem]">
            {pkg.title}
          </h3>
        </Link>

        {pkg.shortDescription && (
          <p className="mt-1.5 text-xs text-[#4A5568] line-clamp-2 leading-relaxed min-h-[2.25rem]">
            {pkg.shortDescription}
          </p>
        )}

        {/* Departure Cities */}
        {pkg.departureCities.length > 0 && (
          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#4A5568]">
            <PlaneTakeoff className="w-3.5 h-3.5 text-[#24689B] shrink-0" />
            <span className="truncate">
              From: {pkg.departureCities.slice(0, 3).join(', ')}
              {pkg.departureCities.length > 3 ? ` +${pkg.departureCities.length - 3}` : ''}
            </span>
          </div>
        )}

        {/* Included Facilities Row */}
        <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex flex-wrap items-center gap-3 text-[11px] text-[#4A5568] font-medium">
          <span className="inline-flex items-center gap-1">
            <BedDouble className="w-3.5 h-3.5 text-[#24689B]" />
            {pkg.hotelCategory || 'Curated Stay'}
          </span>
          {pkg.hasMeals && (
            <span className="inline-flex items-center gap-1">
              <Utensils className="w-3.5 h-3.5 text-[#24689B]" />
              Meals
            </span>
          )}
          {pkg.hasTransfers && (
            <span className="inline-flex items-center gap-1">
              <Car className="w-3.5 h-3.5 text-[#24689B]" />
              Transfers
            </span>
          )}
        </div>

        {/* Pricing + CTAs */}
        <div className="mt-auto pt-4 flex flex-wrap items-end justify-between gap-2.5 min-w-0">
          <div className="min-w-0">
            {hasValidDiscount && (
              <div className="text-[11px] text-[#94A3B8] line-through">
                {formatInrPrice(pkg.originalPrice, pkg.currency)}
              </div>
            )}
            <div className="text-lg font-extrabold text-[#153650] leading-tight whitespace-nowrap">
              {pkg.isEnquiryOnly || !pkg.startingPrice
                ? 'Price on Request'
                : formatInrPrice(pkg.startingPrice, pkg.currency)}
            </div>
            {!pkg.isEnquiryOnly && pkg.startingPrice && (
              <div className="text-[11px] text-[#64748B]">per person</div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pkg.brochureUrl && (
              <a
                href={pkg.brochureUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={pkg.brochureName || 'Download Brochure'}
                className="p-2 rounded-xl border border-[#E5E8ED] text-[#153650] hover:bg-[#F8FAFC] transition-colors"
              >
                <Download className="w-4 h-4" />
              </a>
            )}
            {onQuickEnquire && (
              <button
                type="button"
                onClick={() => onQuickEnquire(pkg)}
                className="px-3 py-2 rounded-xl border border-[#153650]/20 text-xs font-semibold text-[#153650] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                Quick Quote
              </button>
            )}
            <Link
              href={detailHref}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#153650] text-white text-xs font-semibold hover:bg-[#24689B] transition-colors whitespace-nowrap"
            >
              <span>View</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
