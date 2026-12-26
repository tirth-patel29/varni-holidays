'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  MessageSquare,
  Minus,
  Plane,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
  AlertTriangle,
  Building2,
} from 'lucide-react';
import {
  BALI_DEPARTURES,
  BALI_GLOBAL_NOTES,
  BALI_PACKAGE_SLUG,
  BaliDeparture,
  BaliHotelOption,
  DEFAULT_BALI_OPTION_ID,
  DEFAULT_BALI_PACKAGE_ID,
  calculateBaliQuotation,
  formatBaliInr,
} from '@/lib/pricing/bali';
import { safeSubmitPackageEnquiry } from '@/lib/enquirySubmitter';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';
import PackageCard from './PackageCard';

interface BaliPackageConfiguratorProps {
  similarTours?: PackageCardItem[];
}

export default function BaliPackageConfigurator({
  similarTours = [],
}: BaliPackageConfiguratorProps) {
  const defaultDeparture =
    BALI_DEPARTURES.find((d) => d.id === DEFAULT_BALI_PACKAGE_ID) || BALI_DEPARTURES[0];

  const [selectedPackageId, setSelectedPackageId] = useState<string>(defaultDeparture.id);
  const [selectedOptionId, setSelectedOptionId] = useState<string>(DEFAULT_BALI_OPTION_ID);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(
    defaultDeparture.departureDates[0].isoDate
  );

  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [roomsCount, setRoomsCount] = useState<number>(1);
  const [travelPreferences, setTravelPreferences] = useState<string>('');
  const [specialRequirements, setSpecialRequirements] = useState<string>('');

  const [openDays, setOpenDays] = useState<Record<number, boolean>>({ 1: true, 2: true });

  // Customer enquiry form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successReference, setSuccessReference] = useState('');

  const quotation = useMemo(
    () =>
      calculateBaliQuotation({
        packageId: selectedPackageId,
        hotelOptionId: selectedOptionId,
        departureDate: selectedDateIso,
        adultsCount,
        childrenCount,
        roomsCount,
      }),
    [selectedPackageId, selectedOptionId, selectedDateIso, adultsCount, childrenCount, roomsCount]
  );

  const selectedDeparture: BaliDeparture = quotation.departure;
  const selectedHotelOption: BaliHotelOption = quotation.hotelOption;

  const handleSelectDeparture = (dep: BaliDeparture, dateIso?: string) => {
    setSelectedPackageId(dep.id);
    // Always reset hotel option to the first valid option of the newly chosen departure
    setSelectedOptionId(dep.hotelOptions[0].id);
    setSelectedDateIso(dateIso || dep.departureDates[0].isoDate);
    setOpenDays({ 1: true, 2: true });
    setErrorMessage('');
  };

  const handleSelectHotelOption = (opt: BaliHotelOption) => {
    setSelectedOptionId(opt.id);
    setErrorMessage('');
  };

  const toggleDay = (dayNumber: number) => {
    setOpenDays((prev) => ({ ...prev, [dayNumber]: !prev[dayNumber] }));
  };

  const expandAllDays = () => {
    const next: Record<number, boolean> = {};
    selectedDeparture.itinerary.days.forEach((d) => {
      next[d.dayNumber] = true;
    });
    setOpenDays(next);
  };

  const collapseAllDays = () => {
    setOpenDays({});
  };

  const combinedSpecialRequests = [
    travelPreferences.trim() ? `Preferences: ${travelPreferences.trim()}` : '',
    specialRequirements.trim() ? `Requirements: ${specialRequirements.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const whatsappExpertUrl = COMPANY_CONTACT.whatsapp.buildUrl(
    `Hello Varni Holidays! I would like a confirmed Bali quotation:\n• Package: ${selectedDeparture.title}\n• Departure: ${quotation.selectedDepartureDateDisplay} (${selectedDeparture.durationLabel})\n• Airline: ${selectedDeparture.airline}\n• Hotel Option: ${selectedHotelOption.name}\n• Travellers: ${adultsCount} Adults, ${childrenCount} Children, ${roomsCount} Room(s)\n• Listed Rate: ${formatBaliInr(quotation.pricePerPersonInr)} / person`
  );

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSubmitting(true);

    try {
      const hotelsSummary = `${selectedHotelOption.kutaStay.nights}N Kuta: ${selectedHotelOption.kutaStay.hotelName} (${selectedHotelOption.kutaStay.roomCategory}) + ${selectedHotelOption.secondStay.nights}N ${selectedHotelOption.secondLocation}: ${selectedHotelOption.secondStay.hotelName} (${selectedHotelOption.secondStay.roomCategory})`;

      const res = await safeSubmitPackageEnquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        phoneCountryCode,
        phoneNumber: phoneNumber.trim(),
        packageSlug: BALI_PACKAGE_SLUG,
        packageTitle: 'Bali Air-Inclusive Group Series (Ex-Ahmedabad)',
        destination: 'Bali (Kuta, Jimbaran, Ubud & Nusa Penida)',
        baliPackageId: selectedDeparture.id,
        baliOptionId: selectedHotelOption.id,
        variantName: selectedHotelOption.name,
        departureLabel: `${quotation.selectedDepartureDateDisplay} (${selectedDeparture.airline})`,
        duration: selectedDeparture.durationCode,
        hotelTier: selectedHotelOption.hasPrivatePoolVilla ? 'PRIVATE_POOL_VILLA' : 'DELUXE',
        preferredHotelCategory: hotelsSummary,
        preferredTransport: selectedDeparture.airline,
        airline: selectedDeparture.airline,
        selectedHotelsSummary: hotelsSummary,
        adultsCount,
        childrenWithBedCount: childrenCount,
        childrenNoBedCount: 0,
        infantsCount: 0,
        roomsCount,
        preferredTravelDate: quotation.selectedDepartureDate,
        departureCity: selectedDeparture.departureCity,
        enquirySource: 'GROUP_TOUR',
        packageNameSnapshot: `${selectedDeparture.title} — ${selectedHotelOption.optionCode}`,
        specialRequests: combinedSpecialRequests || undefined,
        whatsappConsent,
      });

      if (res.success && res.referenceId) {
        setSuccessReference(res.referenceId);
      } else {
        setErrorMessage(res.error || 'Unable to submit your quotation request. Please try again.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Submission error. Please connect with our travel desk.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFBFD] text-[#153650] pb-24 lg:pb-16">
      {/* Top Hero Banner */}
      <section className="bg-gradient-to-br from-[#0F2C42] via-[#153650] to-[#0F5257] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-xs text-white/75 mb-4">
            <Link href="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link href="/packages/group" className="hover:text-white transition-colors">
              Group Tours
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#E9B95E] font-medium">Bali Air-Inclusive Series</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#0F766E] text-white border border-white/15">
                  <Sparkles className="w-3.5 h-3.5 text-[#E9B95E]" />
                  Verified Jan – Mar 2027 Matrix
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/10 text-white/90">
                  <Plane className="w-3.5 h-3.5 text-[#E9B95E]" />
                  Ex-Ahmedabad (AMD → Bali → AMD)
                </span>
                {selectedDeparture.isB2BOnly && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-400 text-[#153650]">
                    B2B Only Departure
                  </span>
                )}
              </div>

              <h1 className="font-headline text-2xl sm:text-4xl font-bold tracking-tight">
                Bali Air-Inclusive Group Series
              </h1>

              <p className="text-sm sm:text-base text-white/85">
                {selectedDeparture.durationLabel} • {selectedDeparture.airline} •{' '}
                {quotation.selectedDepartureDateDisplay} • Kuta +{' '}
                {selectedHotelOption.secondLocation} Stay
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-5 py-3.5 shrink-0">
              <span className="text-[11px] uppercase tracking-wider text-white/75 block">
                Series Starting From
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-2xl sm:text-3xl font-bold text-[#E9B95E]">₹59,999</span>
                <span className="text-xs text-white/80">/ person</span>
              </div>
              <span className="text-[11px] text-white/70 block mt-0.5">
                5 Departures • 13 Hotel Combinations
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Configurator */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN (~62% => 7 of 12 cols) */}
          <div className="lg:col-span-7 space-y-8">
            {/* SECTION 1: CHOOSE DEPARTURE */}
            <section
              aria-labelledby="bali-departure-heading"
              className="bg-white rounded-2xl border border-[#E5E8ED] shadow-xs p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                    Step 1 of 4
                  </span>
                  <h2
                    id="bali-departure-heading"
                    className="font-headline text-xl sm:text-2xl font-bold text-[#153650]"
                  >
                    1. Choose Departure
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">
                    Select one of the five Ex-Ahmedabad (AMD → Bali → AMD) departures. Hotel
                    options and itinerary update automatically.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {BALI_DEPARTURES.map((dep) => {
                  const isSelected = dep.id === selectedDeparture.id;
                  return (
                    <div
                      key={dep.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectDeparture(dep)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectDeparture(dep);
                        }
                      }}
                      aria-pressed={isSelected}
                      className={`text-left rounded-xl border p-4 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F766E] ${
                        isSelected
                          ? 'bg-[#0F2C42] text-white border-[#0F2C42] shadow-md'
                          : 'bg-[#FAFBFD] text-[#153650] border-[#E5E8ED] hover:border-[#0F766E]/60 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            isSelected
                              ? 'bg-white/15 text-[#E9B95E]'
                              : 'bg-[#E6F4F1] text-[#0F766E]'
                          }`}
                        >
                          Package {dep.packageNumber} • {dep.monthYear}
                        </span>
                        {dep.isB2BOnly && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-[#153650]">
                            B2B ONLY
                          </span>
                        )}
                      </div>

                      <div className="font-bold text-base leading-snug">
                        {dep.departureDatesDisplay}
                      </div>

                      <div
                        className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${
                          isSelected ? 'text-white/85' : 'text-[#5A6B7C]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          {dep.durationLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Plane className="w-3.5 h-3.5" />
                          {dep.airline}
                        </span>
                      </div>

                      <div
                        className={`mt-1.5 text-[11px] ${
                          isSelected ? 'text-white/75' : 'text-[#64748B]'
                        }`}
                      >
                        Ex-Ahmedabad • {dep.sector}
                      </div>

                      {/* Individual date selector pills when a package has multiple dates */}
                      {dep.departureDates.length > 1 && (
                        <div className="mt-3 pt-2.5 border-t border-current/10 flex flex-wrap gap-1.5">
                          {dep.departureDates.map((dt) => {
                            const isDateActive =
                              isSelected && selectedDateIso === dt.isoDate;
                            return (
                              <button
                                key={dt.isoDate}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectDeparture(dep, dt.isoDate);
                                }}
                                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                  isDateActive
                                    ? 'bg-[#E9B95E] text-[#153650]'
                                    : isSelected
                                    ? 'bg-white/15 text-white hover:bg-white/25'
                                    : 'bg-white border border-[#DCE2E8] text-[#153650] hover:border-[#0F766E]'
                                }`}
                              >
                                {dt.displayLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between pt-2 border-t border-current/10">
                        <span
                          className={`text-[11px] ${
                            isSelected ? 'text-white/75' : 'text-[#64748B]'
                          }`}
                        >
                          {dep.hotelOptions.length} Hotel Options
                        </span>
                        <span
                          className={`text-sm font-bold ${
                            isSelected ? 'text-[#E9B95E]' : 'text-[#0F766E]'
                          }`}
                        >
                          From {formatBaliInr(dep.startingPriceInr)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedDeparture.isB2BOnly && (
                <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">B2B Only Departure Notice:</strong>{' '}
                    Package 2 (3rd &amp; 8th Feb 2027) is marked <strong>B2B Only</strong>.
                    Submit a trade quotation request for partner verification and allocation.
                  </div>
                </div>
              )}
            </section>

            {/* SECTION 2: SELECT HOTEL CATEGORY / COMBINATION */}
            <section
              aria-labelledby="bali-hotel-heading"
              className="bg-white rounded-2xl border border-[#E5E8ED] shadow-xs p-5 sm:p-6"
            >
              <div className="mb-5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                  Step 2 of 4 • {selectedDeparture.title}
                </span>
                <h2
                  id="bali-hotel-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-[#153650]"
                >
                  2. Select Hotel Combination
                </h2>
                <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">
                  Showing only the {selectedDeparture.hotelOptions.length} hotel combinations
                  available for {selectedDeparture.departureDatesDisplay} ({selectedDeparture.airline}).
                </p>
              </div>

              <div className="space-y-3.5">
                {selectedDeparture.hotelOptions.map((opt) => {
                  const isSelected = opt.id === selectedHotelOption.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectHotelOption(opt)}
                      aria-pressed={isSelected}
                      className={`w-full text-left rounded-xl border p-4 sm:p-5 transition-all focus:outline-none focus:ring-2 focus:ring-[#0F766E] ${
                        isSelected
                          ? 'bg-[#F0FDFA] border-[#0F766E] ring-1 ring-[#0F766E] shadow-sm'
                          : 'bg-white border-[#E5E8ED] hover:border-[#0F766E]/50 hover:bg-[#FAFBFD]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-2.5 flex-1">
                          {/* Badges */}
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                isSelected
                                  ? 'bg-[#0F766E] text-white'
                                  : 'bg-[#153650] text-white'
                              }`}
                            >
                              Hotel Option {opt.optionNumber}
                            </span>

                            {opt.hasPrivatePoolVilla ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-100 text-teal-900">
                                <Sparkles className="w-3 h-3" />
                                Private Pool Villa
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                                Deluxe Room Stay
                              </span>
                            )}

                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                opt.secondLocation === 'Ubud'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-sky-100 text-sky-900'
                              }`}
                            >
                              {opt.hasPrivatePoolVilla
                                ? `${opt.secondLocation} Villa`
                                : `${opt.secondLocation} Stay`}
                            </span>
                          </div>

                          {/* Stays */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div className="rounded-lg bg-white/90 border border-[#E5E8ED] p-3">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                                {opt.kutaStay.nights} Nights • Kuta
                              </div>
                              <div className="text-sm font-semibold text-[#153650] mt-0.5">
                                {opt.kutaStay.hotelName}
                              </div>
                              <div className="text-xs text-[#5A6B7C] mt-0.5">
                                {opt.kutaStay.roomCategory}
                              </div>
                            </div>

                            <div className="rounded-lg bg-white/90 border border-[#E5E8ED] p-3">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                                {opt.secondStay.nights} Nights • {opt.secondLocation}
                              </div>
                              <div className="text-sm font-semibold text-[#153650] mt-0.5">
                                {opt.secondStay.hotelName}
                              </div>
                              <div className="text-xs text-[#5A6B7C] mt-0.5">
                                {opt.secondStay.roomCategory}
                              </div>
                            </div>
                          </div>

                          {/* Floating Breakfast Status */}
                          <div className="flex items-center gap-2 text-xs pt-0.5">
                            <Utensils className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                            <span
                              className={
                                opt.floatingBreakfastStatus === 'INCLUDED'
                                  ? 'text-emerald-800 font-medium'
                                  : opt.floatingBreakfastStatus === 'CONFIRM_WITH_OPS'
                                  ? 'text-amber-800 font-medium'
                                  : 'text-[#5A6B7C]'
                              }
                            >
                              {opt.floatingBreakfastLabel}
                            </span>
                          </div>
                        </div>

                        {/* Price column */}
                        <div className="sm:text-right shrink-0 flex sm:flex-col items-baseline sm:items-end justify-between border-t sm:border-t-0 pt-2.5 sm:pt-0 border-[#E5E8ED]">
                          <span className="text-[11px] uppercase tracking-wider text-[#64748B]">
                            Price Per Person
                          </span>
                          <div className="text-xl sm:text-2xl font-bold text-[#153650]">
                            {formatBaliInr(opt.pricePerPersonInr)}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* SECTION 3: TRAVELLER CONFIGURATION */}
            <section
              aria-labelledby="bali-travellers-heading"
              className="bg-white rounded-2xl border border-[#E5E8ED] shadow-xs p-5 sm:p-6"
            >
              <div className="mb-5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                  Step 3 of 4
                </span>
                <h2
                  id="bali-travellers-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-[#153650]"
                >
                  3. Traveller Configuration
                </h2>
                <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">
                  Configure adults, children, rooms, and any special travel preferences.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Adults */}
                <div className="rounded-xl border border-[#E5E8ED] bg-[#FAFBFD] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#153650]">Adults</div>
                    <div className="text-[11px] text-[#5A6B7C]">12+ years</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease adults"
                      onClick={() => setAdultsCount((c) => Math.max(1, c - 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm">{adultsCount}</span>
                    <button
                      type="button"
                      aria-label="Increase adults"
                      onClick={() => setAdultsCount((c) => Math.min(20, c + 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Children */}
                <div className="rounded-xl border border-[#E5E8ED] bg-[#FAFBFD] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#153650]">Children</div>
                    <div className="text-[11px] text-[#5A6B7C]">Below 12 years</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease children"
                      onClick={() => setChildrenCount((c) => Math.max(0, c - 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm">{childrenCount}</span>
                    <button
                      type="button"
                      aria-label="Increase children"
                      onClick={() => setChildrenCount((c) => Math.min(10, c + 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Rooms */}
                <div className="rounded-xl border border-[#E5E8ED] bg-[#FAFBFD] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#153650]">Rooms</div>
                    <div className="text-[11px] text-[#5A6B7C]">Hotel / Villa</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease rooms"
                      onClick={() => setRoomsCount((c) => Math.max(1, c - 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm">{roomsCount}</span>
                    <button
                      type="button"
                      aria-label="Increase rooms"
                      onClick={() => setRoomsCount((c) => Math.min(10, c + 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {childrenCount > 0 && (
                <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Confirmed Child Quote Required:</strong> Child pricing is not
                    auto-calculated using adult rates. The live estimate reflects{' '}
                    <strong>{adultsCount} {adultsCount === 1 ? 'adult' : 'adults'}</strong>; our
                    team will provide exact child pricing with bed / no-bed options in your
                    confirmed quotation.
                  </div>
                </div>
              )}

              <div className="mt-4">
                <label
                  htmlFor="bali-special-req"
                  className="block text-xs font-semibold text-[#153650] mb-1.5"
                >
                  Special Travel Requirements (Optional)
                </label>
                <textarea
                  id="bali-special-req"
                  rows={2}
                  value={specialRequirements}
                  onChange={(e) => setSpecialRequirements(e.target.value)}
                  placeholder="e.g. Vegetarian / Jain meal preference, honeymoon bed decor, wheelchair assistance, adjoining rooms..."
                  className="w-full rounded-xl border border-[#DCE2E8] bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#153650] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </section>

            {/* SECTION 4: DAY-WISE ITINERARY */}
            <section
              aria-labelledby="bali-itinerary-heading"
              className="bg-white rounded-2xl border border-[#E5E8ED] shadow-xs p-5 sm:p-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                    Step 4 of 4 • {selectedDeparture.durationLabel}
                  </span>
                  <h2
                    id="bali-itinerary-heading"
                    className="font-headline text-xl sm:text-2xl font-bold text-[#153650]"
                  >
                    4. Day-Wise Itinerary
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={expandAllDays}
                    className="px-2.5 py-1 rounded-lg border border-[#DCE2E8] hover:bg-slate-50 font-medium"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={collapseAllDays}
                    className="px-2.5 py-1 rounded-lg border border-[#DCE2E8] hover:bg-slate-50 font-medium"
                  >
                    Collapse All
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {selectedDeparture.itinerary.days.map((day) => {
                  const isOpen = Boolean(openDays[day.dayNumber]);
                  return (
                    <div
                      key={`${selectedDeparture.id}-day-${day.dayNumber}`}
                      className="rounded-xl border border-[#E5E8ED] overflow-hidden bg-[#FAFBFD]"
                    >
                      <button
                        type="button"
                        onClick={() => toggleDay(day.dayNumber)}
                        aria-expanded={isOpen}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-[#153650] text-white text-xs font-bold">
                            Day {day.dayNumber}
                          </span>
                          <span className="font-semibold text-sm sm:text-base text-[#153650] truncate">
                            {day.title}
                          </span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-[#5A6B7C] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pt-1 bg-white border-t border-[#E5E8ED] space-y-2.5">
                          <p className="text-sm text-[#475569] leading-relaxed">
                            {day.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                              <MapPin className="w-3 h-3 text-[#0F766E]" />
                              {day.stayLocation}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-medium">
                              <Utensils className="w-3 h-3" />
                              {day.meals}
                            </span>
                            {day.highlights.map((h) => (
                              <span
                                key={h}
                                className="px-2 py-0.5 rounded-md bg-[#FAFBFD] border border-[#E5E8ED] text-[#153650]"
                              >
                                {h}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* SECTION 5: PACKAGE INCLUSIONS & IMPORTANT NOTES */}
            <section
              aria-labelledby="bali-inclusions-heading"
              className="bg-white rounded-2xl border border-[#E5E8ED] shadow-xs p-5 sm:p-6 space-y-6"
            >
              <div>
                <h2
                  id="bali-inclusions-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-[#153650]"
                >
                  5. Package Inclusions &amp; Important Notes
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F766E] mb-3">
                    Standard Inclusions
                  </h3>
                  <ul className="space-y-2">
                    {selectedDeparture.inclusions.standardInclusions.map((inc) => (
                      <li key={inc} className="flex items-start gap-2 text-sm text-[#334155]">
                        <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] mb-3">
                    Package-Specific Highlights
                  </h3>
                  <ul className="space-y-2">
                    {selectedDeparture.inclusions.packageHighlights.map((hl) => (
                      <li key={hl} className="flex items-start gap-2 text-sm text-[#334155]">
                        <Sparkles className="w-4 h-4 text-[#E9B95E] shrink-0 mt-0.5" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl bg-[#FAFBFD] border border-[#E5E8ED] p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#0F766E]" />
                  Important Operations &amp; Booking Notes
                </h3>
                <ul className="space-y-1.5 text-xs text-[#475569] list-disc pl-4">
                  {selectedDeparture.inclusions.importantNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                  {BALI_GLOBAL_NOTES.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN (~38% => 5 of 12 cols) — STICKY BOOKING SUMMARY */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div
              id="bali-enquiry-form"
              className="bg-white rounded-2xl border border-[#DCE2E8] shadow-lg overflow-hidden"
            >
              {/* Summary Header */}
              <div className="bg-[#0F2C42] text-white p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#E9B95E]">
                    Estimated Package Total ({selectedDeparture.durationCode})
                  </span>
                  {selectedDeparture.isB2BOnly && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-[#153650]">
                      B2B ONLY
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-bold tracking-tight">
                    {formatBaliInr(quotation.estimatedTotalInr)}
                  </span>
                  <span className="text-xs text-white/80">
                    ({adultsCount} {adultsCount === 1 ? 'adult' : 'adults'})
                  </span>
                </div>

                <p className="text-xs text-white/80 mt-1">
                  {formatBaliInr(quotation.pricePerPersonInr)} per person •{' '}
                  {quotation.pricingDisclaimer}
                </p>
              </div>

              {/* Live Configuration Summary */}
              <div className="p-5 sm:p-6 space-y-4 border-b border-[#E5E8ED] bg-[#FAFBFD]">
                <div className="space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Selected Bali Departure
                  </div>
                  <div className="flex items-center justify-between text-[#153650]">
                    <span className="text-[#5A6B7C]">Departure Date</span>
                    <span className="font-semibold">{quotation.selectedDepartureDateDisplay}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#153650]">
                    <span className="text-[#5A6B7C]">Duration</span>
                    <span className="font-semibold">{selectedDeparture.durationLabel}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#153650]">
                    <span className="text-[#5A6B7C]">Airline</span>
                    <span className="font-semibold">{selectedDeparture.airline}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5E8ED] space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Selected Hotel Combination
                  </div>
                  <div className="text-[#153650] font-semibold">
                    {selectedHotelOption.kutaStay.nights}N Kuta:{' '}
                    {selectedHotelOption.kutaStay.hotelName}
                    <span className="block font-normal text-[#5A6B7C]">
                      {selectedHotelOption.kutaStay.roomCategory}
                    </span>
                  </div>
                  <div className="text-[#153650] font-semibold pt-1">
                    {selectedHotelOption.secondStay.nights}N {selectedHotelOption.secondLocation}:{' '}
                    {selectedHotelOption.secondStay.hotelName}
                    <span className="block font-normal text-[#5A6B7C]">
                      {selectedHotelOption.secondStay.roomCategory}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5E8ED] space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Traveller &amp; Price Summary
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Travellers</span>
                    <span className="font-semibold text-[#153650]">
                      {adultsCount} {adultsCount === 1 ? 'Adult' : 'Adults'}
                      {childrenCount > 0 ? `, ${childrenCount} Child` : ''} • {roomsCount}{' '}
                      {roomsCount === 1 ? 'Room' : 'Rooms'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Price per person</span>
                    <span className="font-semibold text-[#153650]">
                      {formatBaliInr(quotation.pricePerPersonInr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Adult estimated total</span>
                    <span className="font-semibold text-[#153650]">
                      {formatBaliInr(quotation.adultEstimatedTotalInr)}
                    </span>
                  </div>
                  {quotation.hasChildrenRequiringQuote && (
                    <div className="flex items-center justify-between text-amber-800">
                      <span>Children ({childrenCount})</span>
                      <span className="font-semibold">Confirmed quote required</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E8ED] text-sm font-bold text-[#153650]">
                    <span>Estimated Total</span>
                    <span className="text-[#0F766E]">
                      {formatBaliInr(quotation.estimatedTotalInr)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Enquiry Form */}
              <form onSubmit={handleSubmitEnquiry} className="p-5 sm:p-6 space-y-3.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#153650]">
                  Request Confirmed Quotation
                </div>

                {errorMessage && (
                  <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                    {errorMessage}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-[#DCE2E8] px-3.5 py-2.5 text-sm text-[#153650] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#DCE2E8] px-3.5 py-2.5 text-sm text-[#153650] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Mobile / WhatsApp Number *
                  </label>
                  <CountryPhoneInput
                    countryCode={phoneCountryCode}
                    phoneNumber={phoneNumber}
                    onCountryCodeChange={setPhoneCountryCode}
                    onPhoneNumberChange={setPhoneNumber}
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Travel Preferences (Optional)
                  </label>
                  <input
                    type="text"
                    value={travelPreferences}
                    onChange={(e) => setTravelPreferences(e.target.value)}
                    placeholder="e.g. Honeymoon, Veg/Jain meals, window seats"
                    className="w-full rounded-xl border border-[#DCE2E8] px-3.5 py-2 text-sm text-[#153650] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-2 text-[11px] text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappConsent}
                    onChange={(e) => setWhatsappConsent(e.target.checked)}
                    className="mt-0.5 rounded border-[#CBD5E1] text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span>
                    I agree to receive enquiry updates, travel quotations and booking-related
                    communication from Varni Holidays via WhatsApp.
                  </span>
                </label>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-[#0F2C42] hover:bg-[#153650] disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-sm"
                  >
                    {submitting
                      ? 'Submitting Request...'
                      : selectedDeparture.isB2BOnly
                      ? 'Request B2B Trade Quotation'
                      : 'Request Confirmed Quotation'}
                  </button>

                  <a
                    href={whatsappExpertUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl border border-[#0F766E] text-[#0F766E] hover:bg-[#F0FDFA] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Talk to Travel Expert
                  </a>
                </div>

                <div className="pt-2 flex items-center justify-center gap-2 text-[11px] text-[#64748B]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>{quotation.pricingDisclaimer} • Ex-Ahmedabad Group Series</span>
                </div>
              </form>
            </div>
          </aside>
        </div>

        {/* Similar Tours */}
        {similarTours.length > 0 && (
          <section className="mt-14 pt-10 border-t border-[#E5E8ED]">
            <div className="mb-6">
              <span className="text-xs font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                Explore More
              </span>
              <h2 className="font-headline text-2xl font-bold text-[#153650]">
                Similar Holiday Packages
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {similarTours.slice(0, 3).map((tour) => (
                <PackageCard key={tour.id} pkg={tour} />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Non-Blocking Summary Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DCE2E8] px-4 py-3 shadow-lg">
        <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
          <div>
            <div className="text-[11px] text-[#5A6B7C]">
              {formatBaliInr(quotation.pricePerPersonInr)}/pp • {adultsCount}A
              {childrenCount > 0 ? `+${childrenCount}C` : ''}
            </div>
            <div className="text-base font-bold text-[#153650]">
              {formatBaliInr(quotation.estimatedTotalInr)}{' '}
              <span className="text-[11px] font-normal text-[#64748B]">Est.</span>
            </div>
          </div>
          <a
            href="#bali-enquiry-form"
            className="px-4 py-2.5 rounded-xl bg-[#0F2C42] text-white text-xs font-semibold shrink-0"
          >
            Request Quote
          </a>
        </div>
      </div>

      {/* Success Modal */}
      <EnquirySuccessModal
        isOpen={Boolean(successReference)}
        onClose={() => setSuccessReference('')}
        referenceId={successReference}
        serviceType="Package"
        customerName={fullName}
      />
    </div>
  );
}
