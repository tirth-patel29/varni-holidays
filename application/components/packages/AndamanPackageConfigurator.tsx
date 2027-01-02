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
  Ship,
} from 'lucide-react';
import {
  ANDAMAN_BLACKOUT_END,
  ANDAMAN_BLACKOUT_START,
  ANDAMAN_EXCLUSIONS,
  ANDAMAN_HOTEL_CATEGORIES,
  ANDAMAN_INCLUSIONS,
  ANDAMAN_ITINERARIES,
  ANDAMAN_NOTES,
  ANDAMAN_PACKAGE_SLUG,
  ANDAMAN_VALIDITY_END,
  ANDAMAN_VALIDITY_START,
  calculateAndamanQuotation,
  type AndamanHotelCategoryId,
  type AndamanItineraryId,
  type AndamanRateRow,
} from '@/lib/pricing/andaman';
import PackageRouteMap, { type RouteMapNode } from '@/components/packages/PackageRouteMap';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import { submitPackageEnquiry } from '@/app/actions/enquiries';
import { COMPANY_CONTACT } from '@/lib/config/contact';

interface AndamanPackageConfiguratorProps {
  initialMaxPaxLimit?: number;
  initialMatrixOverride?: Partial<
    Record<AndamanItineraryId, Partial<Record<AndamanHotelCategoryId, AndamanRateRow>>>
  >;
}

const ANDAMAN_MAP_NODES: RouteMapNode[] = [
  {
    id: 'port-blair',
    label: 'Port Blair',
    sublabel: 'Arrival & departure hub • Cellular Jail, Light & Sound Show, Aberdeen Bazaar.',
    xPercent: 24,
    yPercent: 68,
    nightsLabel: 'Start / End',
    highlights: ['Cellular Jail National Memorial', 'Corbyn’s Cove / City Harbour'],
  },
  {
    id: 'ross-north-bay',
    label: 'Ross & North Bay',
    sublabel: 'Day excursion by sharing boat from Port Blair harbour.',
    xPercent: 36,
    yPercent: 48,
    nightsLabel: 'Day Trip',
    highlights: ['Ross Island Heritage Ruins', 'North Bay Coral Reefs'],
  },
  {
    id: 'havelock',
    label: 'Havelock Island',
    sublabel: 'Swaraj Dweep • Radhanagar Beach, Kalapathar, optional Elephant Beach.',
    xPercent: 72,
    yPercent: 34,
    nightsLabel: '1–2 Nights',
    highlights: ['Radhanagar Beach (Sunset)', 'Kalapathar Beach', 'Optional Elephant Beach'],
  },
  {
    id: 'neil',
    label: 'Neil Island',
    sublabel: 'Shaheed Dweep (included in Packages 02, 04 & 05) • Subject to ferry & weather.',
    xPercent: 76,
    yPercent: 66,
    nightsLabel: '1 Night (Pkg 2/4/5)',
    highlights: ['Bharatpur Beach', 'Natural Bridge', 'Laxmanpur Sunset'],
  },
];

