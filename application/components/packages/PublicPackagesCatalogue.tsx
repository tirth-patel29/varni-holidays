'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import PackageEnquiryModal, { PackageModalInfo } from '@/components/PackageEnquiryModal';
import { submitCustomHolidayEnquiryAction } from '@/app/actions/enquiries';
import {
  Compass,
  Utensils,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Phone,
  MessageSquare,
  ArrowRight,
  MapPin,
  Search,
} from 'lucide-react';

interface PublicPackagesCatalogueProps {
  packages: any[];
  initialSearch?: string;
  initialCategory?: string;
  initialDestination?: string;
}

const PAGE_SIZE = 9;

function formatStartingPrice(pkg: any): string {
  if (pkg.isEnquiryOnly || typeof pkg.startingPrice !== 'number' || pkg.startingPrice <= 0) {
    return 'Price on Request';
  }
  const symbol = pkg.currency === 'INR' || !pkg.currency ? '₹' : `${pkg.currency} `;
  return `From ${symbol}${pkg.startingPrice.toLocaleString('en-IN')}`;
}

export default function PublicPackagesCatalogue({
  packages,
  initialSearch = '',
  initialCategory = 'ALL',
  initialDestination = 'ALL',
}: PublicPackagesCatalogueProps) {
  // Discovery filter state
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedDestination, setSelectedDestination] = useState(initialDestination);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Package Modal State (Path A: Existing Package Enquiry)
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<PackageModalInfo | null>(null);

  // Custom Holiday Planner State (Path B: Plan Your Custom Journey)
  const [destinations, setDestinations] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [infantsCount, setInfantsCount] = useState(0);
  const [mealPlan, setMealPlan] = useState<'CPAI' | 'MAP' | 'APAI' | 'EP'>('CPAI');
  const [hotelCategory, setHotelCategory] = useState<
    'THREE_STAR' | 'FOUR_STAR' | 'FIVE_STAR' | 'FLEXIBLE'
  >('FOUR_STAR');
  const [transferPreference, setTransferPreference] = useState<'PRIVATE' | 'SHARING' | 'RECOMMEND'>(
    'PRIVATE'
  );
  const [specialRequirements, setSpecialRequirements] = useState('');
  const [needFlights, setNeedFlights] = useState(false);
  const [needVisa, setNeedVisa] = useState(false);
  const [needInsurance, setNeedInsurance] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successReference, setSuccessReference] = useState('');

  const handleCustomHolidaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage('');
    setSubmitting(true);

    try {
      const res = await submitCustomHolidayEnquiryAction({
        destinations,
        departureDate,
        returnDate,
        adultsCount,
        childrenCount,
        infantsCount,
        mealPlan,
        hotelCategory,
        transferPreference,
        specialRequirements,
        needFlights,
        needVisa,
        needInsurance,
        fullName,
        email,
        phoneCountryCode,
        phoneNumber,
      });

      if (res.success && res.referenceId) {
        setSuccessReference(res.referenceId);
      } else {
        setErrorMessage(res.error || 'Failed to submit enquiry. Please check your contact details.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Something went wrong while submitting.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPackageModal = (pkg: any) => {
    setSelectedPackage({
      slug: pkg.slug,
      title: pkg.title,
      duration: `${pkg.durationNights}N / ${pkg.durationDays}D`,
      price: formatStartingPrice(pkg),
      route:
        Array.isArray(pkg.highlights) && pkg.highlights.length > 0
          ? pkg.highlights.slice(0, 4).join(' • ')
          : pkg.destination,
      image: pkg.heroImageUrl,
    });
    setModalOpen(true);
  };

  // Flagship featured package from DB (first featured, or first published)
  const featuredPackage = useMemo(() => {
    if (!packages.length) return null;
    return packages.find((p) => p.featured) || packages[0];
  }, [packages]);

  const categories = useMemo(
    () => Array.from(new Set(packages.map((p) => p.category).filter(Boolean))) as string[],
    [packages]
  );

  const filterDestinationOptions = useMemo(
    () => Array.from(new Set(packages.map((p) => p.destination).filter(Boolean))) as string[],
    [packages]
  );

  const filteredItems = useMemo(() => {
    return packages.filter((p) => {
      if (activeFilter === 'DOMESTIC' && (p.country || 'India').toLowerCase() !== 'india') {
        return false;
      }
      if (activeFilter === 'INTERNATIONAL' && (p.country || 'India').toLowerCase() === 'india') {
        return false;
      }
      if (activeFilter === 'PILGRIMAGE') {
        const hay = `${p.category || ''} ${p.title || ''}`.toLowerCase();
        if (!hay.includes('pilgrimage') && !hay.includes('yatra') && !hay.includes('temple')) {
          return false;
        }
      }
      if (activeFilter === 'HILLS') {
        const hay = `${p.category || ''} ${p.title || ''} ${p.destination || ''}`.toLowerCase();
        if (!hay.includes('hill') && !hay.includes('kashmir') && !hay.includes('himachal') && !hay.includes('uttarakhand')) {
          return false;
        }
      }
      if (activeFilter === 'BEACH') {
        const hay = `${p.category || ''} ${p.title || ''} ${p.destination || ''}`.toLowerCase();
        if (!hay.includes('beach') && !hay.includes('goa') && !hay.includes('andaman') && !hay.includes('island')) {
          return false;
        }
      }
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (selectedDestination !== 'ALL' && p.destination !== selectedDestination) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase().slice(0, 80);
        const hay = `${p.title} ${p.destination} ${p.category} ${p.shortDescription || ''} ${(p.locations || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [packages, activeFilter, selectedCategory, selectedDestination, search]);

  const visibleItems = filteredItems.slice(0, visibleCount);

  return (
    <div className="w-full min-h-screen bg-surface-cream text-on-surface overflow-x-hidden">
      {/* ============================================================== */}
      {/* 1. TWO-COLUMN HERO: LEFT HEADLINE + RIGHT CUSTOM PLANNER        */}
      {/* ============================================================== */}
      <section className="relative pt-24 sm:pt-28 pb-12 sm:pb-16 px-4 md:px-8 max-w-[1380px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* LEFT COLUMN: Thoughtfully Crafted Holiday Packages */}
          <div className="lg:col-span-5 space-y-5 pt-2">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-cream-subtle text-xs font-bold text-secondary uppercase tracking-wider shadow-clay-inset">
              <span className="material-symbols-outlined text-[16px] text-gold-deep">luggage</span>
              <span>Verified Holiday Packages</span>
            </div>

            <h1 className="font-headline text-3xl sm:text-4xl md:text-5xl font-bold text-primary leading-[1.15]">
              Thoughtfully Crafted Holiday Packages
            </h1>

            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              From tranquil Kerala backwaters and sacred Himalayan yatras to international escapes. All packages include pre-inspected accommodations, private sanitized vehicles, and 24x7 Anand tour support.
            </p>

            <div className="space-y-3.5 pt-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-gold-deep shrink-0 shadow-clay-inset">
                  <CheckCircle2 size={16} />
                </div>
                <div className="text-xs">
                  <strong className="text-primary block font-semibold">100% Tailored Private Vehicles</strong>
                  <span className="text-on-surface-variant">
                    Dedicated AC Sedan, Innova Crysta, or Tempo Traveller with courteous English/Hindi speaking chauffeurs.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary shrink-0 shadow-clay-inset">
                  <Utensils size={16} />
                </div>
                <div className="text-xs">
                  <strong className="text-primary block font-semibold">CPAI &amp; MAPAI Gujarati Food Assurance</strong>
                  <span className="text-on-surface-variant">
                    Pre-vetted resort dining ensuring pure vegetarian and Jain preparations throughout your travels.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-secondary shrink-0 shadow-clay-inset">
                  <ShieldCheck size={16} />
                </div>
                <div className="text-xs">
                  <strong className="text-primary block font-semibold">24x7 Anand HQ Ground Assistance</strong>
                  <span className="text-on-surface-variant">
                    Live phone and WhatsApp coordination from start to finish. Zero stranded travelers.
                  </span>
                </div>
              </div>
            </div>

            {/* Contact Actions */}
            <div className="pt-4 flex flex-wrap items-center gap-3 text-xs">
              <a
                href={COMPANY_CONTACT.whatsapp.buildUrl(
                  'Hello Varni Holidays, I want to discuss a customized holiday package'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#25D366] text-slate-950 font-bold hover:bg-[#20ba59] transition-all shadow-md"
              >
                <MessageSquare size={15} />
                <span>Chat with Tour Planner</span>
              </a>
              <a
                href={COMPANY_CONTACT.phone.tel}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface-container-lowest text-primary font-semibold border border-surface-sand-tint shadow-clay-inset"
              >
                <Phone size={14} />
                <span>{COMPANY_CONTACT.phone.display}</span>
              </a>
            </div>
          </div>

          {/* RIGHT COLUMN: Plan Your Custom Journey (Custom Trip Enquiry Form) */}
          <div className="lg:col-span-7">
            <div className="bg-surface-container-lowest rounded-[32px] p-5 sm:p-8 shadow-clay-card border border-white/80 space-y-5">
              <div className="border-b border-surface-sand-tint pb-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gold-deep block">
                      Tailor-Made Tour Desk
                    </span>
                    <h2 className="font-headline text-xl sm:text-2xl font-bold text-primary">
                      Plan Your Custom Journey
                    </h2>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-cream text-[10px] font-bold text-secondary uppercase shadow-clay-inset">
                    <Sparkles size={12} className="text-gold-deep" />
                    <span>Free Custom Quote</span>
                  </div>
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  Tell us your dream holiday parameters. Our senior destination specialist will prepare an itemized route and quote.
                </p>
              </div>

              <form onSubmit={handleCustomHolidaySubmit} className="space-y-4">
                {/* 1. Destination & Dates */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                    Desired Destination(s) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-3 text-on-surface-variant pointer-events-none">
                      <Compass size={16} />
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chardham Yatra, Kerala, Kashmir, Rajasthan, Dubai, Bali"
                      value={destinations}
                      onChange={(e) => setDestinations(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-surface-cream text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep transition-all shadow-clay-inset"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Departure Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={departureDate}
                      onChange={(e) => setDepartureDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-surface-cream text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep transition-all shadow-clay-inset"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Return Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={returnDate}
                      min={departureDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-surface-cream text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep transition-all shadow-clay-inset"
                    />
                  </div>
                </div>

                {/* 2. Pax Counts */}
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] sm:text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Adults (12y+) *
                    </label>
                    <select
                      value={adultsCount}
                      onChange={(e) => setAdultsCount(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none shadow-clay-inset"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].map((n) => (
                        <option key={n} value={n}>
                          {n} Adult{n > 1 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10px] sm:text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Children (2-11y)
                    </label>
                    <select
                      value={childrenCount}
                      onChange={(e) => setChildrenCount(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none shadow-clay-inset"
                    >
                      {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} Child{n > 1 ? 'ren' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10px] sm:text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Infants (0-2y)
                    </label>
                    <select
                      value={infantsCount}
                      onChange={(e) => setInfantsCount(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none shadow-clay-inset"
                    >
                      {[0, 1, 2, 3].map((n) => (
                        <option key={n} value={n}>
                          {n} Infant{n > 1 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 3. Meal Plan, Hotel Category, Transfer Preference */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] sm:text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Meal Plan
                    </label>
                    <select
                      value={mealPlan}
                      onChange={(e: any) => setMealPlan(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none shadow-clay-inset"
                    >
                      <option value="CPAI">CPAI (Breakfast)</option>
                      <option value="MAP">MAP (Breakfast + Dinner)</option>
                      <option value="APAI">APAI (All Meals)</option>
                      <option value="EP">EP (Room Only)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10px] sm:text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Hotel Category
                    </label>
                    <select
                      value={hotelCategory}
                      onChange={(e: any) => setHotelCategory(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none shadow-clay-inset"
                    >
                      <option value="FOUR_STAR">4-Star Deluxe</option>
                      <option value="FIVE_STAR">5-Star Luxury</option>
                      <option value="THREE_STAR">3-Star Standard</option>
                      <option value="FLEXIBLE">Flexible / Best Value</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10px] sm:text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Transfer Type
                    </label>
                    <select
                      value={transferPreference}
                      onChange={(e: any) => setTransferPreference(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none shadow-clay-inset"
                    >
                      <option value="PRIVATE">Private Dedicated Car</option>
                      <option value="SHARING">Sharing / SIC Coach</option>
                      <option value="RECOMMEND">Recommend Best Option</option>
                    </select>
                  </div>
                </div>

                {/* 4. Special Requirements */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                    Special Requirements (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Pure Jain Food, Houseboat upgrade, Wheelchair elder, Honeymoon decor"
                    value={specialRequirements}
                    onChange={(e) => setSpecialRequirements(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-2xl bg-surface-cream text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep transition-all shadow-clay-inset"
                  />
                </div>

                {/* 5. Additional Services Checkboxes */}
                <div className="p-3 bg-surface-cream rounded-2xl border border-surface-sand-tint shadow-clay-inset">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant block mb-2">
                    Optional Travel Add-ons (One-Window Anand Concierge)
                  </span>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-primary">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={needFlights}
                        onChange={(e) => setNeedFlights(e.target.checked)}
                        className="rounded text-primary focus:ring-gold-deep"
                      />
                      <span>✈ Flight Tickets</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={needVisa}
                        onChange={(e) => setNeedVisa(e.target.checked)}
                        className="rounded text-primary focus:ring-gold-deep"
                      />
                      <span>🛂 Visa Assistance</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={needInsurance}
                        onChange={(e) => setNeedInsurance(e.target.checked)}
                        className="rounded text-primary focus:ring-gold-deep"
                      />
                      <span>🛡 Travel Insurance</span>
                    </label>
                  </div>
                </div>

                {/* 6. Customer Contact Details */}
                <div className="pt-3 border-t border-surface-sand-tint space-y-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                      Your Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chirag Patel"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-surface-cream text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep transition-all shadow-clay-inset"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="chirag@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-2xl bg-surface-cream text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep transition-all shadow-clay-inset"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-on-surface uppercase tracking-wider">
                        Phone / WhatsApp Number *
                      </label>
                      <CountryPhoneInput
                        countryCode={phoneCountryCode}
                        phoneNumber={phoneNumber}
                        onCountryCodeChange={setPhoneCountryCode}
                        onPhoneNumberChange={setPhoneNumber}
                        required
                      />
                    </div>
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-2xl bg-primary text-white text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-primary-container transition-all shadow-clay-button disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Transmitting Custom Itinerary...</span>
                    </>
                  ) : (
                    <>
                      <span>Request My Custom Itinerary</span>
                      <ArrowRight size={16} className="text-tertiary-fixed-dim" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================== */}
      {/* 2. DYNAMIC FEATURED PACKAGE SPOTLIGHT                          */}
      {/* ============================================================== */}
      {featuredPackage && (
        <section className="px-4 md:px-8 max-w-[1380px] mx-auto mb-14">
          <div className="bg-surface-container-lowest rounded-[36px] p-6 sm:p-8 shadow-clay-card border border-white/80">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 relative h-72 sm:h-96 rounded-3xl overflow-hidden shadow-clay-card">
                <img
                  src={featuredPackage.heroImageUrl}
                  alt={featuredPackage.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 left-4 px-3.5 py-1.5 rounded-full bg-gold-deep text-white text-xs font-bold shadow-sm z-10">
                  Featured {featuredPackage.category}
                </div>
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-white drop-shadow-md z-10">
                  <span className="text-xs font-semibold truncate mr-2">
                    {featuredPackage.locations?.length > 0
                      ? featuredPackage.locations.slice(0, 4).join(' • ')
                      : featuredPackage.destination}
                  </span>
                  <span className="text-xs font-bold bg-primary/80 backdrop-blur-md px-3 py-1 rounded-full shrink-0">
                    {featuredPackage.durationNights}N / {featuredPackage.durationDays}D
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-widest text-secondary block">
                    {featuredPackage.destination}
                  </span>
                  <h3 className="font-headline text-2xl sm:text-3xl font-bold text-primary mt-1">
                    {featuredPackage.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-2 leading-relaxed line-clamp-3">
                    {featuredPackage.shortDescription || featuredPackage.overview}
                  </p>

                  <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
                    <div className="p-2.5 bg-surface-cream-subtle rounded-xl shadow-clay-inset">
                      <span className="text-[10px] text-on-surface-variant block font-bold">
                        Starting Tariff
                      </span>
                      <span className="font-bold text-primary">
                        {formatStartingPrice(featuredPackage)}
                      </span>
                    </div>
                    <div className="p-2.5 bg-surface-cream-subtle rounded-xl shadow-clay-inset">
                      <span className="text-[10px] text-on-surface-variant block font-bold">
                        Package Tiers
                      </span>
                      <span className="font-bold text-primary">
                        {featuredPackage.variants?.length > 0
                          ? `${featuredPackage.variants.length} Tier(s)`
                          : 'Customizable'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/packages/${featuredPackage.slug}`}
                    className="flex-1 py-3 rounded-full bg-primary text-white text-xs font-bold clay-pill-button flex items-center justify-center gap-2 text-center"
                  >
                    <span>View Full Itinerary &amp; Pricing</span>
                    <ArrowRight size={14} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleOpenPackageModal(featuredPackage)}
                    className="py-3 px-6 rounded-full bg-gold-deep hover:bg-gold-deep/90 text-white text-xs font-bold shadow-md transition-colors"
                  >
                    Request Quote
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ============================================================== */}
      {/* 3. CURATED HOLIDAYS & DESTINATION DISCOVERY (DYNAMIC DB)       */}
      {/* ============================================================== */}
      <section className="py-10 px-4 md:px-8 max-w-[1380px] mx-auto border-t border-surface-sand-tint">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-cream-subtle text-[10px] font-bold text-secondary uppercase tracking-wider mb-2">
              <Compass size={13} className="text-gold-deep" />
              <span>Explore All Destinations &amp; Tours</span>
            </div>
            <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary">
              Curated Holidays &amp; Popular Destinations
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1 max-w-xl">
              Browse our live catalog of published domestic tours, pilgrimage yatras, and international gateways.
            </p>
          </div>

          {/* Original-Styled Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar">
            {(
              [
                { label: 'All Itineraries', key: 'ALL' },
                { label: 'Domestic India', key: 'DOMESTIC' },
                { label: 'International', key: 'INTERNATIONAL' },
                { label: 'Pilgrimage', key: 'PILGRIMAGE' },
                { label: 'Hill Escapes', key: 'HILLS' },
                { label: 'Beaches & Islands', key: 'BEACH' },
              ] as const
            ).map((filter) => {
              const isActive = activeFilter === filter.key;
              return (
                <button
                  key={filter.key}
                  type="button"
                  onClick={() => {
                    setActiveFilter(filter.key);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`whitespace-nowrap px-4 py-2 rounded-full text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-primary text-white shadow-clay-button'
                      : 'bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:bg-surface-cream-subtle border border-surface-sand-tint'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Category/Destination Bar matching original clay styling */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-3 text-on-surface-variant" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search packages by title or destination..."
              className="w-full pl-9 pr-4 py-2 rounded-full bg-surface-container-lowest text-xs font-medium text-primary border border-surface-sand-tint focus:outline-none focus:border-gold-deep"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-4 py-2 rounded-full bg-surface-container-lowest text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={selectedDestination}
            onChange={(e) => {
              setSelectedDestination(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-4 py-2 rounded-full bg-surface-container-lowest text-xs font-semibold text-primary border border-surface-sand-tint focus:outline-none"
          >
            <option value="ALL">All Destinations</option>
            {filterDestinationOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {/* Discovery Cards Grid (Original Card Proportions & Styling) */}
        {visibleItems.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-[32px] p-10 text-center border border-surface-sand-tint space-y-3">
            <p className="text-sm font-bold text-primary">No published packages matched your filter.</p>
            <button
              type="button"
              onClick={() => {
                setActiveFilter('ALL');
                setSearch('');
                setSelectedCategory('ALL');
                setSelectedDestination('ALL');
              }}
              className="px-5 py-2 rounded-full bg-primary text-white text-xs font-bold"
            >
              Show All Packages
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {visibleItems.map((pkg) => {
                const priceLabel = formatStartingPrice(pkg);
                const variantSubtext =
                  pkg.variants?.length > 1
                    ? `${pkg.variants.length} Tiers (${pkg.variants.map((v: any) => v.name).slice(0, 3).join(', ')})`
                    : pkg.variants?.length === 1
                    ? `${pkg.variants[0].hotelCategory || pkg.variants[0].name}`
                    : '';
                const cardHighlights: string[] =
                  pkg.highlights?.length > 0
                    ? pkg.highlights.slice(0, 3)
                    : pkg.locations?.length > 0
                    ? pkg.locations.slice(0, 3)
                    : [];

                return (
                  <div
                    key={pkg.id}
                    className="bg-surface-container-lowest rounded-[32px] overflow-hidden shadow-clay-card border border-white/80 flex flex-col justify-between group hover:-translate-y-1 transition-all duration-300"
                  >
                    <div>
                      {/* Image & Top Badges */}
                      <div className="relative h-52 w-full overflow-hidden">
                        <img
                          src={pkg.heroImageUrl}
                          alt={pkg.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                        <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-gold-deep text-white text-[10px] font-bold tracking-wide shadow-sm">
                          {pkg.featured ? 'Featured' : pkg.category}
                        </span>

                        <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-surface-container-lowest/90 backdrop-blur-md text-[10px] font-bold text-primary shadow-sm">
                          {pkg.durationNights}N / {pkg.durationDays}D
                        </span>

                        <div className="absolute bottom-3 left-3 right-3 text-white">
                          <span className="text-[11px] font-semibold text-white/90 flex items-center gap-1">
                            <MapPin size={12} className="text-amber-400 shrink-0" />
                            {pkg.destination}
                          </span>
                        </div>
                      </div>

                      {/* Details Body */}
                      <div className="p-5 space-y-3">
                        <h3 className="font-headline text-lg font-bold text-primary leading-snug">
                          {pkg.title}
                        </h3>

                        {cardHighlights.length > 0 && (
                          <div className="space-y-1 text-xs text-on-surface-variant">
                            {cardHighlights.map((h, idx) => (
                              <div key={idx} className="flex items-center gap-1.5 truncate">
                                <CheckCircle2 size={12} className="text-secondary shrink-0" />
                                <span className="truncate">{h}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="pt-2">
                          <span className="text-xs font-bold text-primary block">{priceLabel}</span>
                          {variantSubtext && (
                            <span className="text-[10px] text-on-surface-variant block">
                              {variantSubtext}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="p-5 pt-0 flex items-center gap-2">
                      <Link
                        href={`/packages/${pkg.slug}`}
                        className="flex-1 py-2.5 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center gap-1 hover:bg-primary-container transition-colors text-center"
                      >
                        <span>View Itinerary</span>
                        <ArrowRight size={13} />
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleOpenPackageModal(pkg)}
                        className="py-2.5 px-3.5 rounded-full bg-surface-cream-subtle text-primary text-xs font-bold hover:bg-surface-container transition-colors"
                      >
                        Quote
                      </button>

                      <a
                        href={COMPANY_CONTACT.whatsapp.buildUrl(
                          `Hello Varni Holidays, I am interested in ${pkg.title}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-9 h-9 rounded-full bg-[#25D366] text-slate-950 flex items-center justify-center hover:bg-[#20ba59] transition-colors shrink-0 shadow-sm"
                        title="Inquire via WhatsApp"
                      >
                        <MessageSquare size={16} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleCount < filteredItems.length && (
              <div className="text-center pt-8">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="px-6 py-2.5 rounded-full bg-primary text-white text-xs font-bold"
                >
                  Load More Packages ({filteredItems.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Success Modal (Custom Journey) */}
      <EnquirySuccessModal
        isOpen={Boolean(successReference)}
        onClose={() => setSuccessReference('')}
        referenceId={successReference}
        customerName={fullName}
        serviceType="Custom Holiday"
      />

      {/* Package Enquiry Modal (Existing Package Path A) */}
      <PackageEnquiryModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedPackage(null);
        }}
        packageInfo={selectedPackage}
      />
    </div>
  );
}
