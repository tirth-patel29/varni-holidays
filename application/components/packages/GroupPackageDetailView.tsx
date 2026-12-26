'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Clock,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Download,
  Phone,
  MessageSquare,
  Images,
  X,
  PlaneTakeoff,
  Users,
  Sparkles,
  Utensils,
  BedDouble,
} from 'lucide-react';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import { submitPackageEnquiry } from '@/app/actions/enquiries';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';
import { calculatePublicPackagePriceEstimate } from '@/lib/packages/public-pricing';
import PackageCard, { formatInrPrice } from './PackageCard';

interface GroupPackageDetailViewProps {
  pkg: any;
  similarTours: PackageCardItem[];
}

type OccupancyKey =
  | 'FOUR_SHARING'
  | 'TRIPLE_SHARING'
  | 'DOUBLE_SHARING'
  | 'SINGLE_OCCUPANCY';

const OCCUPANCY_LABELS: Record<OccupancyKey, string> = {
  FOUR_SHARING: 'Four Sharing',
  TRIPLE_SHARING: 'Triple Sharing',
  DOUBLE_SHARING: 'Double Sharing',
  SINGLE_OCCUPANCY: 'Single Occupancy',
};

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'dates-pricing', label: 'Dates & Pricing' },
  { id: 'inclusions', label: 'Inclusions' },
  { id: 'exclusions', label: 'Exclusions' },
  { id: 'faqs', label: 'FAQs' },
  { id: 'similar', label: 'Similar Tours' },
];

