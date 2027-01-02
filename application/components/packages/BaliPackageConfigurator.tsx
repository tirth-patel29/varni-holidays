'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Baby,
  BedDouble,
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
} from 'lucide-react';
import {
  BALI_MONTH_CARDS,
  BALI_GLOBAL_NOTES,
  BALI_PACKAGE_SLUG,
  BALI_PUBLIC_DEPARTURES,
  BaliDeparture,
  BaliDepartureMode,
  BaliHotelOption,
  BaliMonthCard,
  BaliOccupancyType,
  DEFAULT_BALI_OPTION_ID,
  DEFAULT_BALI_PACKAGE_ID,
  calculateBaliQuotation,
  formatBaliInr,
  formatBaliUsd,
  getBaliHotelStayImage,
} from '@/lib/pricing/bali';
import { safeSubmitPackageEnquiry } from '@/lib/enquirySubmitter';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';
import PackageCard from './PackageCard';
import {
  CustomerCategoryBar,
  CustomerClassificationModal,
} from '@/components/packages/CustomerClassificationModal';
import {
  deriveBookingType,
  normalizeCustomerCategory,
  type CustomerCategory,
} from '@/lib/packages/classification';

const BALI_CATEGORY_SESSION_KEY = 'varni_booking_category_v1';

interface BaliPackageConfiguratorProps {
  similarTours?: PackageCardItem[];
  initialExchangeRate?: number;
}

const OCCUPANCY_OPTIONS: Array<{ key: BaliOccupancyType; label: string }> = [
  { key: 'DOUBLE_SHARING', label: 'Double Sharing' },
  { key: 'TRIPLE_SHARING', label: 'Triple Sharing' },
  { key: 'FOUR_SHARING', label: 'Four Sharing' },
  { key: 'SINGLE_OCCUPANCY', label: 'Single Occupancy' },
];

