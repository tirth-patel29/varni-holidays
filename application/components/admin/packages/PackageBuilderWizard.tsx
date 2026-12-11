'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Eye,
  FileText,
  Globe,
  Hotel,
  Image as ImageIcon,
  Layers,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  Utensils,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import {
  PACKAGE_CATEGORIES,
  PRICING_MODES,
  slugifyPackageTitle,
} from '@/lib/packages/schema';
import {
  publishPackageAction,
  savePackageDraftAction,
} from '@/app/actions/packages';

interface PackageBuilderWizardProps {
  initialData?: any;
}

const STEPS = [
  { id: 1, label: 'Basic Info', icon: FileText },
  { id: 2, label: 'Itinerary', icon: Calendar },
  { id: 3, label: 'Hotels', icon: Hotel },
  { id: 4, label: 'Transport', icon: Truck },
  { id: 5, label: 'Meals', icon: Utensils },
  { id: 6, label: 'Inclusions', icon: ShieldCheck },
  { id: 7, label: 'Variants & Pricing', icon: Layers },
  { id: 8, label: 'Departures', icon: MapPin },
  { id: 9, label: 'Media & Brochure', icon: ImageIcon },
  { id: 10, label: 'Policies & SEO', icon: Globe },
];

function buildEmptyDay(dayNumber: number, totalDays: number) {
  return {
    dayNumber,
    title:
      dayNumber === 1
        ? 'Day 1: Arrival & Check-in'
        : dayNumber === totalDays
        ? `Day ${dayNumber}: Departure`
        : `Day ${dayNumber}: Sightseeing & Exploration`,
    startLocation: '',
    destination: '',
    description: '',
    activities: [] as string[],
    sightseeing: [] as string[],
    mealsIncluded: '',
    stayDestination: '',
    overnightStay: '',
    accommodationInfo: '',
    travelDistance: '',
    travelTime: '',
    images: [] as string[],
    isArrivalDay: dayNumber === 1,
    isDepartureDay: dayNumber === totalDays,
  };
}

function buildEmptyVariant(name = 'Standard', sortOrder = 0) {
  return {
    name,
    code: name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
    sortOrder,
    isDefault: sortOrder === 0,
    isActive: true,
    pricingMode: 'PER_PERSON',
    currency: 'INR',
    adultPrice: null as number | null,
    childPrice: null as number | null,
    infantPrice: null as number | null,
    twinSharingPrice: null as number | null,
    singleSupplement: null as number | null,
    groupPrice: null as number | null,
    startingPrice: null as number | null,
    taxPercent: 5,
    additionalCharges: null as number | null,
    hotelCategory: '',
    hotelNames: [] as string[],
    roomType: '',
    accommodationNotes: '',
    transportType: '',
    mealPlan: '',
    inclusions: [] as string[],
    exclusions: [] as string[],
    additionalServices: [] as string[],
    upgradeOptions: [] as string[],
    variantImages: [] as string[],
    departureAvailabilityNote: '',
    notes: '',
  };
}