export default function AndamanPackageConfigurator({
  initialMaxPaxLimit = 7,
  initialMatrixOverride,
}: AndamanPackageConfiguratorProps) {
  const [itineraryId, setItineraryId] = useState<AndamanItineraryId>('pkg-1');
  const [hotelCategoryId, setHotelCategoryId] = useState<AndamanHotelCategoryId>('DELUXE');
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenWithBedCount, setChildrenWithBedCount] = useState<number>(0);
  const [childrenNoBedCount, setChildrenNoBedCount] = useState<number>(0);
  const [infantsCount, setInfantsCount] = useState<number>(0);
  const [childAgesText, setChildAgesText] = useState<string>('');
  const [travelDate, setTravelDate] = useState<string>('');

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
      calculateAndamanQuotation(
        {
          itineraryId,
          hotelCategoryId,
          adultsCount,
          childrenWithBedCount,
          childrenNoBedCount,
          infantsCount,
          childAges: parsedChildAges,
          travelDate,
          maxPaxLimit: initialMaxPaxLimit,
        },
        initialMatrixOverride
      ),
    [
      itineraryId,
      hotelCategoryId,
      adultsCount,
      childrenWithBedCount,
      childrenNoBedCount,
      infantsCount,
      parsedChildAges,
      travelDate,
      initialMaxPaxLimit,
      initialMatrixOverride,
    ]
  );

  const activeMapEdges = useMemo<Array<[string, string]>>(() => {
    if (quote.itinerary.includesNeilIsland) {
      return [
        ['port-blair', 'ross-north-bay'],
        ['port-blair', 'havelock'],
        ['havelock', 'neil'],
        ['neil', 'port-blair'],
      ];
    }
    return [
      ['port-blair', 'ross-north-bay'],
      ['port-blair', 'havelock'],
      ['havelock', 'port-blair'],
    ];
  }, [quote.itinerary.includesNeilIsland]);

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
      const hotelsSummary = [
        `PB: ${quote.hotelCategory.portBlairHotel}`,
        `HL: ${quote.hotelCategory.havelockHotel}`,
        quote.itinerary.includesNeilIsland ? `Neil: ${quote.hotelCategory.neilHotel}` : null,
      ]
        .filter(Boolean)
        .join(' | ');

      const res = await submitPackageEnquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        phoneCountryCode,
        phoneNumber: phoneNumber.trim(),
        packageSlug: ANDAMAN_PACKAGE_SLUG,
        packageTitle: `Discover Andaman — ${quote.itinerary.code} (${quote.itinerary.durationLabel})`,
        destination: 'Port Blair, Havelock & Neil Island, Andaman',
        duration: `${quote.itinerary.durationNights}N/${quote.itinerary.durationDays}D`,
        hotelTier: quote.hotelCategory.categoryLabel,
        preferredHotelCategory: quote.hotelCategory.categoryLabel,
        preferredTransport: quote.vehicleLabel,
        configCode: `${quote.itinerary.id.toUpperCase()}-${quote.hotelCategory.categoryId}`,
        adultsCount: quote.adultsCount,
        childrenWithBedCount,
        childrenNoBedCount,
        infantsCount,
        childAges: parsedChildAges,
        roomsCount: quote.roomsCount,
        preferredTravelDate: travelDate || undefined,
        departureCity: 'Port Blair',
        bookingType: quote.bookingType,
        customerCategory: 'INDIAN_RESIDENT',
        currency: 'INR',
        selectedUnitPrice: quote.effectivePerPersonInr ?? undefined,
        selectedHotelsSummary: hotelsSummary,
        enquirySource: 'ANDAMAN_CONFIGURATOR',
        specialRequests: specialRequests.trim() || undefined,
        whatsappConsent,
      } as any);

      if (res.success && res.referenceId) {
        setSuccessData({
          referenceId: res.referenceId,
          message:
            res.message ||
            `Your Andaman Winter Package enquiry (${res.referenceId}) has been registered.`,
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
      {/* Hero */}
      <section className="relative bg-[#3A3C3E] text-white overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="/images/packages/andaman/radhanagar-beach.jpg"
            alt="Radhanagar Beach, Havelock Island, Andaman"
            className="w-full h-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#3A3C3E] via-[#3A3C3E]/65 to-[#3A3C3E]/35" />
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
              Andaman Winter Ready Series
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 text-white">
              Valid: 1 Oct 2026 – 31 Mar 2027
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 text-white">
              5 Itineraries • 6 Hotel Tiers • MAPAI
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
            Discover Andaman — Island Escape
          </h1>
          <p className="mt-3 max-w-2xl text-sm sm:text-base text-white/85 leading-relaxed">
            Explore Port Blair, Havelock Island, Neil Island, Ross Island &amp; North Bay with 5 flexible winter itineraries, 6 curated accommodation categories, private/sharing island ferries, and MAPAI meals.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs sm:text-sm text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#E9882A]" /> 4N/5D • 5N/6D • 6N/7D
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Ship className="w-4 h-4 text-[#E9882A]" /> Inter-Island Ferry + Ross &amp; North Bay Boat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-[#E9882A]" /> MAPAI (Breakfast &amp; Dinner)
            </span>
          </div>
        </div>
      </section>

      {/* Main Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* Authentic Destination Gallery */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { src: '/images/packages/andaman/cellular-jail.jpg', label: 'Cellular Jail, Port Blair' },
              { src: '/images/packages/andaman/radhanagar-beach.jpg', label: 'Radhanagar Beach, Havelock' },
              { src: '/images/packages/andaman/neil-island-bharatpur.jpg', label: 'Neil Island Beaches' },
              { src: '/images/packages/andaman/ross-island.jpg', label: 'Ross Island' },
            ].map((img) => (
              <div key={img.label} className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[#E5E8ED]">
                <img src={img.src} alt={img.label} className="w-full h-full object-cover" />
                <span className="absolute bottom-2 left-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold truncate">
                  {img.label}
                </span>
              </div>
            ))}
          </div>

          {/* 1. Select Itinerary Variation (5 Packages) */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#3A3C3E] mb-1">
              1. Choose Itinerary Variation (5 Options)
            </h2>
            <p className="text-xs text-[#64748B] mb-4">
              Pick-up &amp; Drop: Port Blair • Includes Ross &amp; North Bay sharing boat trip and island ferries.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ANDAMAN_ITINERARIES.map((it) => {
                const selected = it.id === itineraryId;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setItineraryId(it.id)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#E9882A] bg-[#FFF8F0] ring-2 ring-[#E9882A]/20'
                        : 'border-[#E5E8ED] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#E9882A]">
                        {it.code} • {it.durationLabel}
                      </span>
                      {it.includesNeilIsland && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#168653]">
                          + Neil Island
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[#3A3C3E] mt-1">{it.title}</div>
                    <div className="text-xs text-[#64748B] mt-1">{it.nightsSplit}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Select Hotel Category (6 Tiers) */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#3A3C3E] mb-1">
              2. Choose Accommodation Category (6 Tiers)
            </h2>
            <p className="text-xs text-[#64748B] mb-4">
              Exact source-listed properties (or similar class) for {quote.itinerary.code}.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
              {ANDAMAN_HOTEL_CATEGORIES.map((cat) => {
                const selected = cat.categoryId === hotelCategoryId;
                const previewRate = calculateAndamanQuotation(
                  { itineraryId, hotelCategoryId: cat.categoryId, adultsCount: 2 },
                  initialMatrixOverride
                ).rateRow.pax2Sedan;
                return (
                  <button
                    key={cat.categoryId}
                    type="button"
                    onClick={() => setHotelCategoryId(cat.categoryId)}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#E9882A] bg-[#FFF8F0] ring-2 ring-[#E9882A]/20'
                        : 'border-[#E5E8ED] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-[#64748B]">{cat.packageNumberLabel}</div>
                    <div className="text-sm font-extrabold text-[#3A3C3E]">{cat.categoryLabel}</div>
                    <div className="text-xs font-bold text-[#E9882A] mt-1">
                      From ₹{previewRate.toLocaleString('en-IN')}/pp
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Category Hotels Table */}
            <div className="bg-[#F8FAFC] border border-[#E5E8ED] rounded-xl p-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#3A3C3E] mb-2.5 flex items-center gap-1.5">
                <BedDouble className="w-4 h-4 text-[#E9882A]" />
                Hotels for {quote.hotelCategory.categoryLabel} ({quote.itinerary.durationLabel})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white p-3 rounded-lg border border-[#E5E8ED]">
                  <div className="text-[10px] font-bold uppercase text-[#64748B]">
                    Port Blair ({quote.itinerary.portBlairNightsFirst}N + {quote.itinerary.portBlairNightsLast}N)
                  </div>
                  <div className="font-bold text-[#3A3C3E] mt-1">{quote.hotelCategory.portBlairHotel}</div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-[#E5E8ED]">
                  <div className="text-[10px] font-bold uppercase text-[#64748B]">
                    Havelock ({quote.itinerary.havelockNights}N)
                  </div>
                  <div className="font-bold text-[#3A3C3E] mt-1">{quote.hotelCategory.havelockHotel}</div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-[#E5E8ED]">
                  <div className="text-[10px] font-bold uppercase text-[#64748B]">
                    Neil Island ({quote.itinerary.includesNeilIsland ? `${quote.itinerary.neilNights}N` : 'Not in Itinerary'})
                  </div>
                  <div className="font-bold text-[#3A3C3E] mt-1">
                    {quote.itinerary.includesNeilIsland ? quote.hotelCategory.neilHotel : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Rate Matrix Snapshot for Selected Itinerary & Category */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#3A3C3E] mb-3">
              Verified Source Rate Table — {quote.itinerary.code} • {quote.hotelCategory.categoryLabel}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[520px]">
                <thead className="bg-[#F8FAFC] text-[#64748B] uppercase text-[11px] border-b border-[#E5E8ED]">
                  <tr>
                    <th className="px-3 py-2.5">Rate Category</th>
                    <th className="px-3 py-2.5">Vehicle / Occupancy</th>
                    <th className="px-3 py-2.5 text-right">Nett INR Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Minimum 2 Pax (Per Person)</td>
                    <td className="px-3 py-2.5">AC Sedan (1 Room)</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.pax2Sedan.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Minimum 4 Pax (Per Person)</td>
                    <td className="px-3 py-2.5">AC Xylo / Similar (2 Rooms)</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.pax4Xylo.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Minimum 6 Pax (Per Person)</td>
                    <td className="px-3 py-2.5">AC Xylo / Similar (3 Rooms)</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.pax6Xylo.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Extra Adult With Bed</td>
                    <td className="px-3 py-2.5">Extra Mattress</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.exAdultWithBed.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Extra Child With Bed (5–11 yrs)</td>
                    <td className="px-3 py-2.5">Extra Mattress</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.exChildWithBed.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Extra Child Without Bed (5–11 yrs)</td>
                    <td className="px-3 py-2.5">Sharing Parent Bed</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.exChildWithoutBed.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold">Child Below 5 Years</td>
                    <td className="px-3 py-2.5">With Ferry / Transfers</td>
                    <td className="px-3 py-2.5 text-right font-bold">₹{quote.rateRow.childBelow5.toLocaleString('en-IN')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Andaman Island Route Map */}
          <PackageRouteMap
            title="Andaman Island Route Map"
            subtitle={quote.itinerary.nightsSplit}
            nodes={ANDAMAN_MAP_NODES}
            edges={activeMapEdges}
            themeBg="from-[#EFF8FF] via-[#F0FDF4] to-[#FFF8F0]"
            disclaimer="Inter-island ferry routes are subject to weather conditions, sea state, and private/government ferry seat availability."
          />

          {/* Day-wise Itinerary */}
          <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#3A3C3E] mb-4">
              Day-Wise Schedule — {quote.itinerary.code} ({quote.itinerary.durationLabel})
            </h2>
            <div className="space-y-3.5">
              {quote.itinerary.days.map((d) => (
                <div key={d.day} className="p-4 rounded-xl border border-[#E5E8ED] bg-[#FAFBFD]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#E9882A]">
                      Day {d.day} • {d.location}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E5E8ED]">
                      {d.meals}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#3A3C3E]">{d.title}</h3>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">{d.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Inclusions, Exclusions & Andaman Conditions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E5E8ED] rounded-2xl p-5 shadow-xs">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#168653] mb-3 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Andaman Inclusions
              </h3>
              <ul className="space-y-2 text-xs text-[#334155]">
                {ANDAMAN_INCLUSIONS.map((item) => (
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
                {ANDAMAN_EXCLUSIONS.map((item) => (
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
              <AlertTriangle className="w-4 h-4 text-[#E9882A]" /> Important Andaman Conditions &amp; Restrictions
            </h3>
            <ul className="space-y-1.5 text-xs text-[#475569] list-disc pl-5">
              {ANDAMAN_NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Sticky Sidebar Configurator */}
        <div className="lg:col-span-1">
          <div className="sticky top-20 bg-white border border-[#E5E8ED] rounded-2xl p-5 sm:p-6 shadow-md">
            <div className="pb-4 border-b border-[#E5E8ED]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E9882A]">
                {quote.itinerary.code} • {quote.hotelCategory.categoryLabel}
              </div>
              {quote.priceAvailable && quote.estimatedTotalInr !== null ? (
                <>
                  <div className="text-3xl font-extrabold text-[#3A3C3E] mt-1">
                    ₹{quote.estimatedTotalInr.toLocaleString('en-IN')}
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    {quote.adultsCount} Adults{quote.childrenCount > 0 ? ` + ${quote.childrenCount} Child(ren)` : ''}{quote.infantsCount > 0 ? ` + ${quote.infantsCount} Child <5y` : ''} • {quote.roomsCount} Room(s) • {quote.vehicleLabel}
                  </div>
                </>
              ) : (
                <div className="text-2xl font-extrabold text-[#3A3C3E] mt-1">
                  Custom Quotation Required
                </div>
              )}

              {quote.confirmationReasons.length > 0 && (
                <div className="mt-2.5 space-y-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  {quote.confirmationReasons.map((r) => (
                    <div key={r}>• {r}</div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Adults
                  </label>
                  <select
                    value={adultsCount}
                    onChange={(e) => setAdultsCount(Number(e.target.value))}
                    className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Adult' : 'Adults'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Child &lt;5 yrs
                  </label>
                  <select
                    value={infantsCount}
                    onChange={(e) => setInfantsCount(Number(e.target.value))}
                    className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold"
                  >
                    {[0, 1, 2, 3].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Child With Bed (5–11y)
                  </label>
                  <select
                    value={childrenWithBedCount}
                    onChange={(e) => setChildrenWithBedCount(Number(e.target.value))}
                    className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold"
                  >
                    {[0, 1, 2, 3].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Child No Bed (5–11y)
                  </label>
                  <select
                    value={childrenNoBedCount}
                    onChange={(e) => setChildrenNoBedCount(Number(e.target.value))}
                    className="w-full h-10 px-2.5 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold"
                  >
                    {[0, 1, 2, 3].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(childrenWithBedCount + childrenNoBedCount + infantsCount) > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                    Child Ages (e.g. 4, 8)
                  </label>
                  <input
                    type="text"
                    value={childAgesText}
                    onChange={(e) => setChildAgesText(e.target.value)}
                    placeholder="Comma-separated child ages"
                    className="w-full h-10 px-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1">
                  Travel Date (Valid {ANDAMAN_VALIDITY_START} to {ANDAMAN_VALIDITY_END})
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    min={ANDAMAN_VALIDITY_START}
                    max={ANDAMAN_VALIDITY_END}
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg"
                  />
                </div>
                <p className="text-[10px] text-[#64748B] mt-1">
                  Blackout: {ANDAMAN_BLACKOUT_START} to {ANDAMAN_BLACKOUT_END} • Max {initialMaxPaxLimit} pax per booking
                </p>
              </div>

              <div className="h-9 px-3 flex items-center justify-between text-xs bg-[#F8FAFC] border border-[#E5E8ED] rounded-lg font-semibold">
                <span>
                  <Users className="w-3.5 h-3.5 inline mr-1 text-[#E9882A]" />
                  {quote.roomsCount} Room(s)
                </span>
                <span>
                  <Car className="w-3.5 h-3.5 inline mr-1 text-[#E9882A]" />
                  {quote.vehicleLabel}
                </span>
              </div>

              <div className="pt-2 border-t border-[#E5E8ED] space-y-2.5">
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
                  placeholder="Special requests (ferry preference, honeymoon/family notes)..."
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
                  ? 'Request Andaman Quotation'
                  : 'Request Custom Quotation'}
              </button>

              <div className="pt-2 flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#168653]" /> Winter Ready Source Rates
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