export default function BaliPackageConfigurator({
  similarTours = [],
  initialExchangeRate,
}: BaliPackageConfiguratorProps) {
  const [usdToInrRate, setUsdToInrRate] = useState<number | null>(
    typeof initialExchangeRate === 'number' && initialExchangeRate > 0 ? initialExchangeRate : null
  );
  const defaultDeparture =
    BALI_PUBLIC_DEPARTURES.find((d) => d.id === DEFAULT_BALI_PACKAGE_ID) ||
    BALI_PUBLIC_DEPARTURES[0];

  const [selectedMonthKey, setSelectedMonthKey] = useState<'2027-01' | '2027-02' | '2027-03'>('2027-03');
  const [selectedPackageId, setSelectedPackageId] = useState<string>(defaultDeparture.id);
  const [selectedOptionId, setSelectedOptionId] = useState<string>(DEFAULT_BALI_OPTION_ID);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(
    defaultDeparture.departureDates[0].isoDate
  );
  const [departureMode, setDepartureMode] = useState<BaliDepartureMode>('FIXED_GROUP');
  const [preferredPrivateDate, setPreferredPrivateDate] = useState<string>('');
  const [customerCategory, setCustomerCategory] = useState<CustomerCategory | null>(null);
  const [categoryHydrated, setCategoryHydrated] = useState<boolean>(false);

  // Traveller breakdown & room details
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [childAges, setChildAges] = useState<number[]>([]);
  const [infantsCount, setInfantsCount] = useState<number>(0);
  const [infantAges, setInfantAges] = useState<number[]>([]);
  const [roomsCount, setRoomsCount] = useState<number>(1);
  const [occupancyType, setOccupancyType] = useState<BaliOccupancyType>('DOUBLE_SHARING');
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

  const activeMonthCard: BaliMonthCard = useMemo(
    () =>
      BALI_MONTH_CARDS.find((m) => m.monthKey === selectedMonthKey) ||
      BALI_MONTH_CARDS[BALI_MONTH_CARDS.length - 1],
    [selectedMonthKey]
  );

  useEffect(() => {
    try {
      const saved = normalizeCustomerCategory(
        window.sessionStorage.getItem(BALI_CATEGORY_SESSION_KEY)
      );
      if (saved) {
        setCustomerCategory(saved);
        setPhoneCountryCode(saved === 'NRI' ? '+1' : '+91');
      }
    } catch {
      // Ignore storage errors
    }
    setCategoryHydrated(true);
    fetch('/api/pricing/exchange-rate')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && typeof d.rate === 'number' && d.rate > 0) {
          setUsdToInrRate(d.rate);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectCustomerCategory = (cat: CustomerCategory) => {
    setCustomerCategory(cat);
    setPhoneCountryCode(cat === 'NRI' ? '+1' : '+91');
    try {
      window.sessionStorage.setItem(BALI_CATEGORY_SESSION_KEY, cat);
    } catch {
      // Ignore storage errors
    }
  };

  const quotation = useMemo(
    () =>
      calculateBaliQuotation({
        packageId: selectedPackageId,
        hotelOptionId: selectedOptionId,
        departureDate:
          departureMode === 'PRIVATE_FLEXIBLE' && preferredPrivateDate
            ? preferredPrivateDate
            : selectedDateIso,
        departureMode,
        customerCategory: customerCategory || 'INDIAN_RESIDENT',
        adultsCount,
        childrenCount,
        infantsCount,
        childAges,
        infantAges,
        roomsCount,
        occupancyType,
        allowB2B: false,
        usdToInrRate,
      }),
    [
      selectedPackageId,
      selectedOptionId,
      selectedDateIso,
      departureMode,
      preferredPrivateDate,
      customerCategory,
      adultsCount,
      childrenCount,
      infantsCount,
      childAges,
      infantAges,
      roomsCount,
      occupancyType,
      usdToInrRate,
    ]
  );

  const selectedDeparture: BaliDeparture = quotation.departure;
  const selectedHotelOption: BaliHotelOption = quotation.hotelOption;

  const handleSelectMonth = (month: BaliMonthCard) => {
    setSelectedMonthKey(month.monthKey);
    const firstDep = month.departures[0];
    if (firstDep) {
      const pkg =
        BALI_PUBLIC_DEPARTURES.find((d) => d.id === firstDep.packageId) ||
        BALI_PUBLIC_DEPARTURES[0];
      setSelectedPackageId(pkg.id);
      setSelectedOptionId(pkg.hotelOptions[0].id);
      setSelectedDateIso(firstDep.isoDate);
      setOpenDays({ 1: true, 2: true });
      setErrorMessage('');
    }
  };

  const handleSelectDepartureDate = (packageId: string, isoDate: string) => {
    const pkg =
      BALI_PUBLIC_DEPARTURES.find((d) => d.id === packageId) ||
      BALI_PUBLIC_DEPARTURES[0];
    setSelectedPackageId(pkg.id);
    setSelectedDateIso(isoDate);
    // Reset to first valid hotel option if switching between packages
    if (!pkg.hotelOptions.some((o) => o.id === selectedOptionId)) {
      setSelectedOptionId(pkg.hotelOptions[0].id);
    }
    setOpenDays({ 1: true, 2: true });
    setErrorMessage('');
  };

  const handleChildrenCountChange = (next: number) => {
    const clamped = Math.max(0, Math.min(10, next));
    setChildrenCount(clamped);
    setChildAges((prev) => {
      const copy = [...prev];
      while (copy.length < clamped) copy.push(6);
      return copy.slice(0, clamped);
    });
  };

  const handleInfantsCountChange = (next: number) => {
    const clamped = Math.max(0, Math.min(5, next));
    setInfantsCount(clamped);
    setInfantAges((prev) => {
      const copy = [...prev];
      while (copy.length < clamped) copy.push(1);
      return copy.slice(0, clamped);
    });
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

  const whatsappExpertUrl = COMPANY_CONTACT.whatsapp.buildUrl(
    `Hello Varni Holidays! I would like a confirmed Bali quotation:\n• Month: ${activeMonthCard.monthYear}\n• Departure: ${quotation.selectedDepartureDateDisplay} (${selectedDeparture.durationLabel})\n• Airline: ${selectedDeparture.airline}\n• Hotel Option: ${selectedHotelOption.name}\n• Travellers: ${adultsCount} Adults, ${childrenCount} Children${childAges.length ? ` (ages: ${childAges.join(', ')})` : ''}, ${infantsCount} Infants • ${roomsCount} Room(s) (${occupancyType.replace('_', ' ')})\n• Listed Rate: ${formatBaliInr(quotation.pricePerPersonInr)} / adult`
  );

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSubmitting(true);

    try {
      const hotelsSummary = `${selectedHotelOption.kutaStay.nights}N Kuta: ${selectedHotelOption.kutaStay.hotelName} (${selectedHotelOption.kutaStay.roomCategory}) + ${selectedHotelOption.secondStay.nights}N ${selectedHotelOption.secondLocation}: ${selectedHotelOption.secondStay.hotelName} (${selectedHotelOption.secondStay.roomCategory})`;
      const infantNote =
        infantsCount > 0
          ? `Infant ages: ${infantAges.map((a) => (a === 0 ? '<1 yr' : `${a} yr`)).join(', ')}`
          : '';
      const combinedRemarks = [specialRequirements.trim(), infantNote].filter(Boolean).join(' | ');

      const res = await safeSubmitPackageEnquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        phoneCountryCode,
        phoneNumber: phoneNumber.trim(),
        packageSlug: BALI_PACKAGE_SLUG,
        packageTitle:
          quotation.baliTripStyle === 'SOLO_PERSONAL'
            ? 'Bali Solo Personal Holiday'
            : quotation.baliTripStyle === 'PRIVATE_PERSONAL'
            ? 'Bali Private Personal Holiday'
            : 'Bali Air-Inclusive Group Series (Ex-Ahmedabad)',
        destination: 'Bali (Kuta, Jimbaran, Ubud & Nusa Penida)',
        baliPackageId: selectedDeparture.id,
        baliOptionId: selectedHotelOption.id,
        variantName: `${selectedHotelOption.name} (${quotation.baliTripStyle})`,
        departureLabel:
          departureMode === 'PRIVATE_FLEXIBLE'
            ? `Flexible Private Dates (${quotation.selectedDepartureDateDisplay})`
            : `${quotation.selectedDepartureDateDisplay} (${selectedDeparture.airline})`,
        duration: selectedDeparture.durationCode,
        hotelTier: selectedHotelOption.hasPrivatePoolVilla ? 'PRIVATE_POOL_VILLA' : 'DELUXE',
        preferredHotelCategory: hotelsSummary,
        preferredTransport: selectedDeparture.airline,
        airline: selectedDeparture.airline,
        selectedHotelsSummary: hotelsSummary,
        adultsCount,
        childrenWithBedCount: childrenCount,
        childrenNoBedCount: 0,
        infantsCount,
        childAges,
        roomsCount,
        occupancyType,
        preferredTravelDate: quotation.selectedDepartureDate,
        departureCity: selectedDeparture.departureCity,
        customerCategory: customerCategory || 'INDIAN_RESIDENT',
        bookingType: deriveBookingType(adultsCount),
        currency: customerCategory === 'NRI' ? 'USD' : 'INR',
        enquirySource: deriveBookingType(adultsCount) === 'GROUP' ? 'GROUP_TOUR' : 'PERSONAL_TOUR',
        packageNameSnapshot: `${quotation.baliTripStyle} • ${activeMonthCard.monthYear} • ${quotation.selectedDepartureDateDisplay} • ${selectedHotelOption.optionCode}`,
        specialRequests: [
          quotation.isSolo ? 'SOLO TRAVELLER (1 Adult, 1 Room)' : '',
          departureMode === 'PRIVATE_FLEXIBLE' ? 'Private/Flexible Departure Request' : '',
          combinedRemarks,
        ]
          .filter(Boolean)
          .join(' | ') || undefined,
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

  const bookingType = deriveBookingType(adultsCount);
  const priceHiddenUntilClassified = categoryHydrated && customerCategory === null;
  const displayBaliCardPrice = (amountInr: number) => {
    if (customerCategory === 'NRI' && usdToInrRate && usdToInrRate > 0) {
      return formatBaliUsd(Math.round(amountInr / usdToInrRate + Number.EPSILON));
    }
    if (customerCategory === 'NRI') {
      return 'Price on Request (USD)';
    }
    return formatBaliInr(amountInr);
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#0F2942] pb-24 lg:pb-16">
      <CustomerClassificationModal
        open={priceHiddenUntilClassified}
        destinationName="Bali"
        onSelect={handleSelectCustomerCategory}
      />
      {/* Bali Destination Hero */}
      <section className="relative overflow-hidden bg-[#0B3B44] text-white border-b border-white/10">
        <img
          src="/images/packages/bali/bali-uluwatu-temple.jpg"
          alt="Uluwatu cliffside temple overlooking the Indian Ocean in Bali"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#092933]/95 via-[#0B464F]/85 to-[#14532D]/70" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11">
          <nav className="flex items-center gap-1.5 text-xs text-white/80 mb-4">
            <Link href="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link href="/packages/group" className="hover:text-white transition-colors">
              Group Tours
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#FDBA74] font-medium">Bali Air-Inclusive Series</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#0F766E] text-white border border-white/20">
                  <Sparkles className="w-3.5 h-3.5 text-[#FDBA74]" />
                  Jan – Mar 2027 Fixed Departures
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/15 text-white">
                  <Plane className="w-3.5 h-3.5 text-[#FDBA74]" />
                  Ahmedabad → Bali → Ahmedabad
                </span>
              </div>

              <h1 className="font-headline text-2xl sm:text-4xl font-bold tracking-tight">
                Bali Air-Inclusive Group Series
              </h1>

              <p className="text-sm sm:text-base text-white/90">
                Selected: <strong>{quotation.selectedDepartureDateDisplay}</strong> •{' '}
                {selectedDeparture.durationLabel} • {selectedDeparture.airline} • Kuta +{' '}
                {selectedHotelOption.secondLocation}
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-5 py-3.5 shrink-0">
              <span className="text-[11px] uppercase tracking-wider text-white/80 block">
                Starting From
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-2xl sm:text-3xl font-bold text-[#FDBA74]">₹59,999</span>
                <span className="text-xs text-white/85">/ person</span>
              </div>
              <span className="text-[11px] text-white/75 block mt-0.5">
                Return Airfare + Hotels + Private Tours
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Configurator */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN */}
          <div className="lg:col-span-7 space-y-8">
            {/* BOOKING ARRANGEMENT: PERSONAL / PRIVATE vs GROUP */}
            <section className="bg-white rounded-2xl border border-[#E6E1D6] shadow-xs p-5 sm:p-6 space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                  Trip Style • {bookingType === 'GROUP' ? 'Group Booking (11+ Adults)' : quotation.isSolo ? 'Bali Solo Personal (1 Adult)' : 'Bali Private Personal (2–10 Adults)'}
                </span>
                <h2 className="font-headline text-lg sm:text-xl font-bold text-[#0F2942]">
                  Choose Your Bali Travel Style
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (adultsCount >= 11) setAdultsCount(2);
                    setDepartureMode('PRIVATE_FLEXIBLE');
                  }}
                  className={`text-left rounded-xl border-2 p-4 transition-all ${
                    bookingType === 'PERSONAL' && departureMode === 'PRIVATE_FLEXIBLE'
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#E6E1D6] hover:border-[#0F766E]/50'
                  }`}
                >
                  <div className="font-bold text-sm text-[#0F2942]">Personal / Private Bali Tour</div>
                  <p className="mt-1 text-xs text-[#5A6B7C]">
                    Plan Bali your way, whether travelling solo, as a couple or with family.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setDepartureMode('FIXED_GROUP')}
                  className={`text-left rounded-xl border-2 p-4 transition-all ${
                    bookingType === 'GROUP' || departureMode === 'FIXED_GROUP'
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#E6E1D6] hover:border-[#0F766E]/50'
                  }`}
                >
                  <div className="font-bold text-sm text-[#0F2942]">Group Bali Tour</div>
                  <p className="mt-1 text-xs text-[#5A6B7C]">
                    Join a scheduled Bali group departure.
                  </p>
                </button>
              </div>

              {departureMode === 'PRIVATE_FLEXIBLE' && bookingType === 'PERSONAL' && (
                <div className="pt-2 border-t border-[#E6E1D6] flex flex-col sm:flex-row sm:items-center gap-3">
                  <label htmlFor="bali-private-date" className="text-xs font-semibold text-[#0F2942]">
                    Preferred Travel Start Date (Flexible):
                  </label>
                  <input
                    id="bali-private-date"
                    type="date"
                    value={preferredPrivateDate}
                    onChange={(e) => setPreferredPrivateDate(e.target.value)}
                    className="rounded-xl border border-[#DCE2E8] bg-[#FBF9F5] px-3 py-2 text-xs text-[#0F2942] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              )}
            </section>

            {/* STEP 1: MONTH-FIRST DEPARTURE SELECTOR */}
            <section
              aria-labelledby="bali-month-heading"
              className="bg-white rounded-2xl border border-[#E6E1D6] shadow-xs p-5 sm:p-6 space-y-6"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                  Step 1 of 4 • Travel Month &amp; Date
                </span>
                <h2
                  id="bali-month-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-[#0F2942]"
                >
                  1. Choose Your Travel Month
                </h2>
                <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">
                  Select a month to view all confirmed Ex-Ahmedabad Bali departure dates.
                </p>
              </div>

              {/* 3 Month Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {BALI_MONTH_CARDS.map((month) => {
                  const isActive = month.monthKey === selectedMonthKey;
                  return (
                    <button
                      key={month.monthKey}
                      type="button"
                      onClick={() => handleSelectMonth(month)}
                      aria-pressed={isActive}
                      className={`group text-left rounded-2xl overflow-hidden border transition-all focus:outline-none focus:ring-2 focus:ring-[#0F766E] ${
                        isActive
                          ? 'border-[#0F766E] ring-2 ring-[#0F766E] shadow-md bg-[#F0FDFA]'
                          : 'border-[#E6E1D6] bg-white hover:border-[#0F766E]/60 hover:shadow-sm'
                      }`}
                    >
                      <div className="relative h-32 w-full overflow-hidden bg-slate-100">
                        <img
                          src={month.imageUrl}
                          alt={month.imageAlt}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#092933]/80 via-[#092933]/25 to-transparent" />
                        <div className="absolute top-2.5 right-2.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              isActive
                                ? 'bg-[#EA580C] text-white'
                                : 'bg-white/90 text-[#0F2942]'
                            }`}
                          >
                            {month.departureDatesCount}{' '}
                            {month.departureDatesCount === 1 ? 'Departure' : 'Departures'}
                          </span>
                        </div>
                        <div className="absolute bottom-2.5 left-3 right-3 text-white">
                          <div className="font-headline text-base font-bold leading-tight">
                            {month.monthYear}
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 space-y-1">
                        <p className="text-[11px] text-[#5A6B7C] line-clamp-1">{month.tagline}</p>
                        <div className="flex items-baseline justify-between pt-1">
                          <span className="text-[11px] text-[#64748B]">Starting from</span>
                          <span className="text-sm font-bold text-[#0F766E]">
                            {displayBaliCardPrice(month.startingPriceInr)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Departures for Selected Month */}
              <div className="pt-2 border-t border-[#E6E1D6] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F2942]">
                    Available Departures in {activeMonthCard.monthYear}
                  </h3>
                  <span className="text-[11px] font-medium text-[#5A6B7C]">
                    Ex-Ahmedabad (AMD → Bali → AMD)
                  </span>
                </div>

                <div className="space-y-2.5">
                  {activeMonthCard.departures.map((dep) => {
                    const isSelected =
                      dep.packageId === selectedPackageId && dep.isoDate === selectedDateIso;
                    return (
                      <button
                        key={`${dep.packageId}-${dep.isoDate}`}
                        type="button"
                        onClick={() => handleSelectDepartureDate(dep.packageId, dep.isoDate)}
                        aria-pressed={isSelected}
                        className={`w-full text-left rounded-xl border p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 focus:outline-none focus:ring-2 focus:ring-[#0F766E] ${
                          isSelected
                            ? 'bg-[#0B3B44] text-white border-[#0B3B44] shadow-sm'
                            : 'bg-[#FBF9F5] text-[#0F2942] border-[#E6E1D6] hover:border-[#0F766E]/60 hover:bg-white'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-base">
                              <Calendar className="w-4 h-4 text-[#EA580C]" />
                              {dep.displayLabel}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                isSelected
                                  ? 'bg-white/15 text-[#FDBA74]'
                                  : 'bg-[#E6F4F1] text-[#0F766E]'
                              }`}
                            >
                              {dep.durationLabel}
                            </span>
                          </div>

                          <div
                            className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${
                              isSelected ? 'text-white/85' : 'text-[#5A6B7C]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Plane className="w-3.5 h-3.5" />
                              {dep.airline}
                            </span>
                            <span>• {dep.sector}</span>
                            <span>• {dep.hotelOptionsCount} Hotel Options</span>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between border-t sm:border-t-0 pt-2 sm:pt-0 border-current/15 shrink-0">
                          <span
                            className={`text-[11px] ${
                              isSelected ? 'text-white/75' : 'text-[#64748B]'
                            }`}
                          >
                            Starting Price
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-lg font-bold ${
                                isSelected ? 'text-[#FDBA74]' : 'text-[#0F766E]'
                              }`}
                            >
                              {displayBaliCardPrice(dep.startingPriceInr)}
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                isSelected
                                  ? 'bg-[#EA580C] text-white'
                                  : 'bg-[#0F2942] text-white'
                              }`}
                            >
                              {isSelected ? 'Selected' : 'Select'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* STEP 2: HOTEL COMBINATION WITH GENUINE HOTEL PHOTOGRAPHY */}
            <section
              aria-labelledby="bali-hotel-heading"
              className="bg-white rounded-2xl border border-[#E6E1D6] shadow-xs p-5 sm:p-6"
            >
              <div className="mb-5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                  Step 2 of 4 • {quotation.selectedDepartureDateDisplay} ({selectedDeparture.durationCode})
                </span>
                <h2
                  id="bali-hotel-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-[#0F2942]"
                >
                  2. Select Hotel Combination
                </h2>
                <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">
                  Choose from the {selectedDeparture.hotelOptions.length} verified hotel
                  combinations for {quotation.selectedDepartureDateDisplay} ({selectedDeparture.airline}).
                </p>
              </div>

              <div className="space-y-4">
                {selectedDeparture.hotelOptions.map((opt) => {
                  const isSelected = opt.id === selectedHotelOption.id;
                  const kutaImg = getBaliHotelStayImage(opt.kutaStay);
                  const secondImg = getBaliHotelStayImage(opt.secondStay);

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedOptionId(opt.id);
                        setErrorMessage('');
                      }}
                      aria-pressed={isSelected}
                      className={`w-full text-left rounded-2xl border p-4 sm:p-5 transition-all focus:outline-none focus:ring-2 focus:ring-[#0F766E] ${
                        isSelected
                          ? 'bg-[#F0FDFA] border-[#0F766E] ring-1 ring-[#0F766E] shadow-sm'
                          : 'bg-white border-[#E6E1D6] hover:border-[#0F766E]/60 hover:bg-[#FBF9F5]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E6E1D6]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              isSelected
                                ? 'bg-[#0F766E] text-white'
                                : 'bg-[#0F2942] text-white'
                            }`}
                          >
                            Hotel Option {opt.optionNumber}
                          </span>
                          {opt.hasPrivatePoolVilla ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-[#14532D]">
                              <Sparkles className="w-3 h-3" />
                              Private Pool Villa
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                              Deluxe Room Stay
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200/70">
                            {opt.kutaStay.nights}N Kuta + {opt.secondStay.nights}N{' '}
                            {opt.secondLocation}
                          </span>
                        </div>

                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xl font-bold text-[#0F2942]">
                            {displayBaliCardPrice(opt.pricePerPersonInr)}
                          </span>
                          <span className="text-[11px] text-[#64748B]">/ adult</span>
                        </div>
                      </div>

                      {/* Hotel Cards with Official Photos */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-xl overflow-hidden border border-[#E6E1D6] bg-white flex flex-col">
                          <div className="h-32 w-full overflow-hidden bg-slate-100">
                            <img
                              src={kutaImg.src}
                              alt={kutaImg.alt}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0F766E]">
                              {opt.kutaStay.nights} Nights • Kuta
                            </div>
                            <div className="text-sm font-semibold text-[#0F2942] mt-0.5">
                              {opt.kutaStay.hotelName}
                            </div>
                            <div className="text-xs text-[#5A6B7C]">{opt.kutaStay.roomCategory}</div>
                          </div>
                        </div>

                        <div className="rounded-xl overflow-hidden border border-[#E6E1D6] bg-white flex flex-col">
                          <div className="h-32 w-full overflow-hidden bg-slate-100">
                            <img
                              src={secondImg.src}
                              alt={secondImg.alt}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0F766E]">
                              {opt.secondStay.nights} Nights • {opt.secondLocation}
                            </div>
                            <div className="text-sm font-semibold text-[#0F2942] mt-0.5">
                              {opt.secondStay.hotelName}
                            </div>
                            <div className="text-xs text-[#5A6B7C]">
                              {opt.secondStay.roomCategory}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-2 text-xs">
                        <Utensils className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                        <span
                          className={
                            opt.floatingBreakfastStatus === 'INCLUDED'
                              ? 'text-[#14532D] font-medium'
                              : opt.floatingBreakfastStatus === 'CONFIRM_WITH_OPS'
                              ? 'text-amber-800 font-medium'
                              : 'text-[#5A6B7C]'
                          }
                        >
                          {opt.floatingBreakfastLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* STEP 3: TRAVELLER BREAKDOWN & ROOM DETAILS */}
            <section
              aria-labelledby="bali-travellers-heading"
              className="bg-white rounded-2xl border border-[#E6E1D6] shadow-xs p-5 sm:p-6 space-y-5"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                  Step 3 of 4 • Guests &amp; Rooms
                </span>
                <h2
                  id="bali-travellers-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-[#0F2942]"
                >
                  3. Traveller Breakdown &amp; Room Details
                </h2>
                <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">
                  Configure adults, children (with ages), infants (with ages), and room setup.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Adults */}
                <div className="rounded-xl border border-[#E6E1D6] bg-[#FBF9F5] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#0F2942]">Adults</div>
                    <div className="text-[11px] text-[#5A6B7C]">12+ years</div>
                  </div>
                  <div className="flex items-center gap-2">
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
                      onClick={() => setAdultsCount((c) => Math.min(40, c + 1))}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Children (2 to <12) */}
                <div className="rounded-xl border border-[#E6E1D6] bg-[#FBF9F5] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#0F2942]">Children</div>
                    <div className="text-[11px] text-[#5A6B7C]">2 to under 12 yrs</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease children"
                      onClick={() => handleChildrenCountChange(childrenCount - 1)}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm">{childrenCount}</span>
                    <button
                      type="button"
                      aria-label="Increase children"
                      onClick={() => handleChildrenCountChange(childrenCount + 1)}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Infants (<2) */}
                <div className="rounded-xl border border-[#E6E1D6] bg-[#FBF9F5] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#0F2942]">Infants</div>
                    <div className="text-[11px] text-[#5A6B7C]">Below 2 years</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease infants"
                      onClick={() => handleInfantsCountChange(infantsCount - 1)}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm">{infantsCount}</span>
                    <button
                      type="button"
                      aria-label="Increase infants"
                      onClick={() => handleInfantsCountChange(infantsCount + 1)}
                      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Dynamic Child Ages */}
              {childrenCount > 0 && (
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-3">
                  <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Select each child&apos;s age (2–11 yrs) — child pricing requires a confirmed
                      quotation and is not auto-calculated at adult rates.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {Array.from({ length: childrenCount }).map((_, idx) => (
                      <div key={`child-age-${idx}`}>
                        <label className="block text-[11px] font-semibold text-[#0F2942] mb-1">
                          Child {idx + 1} Age
                        </label>
                        <select
                          value={childAges[idx] ?? 6}
                          onChange={(e) => {
                            const age = Number(e.target.value);
                            setChildAges((prev) => {
                              const next = [...prev];
                              next[idx] = age;
                              return next;
                            });
                          }}
                          className="w-full rounded-lg border border-[#DCE2E8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2942]"
                        >
                          {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((age) => (
                            <option key={age} value={age}>
                              {age} years
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Dynamic Infant Ages */}
              {infantsCount > 0 && (
                <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-4 space-y-3">
                  <div className="text-xs font-semibold text-sky-900 flex items-center gap-1.5">
                    <Baby className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>
                      Select each infant&apos;s age (below 2 yrs) — airline infant fare &amp; taxes
                      will be confirmed in your quotation.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {Array.from({ length: infantsCount }).map((_, idx) => (
                      <div key={`infant-age-${idx}`}>
                        <label className="block text-[11px] font-semibold text-[#0F2942] mb-1">
                          Infant {idx + 1} Age
                        </label>
                        <select
                          value={infantAges[idx] ?? 1}
                          onChange={(e) => {
                            const age = Number(e.target.value);
                            setInfantAges((prev) => {
                              const next = [...prev];
                              next[idx] = age;
                              return next;
                            });
                          }}
                          className="w-full rounded-lg border border-[#DCE2E8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2942]"
                        >
                          <option value={0}>Under 1 year</option>
                          <option value={1}>1 year</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Room Details */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-2 border-t border-[#E6E1D6]">
                <div className="sm:col-span-4 rounded-xl border border-[#E6E1D6] bg-[#FBF9F5] p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#0F2942]">Rooms</div>
                    <div className="text-[11px] text-[#5A6B7C]">Hotel / Villa</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease rooms"
                      onClick={() => setRoomsCount((c) => Math.max(1, c - 1))}
                      className="w-7 h-7 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center font-bold text-sm">{roomsCount}</span>
                    <button
                      type="button"
                      aria-label="Increase rooms"
                      onClick={() => setRoomsCount((c) => Math.min(10, c + 1))}
                      className="w-7 h-7 rounded-lg border border-[#CBD5E1] bg-white flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-8">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A6B7C] mb-1.5 flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5 text-[#0F766E]" />
                    Room Occupancy Preference
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {OCCUPANCY_OPTIONS.map((occ) => {
                      const active = occupancyType === occ.key;
                      return (
                        <button
                          key={occ.key}
                          type="button"
                          onClick={() => setOccupancyType(occ.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#0F766E] text-white border-[#0F766E]'
                              : 'bg-[#FBF9F5] text-[#0F2942] border-[#E6E1D6] hover:border-[#0F766E]'
                          }`}
                        >
                          {occ.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="bali-special-req"
                  className="block text-xs font-semibold text-[#0F2942] mb-1.5"
                >
                  Additional Remarks / Preferences (Optional)
                </label>
                <textarea
                  id="bali-special-req"
                  rows={2}
                  value={specialRequirements}
                  onChange={(e) => setSpecialRequirements(e.target.value)}
                  placeholder="e.g. Jain / Vegetarian meals, honeymoon room setup, wheelchair assistance, connecting rooms..."
                  className="w-full rounded-xl border border-[#DCE2E8] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#0F2942] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </section>

            {/* STEP 4: DAY-WISE ITINERARY */}
            <section
              aria-labelledby="bali-itinerary-heading"
              className="bg-white rounded-2xl border border-[#E6E1D6] shadow-xs p-5 sm:p-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                    Step 4 of 4 • {selectedDeparture.durationLabel}
                  </span>
                  <h2
                    id="bali-itinerary-heading"
                    className="font-headline text-xl sm:text-2xl font-bold text-[#0F2942]"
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
                      className="rounded-xl border border-[#E6E1D6] overflow-hidden bg-[#FBF9F5]"
                    >
                      <button
                        type="button"
                        onClick={() => toggleDay(day.dayNumber)}
                        aria-expanded={isOpen}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0B3B44] text-white text-xs font-bold">
                            Day {day.dayNumber}
                          </span>
                          <span className="font-semibold text-sm sm:text-base text-[#0F2942] truncate">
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
                        <div className="px-4 pb-4 pt-1 bg-white border-t border-[#E6E1D6] space-y-2.5">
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
                                className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#E6E1D6] text-[#0F2942]"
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

            {/* STEP 5: INCLUSIONS & NOTES */}
            <section
              aria-labelledby="bali-inclusions-heading"
              className="bg-white rounded-2xl border border-[#E6E1D6] shadow-xs p-5 sm:p-6 space-y-6"
            >
              <h2
                id="bali-inclusions-heading"
                className="font-headline text-xl sm:text-2xl font-bold text-[#0F2942]"
              >
                5. Package Inclusions &amp; Important Notes
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F766E] mb-3">
                    Standard Inclusions
                  </h3>
                  <ul className="space-y-2">
                    {selectedDeparture.inclusions.standardInclusions.map((inc) => (
                      <li key={inc} className="flex items-start gap-2 text-sm text-[#334155]">
                        <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2942] mb-3">
                    Package-Specific Highlights
                  </h3>
                  <ul className="space-y-2">
                    {selectedDeparture.inclusions.packageHighlights.map((hl) => (
                      <li key={hl} className="flex items-start gap-2 text-sm text-[#334155]">
                        <Sparkles className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl bg-[#FBF9F5] border border-[#E6E1D6] p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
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

          {/* RIGHT COLUMN — STICKY BOOKING SUMMARY & ENQUIRY FORM */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div
              id="bali-enquiry-form"
              className="bg-white rounded-2xl border border-[#DCE2E8] shadow-lg overflow-hidden"
            >
              <div className="bg-[#0B3B44] text-white p-5 sm:p-6">
                {customerCategory && (
                  <div className="mb-3">
                    <CustomerCategoryBar
                      customerCategory={customerCategory}
                      currency={quotation.currency}
                      bookingType={bookingType}
                      adultsCount={adultsCount}
                      onChangeCategory={handleSelectCustomerCategory}
                    />
                  </div>
                )}
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FDBA74] block">
                  Estimated Package Total ({selectedDeparture.durationCode})
                </span>
                <div className="mt-2 flex items-baseline gap-2">
                  {!customerCategory ? (
                    <span className="text-xl font-bold tracking-tight text-white/75">
                      Select booking category...
                    </span>
                  ) : !quotation.priceAvailable ? (
                    <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FDBA74]">
                      Price on Request (USD)
                    </span>
                  ) : (
                    <>
                      <span className="text-3xl sm:text-4xl font-bold tracking-tight">
                        {displayBaliCardPrice(quotation.estimatedTotalInr)}
                      </span>
                      <span className="text-xs text-white/85">
                        ({adultsCount} {adultsCount === 1 ? 'adult' : 'adults'})
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-white/80 mt-1">
                  {!customerCategory
                    ? 'Choose Indian Resident or NRI to view pricing'
                    : !quotation.priceAvailable
                    ? `NRI (USD) rate unavailable • ${bookingType} (${adultsCount} Adults) • Submit for confirmed USD quote`
                    : `${
                        quotation.isUsdConversion && quotation.pricePerPersonUsd !== null
                          ? formatBaliUsd(quotation.pricePerPersonUsd)
                          : formatBaliInr(quotation.pricePerPersonInr)
                      } per adult • ${bookingType} • ${quotation.pricingDisclaimer}`}
                </p>
              </div>

              {/* Persistent Selected Departure & Breakdown */}
              <div className="p-5 sm:p-6 space-y-4 border-b border-[#E6E1D6] bg-[#FBF9F5]">
                <div className="space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Selected Bali Departure
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Travel Month</span>
                    <span className="font-semibold text-[#0F2942]">
                      {activeMonthCard.monthYear}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Departure Date</span>
                    <span className="font-semibold text-[#0F2942]">
                      {quotation.selectedDepartureDateDisplay}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Duration &amp; Route</span>
                    <span className="font-semibold text-[#0F2942]">
                      {selectedDeparture.durationCode} • {selectedDeparture.sector}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Airline</span>
                    <span className="font-semibold text-[#0F2942]">
                      {selectedDeparture.airline}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6E1D6] space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Selected Hotel Option {selectedHotelOption.optionNumber}
                  </div>
                  <div className="text-[#0F2942] font-semibold">
                    {selectedHotelOption.kutaStay.nights}N Kuta:{' '}
                    {selectedHotelOption.kutaStay.hotelName}
                    <span className="block font-normal text-[#5A6B7C]">
                      {selectedHotelOption.kutaStay.roomCategory}
                    </span>
                  </div>
                  <div className="text-[#0F2942] font-semibold pt-1">
                    {selectedHotelOption.secondStay.nights}N {selectedHotelOption.secondLocation}:{' '}
                    {selectedHotelOption.secondStay.hotelName}
                    <span className="block font-normal text-[#5A6B7C]">
                      {selectedHotelOption.secondStay.roomCategory}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6E1D6] space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Traveller &amp; Price Summary
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Travellers</span>
                    <span className="font-semibold text-[#0F2942]">
                      {adultsCount}A
                      {childrenCount > 0 ? ` + ${childrenCount}C` : ''}
                      {infantsCount > 0 ? ` + ${infantsCount}I` : ''} • {roomsCount} Room(s)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Price per adult</span>
                    <span className="font-semibold text-[#0F2942]">
                      {displayBaliCardPrice(quotation.pricePerPersonInr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5A6B7C]">Adult estimated total</span>
                    <span className="font-semibold text-[#0F2942]">
                      {displayBaliCardPrice(quotation.adultEstimatedTotalInr)}
                    </span>
                  </div>
                  {quotation.hasChildrenRequiringQuote && (
                    <div className="flex items-center justify-between text-amber-800">
                      <span>Children ({childrenCount})</span>
                      <span className="font-semibold">Confirmed quote required</span>
                    </div>
                  )}
                  {quotation.hasInfantsRequiringQuote && (
                    <div className="flex items-center justify-between text-sky-800">
                      <span>Infants ({infantsCount})</span>
                      <span className="font-semibold">Confirmed quote required</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-[#E6E1D6] text-sm font-bold text-[#0F2942]">
                    <span>Estimated Total</span>
                    <span className="text-[#0F766E]">
                      {displayBaliCardPrice(quotation.estimatedTotalInr)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Customer Enquiry Form */}
              <form onSubmit={handleSubmitEnquiry} className="p-5 sm:p-6 space-y-3.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">
                  Customer Details &amp; Quotation Request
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
                    className="w-full rounded-xl border border-[#DCE2E8] px-3.5 py-2.5 text-sm text-[#0F2942] focus:border-[#0F766E] focus:outline-none"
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
                    className="w-full rounded-xl border border-[#DCE2E8] px-3.5 py-2.5 text-sm text-[#0F2942] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    WhatsApp / Mobile Number *
                  </label>
                  <CountryPhoneInput
                    countryCode={phoneCountryCode}
                    phoneNumber={phoneNumber}
                    onCountryCodeChange={setPhoneCountryCode}
                    onPhoneNumberChange={setPhoneNumber}
                    required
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
                    className="w-full py-3 px-4 rounded-xl bg-[#0B3B44] hover:bg-[#0F2942] disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-sm"
                  >
                    {submitting ? 'Submitting Request...' : 'Request Confirmed Quotation'}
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
                  <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" />
                  <span>{quotation.pricingDisclaimer} • Not a final confirmed booking price</span>
                </div>
              </form>
            </div>
          </aside>
        </div>

        {/* Similar Tours */}
        {similarTours.length > 0 && (
          <section className="mt-14 pt-10 border-t border-[#E6E1D6]">
            <div className="mb-6">
              <span className="text-xs font-bold uppercase tracking-widest text-[#0F766E] block mb-1">
                Explore More
              </span>
              <h2 className="font-headline text-2xl font-bold text-[#0F2942]">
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
              {quotation.selectedDepartureDateDisplay} • {displayBaliCardPrice(quotation.pricePerPersonInr)}
              /adult
            </div>
            <div className="text-base font-bold text-[#0F2942]">
              {displayBaliCardPrice(quotation.estimatedTotalInr)}{' '}
              <span className="text-[11px] font-normal text-[#64748B]">Est.</span>
            </div>
          </div>
          <a
            href="#bali-enquiry-form"
            className="px-4 py-2.5 rounded-xl bg-[#0B3B44] text-white text-xs font-semibold shrink-0"
          >
            Request Quote
          </a>
        </div>
      </div>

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