export default function GroupPackageDetailView({
  pkg,
  similarTours,
}: GroupPackageDetailViewProps) {
  const allPhotos = useMemo(() => {
    const urls = new Set<string>();
    if (pkg.heroImageUrl) urls.add(pkg.heroImageUrl);
    if (Array.isArray(pkg.galleryImages)) {
      pkg.galleryImages.forEach((u: string) => u && urls.add(u));
    }
    if (Array.isArray(pkg.mediaGallery)) {
      pkg.mediaGallery.forEach((m: any) => m?.url && urls.add(m.url));
    }
    return Array.from(urls);
  }, [pkg]);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const [activeSection, setActiveSection] = useState('overview');
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({ 1: true });
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Departure cities
  const departureCities = useMemo(() => {
    const set = new Set<string>(
      Array.isArray(pkg.departureCities) ? pkg.departureCities.filter(Boolean) : []
    );
    if (Array.isArray(pkg.departures)) {
      pkg.departures.forEach((d: any) => d.departureCity && set.add(d.departureCity));
    }
    if (set.size === 0 && pkg.pickupLocation && pkg.pickupLocation !== 'As per itinerary') {
      set.add(pkg.pickupLocation);
    }
    return Array.from(set);
  }, [pkg]);

  const [selectedCity, setSelectedCity] = useState<string>(departureCities[0] || '');

  const availableDepartures = useMemo(() => {
    const deps = Array.isArray(pkg.departures) ? pkg.departures : [];
    if (!selectedCity) return deps;
    const cityMatched = deps.filter(
      (d: any) => !d.departureCity || d.departureCity === selectedCity
    );
    return cityMatched.length > 0 ? cityMatched : deps;
  }, [pkg.departures, selectedCity]);

  const [selectedDepartureId, setSelectedDepartureId] = useState<string>(
    availableDepartures[0]?.id || ''
  );

  // Reset incompatible departure when city changes
  useEffect(() => {
    if (
      selectedDepartureId &&
      !availableDepartures.some((d: any) => d.id === selectedDepartureId)
    ) {
      setSelectedDepartureId(availableDepartures[0]?.id || '');
    } else if (!selectedDepartureId && availableDepartures.length > 0) {
      setSelectedDepartureId(availableDepartures[0].id);
    }
  }, [availableDepartures, selectedDepartureId]);

  const selectedDeparture = useMemo(
    () =>
      availableDepartures.find((d: any) => d.id === selectedDepartureId) ||
      availableDepartures[0] ||
      null,
    [availableDepartures, selectedDepartureId]
  );

  // Calendar month state
  const initialMonthDate = useMemo(() => {
    const firstDated = availableDepartures.find((d: any) => d.departureDate);
    if (firstDated?.departureDate) {
      const dt = new Date(firstDated.departureDate + 'T00:00:00');
      if (!isNaN(dt.getTime())) return new Date(dt.getFullYear(), dt.getMonth(), 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, [availableDepartures]);

  const [calendarMonth, setCalendarMonth] = useState<Date>(initialMonthDate);

  // Occupancy pricing options (only show configured ones!)
  const defaultVariant = useMemo(
    () => (pkg.variants || []).find((v: any) => v.isDefault) || pkg.variants?.[0] || null,
    [pkg.variants]
  );

  const occupancyOptions = useMemo(() => {
    const opts: Array<{ key: OccupancyKey; label: string; price: number }> = [];
    if (selectedDeparture?.fourSharingPrice) {
      opts.push({
        key: 'FOUR_SHARING',
        label: OCCUPANCY_LABELS.FOUR_SHARING,
        price: Number(selectedDeparture.fourSharingPrice),
      });
    }
    if (selectedDeparture?.tripleSharingPrice) {
      opts.push({
        key: 'TRIPLE_SHARING',
        label: OCCUPANCY_LABELS.TRIPLE_SHARING,
        price: Number(selectedDeparture.tripleSharingPrice),
      });
    }
    const doublePrice =
      selectedDeparture?.doubleSharingPrice ??
      selectedDeparture?.priceOverride ??
      defaultVariant?.twinSharingPrice ??
      defaultVariant?.adultPrice ??
      pkg.startingPrice;
    if (typeof doublePrice === 'number' && doublePrice > 0) {
      opts.push({
        key: 'DOUBLE_SHARING',
        label: OCCUPANCY_LABELS.DOUBLE_SHARING,
        price: Number(doublePrice),
      });
    }
    const singlePrice =
      selectedDeparture?.singleOccupancyPrice ??
      (defaultVariant?.singleSupplement && doublePrice
        ? Number(doublePrice) + Number(defaultVariant.singleSupplement)
        : null);
    if (typeof singlePrice === 'number' && singlePrice > 0) {
      opts.push({
        key: 'SINGLE_OCCUPANCY',
        label: OCCUPANCY_LABELS.SINGLE_OCCUPANCY,
        price: Number(singlePrice),
      });
    }
    return opts;
  }, [selectedDeparture, defaultVariant, pkg.startingPrice]);

  const [selectedOccupancy, setSelectedOccupancy] = useState<OccupancyKey>('DOUBLE_SHARING');

  useEffect(() => {
    if (
      occupancyOptions.length > 0 &&
      !occupancyOptions.some((o) => o.key === selectedOccupancy)
    ) {
      setSelectedOccupancy(occupancyOptions[0].key);
    }
  }, [occupancyOptions, selectedOccupancy]);

  const activeUnitPrice = useMemo(() => {
    const match = occupancyOptions.find((o) => o.key === selectedOccupancy);
    return match?.price ?? pkg.startingPrice ?? null;
  }, [occupancyOptions, selectedOccupancy, pkg.startingPrice]);

  const hasValidDiscount =
    typeof pkg.originalPrice === 'number' &&
    typeof activeUnitPrice === 'number' &&
    pkg.originalPrice > activeUnitPrice;

  // Scroll spy for sticky section nav
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-120px 0px -60% 0px', threshold: 0.1 }
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  // Enquiry Form State
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [infantsCount, setInfantsCount] = useState(0);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successReference, setSuccessReference] = useState('');

  const effectiveDuration = useMemo(() => {
    if (selectedDeparture?.departureDate && selectedDeparture?.returnDate) {
      const s = new Date(selectedDeparture.departureDate + 'T00:00:00');
      const e = new Date(selectedDeparture.returnDate + 'T00:00:00');
      const diffNights = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
      if (diffNights >= 1 && diffNights <= 60) {
        return { nights: diffNights, days: diffNights + 1 };
      }
    }
    return { nights: Number(pkg.durationNights) || 6, days: Number(pkg.durationDays) || 7 };
  }, [selectedDeparture, pkg.durationNights, pkg.durationDays]);

  const singleOccOptionPrice = useMemo(() => {
    const match = occupancyOptions.find((o) => o.key === 'SINGLE_OCCUPANCY');
    return match?.price ?? null;
  }, [occupancyOptions]);

  const priceEstimate = useMemo(
    () =>
      calculatePublicPackagePriceEstimate({
        adultsCount,
        childrenCount,
        infantsCount,
        occupancyType: occupancyOptions.length > 0 ? selectedOccupancy : null,
        unitAdultPrice: activeUnitPrice,
        singleOccupancyPrice: singleOccOptionPrice,
        childPrice:
          defaultVariant?.childPrice !== null && defaultVariant?.childPrice !== undefined
            ? Number(defaultVariant.childPrice)
            : null,
        infantPrice:
          defaultVariant?.infantPrice !== null && defaultVariant?.infantPrice !== undefined
            ? Number(defaultVariant.infantPrice)
            : null,
        pricingMode: defaultVariant?.pricingMode || null,
      }),
    [
      adultsCount,
      childrenCount,
      infantsCount,
      occupancyOptions.length,
      selectedOccupancy,
      activeUnitPrice,
      singleOccOptionPrice,
      defaultVariant,
    ]
  );

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await submitPackageEnquiry({
        fullName,
        email,
        phoneCountryCode,
        phoneNumber,
        packageSlug: pkg.slug,
        packageTitle: pkg.title,
        packageNameSnapshot: pkg.title,
        destination: pkg.destination,
        variantId: defaultVariant?.id || undefined,
        variantName: defaultVariant?.name || undefined,
        departureId: selectedDeparture?.id || undefined,
        departureLabel:
          selectedDeparture?.label || selectedDeparture?.departureDate || undefined,
        departureCity: selectedCity || undefined,
        occupancyType: occupancyOptions.length > 0 ? selectedOccupancy : undefined,
        selectedUnitPrice: priceEstimate.effectiveAdultUnitPrice ?? activeUnitPrice ?? undefined,
        enquirySource: 'GROUP_TOUR',
        duration: `${effectiveDuration.nights}N/${effectiveDuration.days}D`,
        preferredTravelDate: selectedDeparture?.departureDate || undefined,
        preferredEndDate: selectedDeparture?.returnDate || undefined,
        adultsCount,
        childrenWithBedCount: childrenCount,
        childrenNoBedCount: 0,
        infantsCount,
        roomsCount: priceEstimate.roomsNeeded,
        specialRequests: specialRequests || undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Could not submit enquiry. Please check your details.');
        return;
      }
      setSuccessReference(res.referenceId || 'Submitted');
      setMobileSheetOpen(false);
    } catch {
      setErrorMessage('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Calendar grid helper
  const year = calendarMonth.getFullYear();
  const monthIdx = calendarMonth.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIdx, 1).getDay();

  const departuresByDate = useMemo(() => {
    const map = new Map<string, any>();
    availableDepartures.forEach((d: any) => {
      if (d.departureDate) map.set(d.departureDate, d);
    });
    return map;
  }, [availableDepartures]);

  const faqs: Array<{ question: string; answer: string }> = Array.isArray(pkg.faqs)
    ? pkg.faqs
    : [];

  const bookingPanelBody = (
    <div className="space-y-4">
      {/* Price Header */}
      <div className="pb-4 border-b border-[#E5E8ED]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
            Group Tour Price
          </span>
          {pkg.offerLabel && (
            <span className="px-2 py-0.5 rounded-full bg-[#E9B95E] text-[#153650] text-[10px] font-bold">
              {pkg.offerLabel}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-[#153650]">
            {activeUnitPrice ? formatInrPrice(activeUnitPrice, pkg.currency) : 'Price on Request'}
          </span>
          {activeUnitPrice && <span className="text-xs text-[#64748B]">per person</span>}
        </div>
        {hasValidDiscount && (
          <div className="text-xs text-[#94A3B8] line-through">
            {formatInrPrice(pkg.originalPrice, pkg.currency)}
          </div>
        )}
        {priceEstimate.hasPrice && priceEstimate.estimatedTotal !== null && (
          <div className="mt-3 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E5E8ED] space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between text-[#475569]">
              <span>
                Adults ({priceEstimate.adultsCount} ×{' '}
                {formatInrPrice(priceEstimate.effectiveAdultUnitPrice, pkg.currency)})
              </span>
              <span className="font-bold text-[#153650]">
                {formatInrPrice(priceEstimate.adultsSubtotal, pkg.currency)}
              </span>
            </div>
            {priceEstimate.childrenCount > 0 && (
              <div className="flex items-center justify-between text-[#475569]">
                <span>Children ({priceEstimate.childrenCount})</span>
                <span className="font-semibold text-[#153650]">
                  {priceEstimate.childRateDefined
                    ? formatInrPrice(priceEstimate.childrenSubtotal, pkg.currency)
                    : 'Rate on confirmation'}
                </span>
              </div>
            )}
            {priceEstimate.infantsCount > 0 && (
              <div className="flex items-center justify-between text-[#475569]">
                <span>Infants ({priceEstimate.infantsCount})</span>
                <span className="font-semibold text-[#153650]">
                  {priceEstimate.infantRateDefined
                    ? formatInrPrice(priceEstimate.infantsSubtotal, pkg.currency)
                    : 'Rate on confirmation'}
                </span>
              </div>
            )}
            {priceEstimate.roomingNote && (
              <div className="text-[10px] text-[#64748B]">
                Rooming: {priceEstimate.roomingNote}
              </div>
            )}
            <div className="pt-1.5 border-t border-[#E5E8ED] flex items-baseline justify-between">
              <span className="font-bold text-[#153650]">
                {priceEstimate.requiresConfirmation ? 'Estimated Total' : 'Total Package Estimate'}
              </span>
              <span className="text-base font-extrabold text-[#168653]">
                {formatInrPrice(priceEstimate.estimatedTotal, pkg.currency)}
              </span>
            </div>
            <div className="text-[10px] text-[#64748B]">
              {priceEstimate.requiresConfirmation
                ? 'Estimate only — final total subject to rooming, child/infant & availability confirmation.'
                : `Estimated for ${priceEstimate.totalTravellers} ${priceEstimate.totalTravellers === 1 ? 'traveller' : 'travellers'} (${priceEstimate.roomsNeeded} ${priceEstimate.roomsNeeded === 1 ? 'room' : 'rooms'}).`}
            </div>
          </div>
        )}
      </div>

      {/* Departure City */}
      {departureCities.length > 0 && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
            Departure City
          </label>
          <select
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white text-[#153650]"
          >
            {departureCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Selected Departure Summary */}
      {availableDepartures.length > 0 && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
            Departure Date
          </label>
          <select
            value={selectedDeparture?.id || ''}
            onChange={(e) => setSelectedDepartureId(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white text-[#153650]"
          >
            {availableDepartures.map((d: any) => (
              <option
                key={d.id}
                value={d.id}
                disabled={d.status === 'SOLD_OUT'}
              >
                {d.departureDate || d.label || 'Flexible Date'}
                {d.status === 'LIMITED' ? ' (Filling Fast)' : ''}
                {d.status === 'SOLD_OUT' ? ' (Sold Out)' : ''}
                {d.status === 'ON_REQUEST' ? ' (On Request)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Occupancy Options */}
      {occupancyOptions.length > 0 && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
            Occupancy Type
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {occupancyOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelectedOccupancy(opt.key)}
                className={`p-2 rounded-xl border text-left transition-colors ${
                  selectedOccupancy === opt.key
                    ? 'border-[#153650] bg-[#153650] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#153650] hover:border-[#24689B]'
                }`}
              >
                <div className="text-[11px] font-bold">{opt.label}</div>
                <div
                  className={`text-[11px] ${
                    selectedOccupancy === opt.key ? 'text-[#E9B95E]' : 'text-[#64748B]'
                  }`}
                >
                  {formatInrPrice(opt.price, pkg.currency)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Enquiry Form */}
      <form onSubmit={handleEnquirySubmit} className="space-y-3 pt-2 border-t border-[#E5E8ED]">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[10px] font-bold text-[#64748B] mb-1">Adults</label>
            <input
              type="number"
              min={1}
              max={20}
              value={adultsCount}
              onChange={(e) => setAdultsCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-[#64748B] mb-1">Children</label>
            <input
              type="number"
              min={0}
              max={10}
              value={childrenCount}
              onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-[#64748B] mb-1">Infants</label>
            <input
              type="number"
              min={0}
              max={5}
              value={infantsCount}
              onChange={(e) => setInfantsCount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>

        <input
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your Full Name *"
          className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email Address *"
          className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
        />
        <CountryPhoneInput
          countryCode={phoneCountryCode}
          phoneNumber={phoneNumber}
          onCountryCodeChange={setPhoneCountryCode}
          onPhoneNumberChange={setPhoneNumber}
        />
        <textarea
          rows={2}
          value={specialRequests}
          onChange={(e) => setSpecialRequests(e.target.value)}
          placeholder="Special requests or rooming notes (optional)"
          className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
        />

        {errorMessage && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-[#153650] text-white text-xs font-extrabold hover:bg-[#24689B] transition-colors disabled:opacity-60"
        >
          {submitting ? 'Submitting Request...' : 'Request Quotation'}
        </button>
      </form>

      {/* Secondary Actions */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <a
          href={COMPANY_CONTACT.whatsapp.buildUrl(
            `Hello Varni Holidays, I am interested in the ${pkg.title} Group Tour.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="py-2 px-3 rounded-xl border border-[#CBD5E1] text-[11px] font-bold text-[#153650] hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#168653]" />
          WhatsApp
        </a>
        <a
          href={COMPANY_CONTACT.phone.tel}
          className="py-2 px-3 rounded-xl border border-[#CBD5E1] text-[11px] font-bold text-[#153650] hover:bg-[#F8FAFC] flex items-center justify-center gap-1.5"
        >
          <Phone className="w-3.5 h-3.5 text-[#24689B]" />
          Call Desk
        </a>
      </div>

      {pkg.brochureUrl && (
        <a
          href={pkg.brochureUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2 px-3 rounded-xl bg-[#F8FAFC] border border-[#E5E8ED] text-xs font-bold text-[#153650] hover:bg-[#EEF2F6] flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4 text-[#24689B]" />
          {pkg.brochureName || 'Download Tour Brochure'}
        </a>
      )}
    </div>
  );

  const isBali =
    (pkg.slug || '').toLowerCase().includes('bali') ||
    (pkg.destination || '').toLowerCase().includes('bali');

  return (
    <div
      className={`min-h-screen pt-24 sm:pt-28 pb-28 lg:pb-16 ${
        isBali ? 'bg-gradient-to-b from-[#F0FDFA] via-[#FAFBFD] to-[#FFFBEB]/40' : 'bg-[#FAFBFD]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="text-xs text-[#64748B] flex items-center gap-2 mb-4 flex-wrap">
          <Link href="/" className="hover:text-[#153650]">Home</Link>
          <span>/</span>
          <Link href="/packages" className="hover:text-[#153650]">Packages</Link>
          <span>/</span>
          <Link href="/packages/group" className="hover:text-[#153650]">Group Tours</Link>
          <span>/</span>
          <span className="font-semibold text-[#153650] truncate">{pkg.title}</span>
        </nav>

        {/* 6.1 Hero Section */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span
              className={`px-3 py-1 rounded-full text-white text-[11px] font-bold ${
                isBali ? 'bg-[#0F766E]' : 'bg-[#153650]'
              }`}
            >
              {isBali ? 'Bali Tropical Group Series' : 'Group Tour'}
            </span>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                isBali ? 'bg-[#0EA5E9]/10 text-[#0369A1]' : 'bg-[#24689B]/10 text-[#24689B]'
              }`}
            >
              {pkg.category}
            </span>
            {pkg.offerLabel && (
              <span className="px-3 py-1 rounded-full bg-[#E9B95E] text-[#153650] text-[11px] font-bold inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {pkg.offerLabel}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#153650]">
            {pkg.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[#4A5568] font-medium">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#24689B]" />
              {pkg.destination}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#24689B]" />
              {effectiveDuration.nights} Nights / {effectiveDuration.days} Days
            </span>
            {departureCities.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <PlaneTakeoff className="w-4 h-4 text-[#24689B]" />
                Ex: {departureCities.join(', ')}
              </span>
            )}
          </div>

          {/* Photo Grid */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-3 relative aspect-[16/9] md:aspect-[16/8] rounded-2xl overflow-hidden bg-[#E2E8F0]">
              <img
                src={allPhotos[0]}
                alt={pkg.title}
                className="w-full h-full object-cover"
              />
              {allPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxIdx(0);
                    setLightboxOpen(true);
                  }}
                  className="absolute bottom-4 right-4 px-4 py-2 rounded-xl bg-white/95 text-[#153650] text-xs font-bold shadow-lg inline-flex items-center gap-2 hover:bg-white"
                >
                  <Images className="w-4 h-4" />
                  View All Photos ({allPhotos.length})
                </button>
              )}
            </div>
            <div className="hidden md:grid grid-rows-2 gap-3">
              {[1, 2].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setLightboxIdx(allPhotos[idx] ? idx : 0);
                    setLightboxOpen(true);
                  }}
                  className="relative rounded-2xl overflow-hidden bg-[#E2E8F0] h-full"
                >
                  <img
                    src={allPhotos[idx] || allPhotos[0]}
                    alt={`${pkg.title} photo ${idx + 1}`}
                    className="w-full h-full object-cover hover:scale-105 transition-transform"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 6.2 Sticky Section Navigation */}
        <div className="sticky top-20 z-20 bg-[#FAFBFD]/95 backdrop-blur-md border-y border-[#E5E8ED] mb-8 -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex items-center gap-1 overflow-x-auto py-2.5 no-scrollbar">
            {SECTIONS.map((sec) => {
              if (sec.id === 'faqs' && faqs.length === 0) return null;
              if (sec.id === 'similar' && similarTours.length === 0) return null;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    activeSection === sec.id
                      ? 'bg-[#153650] text-white'
                      : 'text-[#4A5568] hover:bg-[#EEF2F6]'
                  }`}
                >
                  {sec.label}
                </a>
              );
            })}
          </div>
        </div>

        {/* Main Content + Right Sticky Booking Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-10">
            {/* 6.3 Overview */}
            <section id="overview" className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
              <h2 className="text-xl font-extrabold text-[#153650] mb-3">
                Tour Overview
              </h2>
              <p
                className={`text-sm text-[#4A5568] leading-relaxed whitespace-pre-line ${
                  !overviewExpanded ? 'line-clamp-4' : ''
                }`}
              >
                {pkg.overview || pkg.shortDescription}
              </p>
              {(pkg.overview || '').length > 260 && (
                <button
                  type="button"
                  onClick={() => setOverviewExpanded(!overviewExpanded)}
                  className="mt-2 text-xs font-bold text-[#24689B] hover:text-[#153650]"
                >
                  {overviewExpanded ? 'Read Less' : 'Read More'}
                </button>
              )}

              {Array.isArray(pkg.highlights) && pkg.highlights.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[#F1F5F9]">
                  <h3 className="text-sm font-bold text-[#153650] mb-3">
                    Tour Highlights
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {pkg.highlights.map((h: string, i: number) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-xs text-[#4A5568]"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#168653] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* 6.5 Day-by-Day Itinerary */}
            <section id="itinerary" className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
              <h2 className="text-xl font-extrabold text-[#153650] mb-4">
                Day-by-Day Itinerary
              </h2>
              {Array.isArray(pkg.itineraries) && pkg.itineraries.length > 0 ? (
                <div className="space-y-3">
                  {pkg.itineraries.map((day: any) => {
                    const isOpen = !!openDays[day.dayNumber];
                    return (
                      <div
                        key={day.dayNumber}
                        className="rounded-xl border border-[#E5E8ED] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenDays((prev) => ({
                              ...prev,
                              [day.dayNumber]: !prev[day.dayNumber],
                            }))
                          }
                          className="w-full px-4 py-3.5 bg-[#FAFBFD] flex items-center justify-between gap-3 text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="px-2.5 py-1 rounded-lg bg-[#153650] text-white text-[11px] font-bold shrink-0">
                              Day {day.dayNumber}
                            </span>
                            <span className="text-sm font-bold text-[#153650] truncate">
                              {day.title}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="p-4 text-xs sm:text-sm text-[#4A5568] space-y-3 bg-white">
                            <p className="leading-relaxed whitespace-pre-line">
                              {day.description}
                            </p>
                            <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-[#153650]">
                              {day.mealsIncluded && (
                                <span className="inline-flex items-center gap-1 bg-[#F1F5F9] px-2.5 py-1 rounded-full">
                                  <Utensils className="w-3.5 h-3.5 text-[#24689B]" />
                                  Meals: {day.mealsIncluded}
                                </span>
                              )}
                              {day.stayDestination && (
                                <span className="inline-flex items-center gap-1 bg-[#F1F5F9] px-2.5 py-1 rounded-full">
                                  <BedDouble className="w-3.5 h-3.5 text-[#24689B]" />
                                  Stay: {day.stayDestination}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[#64748B]">
                  Detailed day-wise itinerary is shared upon enquiry for your selected departure.
                </p>
              )}
            </section>

            {/* 6.7 & 7.2 Interactive Departure Calendar */}
            <section id="dates-pricing" className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-[#153650]">
                    Departure Dates & Pricing
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Select an available departure date to update pricing in the booking panel.
                  </p>
                </div>
                {departureCities.length > 1 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#64748B]">City:</span>
                    <select
                      value={selectedCity}
                      onChange={(e) => setSelectedCity(e.target.value)}
                      className="px-3 py-1.5 text-xs font-bold rounded-lg border border-[#CBD5E1]"
                    >
                      {departureCities.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Calendar Widget */}
              <div className="border border-[#E5E8ED] rounded-2xl p-4 bg-[#FAFBFD]">
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date(year, monthIdx - 1, 1))}
                    className="p-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9]"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-extrabold text-[#153650]">
                    {calendarMonth.toLocaleString('en-IN', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date(year, monthIdx + 1, 1))}
                    className="p-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9]"
                    aria-label="Next month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#64748B] mb-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: firstWeekday }).map((_, i) => (
                    <div key={`empty-${i}`} className="h-11" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const iso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(
                      dayNum
                    ).padStart(2, '0')}`;
                    const dep = departuresByDate.get(iso);
                    const isSelected = dep && selectedDeparture?.id === dep.id;
                    const isSoldOut = dep?.status === 'SOLD_OUT';

                    let cellClasses = 'bg-white text-[#94A3B8] border-transparent';
                    if (dep) {
                      if (isSelected) {
                        cellClasses = 'bg-[#153650] text-white border-[#153650] font-bold';
                      } else if (isSoldOut) {
                        cellClasses = 'bg-red-50 text-red-400 border-red-200 line-through cursor-not-allowed';
                      } else if (dep.status === 'LIMITED') {
                        cellClasses = 'bg-amber-50 text-amber-800 border-amber-300 font-bold hover:bg-amber-100';
                      } else {
                        cellClasses = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold hover:bg-emerald-100';
                      }
                    }

                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={!dep || isSoldOut}
                        onClick={() => dep && setSelectedDepartureId(dep.id)}
                        className={`h-11 rounded-xl border text-xs flex flex-col items-center justify-center transition-colors ${cellClasses}`}
                      >
                        <span>{dayNum}</span>
                        {dep && dep.availableSeats !== null && dep.availableSeats > 0 && (
                          <span className="text-[9px] leading-none">
                            {dep.availableSeats} left
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Legend */}
                <div className="mt-4 pt-3 border-t border-[#E5E8ED] flex flex-wrap gap-4 text-[11px] text-[#4A5568]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400" />
                    Filling Fast
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-red-100 border border-red-300" />
                    Full / Sold Out
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#153650]" />
                    Selected
                  </span>
                </div>
              </div>
            </section>

            {/* 6.6 Inclusions & Exclusions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section id="inclusions" className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
                <h2 className="text-lg font-extrabold text-[#153650] mb-3">
                  Inclusions
                </h2>
                <ul className="space-y-2">
                  {(pkg.inclusions || []).map((inc: string, i: number) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#4A5568]">
                      <CheckCircle2 className="w-4 h-4 text-[#168653] shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section id="exclusions" className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
                <h2 className="text-lg font-extrabold text-[#153650] mb-3">
                  Exclusions
                </h2>
                <ul className="space-y-2">
                  {(pkg.exclusions || []).map((exc: string, i: number) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#4A5568]">
                      <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                      <span>{exc}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* 6.8 FAQs */}
            {faqs.length > 0 && (
              <section id="faqs" className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
                <h2 className="text-xl font-extrabold text-[#153650] mb-4">
                  Frequently Asked Questions
                </h2>
                <div className="space-y-2.5">
                  {faqs.map((f, idx) => (
                    <div key={idx} className="border border-[#E5E8ED] rounded-xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                        className="w-full px-4 py-3 text-left flex items-center justify-between text-xs sm:text-sm font-bold text-[#153650]"
                      >
                        <span>{f.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            openFaq === idx ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {openFaq === idx && (
                        <div className="px-4 pb-3 text-xs text-[#4A5568] leading-relaxed border-t border-[#F1F5F9] pt-2.5">
                          {f.answer}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 6.9 Similar Tours */}
            {similarTours.length > 0 && (
              <section id="similar">
                <h2 className="text-xl font-extrabold text-[#153650] mb-4">
                  Similar Tours
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {similarTours.map((sim) => (
                    <PackageCard key={sim.id} pkg={sim} mode="GROUP" />
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* 7.1 Desktop Sticky Booking & Pricing Panel */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24 bg-white rounded-2xl border border-[#E5E8ED] p-5 shadow-lg">
            {bookingPanelBody}
          </aside>
        </div>
      </div>

      {/* 7.4 Mobile Sticky Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E5E8ED] px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase text-[#64748B]">
            {selectedDeparture?.departureDate || 'Group Tour'}
          </div>
          <div className="text-base font-extrabold text-[#153650]">
            {activeUnitPrice ? formatInrPrice(activeUnitPrice, pkg.currency) : 'Price on Request'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="px-5 py-2.5 rounded-xl bg-[#153650] text-white text-xs font-extrabold"
        >
          Dates & Enquire
        </button>
      </div>

      {/* Mobile Booking Drawer */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end">
          <div
            className="fixed inset-0 bg-[#0F2438]/60"
            onClick={() => setMobileSheetOpen(false)}
          />
          <div className="relative w-full max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl p-5 z-10 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#E5E8ED]">
              <span className="text-sm font-extrabold text-[#153650]">
                Book / Request Quotation
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#F1F5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {bookingPanelBody}
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close gallery"
          >
            <X className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() =>
              setLightboxIdx((i) => (i - 1 + allPhotos.length) % allPhotos.length)
            }
            className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 mr-3"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <img
            src={allPhotos[lightboxIdx]}
            alt={`${pkg.title} gallery ${lightboxIdx + 1}`}
            className="max-h-[82vh] max-w-[82vw] object-contain rounded-xl"
          />
          <button
            type="button"
            onClick={() => setLightboxIdx((i) => (i + 1) % allPhotos.length)}
            className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 ml-3"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}

      <EnquirySuccessModal
        isOpen={!!successReference}
        onClose={() => setSuccessReference('')}
        referenceId={successReference}
        serviceType="Package"
      />
    </div>
  );
}
