'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Clock,
  Users,
  Car,
  Utensils,
  BedDouble,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  ArrowLeft,
  ShieldCheck,
  Phone,
} from 'lucide-react';
import {
  AYODHYA_EXCLUSIONS,
  AYODHYA_HOTELS,
  AYODHYA_INCLUSIONS,
  AYODHYA_ITINERARY,
  AYODHYA_NOTES,
  AYODHYA_PACKAGE_SLUG,
  AYODHYA_PRICING_TIERS,
  AYODHYA_TRIP_ID,
  calculateAyodhyaQuotation,
} from '@/lib/pricing/ayodhya';
import PackageRouteMap, { type RouteMapNode } from '@/components/packages/PackageRouteMap';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import { submitPackageEnquiry } from '@/app/actions/enquiries';
import { COMPANY_CONTACT } from '@/lib/config/contact';

const AYODHYA_ROUTE_NODES: RouteMapNode[] = [
  {
    id: 'ayodhya',
    label: 'Ayodhya',
    sublabel: 'Night 1 • Arrival & local darshan (Krinoscco.Ira by Orchid / Similar, 4★ MAP).',
    xPercent: 20,
    yPercent: 28,
    nightsLabel: '1 Night',
    highlights: ['Shri Ram Janmbhoomi Mandir', 'Hanuman Garhi', 'Sarayu River Ghats'],
  },
  {
    id: 'chhapaiya',
    label: 'Chhapaiya',
    sublabel: 'Day 2 en-route stop • Sacred birthplace of Bhagwan Swaminarayan.',
    xPercent: 44,
    yPercent: 24,
    nightsLabel: 'En-route',
    highlights: ['Swaminarayan Temple Chhapaiya', 'Narayan Sarovar'],
  },
  {
    id: 'prayagraj',
    label: 'Prayagraj',
    sublabel: 'Day 2 en-route stop • Holy confluence of Ganga, Yamuna & Saraswati.',
    xPercent: 58,
    yPercent: 64,
    nightsLabel: 'En-route',
    highlights: ['Triveni Sangam', 'Bade Hanuman Ji Temple'],
  },
  {
    id: 'varanasi',
    label: 'Varanasi',
    sublabel: 'Nights 2 & 3 • Kashi sightseeing & Ganga Aarti (Castillo / The Fern / Similar, 4★ MAP).',
    xPercent: 84,
    yPercent: 60,
    nightsLabel: '2 Nights',
    highlights: ['Kashi Vishwanath Corridor', 'Dashashwamedh Ghat Ganga Aarti', 'Departure Transfer'],
  },
];