export default function PackageBuilderWizard({ initialData }: PackageBuilderWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [packageId, setPackageId] = useState<string | undefined>(initialData?.id);
  const [status, setStatus] = useState<string>(initialData?.status || 'DRAFT');
  const [slugEditedManually, setSlugEditedManually] = useState(Boolean(initialData?.slug));

  // Step 1: Basic Info
  const [title, setTitle] = useState(initialData?.title || '');
  const [slug, setSlug] = useState(initialData?.slug || '');
  const [destination, setDestination] = useState(initialData?.destination || '');
  const [country, setCountry] = useState(initialData?.country || 'India');
  const [stateOrRegion, setStateOrRegion] = useState(initialData?.stateOrRegion || initialData?.region || '');
  const [locationsText, setLocationsText] = useState(
    Array.isArray(initialData?.locations) ? initialData.locations.join(', ') : ''
  );
  const [category, setCategory] = useState(initialData?.category || 'Holiday Package');
  const [durationDays, setDurationDays] = useState<number>(initialData?.durationDays || 5);
  const [durationNights, setDurationNights] = useState<number>(initialData?.durationNights ?? 4);
  const [shortDescription, setShortDescription] = useState(initialData?.shortDescription || '');
  const [overview, setOverview] = useState(initialData?.overview || '');
  const [highlights, setHighlights] = useState<string[]>(initialData?.highlights || []);
  const [bestTravelSeason, setBestTravelSeason] = useState(initialData?.bestTravelSeason || '');
  const [suitableForText, setSuitableForText] = useState(
    Array.isArray(initialData?.suitableFor) ? initialData.suitableFor.join(', ') : ''
  );
  const [difficultyLevel, setDifficultyLevel] = useState(initialData?.difficultyLevel || '');
  const [featured, setFeatured] = useState(Boolean(initialData?.featured));
  const [tourType, setTourType] = useState<'GROUP' | 'PERSONAL' | 'BOTH'>(
    initialData?.tourType || 'PERSONAL'
  );
  const [departureCitiesText, setDepartureCitiesText] = useState(
    Array.isArray(initialData?.departureCities)
      ? initialData.departureCities.join(', ')
      : ''
  );
  const [originalPrice, setOriginalPrice] = useState<string>(
    initialData?.originalPrice ? String(initialData.originalPrice) : ''
  );
  const [offerLabel, setOfferLabel] = useState<string>(initialData?.offerLabel || '');

  // Step 2: Itinerary
  const [itineraries, setItineraries] = useState<any[]>(
    Array.isArray(initialData?.itineraries) && initialData.itineraries.length > 0
      ? initialData.itineraries
      : Array.from({ length: initialData?.durationDays || 5 }, (_, i) =>
          buildEmptyDay(i + 1, initialData?.durationDays || 5)
        )
  );

  // Step 3: Accommodations
  const [accommodations, setAccommodations] = useState<any[]>(
    Array.isArray(initialData?.accommodations) ? initialData.accommodations : []
  );

  // Step 4: Transport
  const [transportSummary, setTransportSummary] = useState({
    transportType: initialData?.transportSummary?.transportType || '',
    vehicleCategory: initialData?.transportSummary?.vehicleCategory || '',
    pickupLocation: initialData?.transportSummary?.pickupLocation || initialData?.pickupLocation || '',
    dropLocation: initialData?.transportSummary?.dropLocation || initialData?.dropLocation || '',
    transfersIncluded: initialData?.transportSummary?.transfersIncluded ?? true,
    isPrivate: initialData?.transportSummary?.isPrivate ?? true,
    notes: initialData?.transportSummary?.notes || '',
  });

  // Step 5: Meals
  const [mealPlanSummary, setMealPlanSummary] = useState({
    breakfast: Boolean(initialData?.mealPlanSummary?.breakfast),
    lunch: Boolean(initialData?.mealPlanSummary?.lunch),
    dinner: Boolean(initialData?.mealPlanSummary?.dinner),
    allMeals: Boolean(initialData?.mealPlanSummary?.allMeals),
    customArrangements: initialData?.mealPlanSummary?.customArrangements || '',
  });

  // Step 6: Inclusions & Exclusions
  const [inclusions, setInclusions] = useState<string[]>(initialData?.inclusions || []);
  const [exclusions, setExclusions] = useState<string[]>(initialData?.exclusions || []);

  // Step 7: Variants & Pricing
  const [isEnquiryOnly, setIsEnquiryOnly] = useState(Boolean(initialData?.isEnquiryOnly));
  const [currency, setCurrency] = useState(initialData?.currency || 'INR');
  const [variants, setVariants] = useState<any[]>(
    Array.isArray(initialData?.variants) && initialData.variants.length > 0
      ? initialData.variants
      : [buildEmptyVariant('Standard', 0)]
  );

  // Step 8: Departures
  const [departures, setDepartures] = useState<any[]>(
    Array.isArray(initialData?.departures) ? initialData.departures : []
  );

  // Step 9: Media & Brochure
  const [heroImageUrl, setHeroImageUrl] = useState(initialData?.heroImageUrl || '');
  const [mediaGallery, setMediaGallery] = useState<any[]>(
    Array.isArray(initialData?.mediaGallery) ? initialData.mediaGallery : []
  );
  const [brochureUrl, setBrochureUrl] = useState(initialData?.brochureUrl || '');
  const [brochureName, setBrochureName] = useState(initialData?.brochureName || '');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaCaption, setNewMediaCaption] = useState('');

  // Step 10: Policies & SEO
  const [policies, setPolicies] = useState({
    cancellationPolicy: initialData?.policies?.cancellationPolicy || '',
    paymentPolicy: initialData?.policies?.paymentPolicy || '',
    termsAndConditions: initialData?.policies?.termsAndConditions || '',
    importantTravelInfo: initialData?.policies?.importantTravelInfo || '',
  });
  const [seo, setSeo] = useState({
    metaTitle: initialData?.seo?.metaTitle || '',
    metaDescription: initialData?.seo?.metaDescription || '',
    socialImageUrl: initialData?.seo?.socialImageUrl || '',
  });

  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; messages: string[] } | null>(null);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugEditedManually && !packageId) {
      setSlug(slugifyPackageTitle(val));
    }
  };

  const handleDurationDaysChange = (nextDays: number) => {
    const safeDays = Math.max(1, nextDays || 1);
    if (safeDays < itineraries.length) {
      const hasContent = itineraries
        .slice(safeDays)
        .some((d) => (d.description || '').trim().length > 0 || (d.activities || []).length > 0);
      if (
        hasContent &&
        !window.confirm(
          `Reducing duration to ${safeDays} days will remove ${itineraries.length - safeDays} existing itinerary day(s) with content. Continue?`
        )
      ) {
        return;
      }
    }
    setDurationDays(safeDays);
    setDurationNights(Math.max(0, safeDays - 1));
    setItineraries((prev) => {
      if (safeDays === prev.length) return prev;
      if (safeDays < prev.length) return prev.slice(0, safeDays);
      const extra = Array.from({ length: safeDays - prev.length }, (_, idx) =>
        buildEmptyDay(prev.length + idx + 1, safeDays)
      );
      return [...prev, ...extra];
    });
  };

  const handleGenerateItineraryDays = () => {
    const hasCustomContent = itineraries.some(
      (d) => (d.description || '').trim().length > 0 || (d.activities || []).length > 0
    );
    if (
      hasCustomContent &&
      !window.confirm('Regenerate itinerary skeleton for all days? Existing day notes will be replaced.')
    ) {
      return;
    }
    setItineraries(
      Array.from({ length: durationDays }, (_, i) => buildEmptyDay(i + 1, durationDays))
    );
  };

  const moveItem = <T,>(arr: T[], index: number, dir: -1 | 1): T[] => {
    const target = index + dir;
    if (target < 0 || target >= arr.length) return arr;
    const copy = [...arr];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    return copy;
  };

  const buildPayload = () => ({
    id: packageId,
    title,
    slug: slug || slugifyPackageTitle(title),
    destination,
    country,
    stateOrRegion,
    region: stateOrRegion || country || 'India',
    locations: locationsText
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean),
    category,
    durationDays: Number(durationDays) || 1,
    durationNights: Math.max(0, Number(durationNights) || 0),
    pickupLocation: transportSummary.pickupLocation,
    dropLocation: transportSummary.dropLocation,
    shortDescription,
    overview,
    highlights: highlights.filter((h) => h.trim().length > 0),
    bestTravelSeason,
    suitableFor: suitableForText
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean),
    difficultyLevel,
    heroImageUrl,
    galleryImages: mediaGallery.map((m) => m.url).filter(Boolean),
    mediaGallery,
    brochureUrl,
    brochureName,
    inclusions: inclusions.filter((i) => i.trim().length > 0),
    exclusions: exclusions.filter((e) => e.trim().length > 0),
    isEnquiryOnly,
    currency,
    featured,
    tourType,
    departureCities: departureCitiesText
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean),
    originalPrice: originalPrice ? Number(originalPrice) : null,
    offerLabel,
    transportSummary,
    mealPlanSummary,
    policies,
    seo,
    itineraries: itineraries.map((d, idx) => ({
      ...d,
      dayNumber: idx + 1,
    })),
    accommodations: accommodations.map((a, idx) => ({
      ...a,
      nightsCount: Number(a.nightsCount) || 1,
      sortOrder: idx,
    })),
    variants: variants.map((v, idx) => ({
      ...v,
      sortOrder: idx,
      adultPrice: v.adultPrice !== null && v.adultPrice !== '' ? Number(v.adultPrice) : null,
      childPrice: v.childPrice !== null && v.childPrice !== '' ? Number(v.childPrice) : null,
      infantPrice: v.infantPrice !== null && v.infantPrice !== '' ? Number(v.infantPrice) : null,
      twinSharingPrice:
        v.twinSharingPrice !== null && v.twinSharingPrice !== '' ? Number(v.twinSharingPrice) : null,
      singleSupplement:
        v.singleSupplement !== null && v.singleSupplement !== '' ? Number(v.singleSupplement) : null,
      groupPrice: v.groupPrice !== null && v.groupPrice !== '' ? Number(v.groupPrice) : null,
      startingPrice: v.startingPrice !== null && v.startingPrice !== '' ? Number(v.startingPrice) : null,
      taxPercent: v.taxPercent !== null && v.taxPercent !== '' ? Number(v.taxPercent) : null,
      additionalCharges:
        v.additionalCharges !== null && v.additionalCharges !== '' ? Number(v.additionalCharges) : null,
    })),
    departures: departures.map((d) => ({
      ...d,
      totalSeats: d.totalSeats !== null && d.totalSeats !== '' ? Number(d.totalSeats) : null,
      availableSeats:
        d.availableSeats !== null && d.availableSeats !== '' ? Number(d.availableSeats) : null,
      priceOverride:
        d.priceOverride !== null && d.priceOverride !== '' ? Number(d.priceOverride) : null,
    })),
  });

  const handleSaveDraft = async (): Promise<string | undefined> => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await savePackageDraftAction(buildPayload());
      if (!res.success || !res.package) {
        setFeedback({ type: 'error', messages: [res.error || 'Failed to save package draft.'] });
        return undefined;
      }
      setPackageId(res.package.id);
      setSlug(res.package.slug);
      setStatus(res.package.status);
      setFeedback({ type: 'success', messages: ['Package saved safely to PostgreSQL.'] });
      if (!initialData?.id) {
        router.replace(`/admin/packages/${res.package.id}/edit`);
      }
      return res.package.id;
    } catch (err: any) {
      setFeedback({ type: 'error', messages: [err?.message || 'Error saving package.'] });
      return undefined;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setFeedback(null);
    try {
      const savedId = await handleSaveDraft();
      if (!savedId) return;
      const pubRes = await publishPackageAction(savedId);
      if (!pubRes.success) {
        setFeedback({
          type: 'error',
          messages: pubRes.errors || ['Package is incomplete and cannot be published yet.'],
        });
        return;
      }
      setStatus('PUBLISHED');
      setFeedback({
        type: 'success',
        messages: [`Package published! Live at /packages/${pubRes.package?.slug}`],
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleFileUpload = async (
    file: File,
    target: 'COVER' | 'GALLERY' | 'BROCHURE'
  ) => {
    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/packages/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', messages: [data.error || 'Upload failed.'] });
        return;
      }
      if (target === 'COVER') {
        setHeroImageUrl(data.url);
      } else if (target === 'BROCHURE') {
        setBrochureUrl(data.url);
        setBrochureName(data.fileName || file.name);
      } else {
        setMediaGallery((prev) => [
          ...prev,
          { url: data.url, caption: file.name, isCover: prev.length === 0 && !heroImageUrl, category: 'GALLERY', sortOrder: prev.length },
        ]);
        if (!heroImageUrl) setHeroImageUrl(data.url);
      }
      setFeedback({ type: 'success', messages: [`Uploaded ${file.name}`] });
    } catch (err: any) {
      setFeedback({ type: 'error', messages: [err?.message || 'Upload error.'] });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#172B45] pb-20">
      {/* Top Action Bar */}
      <div className="sticky top-0 z-20 bg-white border-b border-[#E5E8ED] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/packages"
            className="p-2 border border-[#E5E8ED] hover:bg-[#F8FAFC] text-[#153650]"
            title="Back to Packages"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-[#153650]">
                {title || 'New Universal Holiday Package'}
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#F1F5F9] text-[#153650] border border-[#CBD5E1]">
                {status}
              </span>
            </div>
            <p className="text-xs text-[#718096]">
              {durationDays} Days / {durationNights} Nights • {variants.length} Variant(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {packageId && (
            <Link
              href={`/admin/packages/${packageId}/preview`}
              className="px-3 py-2 text-xs font-bold border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#153650] inline-flex items-center gap-1.5"
            >
              <Eye size={14} />
              Preview
            </Link>
          )}
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={saving || publishing}
            className="px-4 py-2 text-xs font-bold border border-[#153650] bg-white hover:bg-[#F1F5F9] text-[#153650] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving || publishing}
            className="px-4 py-2 text-xs font-bold bg-[#153650] hover:bg-[#1E4A6D] text-white inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles size={14} className="text-[#E9B95E]" />
            {publishing ? 'Publishing...' : 'Publish Package'}
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div
            className={`p-3.5 border text-xs flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            )}
            <ul className="space-y-1">
              {feedback.messages.map((m, i) => (
                <li key={i} className="font-medium">
                  {m}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Stepper Navigation */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
        <div className="bg-white border border-[#E5E8ED] p-2 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#153650] text-white'
                      : 'text-[#4A5568] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span className={`text-[10px] font-mono ${active ? 'text-[#E9B95E]' : 'text-[#94A3B8]'}`}>
                    {s.id}.
                  </span>
                  <Icon size={13} />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
        <div className="bg-white border border-[#E5E8ED] p-5 sm:p-7 space-y-6">
          {/* STEP 1: BASIC INFORMATION */}
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-base font-bold text-[#153650] border-b border-[#E5E8ED] pb-2">
                Step 1 — Basic Package Information
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Package Title *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="e.g. Sacred Chardham Yatra Ex-Haridwar"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] focus:outline-none focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">URL Slug *</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugEditedManually(true);
                      setSlug(slugifyPackageTitle(e.target.value));
                    }}
                    placeholder="e.g. chardham-yatra-11n12d"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] focus:outline-none focus:border-[#153650]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Primary Destination *</label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="e.g. Uttarakhand, India"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Package Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] bg-white"
                  >
                    {PACKAGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Tour Experience Type</label>
                  <select
                    value={tourType}
                    onChange={(e) => setTourType(e.target.value as 'GROUP' | 'PERSONAL' | 'BOTH')}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] bg-white"
                  >
                    <option value="PERSONAL">Personal Holiday (Private)</option>
                    <option value="GROUP">Group Tour (Fixed Departure)</option>
                    <option value="BOTH">Both Group &amp; Personal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Departure Cities (comma separated)</label>
                  <input
                    type="text"
                    value={departureCitiesText}
                    onChange={(e) => setDepartureCitiesText(e.target.value)}
                    placeholder="e.g. Ahmedabad, Mumbai, Delhi"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Offer Badge (optional)</label>
                  <input
                    type="text"
                    value={offerLabel}
                    onChange={(e) => setOfferLabel(e.target.value)}
                    placeholder="e.g. Early Bird Offer"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Original Price (optional strike-through)</label>
                  <input
                    type="number"
                    min={0}
                    value={originalPrice}
                    onChange={(e) => setOriginalPrice(e.target.value)}
                    placeholder="e.g. 34999"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">State / Region</label>
                  <input
                    type="text"
                    value={stateOrRegion}
                    onChange={(e) => setStateOrRegion(e.target.value)}
                    placeholder="e.g. Garhwal Himalayas, North India"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-1">
                    Cities / Destinations Covered (comma separated)
                  </label>
                  <input
                    type="text"
                    value={locationsText}
                    onChange={(e) => setLocationsText(e.target.value)}
                    placeholder="e.g. Haridwar, Barkot, Yamunotri, Uttarkashi, Gangotri, Kedarnath, Badrinath"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Duration (Days) *</label>
                  <input
                    type="number"
                    min={1}
                    value={durationDays}
                    onChange={(e) => handleDurationDaysChange(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Number of Nights *</label>
                  <input
                    type="number"
                    min={0}
                    value={durationNights}
                    onChange={(e) => setDurationNights(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Best Travel Season</label>
                  <input
                    type="text"
                    value={bestTravelSeason}
                    onChange={(e) => setBestTravelSeason(e.target.value)}
                    placeholder="e.g. May – June & September – October"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Difficulty Level (Optional)</label>
                  <input
                    type="text"
                    value={difficultyLevel}
                    onChange={(e) => setDifficultyLevel(e.target.value)}
                    placeholder="e.g. Moderate / Easy / Challenging"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-1">
                    Suitable Traveller Types (comma separated)
                  </label>
                  <input
                    type="text"
                    value={suitableForText}
                    onChange={(e) => setSuitableForText(e.target.value)}
                    placeholder="e.g. Families, Senior Citizens, Spiritual Groups"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-1">Short Description</label>
                  <textarea
                    rows={2}
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="One-paragraph summary shown on package cards..."
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-1">Full Package Description *</label>
                  <textarea
                    rows={4}
                    value={overview}
                    onChange={(e) => setOverview(e.target.value)}
                    placeholder="Detailed tour overview..."
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-2">Package Highlights</label>
                  <div className="space-y-2">
                    {highlights.map((h, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          type="text"
                          value={h}
                          onChange={(e) => {
                            const copy = [...highlights];
                            copy[i] = e.target.value;
                            setHighlights(copy);
                          }}
                          placeholder="Highlight point..."
                          className="flex-1 px-3 py-1.5 text-sm border border-[#CBD5E1]"
                        />
                        <button
                          type="button"
                          onClick={() => setHighlights(highlights.filter((_, idx) => idx !== i))}
                          className="p-2 text-red-600 border border-[#E5E8ED] hover:bg-red-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setHighlights([...highlights, ''])}
                      className="px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] text-[#153650] hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                    >
                      <Plus size={13} /> Add Highlight
                    </button>
                  </div>
                </div>
                <div className="md:col-span-2 flex items-center gap-2 pt-2">
                  <input
                    id="featuredToggle"
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <label htmlFor="featuredToggle" className="text-xs font-bold text-[#153650]">
                    Feature this package on public holiday listing
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: DAY-WISE ITINERARY */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-2">
                <div>
                  <h2 className="text-base font-bold text-[#153650]">
                    Step 2 — Day-Wise Itinerary ({itineraries.length} Days)
                  </h2>
                  <p className="text-xs text-[#718096]">
                    Add, edit, reorder, or auto-generate itinerary days matching your {durationDays}D / {durationNights}N package.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateItineraryDays}
                    className="px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] text-[#153650] hover:bg-[#F8FAFC]"
                  >
                    Auto-Generate {durationDays} Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...itineraries, buildEmptyDay(itineraries.length + 1, itineraries.length + 1)];
                      setItineraries(next);
                      setDurationDays(next.length);
                      setDurationNights(Math.max(0, next.length - 1));
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-[#153650] text-white inline-flex items-center gap-1"
                  >
                    <Plus size={13} /> Add Day
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {itineraries.map((day, idx) => (
                  <div key={idx} className="border border-[#CBD5E1] p-4 bg-[#FAFBFD] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold px-2.5 py-1 bg-[#153650] text-white">
                        DAY {idx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-xs flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(day.isArrivalDay)}
                            onChange={(e) => {
                              const copy = [...itineraries];
                              copy[idx] = { ...day, isArrivalDay: e.target.checked };
                              setItineraries(copy);
                            }}
                          />
                          Arrival Day
                        </label>
                        <label className="text-xs flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(day.isDepartureDay)}
                            onChange={(e) => {
                              const copy = [...itineraries];
                              copy[idx] = { ...day, isDepartureDay: e.target.checked };
                              setItineraries(copy);
                            }}
                          />
                          Departure Day
                        </label>
                        <button
                          type="button"
                          onClick={() => setItineraries(moveItem(itineraries, idx, -1))}
                          disabled={idx === 0}
                          className="p-1.5 border border-[#CBD5E1] bg-white disabled:opacity-40"
                          title="Move Up"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItineraries(moveItem(itineraries, idx, 1))}
                          disabled={idx === itineraries.length - 1}
                          className="p-1.5 border border-[#CBD5E1] bg-white disabled:opacity-40"
                          title="Move Down"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (itineraries.length <= 1) return;
                            const next = itineraries.filter((_, i) => i !== idx);
                            setItineraries(next);
                            setDurationDays(next.length);
                            setDurationNights(Math.max(0, next.length - 1));
                          }}
                          disabled={itineraries.length <= 1}
                          className="p-1.5 border border-[#CBD5E1] bg-white text-red-600 disabled:opacity-40"
                          title="Remove Day"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Day Title</label>
                        <input
                          type="text"
                          value={day.title}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, title: e.target.value };
                            setItineraries(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Starting Location</label>
                        <input
                          type="text"
                          value={day.startLocation || ''}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, startLocation: e.target.value };
                            setItineraries(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Destination / Stay</label>
                        <input
                          type="text"
                          value={day.stayDestination || ''}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = {
                              ...day,
                              stayDestination: e.target.value,
                              destination: e.target.value,
                              overnightStay: e.target.value,
                            };
                            setItineraries(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Meals</label>
                        <input
                          type="text"
                          value={day.mealsIncluded || ''}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, mealsIncluded: e.target.value };
                            setItineraries(copy);
                          }}
                          placeholder="e.g. Breakfast & Dinner"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Distance (Optional)</label>
                        <input
                          type="text"
                          value={day.travelDistance || ''}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, travelDistance: e.target.value };
                            setItineraries(copy);
                          }}
                          placeholder="e.g. 180 km"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Travel Time (Optional)</label>
                        <input
                          type="text"
                          value={day.travelTime || ''}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, travelTime: e.target.value };
                            setItineraries(copy);
                          }}
                          placeholder="e.g. 6-7 hrs"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Hotel / Stay Info</label>
                        <input
                          type="text"
                          value={day.accommodationInfo || ''}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, accommodationInfo: e.target.value };
                            setItineraries(copy);
                          }}
                          placeholder="Overnight stay details"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Day Description</label>
                        <textarea
                          rows={2}
                          value={day.description}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = { ...day, description: e.target.value };
                            setItineraries(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">
                          Activities (comma separated)
                        </label>
                        <input
                          type="text"
                          value={(day.activities || []).join(', ')}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = {
                              ...day,
                              activities: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            };
                            setItineraries(copy);
                          }}
                          placeholder="e.g. Ganga Aarti, Temple Darshan"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">
                          Sightseeing Points (comma separated)
                        </label>
                        <input
                          type="text"
                          value={(day.sightseeing || []).join(', ')}
                          onChange={(e) => {
                            const copy = [...itineraries];
                            copy[idx] = {
                              ...day,
                              sightseeing: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            };
                            setItineraries(copy);
                          }}
                          placeholder="e.g. Kempty Falls, Laxman Jhula"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 3: ACCOMMODATION */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E8ED] pb-2">
                <h2 className="text-base font-bold text-[#153650]">Step 3 — Accommodation Configuration</h2>
                <button
                  type="button"
                  onClick={() =>
                    setAccommodations([
                      ...accommodations,
                      {
                        hotelName: '',
                        destination: '',
                        starRating: '',
                        roomType: '',
                        nightsCount: 1,
                        mealPlan: '',
                        upgradeOptions: '',
                        notes: '',
                      },
                    ])
                  }
                  className="px-3 py-1.5 text-xs font-bold bg-[#153650] text-white inline-flex items-center gap-1"
                >
                  <Plus size={13} /> Add Hotel
                </button>
              </div>
              {accommodations.length === 0 ? (
                <p className="text-xs text-[#718096] py-6 text-center border border-dashed border-[#CBD5E1]">
                  No accommodations added yet. Click &quot;Add Hotel&quot; to configure stays (leave blank if hotel details are variant-specific or TBA).
                </p>
              ) : (
                <div className="space-y-4">
                  {accommodations.map((acc, idx) => (
                    <div key={idx} className="border border-[#CBD5E1] p-4 bg-[#FAFBFD] grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Hotel Name</label>
                        <input
                          type="text"
                          value={acc.hotelName}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, hotelName: e.target.value };
                            setAccommodations(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Destination</label>
                        <input
                          type="text"
                          value={acc.destination}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, destination: e.target.value };
                            setAccommodations(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Category / Rating</label>
                        <input
                          type="text"
                          value={acc.starRating || ''}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, starRating: e.target.value };
                            setAccommodations(copy);
                          }}
                          placeholder="e.g. 3 Star / Deluxe Camp"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Room Type</label>
                        <input
                          type="text"
                          value={acc.roomType || ''}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, roomType: e.target.value };
                            setAccommodations(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Nights</label>
                        <input
                          type="number"
                          min={0}
                          value={acc.nightsCount}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, nightsCount: Number(e.target.value) };
                            setAccommodations(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Meal Plan</label>
                        <input
                          type="text"
                          value={acc.mealPlan || ''}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, mealPlan: e.target.value };
                            setAccommodations(copy);
                          }}
                          placeholder="e.g. MAPAI / CPAI"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <input
                          type="text"
                          value={acc.upgradeOptions || ''}
                          onChange={(e) => {
                            const copy = [...accommodations];
                            copy[idx] = { ...acc, upgradeOptions: e.target.value };
                            setAccommodations(copy);
                          }}
                          placeholder="Upgrade options..."
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setAccommodations(accommodations.filter((_, i) => i !== idx))}
                          className="p-2 text-red-600 border border-[#CBD5E1] bg-white"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 4: TRANSPORT */}
          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#153650] border-b border-[#E5E8ED] pb-2">
                Step 4 — Transport & Transfers
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Transport Type</label>
                  <input
                    type="text"
                    value={transportSummary.transportType}
                    onChange={(e) => setTransportSummary({ ...transportSummary, transportType: e.target.value })}
                    placeholder="e.g. Private Road Transfer / Flight + Coach"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Vehicle Category</label>
                  <input
                    type="text"
                    value={transportSummary.vehicleCategory}
                    onChange={(e) => setTransportSummary({ ...transportSummary, vehicleCategory: e.target.value })}
                    placeholder="e.g. AC Innova Crysta / Tempo Traveller"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Pickup Location</label>
                  <input
                    type="text"
                    value={transportSummary.pickupLocation}
                    onChange={(e) => setTransportSummary({ ...transportSummary, pickupLocation: e.target.value })}
                    placeholder="e.g. Haridwar Railway Station / Dehradun Airport"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Drop Location</label>
                  <input
                    type="text"
                    value={transportSummary.dropLocation}
                    onChange={(e) => setTransportSummary({ ...transportSummary, dropLocation: e.target.value })}
                    placeholder="e.g. Haridwar / Rishikesh / Dehradun"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="flex items-center gap-6 md:col-span-2">
                  <label className="text-xs font-bold text-[#153650] flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={transportSummary.transfersIncluded}
                      onChange={(e) =>
                        setTransportSummary({ ...transportSummary, transfersIncluded: e.target.checked })
                      }
                    />
                    Airport / Station Transfers Included
                  </label>
                  <label className="text-xs font-bold text-[#153650] flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={transportSummary.isPrivate}
                      onChange={(e) =>
                        setTransportSummary({ ...transportSummary, isPrivate: e.target.checked })
                      }
                    />
                    Private Dedicated Vehicle (uncheck for Shared/SIC)
                  </label>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-1">Transport Notes</label>
                  <textarea
                    rows={3}
                    value={transportSummary.notes}
                    onChange={(e) => setTransportSummary({ ...transportSummary, notes: e.target.value })}
                    placeholder="e.g. AC operates in plains only and is switched off on steep mountain climbs."
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: MEALS & SERVICES */}
          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#153650] border-b border-[#E5E8ED] pb-2">
                Step 5 — Meals & Package Services
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: 'breakfast', label: 'Daily Breakfast' },
                  { key: 'lunch', label: 'Lunch Included' },
                  { key: 'dinner', label: 'Daily Dinner' },
                  { key: 'allMeals', label: 'All Meals (APAI)' },
                ].map((m) => (
                  <label
                    key={m.key}
                    className="p-3 border border-[#CBD5E1] flex items-center gap-2 text-xs font-bold text-[#153650] cursor-pointer hover:bg-[#F8FAFC]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean((mealPlanSummary as any)[m.key])}
                      onChange={(e) =>
                        setMealPlanSummary({ ...mealPlanSummary, [m.key]: e.target.checked })
                      }
                    />
                    {m.label}
                  </label>
                ))}
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">
                  Custom Meal Arrangements / Dietary Notes
                </label>
                <textarea
                  rows={3}
                  value={mealPlanSummary.customArrangements}
                  onChange={(e) =>
                    setMealPlanSummary({ ...mealPlanSummary, customArrangements: e.target.value })
                  }
                  placeholder="e.g. Pure Vegetarian / Jain / Gujarati Maharaj kitchen meals available on group departures."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                />
              </div>
            </div>
          )}

          {/* STEP 6: INCLUSIONS & EXCLUSIONS */}
          {step === 6 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#166534]">Inclusions</h3>
                  <button
                    type="button"
                    onClick={() => setInclusions([...inclusions, ''])}
                    className="px-2.5 py-1 text-xs font-bold border border-[#CBD5E1] text-[#153650]"
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-2">
                  {inclusions.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => {
                          const copy = [...inclusions];
                          copy[idx] = e.target.value;
                          setInclusions(copy);
                        }}
                        className="flex-1 px-3 py-1.5 text-sm border border-[#CBD5E1]"
                      />
                      <button
                        type="button"
                        onClick={() => setInclusions(moveItem(inclusions, idx, -1))}
                        className="p-1.5 border border-[#CBD5E1]"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInclusions(inclusions.filter((_, i) => i !== idx))}
                        className="p-1.5 border border-[#CBD5E1] text-red-600"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#991B1B]">Exclusions</h3>
                  <button
                    type="button"
                    onClick={() => setExclusions([...exclusions, ''])}
                    className="px-2.5 py-1 text-xs font-bold border border-[#CBD5E1] text-[#153650]"
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-2">
                  {exclusions.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => {
                          const copy = [...exclusions];
                          copy[idx] = e.target.value;
                          setExclusions(copy);
                        }}
                        className="flex-1 px-3 py-1.5 text-sm border border-[#CBD5E1]"
                      />
                      <button
                        type="button"
                        onClick={() => setExclusions(moveItem(exclusions, idx, -1))}
                        className="p-1.5 border border-[#CBD5E1]"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExclusions(exclusions.filter((_, i) => i !== idx))}
                        className="p-1.5 border border-[#CBD5E1] text-red-600"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: VARIANTS & PRICING */}
          {step === 7 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E8ED] pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#153650]">Step 7 — Package Variants & Pricing</h2>
                  <p className="text-xs text-[#718096]">
                    Configure Standard, Deluxe, Premium or custom variants with explicit pricing models.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-bold text-[#153650] flex items-center gap-1.5 border border-[#CBD5E1] px-3 py-1.5 bg-[#FFFBEB]">
                    <input
                      type="checkbox"
                      checked={isEnquiryOnly}
                      onChange={(e) => setIsEnquiryOnly(e.target.checked)}
                    />
                    Enquiry-Only Package (Hide public price)
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] bg-white"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="AED">AED</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const presets = ['Standard', 'Deluxe', 'Premium'];
                      const nextName = presets[variants.length] || `Variant ${variants.length + 1}`;
                      setVariants([...variants, buildEmptyVariant(nextName, variants.length)]);
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-[#153650] text-white inline-flex items-center gap-1"
                  >
                    <Plus size={13} /> Add Variant
                  </button>
                </div>
              </div>

              <div className="space-y-5">
                {variants.map((v, idx) => (
                  <div key={idx} className="border border-[#CBD5E1] p-4 bg-[#FAFBFD] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#153650] text-white">
                          VARIANT #{idx + 1}
                        </span>
                        <label className="text-xs flex items-center gap-1 font-semibold">
                          <input
                            type="radio"
                            name="defaultVariant"
                            checked={Boolean(v.isDefault)}
                            onChange={() =>
                              setVariants(
                                variants.map((item, i) => ({ ...item, isDefault: i === idx }))
                              )
                            }
                          />
                          Default
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (variants.length <= 1) return;
                          setVariants(variants.filter((_, i) => i !== idx));
                        }}
                        disabled={variants.length <= 1}
                        className="p-1.5 text-red-600 border border-[#CBD5E1] bg-white disabled:opacity-40"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Variant Name *</label>
                        <input
                          type="text"
                          value={v.name}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, name: e.target.value };
                            setVariants(copy);
                          }}
                          placeholder="Standard / Deluxe / Premium"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Pricing Mode</label>
                        <select
                          value={v.pricingMode}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, pricingMode: e.target.value };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        >
                          {PRICING_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">
                          Adult / Per-Person ({currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={v.adultPrice ?? ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              adultPrice: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">
                          Twin Sharing ({currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={v.twinSharingPrice ?? ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              twinSharingPrice: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Child Price ({currency})</label>
                        <input
                          type="number"
                          min={0}
                          value={v.childPrice ?? ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              childPrice: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Infant Price ({currency})</label>
                        <input
                          type="number"
                          min={0}
                          value={v.infantPrice ?? ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              infantPrice: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Single Supplement</label>
                        <input
                          type="number"
                          min={0}
                          value={v.singleSupplement ?? ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              singleSupplement: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Tax % (GST)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={v.taxPercent ?? ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              taxPercent: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Hotel Category</label>
                        <input
                          type="text"
                          value={v.hotelCategory || ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, hotelCategory: e.target.value };
                            setVariants(copy);
                          }}
                          placeholder="e.g. 3 Star Deluxe"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Room Type</label>
                        <input
                          type="text"
                          value={v.roomType || ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, roomType: e.target.value };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Transport Type</label>
                        <input
                          type="text"
                          value={v.transportType || ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, transportType: e.target.value };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Meal Plan</label>
                        <input
                          type="text"
                          value={v.mealPlan || ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, mealPlan: e.target.value };
                            setVariants(copy);
                          }}
                          placeholder="e.g. MAPAI (Breakfast & Dinner)"
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2 md:col-span-4">
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">
                          Variant Hotel Names (comma separated, optional)
                        </label>
                        <input
                          type="text"
                          value={(v.hotelNames || []).join(', ')}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = {
                              ...v,
                              hotelNames: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2 md:col-span-4">
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Variant Notes</label>
                        <textarea
                          rows={2}
                          value={v.notes || ''}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, notes: e.target.value };
                            setVariants(copy);
                          }}
                          className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 8: DEPARTURES */}
          {step === 8 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-2">
                <h2 className="text-base font-bold text-[#153650]">Step 8 — Departure Management</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDepartures([
                        ...departures,
                        {
                          departureType: 'FIXED',
                          departureDate: '',
                          returnDate: '',
                          label: '',
                          totalSeats: 20,
                          availableSeats: 20,
                          priceOverride: null,
                          status: 'AVAILABLE',
                          notes: '',
                          isActive: true,
                        },
                      ])
                    }
                    className="px-3 py-1.5 text-xs font-bold bg-[#153650] text-white inline-flex items-center gap-1"
                  >
                    <Plus size={13} /> Add Fixed Departure
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDepartures([
                        ...departures,
                        {
                          departureType: 'FLEXIBLE',
                          departureDate: null,
                          returnDate: null,
                          label: 'Custom / Flexible Travel Dates',
                          totalSeats: null,
                          availableSeats: null,
                          priceOverride: null,
                          status: 'ON_REQUEST',
                          notes: '',
                          isActive: true,
                        },
                      ])
                    }
                    className="px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] text-[#153650]"
                  >
                    + Add Flexible Option
                  </button>
                </div>
              </div>

              {departures.length === 0 ? (
                <p className="text-xs text-[#718096] py-6 text-center border border-dashed border-[#CBD5E1]">
                  No fixed departures configured. Customers can select custom travel dates on enquiry.
                </p>
              ) : (
                <div className="space-y-3">
                  {departures.map((dep, idx) => (
                    <div key={idx} className="border border-[#CBD5E1] p-4 bg-[#FAFBFD] grid grid-cols-1 md:grid-cols-6 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Type</label>
                        <select
                          value={dep.departureType}
                          onChange={(e) => {
                            const copy = [...departures];
                            copy[idx] = { ...dep, departureType: e.target.value };
                            setDepartures(copy);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] bg-white"
                        >
                          <option value="FIXED">FIXED</option>
                          <option value="FLEXIBLE">FLEXIBLE</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Departure Date</label>
                        <input
                          type="date"
                          value={dep.departureDate || ''}
                          disabled={dep.departureType === 'FLEXIBLE'}
                          onChange={(e) => {
                            const copy = [...departures];
                            copy[idx] = { ...dep, departureDate: e.target.value || null };
                            setDepartures(copy);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] bg-white disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Label</label>
                        <input
                          type="text"
                          value={dep.label || ''}
                          onChange={(e) => {
                            const copy = [...departures];
                            copy[idx] = { ...dep, label: e.target.value };
                            setDepartures(copy);
                          }}
                          placeholder="e.g. Batch 1 - May"
                          className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Available Seats</label>
                        <input
                          type="number"
                          min={0}
                          value={dep.availableSeats ?? ''}
                          onChange={(e) => {
                            const copy = [...departures];
                            copy[idx] = {
                              ...dep,
                              availableSeats: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setDepartures(copy);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4A5568] mb-1">Price Override</label>
                        <input
                          type="number"
                          min={0}
                          value={dep.priceOverride ?? ''}
                          onChange={(e) => {
                            const copy = [...departures];
                            copy[idx] = {
                              ...dep,
                              priceOverride: e.target.value === '' ? null : Number(e.target.value),
                            };
                            setDepartures(copy);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] bg-white"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <select
                          value={dep.status}
                          onChange={(e) => {
                            const copy = [...departures];
                            copy[idx] = { ...dep, status: e.target.value };
                            setDepartures(copy);
                          }}
                          className="flex-1 px-2.5 py-1.5 text-xs border border-[#CBD5E1] bg-white"
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="LIMITED">LIMITED</option>
                          <option value="SOLD_OUT">SOLD OUT</option>
                          <option value="ON_REQUEST">ON REQUEST</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setDepartures(departures.filter((_, i) => i !== idx))}
                          className="p-1.5 text-red-600 border border-[#CBD5E1] bg-white"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div className="md:col-span-6 grid grid-cols-2 md:grid-cols-5 gap-2 pt-2 border-t border-[#E2E8F0]">
                        <div>
                          <label className="block text-[10px] font-bold text-[#4A5568] mb-1">Departure City</label>
                          <input
                            type="text"
                            value={dep.departureCity || ''}
                            placeholder="e.g. Ahmedabad"
                            onChange={(e) => {
                              const copy = [...departures];
                              copy[idx] = { ...dep, departureCity: e.target.value };
                              setDepartures(copy);
                            }}
                            className="w-full px-2 py-1 text-xs border border-[#CBD5E1] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#4A5568] mb-1">4 Sharing (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={dep.fourSharingPrice ?? ''}
                            onChange={(e) => {
                              const copy = [...departures];
                              copy[idx] = { ...dep, fourSharingPrice: e.target.value ? Number(e.target.value) : null };
                              setDepartures(copy);
                            }}
                            className="w-full px-2 py-1 text-xs border border-[#CBD5E1] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#4A5568] mb-1">3 Sharing (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={dep.tripleSharingPrice ?? ''}
                            onChange={(e) => {
                              const copy = [...departures];
                              copy[idx] = { ...dep, tripleSharingPrice: e.target.value ? Number(e.target.value) : null };
                              setDepartures(copy);
                            }}
                            className="w-full px-2 py-1 text-xs border border-[#CBD5E1] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#4A5568] mb-1">2 Sharing (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={dep.doubleSharingPrice ?? ''}
                            onChange={(e) => {
                              const copy = [...departures];
                              copy[idx] = { ...dep, doubleSharingPrice: e.target.value ? Number(e.target.value) : null };
                              setDepartures(copy);
                            }}
                            className="w-full px-2 py-1 text-xs border border-[#CBD5E1] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-[#4A5568] mb-1">Single Occ. (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={dep.singleOccupancyPrice ?? ''}
                            onChange={(e) => {
                              const copy = [...departures];
                              copy[idx] = { ...dep, singleOccupancyPrice: e.target.value ? Number(e.target.value) : null };
                              setDepartures(copy);
                            }}
                            className="w-full px-2 py-1 text-xs border border-[#CBD5E1] bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 9: MEDIA & BROCHURE */}
          {step === 9 && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-[#153650] border-b border-[#E5E8ED] pb-2">
                Step 9 — Media Gallery & Brochure PDF
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Cover Image URL</label>
                  <input
                    type="text"
                    value={heroImageUrl}
                    onChange={(e) => setHeroImageUrl(e.target.value)}
                    placeholder="https://... or upload below"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                  <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer">
                    <Upload size={13} /> {uploading ? 'Uploading...' : 'Upload Cover Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], 'COVER')}
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Brochure PDF URL</label>
                  <input
                    type="text"
                    value={brochureUrl}
                    onChange={(e) => setBrochureUrl(e.target.value)}
                    placeholder="/uploads/packages/... or external PDF URL"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                  <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer">
                    <Upload size={13} /> {uploading ? 'Uploading...' : 'Upload PDF Brochure'}
                    <input
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], 'BROCHURE')}
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-[#E5E8ED] pt-4 space-y-3">
                <h3 className="text-xs font-bold text-[#153650] uppercase">Gallery Images</h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newMediaUrl}
                    onChange={(e) => setNewMediaUrl(e.target.value)}
                    placeholder="Paste image URL..."
                    className="flex-1 min-w-[220px] px-3 py-1.5 text-sm border border-[#CBD5E1]"
                  />
                  <input
                    type="text"
                    value={newMediaCaption}
                    onChange={(e) => setNewMediaCaption(e.target.value)}
                    placeholder="Caption (optional)"
                    className="w-48 px-3 py-1.5 text-sm border border-[#CBD5E1]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newMediaUrl.trim()) return;
                      setMediaGallery([
                        ...mediaGallery,
                        {
                          url: newMediaUrl.trim(),
                          caption: newMediaCaption.trim(),
                          isCover: false,
                          category: 'GALLERY',
                          sortOrder: mediaGallery.length,
                        },
                      ]);
                      setNewMediaUrl('');
                      setNewMediaCaption('');
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-[#153650] text-white"
                  >
                    Add URL
                  </button>
                  <label className="px-3 py-1.5 text-xs font-bold border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer inline-flex items-center gap-1">
                    <Upload size={13} /> Upload Image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], 'GALLERY')}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {mediaGallery.map((m, idx) => (
                    <div key={idx} className="border border-[#CBD5E1] p-2 bg-[#FAFBFD] space-y-2">
                      <div className="relative w-full h-32">
                        <Image
                          src={m.url}
                          alt={m.caption || 'Gallery'}
                          fill
                          sizes="(max-width: 768px) 100vw, 33vw"
                          loading="lazy"
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                      <input
                        type="text"
                        value={m.caption || ''}
                        onChange={(e) => {
                          const copy = [...mediaGallery];
                          copy[idx] = { ...m, caption: e.target.value };
                          setMediaGallery(copy);
                        }}
                        placeholder="Image caption..."
                        className="w-full px-2 py-1 text-xs border border-[#CBD5E1] bg-white"
                      />
                      <div className="flex justify-between items-center text-xs">
                        <button
                          type="button"
                          onClick={() => setHeroImageUrl(m.url)}
                          className="text-[#153650] font-semibold underline"
                        >
                          Set as Cover
                        </button>
                        <button
                          type="button"
                          onClick={() => setMediaGallery(mediaGallery.filter((_, i) => i !== idx))}
                          className="text-red-600"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 10: POLICIES & SEO */}
          {step === 10 && (
            <div className="space-y-5">
              <h2 className="text-base font-bold text-[#153650] border-b border-[#E5E8ED] pb-2">
                Step 10 — Policies & SEO Metadata
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Cancellation Policy</label>
                  <textarea
                    rows={3}
                    value={policies.cancellationPolicy}
                    onChange={(e) => setPolicies({ ...policies, cancellationPolicy: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Payment Policy</label>
                  <textarea
                    rows={3}
                    value={policies.paymentPolicy}
                    onChange={(e) => setPolicies({ ...policies, paymentPolicy: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Terms & Conditions</label>
                  <textarea
                    rows={3}
                    value={policies.termsAndConditions}
                    onChange={(e) => setPolicies({ ...policies, termsAndConditions: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Important Travel Information</label>
                  <textarea
                    rows={3}
                    value={policies.importantTravelInfo}
                    onChange={(e) => setPolicies({ ...policies, importantTravelInfo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">SEO Meta Title</label>
                  <input
                    type="text"
                    value={seo.metaTitle}
                    onChange={(e) => setSeo({ ...seo, metaTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1">Social Sharing Image URL</label>
                  <input
                    type="text"
                    value={seo.socialImageUrl}
                    onChange={(e) => setSeo({ ...seo, socialImageUrl: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#153650] mb-1">SEO Meta Description</label>
                  <textarea
                    rows={2}
                    value={seo.metaDescription}
                    onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step Footer Navigation */}
          <div className="pt-4 border-t border-[#E5E8ED] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className="px-4 py-2 text-xs font-bold border border-[#CBD5E1] text-[#153650] disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={14} /> Previous Step
            </button>
            <span className="text-xs font-mono text-[#718096]">
              Step {step} of {STEPS.length}
            </span>
            {step < STEPS.length ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
                className="px-4 py-2 text-xs font-bold bg-[#153650] text-white inline-flex items-center gap-1.5"
              >
                Next Step <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePublish}
                disabled={saving || publishing}
                className="px-4 py-2 text-xs font-bold bg-[#168653] text-white inline-flex items-center gap-1.5"
              >
                <Sparkles size={14} /> {publishing ? 'Publishing...' : 'Save & Publish Package'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
