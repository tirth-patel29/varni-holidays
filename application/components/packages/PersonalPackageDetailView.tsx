'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Clock,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Download,
  Phone,
  MessageSquare,
  Images,
  X,
  ChevronLeft,
  ChevronRight,
  BedDouble,
  Utensils,
  Sparkles,
} from 'lucide-react';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import { submitPackageEnquiry } from '@/app/actions/enquiries';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';
import { calculatePublicPackagePriceEstimate } from '@/lib/packages/public-pricing';
import PackageCard, { formatInrPrice } from './PackageCard';

interface PersonalPackageDetailViewProps {
  pkg: any;
  similarTours: PackageCardItem[];
}

export default function PersonalPackageDetailView({
  pkg,
  similarTours,
}: PersonalPackageDetailViewProps) {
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
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({ 1: true });
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const variants = Array.isArray(pkg.variants) ? pkg.variants : [];
  const defaultVariant =
    variants.find((v: any) => v.isDefault) || variants[0] || null;
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    defaultVariant?.id || ''
  );

  const activeVariant = useMemo(
    () => variants.find((v: any) => v.id === selectedVariantId) || defaultVariant,
    [variants, selectedVariantId, defaultVariant]
  );

  const displayPrice =
    activeVariant?.startingPrice ??
    activeVariant?.twinSharingPrice ??
    activeVariant?.adultPrice ??
    pkg.startingPrice ??
    null;

  // Enquiry Form State
  const [preferredTravelDate, setPreferredTravelDate] = useState('');
  const [preferredHotelCategory, setPreferredHotelCategory] = useState(
    activeVariant?.hotelCategory || '4 Star'
  );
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

  const priceEstimate = useMemo(
    () =>
      calculatePublicPackagePriceEstimate({
        adultsCount,
        childrenCount,
        infantsCount,
        occupancyType: 'DOUBLE_SHARING',
        unitAdultPrice: displayPrice !== null && displayPrice !== undefined ? Number(displayPrice) : null,
        singleOccupancyPrice:
          activeVariant?.singleSupplement && displayPrice
            ? Number(displayPrice) + Number(activeVariant.singleSupplement)
            : null,
        childPrice:
          activeVariant?.childPrice !== null && activeVariant?.childPrice !== undefined
            ? Number(activeVariant.childPrice)
            : null,
        infantPrice:
          activeVariant?.infantPrice !== null && activeVariant?.infantPrice !== undefined
            ? Number(activeVariant.infantPrice)
            : null,
        pricingMode: activeVariant?.pricingMode || null,
      }),
    [adultsCount, childrenCount, infantsCount, displayPrice, activeVariant]
  );

  const handleSubmit = async (e: React.FormEvent) => {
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
        variantId: activeVariant?.id || undefined,
        variantName: activeVariant?.name || undefined,
        preferredHotelCategory: preferredHotelCategory || undefined,
        selectedUnitPrice: priceEstimate.effectiveAdultUnitPrice ?? displayPrice ?? undefined,
        enquirySource: 'PERSONAL_TOUR',
        duration: `${pkg.durationNights}N/${pkg.durationDays}D`,
        preferredTravelDate: preferredTravelDate || undefined,
        adultsCount,
        childrenWithBedCount: childrenCount,
        childrenNoBedCount: 0,
        infantsCount,
        roomsCount: priceEstimate.roomsNeeded,
        specialRequests: specialRequests || undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Could not submit enquiry.');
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

  const faqs: Array<{ question: string; answer: string }> = Array.isArray(pkg.faqs)
    ? pkg.faqs
    : [];

  const enquiryPanel = (
    <div className="space-y-4">
      <div className="pb-4 border-b border-[#E5E8ED]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
            Private Holiday
          </span>
          {pkg.offerLabel && (
            <span className="px-2 py-0.5 rounded-full bg-[#E9B95E] text-[#153650] text-[10px] font-bold">
              {pkg.offerLabel}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-[#153650]">
            {displayPrice ? formatInrPrice(displayPrice, pkg.currency) : 'Custom Quote'}
          </span>
          {displayPrice && <span className="text-xs text-[#64748B]">starting / person</span>}
        </div>
        <p className="text-[11px] text-[#64748B] mt-1">
          Flexible dates • Private transfers & customizable stays
        </p>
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
              <span className="font-bold text-[#153650]">Estimated Total</span>
              <span className="text-base font-extrabold text-[#168653]">
                {formatInrPrice(priceEstimate.estimatedTotal, pkg.currency)}
              </span>
            </div>
            <div className="text-[10px] text-[#64748B]">
              Estimate only — final total subject to rooming, child/infant &amp; availability confirmation.
            </div>
          </div>
        )}
      </div>

      {variants.length > 0 && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
            Hotel / Package Tier
          </label>
          <div className="space-y-1.5">
            {variants.map((v: any) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setSelectedVariantId(v.id);
                  if (v.hotelCategory) setPreferredHotelCategory(v.hotelCategory);
                }}
                className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between ${
                  activeVariant?.id === v.id
                    ? 'border-[#153650] bg-[#153650] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#153650]'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">{v.name}</div>
                  {v.hotelCategory && (
                    <div className="text-[10px] opacity-80">{v.hotelCategory}</div>
                  )}
                </div>
                <span className="text-xs font-bold">
                  {v.startingPrice || v.twinSharingPrice || v.adultPrice
                    ? formatInrPrice(
                        v.startingPrice || v.twinSharingPrice || v.adultPrice,
                        v.currency
                      )
                    : 'On Request'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#E5E8ED]">
        <div>
          <label className="block text-[10px] font-bold text-[#64748B] mb-1">
            Preferred Travel Date (Flexible)
          </label>
          <input
            type="date"
            value={preferredTravelDate}
            onChange={(e) => setPreferredTravelDate(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
          />
        </div>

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
          placeholder="Any customization requests (e.g., honeymoon setup, extra nights)"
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
          {submitting ? 'Submitting...' : 'Enquire / Customize Holiday'}
        </button>
      </form>

      <div className="grid grid-cols-2 gap-2">
        <a
          href={COMPANY_CONTACT.whatsapp.buildUrl(
            `Hello Varni Holidays, I would like a private holiday quote for ${pkg.title}.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="py-2 px-3 rounded-xl border border-[#CBD5E1] text-[11px] font-bold text-[#153650] flex items-center justify-center gap-1.5"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#168653]" />
          WhatsApp
        </a>
        <a
          href={COMPANY_CONTACT.phone.tel}
          className="py-2 px-3 rounded-xl border border-[#CBD5E1] text-[11px] font-bold text-[#153650] flex items-center justify-center gap-1.5"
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
          className="w-full py-2 px-3 rounded-xl bg-[#F8FAFC] border border-[#E5E8ED] text-xs font-bold text-[#153650] flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4 text-[#24689B]" />
          {pkg.brochureName || 'Download Brochure'}
        </a>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFBFD] pt-24 sm:pt-28 pb-28 lg:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav className="text-xs text-[#64748B] flex items-center gap-2 mb-4 flex-wrap">
          <Link href="/" className="hover:text-[#153650]">Home</Link>
          <span>/</span>
          <Link href="/packages" className="hover:text-[#153650]">Packages</Link>
          <span>/</span>
          <Link href="/packages/personal" className="hover:text-[#153650]">Personal Tours</Link>
          <span>/</span>
          <span className="font-semibold text-[#153650] truncate">{pkg.title}</span>
        </nav>

        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="px-3 py-1 rounded-full bg-[#24689B] text-white text-[11px] font-bold">
              Personal Holiday
            </span>
            <span className="px-3 py-1 rounded-full bg-[#153650]/10 text-[#153650] text-[11px] font-bold">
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
              {pkg.durationNights} Nights / {pkg.durationDays} Days
            </span>
          </div>

          <div className="mt-5 relative aspect-[16/9] md:aspect-[16/7] rounded-2xl overflow-hidden bg-[#E2E8F0]">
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
                className="absolute bottom-4 right-4 px-4 py-2 rounded-xl bg-white/95 text-[#153650] text-xs font-bold shadow-lg inline-flex items-center gap-2"
              >
                <Images className="w-4 h-4" />
                View All Photos ({allPhotos.length})
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-8">
            <section className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
              <h2 className="text-xl font-extrabold text-[#153650] mb-3">
                Holiday Overview
              </h2>
              <p className="text-sm text-[#4A5568] leading-relaxed whitespace-pre-line">
                {pkg.overview || pkg.shortDescription}
              </p>
              {Array.isArray(pkg.highlights) && pkg.highlights.length > 0 && (
                <ul className="mt-5 pt-5 border-t border-[#F1F5F9] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {pkg.highlights.map((h: string, i: number) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#4A5568]">
                      <CheckCircle2 className="w-4 h-4 text-[#168653] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Itinerary */}
            <section className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
              <h2 className="text-xl font-extrabold text-[#153650] mb-4">
                Suggested Day-by-Day Itinerary (Customizable)
              </h2>
              {Array.isArray(pkg.itineraries) && pkg.itineraries.length > 0 ? (
                <div className="space-y-3">
                  {pkg.itineraries.map((day: any) => {
                    const isOpen = !!openDays[day.dayNumber];
                    return (
                      <div key={day.dayNumber} className="rounded-xl border border-[#E5E8ED] overflow-hidden">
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
                            <span className="px-2.5 py-1 rounded-lg bg-[#24689B] text-white text-[11px] font-bold shrink-0">
                              Day {day.dayNumber}
                            </span>
                            <span className="text-sm font-bold text-[#153650] truncate">
                              {day.title}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="p-4 text-xs sm:text-sm text-[#4A5568] space-y-3 bg-white">
                            <p className="leading-relaxed whitespace-pre-line">{day.description}</p>
                            <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-[#153650]">
                              {day.mealsIncluded && (
                                <span className="inline-flex items-center gap-1 bg-[#F1F5F9] px-2.5 py-1 rounded-full">
                                  <Utensils className="w-3.5 h-3.5 text-[#24689B]" />
                                  {day.mealsIncluded}
                                </span>
                              )}
                              {day.stayDestination && (
                                <span className="inline-flex items-center gap-1 bg-[#F1F5F9] px-2.5 py-1 rounded-full">
                                  <BedDouble className="w-3.5 h-3.5 text-[#24689B]" />
                                  {day.stayDestination}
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
                  Our specialists tailor the daily pace and sightseeing around your arrival and departure times.
                </p>
              )}
            </section>

            {/* Inclusions & Exclusions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
                <h2 className="text-lg font-extrabold text-[#153650] mb-3">Inclusions</h2>
                <ul className="space-y-2">
                  {(pkg.inclusions || []).map((inc: string, i: number) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#4A5568]">
                      <CheckCircle2 className="w-4 h-4 text-[#168653] shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
                <h2 className="text-lg font-extrabold text-[#153650] mb-3">Exclusions</h2>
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

            {/* FAQs */}
            {faqs.length > 0 && (
              <section className="bg-white rounded-2xl border border-[#E5E8ED] p-6">
                <h2 className="text-xl font-extrabold text-[#153650] mb-4">FAQs</h2>
                <div className="space-y-2.5">
                  {faqs.map((f, idx) => (
                    <div key={idx} className="border border-[#E5E8ED] rounded-xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                        className="w-full px-4 py-3 text-left flex items-center justify-between text-xs sm:text-sm font-bold text-[#153650]"
                      >
                        <span>{f.question}</span>
                        <ChevronDown className={`w-4 h-4 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                      </button>
                      {openFaq === idx && (
                        <div className="px-4 pb-3 text-xs text-[#4A5568] border-t border-[#F1F5F9] pt-2.5">
                          {f.answer}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Similar Tours */}
            {similarTours.length > 0 && (
              <section>
                <h2 className="text-xl font-extrabold text-[#153650] mb-4">
                  Similar Personal Holidays
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {similarTours.map((sim) => (
                    <PackageCard key={sim.id} pkg={sim} mode="PERSONAL" />
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="hidden lg:block lg:col-span-4 sticky top-24 bg-white rounded-2xl border border-[#E5E8ED] p-5 shadow-lg">
            {enquiryPanel}
          </aside>
        </div>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E5E8ED] px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase text-[#64748B]">Private Holiday</div>
          <div className="text-base font-extrabold text-[#153650]">
            {displayPrice ? formatInrPrice(displayPrice, pkg.currency) : 'Custom Quote'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="px-5 py-2.5 rounded-xl bg-[#153650] text-white text-xs font-extrabold"
        >
          Enquire / Customize
        </button>
      </div>

      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end">
          <div className="fixed inset-0 bg-[#0F2438]/60" onClick={() => setMobileSheetOpen(false)} />
          <div className="relative w-full max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl p-5 z-10 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#E5E8ED]">
              <span className="text-sm font-extrabold text-[#153650]">Customize & Enquire</span>
              <button type="button" onClick={() => setMobileSheetOpen(false)} className="p-1.5 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            {enquiryPanel}
          </div>
        </div>
      )}

      {lightboxOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white"
          >
            <X className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => setLightboxIdx((i) => (i - 1 + allPhotos.length) % allPhotos.length)}
            className="p-2 rounded-full bg-white/10 text-white mr-3"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <img
            src={allPhotos[lightboxIdx]}
            alt={pkg.title}
            className="max-h-[82vh] max-w-[82vw] object-contain rounded-xl"
          />
          <button
            type="button"
            onClick={() => setLightboxIdx((i) => (i + 1) % allPhotos.length)}
            className="p-2 rounded-full bg-white/10 text-white ml-3"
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