export default function AyodhyaPackageConfigurator() {
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [childAgesText, setChildAgesText] = useState<string>('');
  const [travelDate, setTravelDate] = useState<string>('');
  const [hotelPreference, setHotelPreference] = useState<string>('4 Star (Krinoscco.Ira / Castillo / The Fern or Similar)');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{ referenceId: string; message: string } | null>(null);

  const parsedChildAges = useMemo(() => {
    if (!childAgesText.trim()) return [];
    return childAgesText
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 17);
  }, [childAgesText]);

  const quote = useMemo(
    () =>
      calculateAyodhyaQuotation({
        adultsCount,
        childrenCount,
        childAges: parsedChildAges,
        travelDate,
      }),
    [adultsCount, childrenCount, parsedChildAges, travelDate]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!fullName.trim() || fullName.trim().length < 2) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setSubmitError('Please enter a valid email address.');
      return;
    }
    if (!phoneNumber.trim() || phoneNumber.trim().length < 5) {
      setSubmitError('Please enter your mobile / WhatsApp number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPackageEnquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        phoneCountryCode,
        phoneNumber: phoneNumber.trim(),
        packageSlug: AYODHYA_PACKAGE_SLUG,
        packageTitle: 'Sacred Ayodhya & Varanasi Journey (3N/4D)',
        destination: 'Ayodhya & Varanasi, Uttar Pradesh',
        duration: '3N/4D',
        hotelTier: hotelPreference,
        preferredHotelCategory: '4 Star (MAP)',
        preferredTransport: quote.vehicleType,
        configCode: quote.matchedTier ? `AV-${quote.adultsCount}PAX` : `AV-CUSTOM-${quote.adultsCount}PAX`,
        adultsCount: quote.adultsCount,
        childrenWithBedCount: childrenCount,
        childrenNoBedCount: 0,
        infantsCount: 0,
        childAges: parsedChildAges,
        roomsCount: Math.max(1, Math.ceil(quote.adultsCount / 2)),
        preferredTravelDate: travelDate || undefined,
        departureCity: 'Ayodhya',
        bookingType: quote.bookingType,
        customerCategory: 'INDIAN_RESIDENT',
        currency: 'INR',
        selectedUnitPrice: quote.pricePerPersonInr ?? undefined,
        selectedHotelsSummary: '1N Ayodhya (Krinoscco.Ira by Orchid / Similar) + 2N Varanasi (Castillo / The Fern / Similar)',
        enquirySource: 'AYODHYA_CONFIGURATOR',
        specialRequests: specialRequests.trim() || undefined,
        whatsappConsent,
      } as any);

      if (res.success && res.referenceId) {
        setSuccessData({
          referenceId: res.referenceId,
          message:
            res.message ||
            `Your Ayodhya & Varanasi enquiry (${res.referenceId}) has been registered.`,
        });
      } else {
        setSubmitError(res.error || 'Unable to submit enquiry. Please try again.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#3A3C3E]">
      {/* Hero Section */}
      <section className="relative bg-[#3A3C3E] text-white overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="/images/packages/ayodhya/ram-mandir-ayodhya.jpg"
            alt="Shri Ram Janmbhoomi Mandir, Ayodhya"
            className="w-full h-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#3A3C3E] via-[#3A3C3E]/70 to-[#3A3C3E]/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <Link
            href="/packages"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-[#E9882A] mb-5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to All Packages
          </Link>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#E9882A] text-white">
              Uttar Pradesh Pilgrimage
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 text-white backdrop-blur-xs">
              Trip ID: {AYODHYA_TRIP_ID}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 text-white backdrop-blur-xs">
              4 Star Hotels • MAP Meals
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
            Sacred Ayodhya &amp; Varanasi Journey
          </h1>
          <p className="mt-3 max-w-2xl text-sm sm:text-base text-white/85 leading-relaxed">
            3 Nights / 4 Days curated spiritual itinerary covering Ayodhya (1 Night) and Varanasi (2 Nights) via Chhapaiya &amp; Prayagraj Sangam with 4-star stays and private AC transportation.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs sm:text-sm text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#E9882A]" /> 3 Nights / 4 Days
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#E9882A]" /> Ayodhya • Chhapaiya • Prayagraj • Varanasi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-[#E9882A]" /> MAP (Breakfast &amp; Dinner)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-[#E9882A]" /> 4★ Hotels
            </span>
          </div>
        </div>
      </section>

      {/* Main Content + Sticky Enquiry Sidebar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-8">
          {/* Destination Photo Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#E5E8ED]">
              <img
                src="/images/packages/ayodhya/ram-mandir-ayodhya.jpg"
                alt="Ram Mandir, Ayodhya"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold">
                Ayodhya
              </span>
            </div>
            <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#E5E8ED]">
              <img
                src="/images/packages/ayodhya/prayagraj-sangam.jpg"
                alt="Triveni Sangam, Prayagraj"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold">
                Prayagraj Sangam
              </span>
            </div>
            <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#E5E8ED] col-span-2 sm:col-span-1">
              <img
                src="/images/packages/ayodhya/varanasi-ganga-aarti.jpg"
                alt="Ganga Aarti at Dashashwamedh Ghat, Varanasi"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold">
                Varanasi Ganga Aarti
              </span>
            </div>
          </div>

          {/* Passenger-Based Source Pricing Tiers */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#3A3C3E]">
                  Published Source Pricing (INR Per Person)
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Select a supported adult tier below or enter custom requirements in the enquiry panel.
                </p>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FFF4E8] text-[#C26612]">
                Source INR Rates
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {AYODHYA_PRICING_TIERS.map((tier) => {
                const isSelected = adultsCount === tier.adultsCount && childrenCount === 0;
                return (
                  <button
                    key={tier.adultsCount}
                    type="button"
                    onClick={() => {
                      setAdultsCount(tier.adultsCount);
                      setChildrenCount(0);
                    }}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#E9882A] bg-[#FFF8F0] ring-2 ring-[#E9882A]/20'
                        : 'border-[#E5E8ED] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#64748B]">
                      <span>{tier.adultsCount} Adults</span>
                      <Users className="w-3.5 h-3.5 text-[#E9882A]" />
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-[#3A3C3E]">
                      ₹{tier.ratePerPersonInr.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-[#64748B]">per person</div>
                    <div className="mt-2 pt-2 border-t border-[#F1F5F9] text-[11px] font-semibold text-[#3A3C3E] flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-[#E9882A] shrink-0" />
                      <span>{tier.vehicleType}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4-Star Hotel Accommodation */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#3A3C3E] mb-4 flex items-center gap-2">
              <BedDouble className="w-5 h-5 text-[#E9882A]" />
              4-Star Accommodation Details
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[540px]">
                <thead className="bg-[#F8FAFC] text-[#64748B] uppercase text-[11px] border-b border-[#E5E8ED]">
                  <tr>
                    <th className="px-3 py-2.5">Stay</th>
                    <th className="px-3 py-2.5">City</th>
                    <th className="px-3 py-2.5">Hotel (4 Star)</th>
                    <th className="px-3 py-2.5">Room &amp; Meal Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {AYODHYA_HOTELS.map((h) => (
                    <tr key={h.city}>
                      <td className="px-3 py-3 font-semibold text-[#3A3C3E]">
                        {h.nights}
                        <div className="text-[10px] text-[#64748B] font-normal">{h.sourceDateLabel}</div>
                      </td>
                      <td className="px-3 py-3 font-bold text-[#3A3C3E]">{h.city}</td>
                      <td className="px-3 py-3 font-semibold text-[#153650]">{h.hotelName}</td>
                      <td className="px-3 py-3 text-[#475569]">
                        {h.roomType} • <span className="font-semibold text-[#3A3C3E]">{h.mealPlan}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Route Map */}
          <PackageRouteMap
            title="Sacred Uttar Pradesh Route Map"
            subtitle="Ayodhya → Chhapaiya → Prayagraj → Varanasi"
            nodes={AYODHYA_ROUTE_NODES}
            edges={[
              ['ayodhya', 'chhapaiya'],
              ['chhapaiya', 'prayagraj'],
              ['prayagraj', 'varanasi'],
            ]}
            disclaimer="Geographical route illustration showing sequence of stops. Actual driving time depends on traffic and temple darshan schedules."
          />

          {/* Day-wise Itinerary */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#3A3C3E] mb-4">
              Day-Wise Itinerary (3 Nights / 4 Days)
            </h2>
            <div className="space-y-4">
              {AYODHYA_ITINERARY.map((day) => (
                <div
                  key={day.day}
                  className="p-4 rounded-xl border border-[#E5E8ED] bg-[#FAFBFD]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#E9882A]">
                      {day.sourceLabel}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E5E8ED] text-[#3A3C3E]">
                      Meals: {day.meals}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#3A3C3E]">{day.title}</h3>
                  <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">{day.description}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {day.highlights.map((hl) => (
                      <span
                        key={hl}
                        className="text-[11px] px-2 py-0.5 rounded bg-white border border-[#E5E8ED] text-[#475569]"
                      >
                        {hl}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Inclusions, Exclusions & Important Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 shadow-xs">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#168653] mb-3 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Inclusions
              </h3>
              <ul className="space-y-2 text-xs text-[#334155]">
                {AYODHYA_INCLUSIONS.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#168653] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 shadow-xs">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#D54747] mb-3 flex items-center gap-1.5">
                <XCircle className="w-4 h-4" /> Exclusions
              </h3>
              <ul className="space-y-2 text-xs text-[#334155]">
                {AYODHYA_EXCLUSIONS.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-[#D54747] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-[#FFFBF5] border border-[#F3D4B0] rounded-2xl p-5">
            <h3 className="text-sm font-extrabold text-[#3A3C3E] mb-2.5 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#E9882A]" /> Important Source Notes
            </h3>
            <ul className="space-y-1.5 text-xs text-[#475569] list-disc pl-5">
              {AYODHYA_NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right Sticky Configurator & Enquiry Card */}
        <div className="lg:col-span-1">
          <div className="sticky top-20 bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-md">
            <div className="pb-4 border-b border-[#E5E8ED]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E9882A]">
                {quote.priceAvailable ? 'Estimated Package Total' : 'Custom Quotation'}
              </div>
              {quote.priceAvailable && quote.estimatedTotalInr !== null ? (
                <>
                  <div className="text-3xl font-extrabold text-[#3A3C3E] mt-1">
                    ₹{quote.estimatedTotalInr.toLocaleString('en-IN')}
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    ₹{quote.pricePerPersonInr?.toLocaleString('en-IN')}/person × {quote.adultsCount} Adults • {quote.vehicleType}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-2xl font-extrabold text-[#3A3C3E] mt-1">
                    Price on Request
                  </div>
                  <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5 mt-2">
                    {quote.confirmationReason}
                  </div>
                </>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Adults
                  </label>
                  <select
                    value={adultsCount}
                    onChange={(e) => setAdultsCount(Number(e.target.value))}
                    className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold text-[#3A3C3E]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Adult' : 'Adults'}
                        {[2, 4, 6, 8].includes(n) ? ' (Source Tier)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Children
                  </label>
                  <select
                    value={childrenCount}
                    onChange={(e) => setChildrenCount(Number(e.target.value))}
                    className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold text-[#3A3C3E]"
                  >
                    {[0, 1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Child' : 'Children'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {childrenCount > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Child Ages (comma-separated, e.g. 6, 9)
                  </label>
                  <input
                    type="text"
                    value={childAgesText}
                    onChange={(e) => setChildAgesText(e.target.value)}
                    placeholder="e.g. 6, 9"
                    className="w-full h-10 px-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                  Vehicle Configuration
                </label>
                <div className="h-10 px-3 flex items-center justify-between text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold text-[#3A3C3E]">
                  <span>{quote.vehicleType}</span>
                  <Car className="w-4 h-4 text-[#E9882A]" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                  Preferred Travel Date
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                  Hotel Preference
                </label>
                <select
                  value={hotelPreference}
                  onChange={(e) => setHotelPreference(e.target.value)}
                  className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                >
                  <option value="4 Star (Krinoscco.Ira / Castillo / The Fern or Similar)">
                    4 Star (Krinoscco.Ira &amp; Castillo / The Fern)
                  </option>
                  <option value="4 Star Upgrade / Custom Request">
                    4 Star Upgrade / Custom Request
                  </option>
                </select>
              </div>

              <div className="pt-2 border-t border-[#E5E8ED] space-y-3">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name *"
                  className="w-full h-10 px-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address *"
                  className="w-full h-10 px-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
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
                  placeholder="Special requests (e.g. senior citizen assistance, darshan timing)..."
                  className="w-full p-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                />
                <label className="flex items-start gap-2 text-[11px] text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappConsent}
                    onChange={(e) => setWhatsappConsent(e.target.checked)}
                    className="mt-0.5 accent-[#E9882A]"
                  />
                  <span>
                    I agree to receive enquiry updates and quotations from Varni Holidays via WhatsApp.
                  </span>
                </label>
              </div>

              {submitError && (
                <div className="p-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#E9882A] hover:bg-[#D4771F] text-white font-bold text-sm rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Submitting Enquiry...'
                  : quote.priceAvailable
                  ? 'Request Confirmed Quotation'
                  : 'Request Custom Quotation'}
              </button>

              <div className="pt-2 flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#168653]" /> Official Source Tariff
                </span>
                <a
                  href={COMPANY_CONTACT.phone.tel}
                  className="inline-flex items-center gap-1 font-semibold text-[#3A3C3E] hover:text-[#E9882A]"
                >
                  <Phone className="w-3 h-3" /> {COMPANY_CONTACT.phone.display}
                </a>
              </div>
            </form>
          </div>
        </div>
      </section>

      {successData && (
        <EnquirySuccessModal
          isOpen={true}
          onClose={() => setSuccessData(null)}
          referenceId={successData.referenceId}
          customerName={fullName}
          message={successData.message}
          serviceType="Package"
        />
      )}
    </div>
  );
}
