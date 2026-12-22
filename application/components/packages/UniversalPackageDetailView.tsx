'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Hotel,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import WhatsAppConsentCheckbox from '@/components/WhatsAppConsentCheckbox';
import { submitPackageEnquiry } from '@/app/actions/enquiries';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import { getVariantDisplayPrice } from '@/lib/packages/schema';

interface UniversalPackageDetailViewProps {
  pkg: any;
  isAdminPreview?: boolean;
}

function formatPrice(amount: number | null, currency = 'INR') {
  if (amount === null || amount <= 0) return null;
  if (currency === 'INR') return `₹${amount.toLocaleString('en-IN')}`;
  return `${currency} ${amount.toLocaleString('en-US')}`;
}

export default function UniversalPackageDetailView({
  pkg,
  isAdminPreview = false,
}: UniversalPackageDetailViewProps) {
  const activeVariants = useMemo(
    () => (Array.isArray(pkg.variants) ? pkg.variants.filter((v: any) => v.isActive !== false) : []),
    [pkg.variants]
  );
  const defaultVariant =
    activeVariants.find((v: any) => v.isDefault) || activeVariants[0] || null;
  const [selectedVariantId, setSelectedVariantId] = useState<string>(defaultVariant?.id || '');
  const selectedVariant =
    activeVariants.find((v: any) => v.id === selectedVariantId) || defaultVariant;

  const activeDepartures = useMemo(
    () => (Array.isArray(pkg.departures) ? pkg.departures.filter((d: any) => d.isActive !== false) : []),
    [pkg.departures]
  );
  const [selectedDepartureId, setSelectedDepartureId] = useState<string>(
    activeDepartures[0]?.id || ''
  );
  const selectedDeparture =
    activeDepartures.find((d: any) => d.id === selectedDepartureId) || null;

  // Enquiry Form State
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [preferredTravelDate, setPreferredTravelDate] = useState(
    selectedDeparture?.departureDate || ''
  );
  const [preferredEndDate, setPreferredEndDate] = useState(
    selectedDeparture?.returnDate || ''
  );
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [childAgesText, setChildAgesText] = useState('');
  const [infantsCount, setInfantsCount] = useState(0);
  const [roomsCount, setRoomsCount] = useState(1);
  const [preferredHotelCategory, setPreferredHotelCategory] = useState('');
  const [preferredTransport, setPreferredTransport] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  const variantPrice = selectedVariant ? getVariantDisplayPrice(selectedVariant) : null;
  const effectivePrice =
    pkg.isEnquiryOnly
      ? null
      : selectedDeparture?.priceOverride && selectedDeparture.priceOverride > 0
      ? selectedDeparture.priceOverride
      : variantPrice ?? pkg.startingPrice ?? null;
  const formattedPrice = formatPrice(effectivePrice, selectedVariant?.currency || pkg.currency || 'INR');

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    const parsedChildAges = childAgesText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 17);
    try {
      const res = await submitPackageEnquiry({
        fullName,
        email,
        phoneCountryCode,
        phoneNumber,
        packageSlug: pkg.slug,
        packageTitle: pkg.title,
        destination: pkg.destination,
        variantId: selectedVariant?.id,
        variantName: selectedVariant?.name,
        departureId: selectedDeparture?.id,
        departureLabel:
          selectedDeparture?.label || selectedDeparture?.departureDate || undefined,
        duration: `${pkg.durationNights}N/${pkg.durationDays}D`,
        hotelTier: selectedVariant?.name || 'Standard',
        preferredHotelCategory: preferredHotelCategory || selectedVariant?.hotelCategory || undefined,
        preferredTransport: preferredTransport || selectedVariant?.transportType || undefined,
        adultsCount: Number(adultsCount) || 2,
        childrenWithBedCount: Number(childrenCount) || 0,
        childrenNoBedCount: 0,
        infantsCount: Number(infantsCount) || 0,
        childAges: parsedChildAges,
        roomsCount: Number(roomsCount) || 1,
        preferredTravelDate: preferredTravelDate || selectedDeparture?.departureDate || '',
        preferredEndDate: preferredEndDate || selectedDeparture?.returnDate || '',
        specialRequests,
        whatsappConsent,
      });

      if (!res.success || !res.referenceId) {
        setSubmitError(res.error || 'Could not submit enquiry. Please check your details.');
        return;
      }

      setSuccessRef(res.referenceId);
      setEnquiryOpen(false);
    } catch (err: any) {
      setSubmitError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const mergedInclusions =
    selectedVariant?.inclusions?.length > 0 ? selectedVariant.inclusions : pkg.inclusions || [];
  const mergedExclusions =
    selectedVariant?.exclusions?.length > 0 ? selectedVariant.exclusions : pkg.exclusions || [];

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#172B45]">
      {isAdminPreview && (
        <div className="bg-[#153650] text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold">
            ADMIN PREVIEW MODE — Status: <span className="text-[#E9B95E]">{pkg.status}</span>
          </span>
          <Link href={`/admin/packages/${pkg.id}/edit`} className="underline font-bold text-[#E9B95E]">
            ← Return to Package Builder
          </Link>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative bg-[#153650] text-white">
        <div className="absolute inset-0 opacity-35">
          <img
            src={pkg.heroImageUrl}
            alt={pkg.title}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
          <Link
            href="/packages"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E9B95E] hover:underline"
          >
            <ArrowLeft size={14} /> All Holiday Packages
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-end">
            <div className="lg:col-span-2 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <span className="px-2.5 py-1 bg-[#E9B95E] text-[#153650]">{pkg.category}</span>
                <span className="px-2.5 py-1 bg-white/15 text-white inline-flex items-center gap-1">
                  <MapPin size={12} /> {pkg.destination}
                </span>
                <span className="px-2.5 py-1 bg-white/15 text-white inline-flex items-center gap-1">
                  <Clock size={12} /> {pkg.durationNights} Nights / {pkg.durationDays} Days
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-serif font-bold leading-tight">{pkg.title}</h1>
              {pkg.shortDescription && (
                <p className="text-sm sm:text-base text-white/90 max-w-2xl">{pkg.shortDescription}</p>
              )}
              {pkg.locations?.length > 0 && (
                <p className="text-xs text-[#E9B95E] font-medium">
                  Route: {pkg.locations.join(' → ')}
                </p>
              )}
            </div>

            {/* Price & Enquiry Card */}
            <div className="bg-white text-[#172B45] p-5 shadow-lg border border-[#E5E8ED] space-y-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#718096]">
                  {selectedVariant ? `${selectedVariant.name} Package` : 'Package Tariff'}
                </div>
                {formattedPrice ? (
                  <div className="mt-1">
                    <span className="text-2xl font-bold text-[#153650]">{formattedPrice}</span>
                    <span className="text-xs text-[#718096] ml-1.5">
                      / {selectedVariant?.pricingMode?.replace(/_/g, ' ').toLowerCase() || 'person'}
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-lg font-bold text-[#153650]">
                    Custom Quote / Price on Request
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEnquiryOpen(true)}
                className="w-full py-3 bg-[#153650] hover:bg-[#1E4A6D] text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <Sparkles size={15} className="text-[#E9B95E]" />
                Enquire / Customize This Tour
              </button>

              {pkg.brochureUrl && (
                <a
                  href={pkg.brochureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 border border-[#CBD5E1] text-[#153650] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#F8FAFC]"
                >
                  <Download size={14} /> Download Brochure PDF
                </a>
              )}

              <div className="pt-2 border-t border-[#E5E8ED] text-xs text-[#4A5568] flex items-center justify-between">
                <span>Need quick help?</span>
                <a
                  href={COMPANY_CONTACT.phone.tel}
                  className="font-bold text-[#153650] inline-flex items-center gap-1"
                >
                  <Phone size={12} /> {COMPANY_CONTACT.phone.display}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Variant Selector & Comparison (only when >1 active variant) */}
        {activeVariants.length > 0 && (
          <section className="bg-white border border-[#E5E8ED] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-serif font-bold text-[#153650]">
                {activeVariants.length > 1
                  ? 'Compare & Choose Your Package Tier'
                  : 'Included Package Tier'}
              </h2>
              {selectedVariant && (
                <span className="text-xs font-bold px-2.5 py-1 bg-[#F4F8FB] border border-[#153650] text-[#153650]">
                  Selected: {selectedVariant.name}
                </span>
              )}
            </div>

            <div className={`grid grid-cols-1 ${activeVariants.length > 1 ? 'md:grid-cols-3' : 'max-w-md'} gap-4`}>
              {activeVariants.map((v: any) => {
                const isSelected = v.id === selectedVariant?.id;
                const vPrice = pkg.isEnquiryOnly ? null : getVariantDisplayPrice(v);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    aria-pressed={isSelected}
                    className={`text-left p-4 border transition-all ${
                      isSelected
                        ? 'border-[#153650] bg-[#F4F8FB] ring-1 ring-[#153650]'
                        : 'border-[#E5E8ED] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#153650]">{v.name}</span>
                      {vPrice ? (
                        <span className="font-mono font-bold text-sm text-[#168653]">
                          {formatPrice(vPrice, v.currency)}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-[#718096]">On Request</span>
                      )}
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-[#4A5568]">
                      {v.hotelCategory && <div>Hotels: {v.hotelCategory}</div>}
                      {v.roomType && <div>Room: {v.roomType}</div>}
                      {v.mealPlan && <div>Meals: {v.mealPlan}</div>}
                      {v.transportType && <div>Transport: {v.transportType}</div>}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeVariants.length > 1 && (
              <div className="overflow-x-auto border border-[#E5E8ED]">
                <table className="w-full text-left text-xs min-w-[540px]">
                  <thead className="bg-[#F8FAFC] text-[#153650] border-b border-[#E5E8ED]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Feature</th>
                      {activeVariants.map((v: any) => (
                        <th key={v.id} className="px-3 py-2.5 font-bold">
                          {v.name}
                          {v.id === selectedVariant?.id && (
                            <span className="ml-1.5 text-[10px] text-[#168653]">(Selected)</span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E8ED] text-[#35475C]">
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#153650]">Price</td>
                      {activeVariants.map((v: any) => {
                        const vp = pkg.isEnquiryOnly ? null : getVariantDisplayPrice(v);
                        return (
                          <td key={v.id} className="px-3 py-2 font-mono font-bold text-[#153650]">
                            {vp ? formatPrice(vp, v.currency) : 'Price on Request'}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#153650]">Accommodation</td>
                      {activeVariants.map((v: any) => (
                        <td key={v.id} className="px-3 py-2">
                          {v.hotelCategory || 'As per itinerary'}
                          {v.hotelNames?.length > 0 ? ` (${v.hotelNames.join(', ')})` : ''}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#153650]">Room &amp; Transport</td>
                      {activeVariants.map((v: any) => (
                        <td key={v.id} className="px-3 py-2">
                          {[v.roomType, v.transportType].filter(Boolean).join(' • ') || 'Standard'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#153650]">Meal Plan</td>
                      {activeVariants.map((v: any) => (
                        <td key={v.id} className="px-3 py-2">
                          {v.mealPlan || 'As per package'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#153650]">Upgrades &amp; Add-ons</td>
                      {activeVariants.map((v: any) => (
                        <td key={v.id} className="px-3 py-2">
                          {[...(v.additionalServices || []), ...(v.upgradeOptions || [])].join(', ') || 'Standard'}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Overview & Highlights */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-[#E5E8ED] p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-[#153650]">Tour Overview</h2>
            <p className="text-sm text-[#35475C] leading-relaxed whitespace-pre-line">
              {pkg.overview}
            </p>
            {pkg.highlights?.length > 0 && (
              <div className="pt-3 border-t border-[#E5E8ED]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#153650] mb-2">
                  Key Highlights
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pkg.highlights.map((h: string, i: number) => (
                    <li key={i} className="text-xs text-[#35475C] flex items-start gap-2">
                      <CheckCircle2 size={14} className="text-[#168653] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E5E8ED] p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-[#153650]">Quick Facts</h2>
            <div className="space-y-3 text-xs">
              {pkg.bestTravelSeason && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#718096]">Best Season</span>
                  <span className="font-semibold text-[#153650]">{pkg.bestTravelSeason}</span>
                </div>
              )}
              {pkg.pickupLocation && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#718096]">Pickup</span>
                  <span className="font-semibold text-[#153650]">{pkg.pickupLocation}</span>
                </div>
              )}
              {pkg.dropLocation && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#718096]">Drop</span>
                  <span className="font-semibold text-[#153650]">{pkg.dropLocation}</span>
                </div>
              )}
              {pkg.difficultyLevel && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#718096]">Difficulty</span>
                  <span className="font-semibold text-[#153650]">{pkg.difficultyLevel}</span>
                </div>
              )}
              {pkg.transportSummary?.vehicleCategory && (
                <div className="flex items-start gap-2 pt-1">
                  <Truck size={14} className="text-[#153650] shrink-0 mt-0.5" />
                  <span>{pkg.transportSummary.vehicleCategory}</span>
                </div>
              )}
              {(pkg.mealPlanSummary?.breakfast ||
                pkg.mealPlanSummary?.dinner ||
                pkg.mealPlanSummary?.customArrangements) && (
                <div className="flex items-start gap-2">
                  <Utensils size={14} className="text-[#153650] shrink-0 mt-0.5" />
                  <span>
                    {pkg.mealPlanSummary.allMeals
                      ? 'All Meals Included'
                      : [
                          pkg.mealPlanSummary.breakfast && 'Breakfast',
                          pkg.mealPlanSummary.lunch && 'Lunch',
                          pkg.mealPlanSummary.dinner && 'Dinner',
                        ]
                          .filter(Boolean)
                          .join(', ') || pkg.mealPlanSummary.customArrangements}
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Departures */}
        {activeDepartures.length > 0 && (
          <section className="bg-white border border-[#E5E8ED] p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-[#153650] flex items-center gap-2">
              <Calendar size={18} className="text-[#C58A27]" /> Available Departures
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeDepartures.map((dep: any) => {
                const selected = dep.id === selectedDepartureId;
                return (
                  <button
                    key={dep.id}
                    type="button"
                    onClick={() => {
                      setSelectedDepartureId(dep.id);
                      if (dep.departureDate) setPreferredTravelDate(dep.departureDate);
                    }}
                    className={`p-3.5 border text-left transition-all ${
                      selected ? 'border-[#153650] bg-[#F4F8FB]' : 'border-[#E5E8ED] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#153650]">
                        {dep.departureDate || dep.label || 'Flexible Travel Dates'}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] bg-[#ECFDF5] text-[#065F46]">
                        {dep.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    {dep.label && dep.departureDate && (
                      <div className="text-xs text-[#4A5568] mt-1">{dep.label}</div>
                    )}
                    {dep.availableSeats !== null && (
                      <div className="text-[11px] text-[#718096] mt-1">
                        {dep.availableSeats} seats available
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Day-Wise Itinerary */}
        {pkg.itineraries?.length > 0 && (
          <section className="bg-white border border-[#E5E8ED] p-6 space-y-5">
            <h2 className="text-lg font-serif font-bold text-[#153650] flex items-center gap-2">
              <Compass size={18} className="text-[#C58A27]" /> Day-Wise Itinerary
            </h2>
            <div className="space-y-4">
              {pkg.itineraries.map((day: any) => (
                <div key={day.dayNumber} className="border-l-2 border-[#E9B95E] pl-4 pb-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-[#153650] text-white">
                      DAY {day.dayNumber}
                    </span>
                    <h3 className="text-sm font-bold text-[#153650]">{day.title}</h3>
                    {day.stayDestination && (
                      <span className="text-xs text-[#718096]">• Overnight: {day.stayDestination}</span>
                    )}
                  </div>
                  {day.description && (
                    <p className="text-sm text-[#35475C] leading-relaxed">{day.description}</p>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs text-[#4A5568]">
                    {day.mealsIncluded && <span>🍽️ Meals: {day.mealsIncluded}</span>}
                    {day.travelDistance && <span>🚗 Distance: {day.travelDistance}</span>}
                    {day.travelTime && <span>⏱️ Est. Time: {day.travelTime}</span>}
                  </div>
                  {day.activities?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {day.activities.map((act: string, i: number) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 text-[11px] bg-[#F1F5F9] text-[#153650] border border-[#E2E8F0]"
                        >
                          {act}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Accommodations */}
        {pkg.accommodations?.length > 0 && (
          <section className="bg-white border border-[#E5E8ED] p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-[#153650] flex items-center gap-2">
              <Hotel size={18} className="text-[#C58A27]" /> Planned Accommodations
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pkg.accommodations.map((acc: any, i: number) => (
                <div key={i} className="p-4 border border-[#E5E8ED] bg-[#FAFBFD] space-y-1">
                  <div className="flex justify-between items-start">
                    <h3 className="text-sm font-bold text-[#153650]">{acc.hotelName}</h3>
                    {acc.starRating && (
                      <span className="text-[11px] font-semibold text-[#C58A27]">{acc.starRating}</span>
                    )}
                  </div>
                  <div className="text-xs text-[#4A5568]">
                    {acc.destination} • {acc.nightsCount} Night(s)
                    {acc.roomType ? ` • ${acc.roomType}` : ''}
                  </div>
                  {acc.mealPlan && <div className="text-xs text-[#718096]">Meal Plan: {acc.mealPlan}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Inclusions & Exclusions */}
        {(mergedInclusions.length > 0 || mergedExclusions.length > 0) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E5E8ED] p-6 space-y-3">
              <h2 className="text-base font-bold text-[#166534] flex items-center gap-2">
                <CheckCircle2 size={17} /> Inclusions
              </h2>
              <ul className="space-y-2 text-xs text-[#35475C]">
                {mergedInclusions.map((inc: string, i: number) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 size={13} className="text-[#168653] shrink-0 mt-0.5" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-white border border-[#E5E8ED] p-6 space-y-3">
              <h2 className="text-base font-bold text-[#991B1B] flex items-center gap-2">
                <XCircle size={17} /> Exclusions
              </h2>
              <ul className="space-y-2 text-xs text-[#35475C]">
                {mergedExclusions.map((exc: string, i: number) => (
                  <li key={i} className="flex items-start gap-2">
                    <XCircle size={13} className="text-[#DC2626] shrink-0 mt-0.5" />
                    <span>{exc}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Gallery */}
        {pkg.mediaGallery?.length > 0 && (
          <section className="bg-white border border-[#E5E8ED] p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-[#153650]">Tour Gallery</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {pkg.mediaGallery.map((m: any, idx: number) => (
                <div key={idx} className="border border-[#E5E8ED] overflow-hidden">
                  <div className="relative w-full h-44">
                    <Image
                      src={m.url}
                      alt={m.caption || pkg.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      loading="lazy"
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                  {m.caption && <div className="p-2 text-xs text-[#4A5568]">{m.caption}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Policies */}
        {(pkg.policies?.cancellationPolicy ||
          pkg.policies?.paymentPolicy ||
          pkg.policies?.termsAndConditions ||
          pkg.policies?.importantTravelInfo) && (
          <section className="bg-white border border-[#E5E8ED] p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-[#153650] flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#C58A27]" /> Policies & Travel Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs text-[#35475C]">
              {pkg.policies.cancellationPolicy && (
                <div>
                  <h3 className="font-bold text-[#153650] mb-1">Cancellation Policy</h3>
                  <p className="whitespace-pre-line">{pkg.policies.cancellationPolicy}</p>
                </div>
              )}
              {pkg.policies.paymentPolicy && (
                <div>
                  <h3 className="font-bold text-[#153650] mb-1">Payment Policy</h3>
                  <p className="whitespace-pre-line">{pkg.policies.paymentPolicy}</p>
                </div>
              )}
              {pkg.policies.termsAndConditions && (
                <div>
                  <h3 className="font-bold text-[#153650] mb-1">Terms & Conditions</h3>
                  <p className="whitespace-pre-line">{pkg.policies.termsAndConditions}</p>
                </div>
              )}
              {pkg.policies.importantTravelInfo && (
                <div>
                  <h3 className="font-bold text-[#153650] mb-1">Important Travel Notes</h3>
                  <p className="whitespace-pre-line">{pkg.policies.importantTravelInfo}</p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Enquiry Modal */}
      {enquiryOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEnquiryOpen(false);
          }}
        >
          <div className="bg-white w-full max-w-lg my-auto max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-4 border border-[#E5E8ED] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8ED] pb-3.5">
              <div>
                <h3 className="text-base font-bold text-[#153650]">Enquire: {pkg.title}</h3>
                <p className="text-xs text-[#718096] mt-0.5">
                  {selectedVariant ? `Selected Variant: ${selectedVariant.name}` : 'Custom Tour Enquiry'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close enquiry form"
                onClick={() => setEnquiryOpen(false)}
                className="p-1.5 rounded-lg text-[#718096] hover:text-[#153650] hover:bg-[#F8FAFC] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {submitError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {submitError}
              </div>
            )}

            <form onSubmit={handleEnquirySubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">Full Name *</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">Email Address (Optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">WhatsApp / Mobile *</label>
                <CountryPhoneInput
                  countryCode={phoneCountryCode}
                  phoneNumber={phoneNumber}
                  onCountryCodeChange={setPhoneCountryCode}
                  onPhoneNumberChange={setPhoneNumber}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Start Date</label>
                  <input
                    type="date"
                    value={preferredTravelDate || ''}
                    onChange={(e) => setPreferredTravelDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">End Date</label>
                  <input
                    type="date"
                    value={preferredEndDate || ''}
                    onChange={(e) => setPreferredEndDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Rooms</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={roomsCount}
                    onChange={(e) => setRoomsCount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Adults</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={adultsCount}
                    onChange={(e) => setAdultsCount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Children</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={childrenCount}
                    onChange={(e) => setChildrenCount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Infants</label>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={infantsCount}
                    onChange={(e) => setInfantsCount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
              </div>
              {childrenCount > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">
                    Child Ages (comma separated, e.g. 5, 9)
                  </label>
                  <input
                    type="text"
                    value={childAgesText}
                    onChange={(e) => setChildAgesText(e.target.value)}
                    placeholder="e.g. 5, 9"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Preferred Hotel Tier</label>
                  <input
                    type="text"
                    value={preferredHotelCategory}
                    onChange={(e) => setPreferredHotelCategory(e.target.value)}
                    placeholder={selectedVariant?.hotelCategory || 'e.g. 3 Star Deluxe'}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Preferred Transport</label>
                  <input
                    type="text"
                    value={preferredTransport}
                    onChange={(e) => setPreferredTransport(e.target.value)}
                    placeholder={selectedVariant?.transportType || 'e.g. Private Innova'}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">Special Requests</label>
                <textarea
                  rows={2}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Preferred hotel tier, pickup city, vegetarian/Jain meals..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#153650]/20 focus:border-[#153650]"
                />
              </div>
              <WhatsAppConsentCheckbox
                id="pkg-detail-whatsapp-consent"
                checked={whatsappConsent}
                onChange={setWhatsappConsent}
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#153650] hover:bg-[#1E4A6D] text-white text-sm font-bold transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Package Enquiry'}
              </button>
            </form>
          </div>
        </div>
      )}

      {successRef && (
        <EnquirySuccessModal
          isOpen={true}
          referenceId={successRef}
          serviceType="Package"
          customerName={fullName}
          onClose={() => setSuccessRef(null)}
        />
      )}
    </div>
  );
}
