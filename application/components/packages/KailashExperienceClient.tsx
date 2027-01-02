"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Expand,
  Info,
  Loader2,
  MapPin,
  Minus,
  Mountain,
  Plane,
  Plus,
  ShieldCheck,
  Sparkles,
  Train,
  Users,
  X,
} from "lucide-react";
import {
  KAILASH_CATEGORIES,
  KAILASH_GALLERY_IMAGES,
  KAILASH_PACKAGE_SLUG,
  KAILASH_VARIANTS,
  type KailashCategoryId,
  type KailashVariantSlug,
} from "@/lib/data/kailashCatalog";
import {
  calculateKailashQuotation,
  type KailashTierType,
} from "@/lib/pricing/kailash";
import { safeSubmitPackageEnquiry } from "@/lib/enquirySubmitter";
import {
  CustomerCategoryBar,
  CustomerClassificationModal,
} from "@/components/packages/CustomerClassificationModal";
import {
  deriveBookingType,
  normalizeCustomerCategory,
  type CustomerCategory,
} from "@/lib/packages/classification";

const SESSION_STORAGE_KEY = "varni_kailash_journey_session_v1";
const SELECTION_STORAGE_KEY = "varni_kailash_selection_v1";
const CATEGORY_SESSION_KEY = "varni_booking_category_v1";

interface Props {
  initialVariantSlug?: KailashVariantSlug;
  initialExchangeRate?: number;
}

function getOrCreateSessionKey(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `kailash-${crypto.randomUUID()}`
        : `kailash-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `kailash-${Date.now()}`;
  }
}

export default function KailashExperienceClient({ initialVariantSlug, initialExchangeRate }: Props) {
  const defaultVariant =
    initialVariantSlug && initialVariantSlug in KAILASH_VARIANTS
      ? KAILASH_VARIANTS[initialVariantSlug]
      : KAILASH_VARIANTS["kailash-via-lhasa"];

  const [sessionKey, setSessionKey] = useState<string>("");
  const [customerCategory, setCustomerCategory] = useState<CustomerCategory | null>(null);
  const [categoryHydrated, setCategoryHydrated] = useState<boolean>(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<KailashCategoryId>(
    defaultVariant.categoryId
  );
  const [selectedVariantSlug, setSelectedVariantSlug] = useState<KailashVariantSlug>(
    defaultVariant.slug
  );
  const [selectedDepartureCode, setSelectedDepartureCode] = useState<string>(
    defaultVariant.departures[0].code
  );
  const [tierType, setTierType] = useState<KailashTierType>("SIC");
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [infantsCount, setInfantsCount] = useState<number>(0);
  const [roomsCount, setRoomsCount] = useState<number>(1);
  const [singleRoomSupplement, setSingleRoomSupplement] = useState<boolean>(false);
  const [hotSpringSupplement, setHotSpringSupplement] = useState<boolean>(false);
  const [nriForeignSupplement, setNriForeignSupplement] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<"itinerary" | "hotels" | "inclusions">("itinerary");
  const [expandedDays, setExpandedDays] = useState<number[]>([1, 2]);
  const [mapModalOpen, setMapModalOpen] = useState<boolean>(false);
  const [galleryImage, setGalleryImage] = useState<{ src: string; title: string; location: string } | null>(null);

  // Enquiry Form State
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+1");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{ referenceId: string; message: string } | null>(null);

  // Server quote sync state
  const [approvedUsdToInrRate, setApprovedUsdToInrRate] = useState<number | null>(
    typeof initialExchangeRate === "number" && initialExchangeRate > 0 ? initialExchangeRate : null
  );
  const [serverQuoteLoading, setServerQuoteLoading] = useState(false);
  const [serverTotalUsd, setServerTotalUsd] = useState<number | null>(null);
  const [serverTotalInr, setServerTotalInr] = useState<number | null>(null);
  const hydratedRef = useRef(false);

  const activeCategory = useMemo(
    () => KAILASH_CATEGORIES.find((c) => c.id === selectedCategoryId) || KAILASH_CATEGORIES[0],
    [selectedCategoryId]
  );

  const activeVariant = useMemo(
    () => KAILASH_VARIANTS[selectedVariantSlug] || KAILASH_VARIANTS["kailash-via-lhasa"],
    [selectedVariantSlug]
  );

  const localQuote = useMemo(
    () =>
      calculateKailashQuotation({
        variantSlug: selectedVariantSlug,
        departureCode: selectedDepartureCode,
        tierType,
        customerCategory: customerCategory || "NRI",
        approvedUsdToInrRate,
        adultsCount,
        childrenCount,
        infantsCount,
        roomsCount,
        singleRoomSupplement,
        hotSpringSupplement,
        nriForeignSupplement,
      }),
    [
      selectedVariantSlug,
      selectedDepartureCode,
      tierType,
      customerCategory,
      approvedUsdToInrRate,
      adultsCount,
      childrenCount,
      infantsCount,
      roomsCount,
      singleRoomSupplement,
      hotSpringSupplement,
      nriForeignSupplement,
    ]
  );

  const trackEvent = useCallback(
    async (
      eventType: string,
      label: string,
      overrideSelection?: Partial<{
        variantSlug: KailashVariantSlug;
        departureCode: string;
        tierType: KailashTierType;
        adultsCount: number;
        childrenCount: number;
        infantsCount: number;
        roomsCount: number;
        singleRoomSupplement: boolean;
        hotSpringSupplement: boolean;
        nriForeignSupplement: boolean;
      }>,
      extraPayload?: Record<string, unknown>
    ) => {
      const key = sessionKey || getOrCreateSessionKey();
      if (!key) return;
      const selection = {
        variantSlug: overrideSelection?.variantSlug ?? selectedVariantSlug,
        departureCode: overrideSelection?.departureCode ?? selectedDepartureCode,
        tierType: overrideSelection?.tierType ?? tierType,
        adultsCount: overrideSelection?.adultsCount ?? adultsCount,
        childrenCount: overrideSelection?.childrenCount ?? childrenCount,
        infantsCount: overrideSelection?.infantsCount ?? infantsCount,
        roomsCount: overrideSelection?.roomsCount ?? roomsCount,
        singleRoomSupplement: overrideSelection?.singleRoomSupplement ?? singleRoomSupplement,
        hotSpringSupplement: overrideSelection?.hotSpringSupplement ?? hotSpringSupplement,
        nriForeignSupplement: overrideSelection?.nriForeignSupplement ?? nriForeignSupplement,
      };
      try {
        await fetch("/api/analytics/kailash-journey", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionKey: key,
            eventType,
            label,
            selection,
            payload: extraPayload,
          }),
        });
      } catch {
        // Non-blocking analytics
      }
    },
    [
      sessionKey,
      selectedVariantSlug,
      selectedDepartureCode,
      tierType,
      adultsCount,
      childrenCount,
      infantsCount,
      roomsCount,
      singleRoomSupplement,
      hotSpringSupplement,
      nriForeignSupplement,
    ]
  );

  // Hydrate persistent state on mount
  useEffect(() => {
    const key = getOrCreateSessionKey();
    setSessionKey(key);

    try {
      const savedCategory = normalizeCustomerCategory(
        window.sessionStorage.getItem(CATEGORY_SESSION_KEY)
      );
      if (savedCategory) {
        setCustomerCategory(savedCategory);
        setPhoneCountryCode(savedCategory === "INDIAN_RESIDENT" ? "+91" : "+1");
      }
    } catch {
      // Ignore storage errors
    }
    setCategoryHydrated(true);
    fetch("/api/pricing/exchange-rate")
      .then((r) => r.json())
      .then((d) => {
        if (d?.configured && typeof d?.rate === "number" && d.rate > 0) {
          setApprovedUsdToInrRate(d.rate);
        }
      })
      .catch(() => {});

    if (!initialVariantSlug) {
      try {
        const savedRaw = window.localStorage.getItem(SELECTION_STORAGE_KEY);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw);
          if (saved.variantSlug && saved.variantSlug in KAILASH_VARIANTS) {
            const v = KAILASH_VARIANTS[saved.variantSlug as KailashVariantSlug];
            setSelectedCategoryId(v.categoryId);
            setSelectedVariantSlug(v.slug);
            setSelectedDepartureCode(saved.departureCode || v.departures[0].code);
            if (saved.tierType === "EXCLUSIVE" || saved.tierType === "SIC") setTierType(saved.tierType);
            if (typeof saved.adultsCount === "number") setAdultsCount(saved.adultsCount);
            if (typeof saved.childrenCount === "number") setChildrenCount(saved.childrenCount);
            if (typeof saved.infantsCount === "number") setInfantsCount(saved.infantsCount);
            if (typeof saved.roomsCount === "number") setRoomsCount(saved.roomsCount);
            if (typeof saved.singleRoomSupplement === "boolean") setSingleRoomSupplement(saved.singleRoomSupplement);
            if (typeof saved.hotSpringSupplement === "boolean") setHotSpringSupplement(saved.hotSpringSupplement);
            if (typeof saved.nriForeignSupplement === "boolean") setNriForeignSupplement(saved.nriForeignSupplement);
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    hydratedRef.current = true;
    fetch("/api/analytics/kailash-journey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionKey: key,
        eventType: "PAGE_VIEW",
        label: `Viewed Kailash Tours (${defaultVariant.shortTitle})`,
        selection: {
          variantSlug: defaultVariant.slug,
          departureCode: defaultVariant.departures[0].code,
        },
      }),
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist selection to localStorage & sync authoritative server price
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(
        SELECTION_STORAGE_KEY,
        JSON.stringify({
          categoryId: selectedCategoryId,
          variantSlug: selectedVariantSlug,
          departureCode: selectedDepartureCode,
          tierType,
          adultsCount,
          childrenCount,
          infantsCount,
          roomsCount,
          singleRoomSupplement,
          hotSpringSupplement,
          nriForeignSupplement,
        })
      );
    } catch {
      // Ignore storage errors
    }

    const controller = new AbortController();
    setServerQuoteLoading(true);
    fetch("/api/packages/kailash-price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        variantSlug: selectedVariantSlug,
        departureCode: selectedDepartureCode,
        tierType,
        customerCategory: customerCategory || "NRI",
        adultsCount,
        childrenCount,
        infantsCount,
        roomsCount,
        singleRoomSupplement,
        hotSpringSupplement,
        nriForeignSupplement,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data?.quote) {
          if (typeof data.quote.estimatedTotalUsd === "number") {
            setServerTotalUsd(data.quote.estimatedTotalUsd);
          }
          setServerTotalInr(
            typeof data.quote.estimatedTotalInr === "number" ? data.quote.estimatedTotalInr : null
          );
        }
      })
      .catch(() => {})
      .finally(() => setServerQuoteLoading(false));

    return () => controller.abort();
  }, [
    selectedCategoryId,
    selectedVariantSlug,
    selectedDepartureCode,
    tierType,
    adultsCount,
    childrenCount,
    infantsCount,
    roomsCount,
    singleRoomSupplement,
    hotSpringSupplement,
    nriForeignSupplement,
    customerCategory,
  ]);

  const handleSelectCategory = (catId: KailashCategoryId) => {
    const cat = KAILASH_CATEGORIES.find((c) => c.id === catId);
    if (!cat) return;
    const firstSlug = cat.variantSlugs[0];
    const nextVariant = KAILASH_VARIANTS[firstSlug];
    setSelectedCategoryId(catId);
    setSelectedVariantSlug(firstSlug);
    setSelectedDepartureCode(nextVariant.departures[0].code);
    if (nextVariant.hotSpringSupplementUsd === null) setHotSpringSupplement(false);
    if (nextVariant.nriForeignSupplementUsd === null) setNriForeignSupplement(false);
    setExpandedDays([1, 2]);
    trackEvent("CATEGORY_SELECTED", `Selected category: ${cat.name}`, {
      variantSlug: firstSlug,
      departureCode: nextVariant.departures[0].code,
    });
  };

  const handleSelectVariant = (slug: KailashVariantSlug) => {
    const nextVariant = KAILASH_VARIANTS[slug];
    setSelectedVariantSlug(slug);
    setSelectedCategoryId(nextVariant.categoryId);
    setSelectedDepartureCode(nextVariant.departures[0].code);
    if (nextVariant.hotSpringSupplementUsd === null) setHotSpringSupplement(false);
    if (nextVariant.nriForeignSupplementUsd === null) setNriForeignSupplement(false);
    setExpandedDays([1, 2]);
    trackEvent("VARIANT_SELECTED", `Selected variant: ${nextVariant.shortTitle}`, {
      variantSlug: slug,
      departureCode: nextVariant.departures[0].code,
    });
  };

  const handleSelectDeparture = (code: string) => {
    setSelectedDepartureCode(code);
    const dep = activeVariant.departures.find((d) => d.code === code);
    trackEvent(
      "DEPARTURE_SELECTED",
      `Selected batch ${code}${dep ? ` (${dep.startDateDisplay})` : ""}`,
      { departureCode: code }
    );
  };

  const handleTierChange = (nextTier: KailashTierType) => {
    setTierType(nextTier);
    trackEvent(
      "TIER_CHANGED",
      `Switched to ${nextTier === "SIC" ? "Fixed Group (SIC)" : "Exclusive Private Group"}`,
      { tierType: nextTier }
    );
  };

  const handlePaxChange = (
    nextAdults: number,
    nextChildren: number,
    nextInfants: number,
    nextRooms?: number
  ) => {
    const clampedAdults = Math.max(1, Math.min(40, nextAdults));
    const clampedChildren = Math.max(0, Math.min(20, nextChildren));
    const clampedInfants = Math.max(0, Math.min(10, nextInfants));
    const computedRooms =
      nextRooms ??
      (singleRoomSupplement ? clampedAdults : Math.max(1, Math.ceil(clampedAdults / 2)));

    setAdultsCount(clampedAdults);
    setChildrenCount(clampedChildren);
    setInfantsCount(clampedInfants);
    setRoomsCount(computedRooms);

    trackEvent(
      "PAX_CHANGED",
      `Updated travelers: ${clampedAdults}A / ${clampedChildren}C / ${clampedInfants}I (${computedRooms} rooms)`,
      {
        adultsCount: clampedAdults,
        childrenCount: clampedChildren,
        infantsCount: clampedInfants,
        roomsCount: computedRooms,
      }
    );
  };

  const toggleItineraryDay = (day: number) => {
    setExpandedDays((prev) => {
      const exists = prev.includes(day);
      const next = exists ? prev.filter((d) => d !== day) : [...prev, day];
      if (!exists) {
        trackEvent("ITINERARY_DAY_EXPANDED", `Expanded Day ${day} (${activeVariant.shortTitle})`, undefined, {
          day,
          variantSlug: activeVariant.slug,
        });
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!fullName.trim() || fullName.trim().length < 2) {
      setSubmitError("Please enter your full name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setSubmitError("Please enter a valid email address.");
      return;
    }
    if (!phoneNumber.trim() || phoneNumber.trim().length < 5) {
      setSubmitError("Please enter your WhatsApp / mobile number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await safeSubmitPackageEnquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        phoneCountryCode,
        phoneNumber: phoneNumber.trim(),
        packageSlug: KAILASH_PACKAGE_SLUG,
        packageTitle: activeVariant.title,
        destination: "Mount Kailash & Lake Mansarovar, Tibet",
        duration: `${activeVariant.durationNights}N/${activeVariant.durationDays}D`,
        hotelTier: localQuote.tierLabel,
        adultsCount,
        childrenWithBedCount: childrenCount,
        childrenNoBedCount: 0,
        infantsCount,
        roomsCount,
        preferredTravelDate: localQuote.departure.startDateIso,
        departureLabel: `${localQuote.departure.code} (${localQuote.departure.startDateDisplay} – ${localQuote.departure.endDateDisplay})`,
        enquirySource: "PACKAGE_PAGE",
        kailashCategoryId: selectedCategoryId,
        kailashVariantSlug: selectedVariantSlug,
        kailashDepartureCode: selectedDepartureCode,
        kailashTierType: tierType,
        kailashSingleRoomSupplement: singleRoomSupplement,
        kailashHotSpringSupplement: hotSpringSupplement,
        kailashNriForeignSupplement: nriForeignSupplement,
        kailashJourneySessionKey: sessionKey || getOrCreateSessionKey(),
        customerCategory: customerCategory || "NRI",
        bookingType: deriveBookingType(adultsCount),
        currency: customerCategory === "INDIAN_RESIDENT" ? "INR" : "USD",
        specialRequests: specialRequests.trim() || undefined,
        whatsappConsent,
      });

      if (res.success && res.referenceId) {
        setSubmitSuccess({
          referenceId: res.referenceId,
          message: res.message || "Your Kailash Yatra enquiry has been registered.",
        });
      } else {
        setSubmitError(res.error || "Unable to submit enquiry. Please try again.");
      }
    } catch (err: any) {
      setSubmitError(err?.message || "Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectCustomerCategory = (cat: CustomerCategory) => {
    setCustomerCategory(cat);
    setPhoneCountryCode(cat === "INDIAN_RESIDENT" ? "+91" : "+1");
    try {
      window.sessionStorage.setItem(CATEGORY_SESSION_KEY, cat);
    } catch {
      // Ignore storage errors
    }
    trackEvent("CUSTOMER_CATEGORY_SELECTED", `Selected booking category: ${cat}`, undefined, {
      customerCategory: cat,
      currency: cat === "NRI" ? "USD" : "INR",
    });
  };

  const displayedTotalUsd = serverTotalUsd ?? localQuote.estimatedTotalUsd;
  const displayedTotalInr = serverTotalInr ?? localQuote.estimatedTotalInr;
  const bookingType = deriveBookingType(adultsCount);
  const priceHiddenUntilClassified = categoryHydrated && customerCategory === null;

  const formatCardStarting = (usd: number, prefix = "From ") => {
    if (customerCategory === "NRI") {
      return `${prefix}$${usd.toLocaleString("en-US")} USD`;
    }
    if (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate) {
      return `${prefix}₹${Math.round(usd * approvedUsdToInrRate).toLocaleString("en-IN")}`;
    }
    return "Price on Request (INR)";
  };

  const formatCardUnit = (usd: number, suffix = "/pp") => {
    if (customerCategory === "NRI") {
      return `$${usd.toLocaleString("en-US")}${suffix}`;
    }
    if (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate) {
      return `₹${Math.round(usd * approvedUsdToInrRate).toLocaleString("en-IN")}${suffix}`;
    }
    return "Price on Request (INR)";
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B2545]">
      <CustomerClassificationModal
        open={priceHiddenUntilClassified}
        destinationName="Kailash Mansarovar"
        onSelect={handleSelectCustomerCategory}
      />
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-[#0B2545] text-white">
        <div className="absolute inset-0">
          <img
            src="/images/packages/kailash/kailash-hero.jpg"
            alt="Sacred Mount Kailash at sunset from Lake Mansarovar"
            className="h-full w-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B2545]/80 via-[#0B2545]/60 to-[#0B2545]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-widest text-[#E0F2FE]">
            <Link href="/packages" className="hover:text-[#C8A253] transition-colors">
              Packages
            </Link>
            <ChevronRight className="h-3.5 w-3.5 opacity-60" />
            <span className="text-[#C8A253]">Sacred Kailash Mansarovar Yatra 2027</span>
          </div>

          <div className="mt-5 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A253]/40 bg-[#0B2545]/70 px-3.5 py-1 text-xs font-semibold text-[#F6E2A8] backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-[#C8A253]" />
              2027 NRI & Foreign Passport Special • Fixed Departures & Private Groups
            </div>
            <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Sacred Mount Kailash &amp; Lake Mansarovar Tours
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#E0F2FE]/90 sm:text-lg">
              Choose from four Himalayan pilgrimage routes — via Lhasa, Everest Base Camp, Kathmandu,
              or the Trans-China Sky Train. Every route includes official Tibet permits, pure
              vegetarian meals, and dedicated Yatra support.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 max-w-3xl">
            {[
              { icon: Calendar, label: "2027 Season", value: "May – Oct Batches" },
              { icon: Mountain, label: "Kailash Kora", value: "52 km • Dolma La 5,630m" },
              { icon: ShieldCheck, label: "Permits Included", value: "TTB, Alien & Military" },
              { icon: Compass, label: "4 Route Options", value: "12 to 24 Days" },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-md"
              >
                <item.icon className="h-4 w-4 text-[#C8A253]" />
                <div className="mt-1.5 text-[11px] uppercase tracking-wider text-[#E0F2FE]/75">
                  {item.label}
                </div>
                <div className="text-sm font-semibold text-white">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4-CATEGORY ROUTE SELECTOR */}
      <section className="mx-auto max-w-7xl px-4 -mt-8 relative z-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KAILASH_CATEGORIES.map((cat, idx) => {
            const isSelected = cat.id === selectedCategoryId;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`group text-left rounded-2xl border transition-all overflow-hidden flex flex-col bg-white ${
                  isSelected
                    ? "border-[#0B2545] ring-2 ring-[#C8A253] shadow-xl -translate-y-0.5"
                    : "border-slate-200 hover:border-[#0B2545]/40 shadow-sm hover:shadow-md"
                }`}
              >
                <div className="relative h-36 w-full overflow-hidden bg-slate-100">
                  <img
                    src={cat.heroImage}
                    alt={cat.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B2545]/85 via-[#0B2545]/25 to-transparent" />
                  <div className="absolute top-2.5 left-2.5 rounded-full bg-[#0B2545]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[#F6E2A8] backdrop-blur-sm">
                    0{idx + 1} • {cat.badge}
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between text-white">
                    <span className="font-serif text-base font-bold leading-tight">{cat.name}</span>
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <p className="text-xs text-slate-600 line-clamp-2">{cat.tagline}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <span className="text-[11px] font-medium text-slate-500">{cat.durationRange}</span>
                    <span className="text-sm font-bold text-[#0B2545]">
                      {formatCardStarting(cat.startingPriceUsd)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* VARIANT SUB-SELECTOR (especially for Lhasa + EBC 2 variants) */}
        {activeCategory.variantSlugs.length > 1 && (
          <div className="mt-5 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/60 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0B2545] mb-2.5">
              Choose Your {activeCategory.name} Variant ({activeCategory.variantSlugs.length} Options)
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activeCategory.variantSlugs.map((slug) => {
                const v = KAILASH_VARIANTS[slug];
                const isVarSelected = v.slug === selectedVariantSlug;
                return (
                  <button
                    key={v.slug}
                    type="button"
                    onClick={() => handleSelectVariant(v.slug)}
                    className={`rounded-xl border p-3.5 text-left transition-all flex items-center justify-between gap-3 ${
                      isVarSelected
                        ? "border-[#0B2545] bg-[#0B2545] text-white shadow-md"
                        : "border-slate-200 bg-white text-[#0B2545] hover:border-[#0B2545]/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{v.shortTitle}</span>
                        {v.slug.includes("ali-flight") && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isVarSelected ? "bg-[#C8A253] text-[#0B2545]" : "bg-[#E0F2FE] text-[#0B2545]"
                            }`}
                          >
                            <Plane className="h-3 w-3" /> Ali–Lhasa Flight
                          </span>
                        )}
                      </div>
                      <p className={`mt-1 text-xs ${isVarSelected ? "text-[#E0F2FE]" : "text-slate-600"}`}>
                        {v.subtitle}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {customerCategory === "NRI" || (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate) ? (
                        <>
                          <div className={`text-[11px] ${isVarSelected ? "text-[#E0F2FE]/80" : "text-slate-500"}`}>
                            From
                          </div>
                          <div className="text-base font-bold">
                            {formatCardStarting(v.startingPriceUsd, "")}
                          </div>
                        </>
                      ) : (
                        <div className="text-xs font-bold">Price on Request (INR)</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* MAIN CONFIGURATOR & DETAILS GRID */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {customerCategory && (
          <div className="mb-6">
            <CustomerCategoryBar
              customerCategory={customerCategory}
              currency={localQuote.currency}
              bookingType={bookingType}
              adultsCount={adultsCount}
              onChangeCategory={handleSelectCustomerCategory}
            />
          </div>
        )}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* LEFT COLUMN (7 cols): Journey Details, Configurator Controls, Route Map, Itinerary */}
          <div className="lg:col-span-7 space-y-8">
            {/* Active Package Header Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-semibold text-[#0B2545]">
                  Tour Code: {activeVariant.tourCode} • {activeVariant.durationLabel}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Entry / Exit: <strong className="text-[#0B2545]">{activeVariant.entryExit}</strong>
                </span>
              </div>
              <h2 className="mt-3 font-serif text-2xl font-bold text-[#0B2545]">
                {activeVariant.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {activeVariant.routeSummary}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {activeVariant.highlights.map((h) => (
                  <div key={h} className="flex items-start gap-2 text-xs text-slate-700">
                    <Check className="h-4 w-4 shrink-0 text-[#C8A253] mt-0.5" />
                    <span>{h}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* STEP 1: DEPARTURE BATCH SELECTOR */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#0B2545]">
                    1. Select 2027 Departure Batch
                  </h3>
                  <p className="text-xs text-slate-500">
                    11 scheduled batches from May to October 2027
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-[#0B2545]">
                  Batch: {localQuote.departure.code}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {activeVariant.departures.map((dep) => {
                  const isDepSelected = dep.code === localQuote.departure.code;
                  return (
                    <button
                      key={dep.code}
                      type="button"
                      onClick={() => handleSelectDeparture(dep.code)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        isDepSelected
                          ? "border-[#0B2545] bg-[#0B2545] text-white shadow-sm"
                          : "border-slate-200 bg-slate-50/70 text-[#0B2545] hover:border-[#0B2545]/40 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isDepSelected ? "text-[#C8A253]" : "text-slate-500"
                          }`}
                        >
                          {dep.code}
                        </span>
                        <span
                          className={`text-[10px] ${
                            isDepSelected ? "text-[#E0F2FE]" : "text-slate-400"
                          }`}
                        >
                          {dep.monthLabel.split(" ")[0]}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-bold">{dep.startDateDisplay}</div>
                      <div
                        className={`text-[11px] ${
                          isDepSelected ? "text-[#E0F2FE]/80" : "text-slate-500"
                        }`}
                      >
                        Ends {dep.endDateDisplay}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2: TOUR MODE & GROUP SIZE */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#0B2545]">
                  2. Tour Mode &amp; Group Configuration
                </h3>
                <p className="text-xs text-slate-500">
                  Choose fixed group departure (SIC) or private exclusive group pricing
                </p>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleTierChange("SIC")}
                    className={`rounded-xl border p-4 text-left transition-all ${
                      tierType === "SIC"
                        ? "border-[#0B2545] bg-[#E0F2FE]/60 ring-1 ring-[#0B2545]"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#0B2545]">Fixed Group (SIC)</span>
                      <span className="text-sm font-bold text-[#0B2545]">
                        {formatCardUnit(activeVariant.sicPriceUsd)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{activeVariant.sicLabel}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTierChange("EXCLUSIVE")}
                    className={`rounded-xl border p-4 text-left transition-all ${
                      tierType === "EXCLUSIVE"
                        ? "border-[#0B2545] bg-[#E0F2FE]/60 ring-1 ring-[#0B2545]"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#0B2545]">Exclusive Private Group</span>
                      <span className="text-xs font-semibold text-[#C8A253]">Group Tiered</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {customerCategory === "NRI" || (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate)
                        ? `Dedicated coach & guide • ${formatCardStarting(activeVariant.exclusiveTiers[activeVariant.exclusiveTiers.length - 1].pricePerPersonUsd, "From ")}/pp`
                        : "Dedicated coach & guide • Price on Request (INR)"}
                    </p>
                  </button>
                </div>

                {tierType === "EXCLUSIVE" && (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {activeVariant.exclusiveTiers.map((t) => {
                      const isBracketMatch =
                        adultsCount >= t.minPax && (t.maxPax === null || adultsCount <= t.maxPax);
                      return (
                        <div
                          key={t.label}
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            isBracketMatch
                              ? "border-[#0B2545] bg-[#0B2545] text-white"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                          }`}
                        >
                          <div className="font-semibold">{t.label}</div>
                          <div className="mt-0.5 font-bold">
                            {formatCardUnit(t.pricePerPersonUsd, " / adult")}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* TRAVELLERS & ROOMS */}
              <div className="border-t border-slate-100 pt-5">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    {
                      label: "Adults (12+ yrs)",
                      value: adultsCount,
                      onDec: () => handlePaxChange(adultsCount - 1, childrenCount, infantsCount),
                      onInc: () => handlePaxChange(adultsCount + 1, childrenCount, infantsCount),
                      min: 1,
                    },
                    {
                      label: "Children (2–11)",
                      value: childrenCount,
                      onDec: () => handlePaxChange(adultsCount, childrenCount - 1, infantsCount),
                      onInc: () => handlePaxChange(adultsCount, childrenCount + 1, infantsCount),
                      min: 0,
                    },
                    {
                      label: "Infants (<2)",
                      value: infantsCount,
                      onDec: () => handlePaxChange(adultsCount, childrenCount, infantsCount - 1),
                      onInc: () => handlePaxChange(adultsCount, childrenCount, infantsCount + 1),
                      min: 0,
                    },
                    {
                      label: "Rooms",
                      value: roomsCount,
                      onDec: () =>
                        handlePaxChange(adultsCount, childrenCount, infantsCount, Math.max(1, roomsCount - 1)),
                      onInc: () =>
                        handlePaxChange(adultsCount, childrenCount, infantsCount, Math.min(40, roomsCount + 1)),
                      min: 1,
                    },
                  ].map((ctrl) => (
                    <div key={ctrl.label} className="rounded-xl border border-slate-200 p-3 bg-slate-50/50">
                      <div className="text-[11px] font-medium text-slate-600">{ctrl.label}</div>
                      <div className="mt-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={ctrl.onDec}
                          disabled={ctrl.value <= ctrl.min}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#0B2545] disabled:opacity-40 hover:bg-slate-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-base font-bold text-[#0B2545]">{ctrl.value}</span>
                        <button
                          type="button"
                          onClick={ctrl.onInc}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#0B2545] hover:bg-slate-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* OPTIONAL SUPPLEMENTS */}
              <div className="border-t border-slate-100 pt-5 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Optional Supplements &amp; Requirements
                </div>

                <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={singleRoomSupplement}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const nextRooms = checked ? adultsCount : Math.max(1, Math.ceil(adultsCount / 2));
                        setSingleRoomSupplement(checked);
                        setRoomsCount(nextRooms);
                        trackEvent("SUPPLEMENT_TOGGLED", `Single Room Supplement: ${checked ? "Added" : "Removed"}`, {
                          singleRoomSupplement: checked,
                          roomsCount: nextRooms,
                        });
                      }}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0B2545]"
                    />
                    <div>
                      <div className="text-sm font-semibold text-[#0B2545]">Single Room Supplement</div>
                      <div className="text-xs text-slate-500">{activeVariant.singleRoomNote}</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#0B2545] shrink-0">
                    {customerCategory === "NRI" || (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate)
                      ? `+${formatCardUnit(activeVariant.singleRoomSupplementUsd, "/room")}`
                      : "Quote in INR"}
                  </span>
                </label>

                {activeVariant.hotSpringSupplementUsd !== null && (
                  <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={hotSpringSupplement}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setHotSpringSupplement(checked);
                          trackEvent("SUPPLEMENT_TOGGLED", `Mansarovar Hot Spring Resort: ${checked ? "Added" : "Removed"}`, {
                            hotSpringSupplement: checked,
                          });
                        }}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0B2545]"
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#0B2545]">
                          Hot Spring Resort Upgrade at Lake Mansarovar
                        </div>
                        <div className="text-xs text-slate-500">
                          Upgraded lakeside hot spring accommodation for your Mansarovar stay
                        </div>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-[#0B2545] shrink-0">
                      {customerCategory === "NRI" || (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate)
                        ? `+${formatCardUnit(activeVariant.hotSpringSupplementUsd, "/pp")}`
                        : "Quote in INR"}
                    </span>
                  </label>
                )}

                {activeVariant.nriForeignSupplementUsd !== null && (
                  <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={nriForeignSupplement}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNriForeignSupplement(checked);
                          trackEvent("SUPPLEMENT_TOGGLED", `NRI / Foreign National Supplement: ${checked ? "Added" : "Removed"}`, {
                            nriForeignSupplement: checked,
                          });
                        }}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0B2545]"
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#0B2545]">
                          NRI / Foreign National Permit Supplement
                        </div>
                        <div className="text-xs text-slate-500">
                          Mandatory supplement for NRI &amp; foreign passport holders on Kathmandu–Lhasa sector
                        </div>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-[#0B2545] shrink-0">
                      {customerCategory === "NRI" || (customerCategory === "INDIAN_RESIDENT" && approvedUsdToInrRate)
                        ? `+${formatCardUnit(activeVariant.nriForeignSupplementUsd, "/pp")}`
                        : "Quote in INR"}
                    </span>
                  </label>
                )}
              </div>
            </div>

            {/* EXPLORE THE KAILASH JOURNEY — ORIGINAL ROUTE MAP SHOWCASE */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
                    Official Route Blueprint
                  </span>
                  <h3 className="font-serif text-xl font-bold text-[#0B2545]">
                    Explore the Kailash Journey
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMapModalOpen(true);
                    trackEvent("MAP_OPENED", `Opened route map lightbox (${activeVariant.routeMapTitle})`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B2545]/20 bg-[#E0F2FE] px-3 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-[#BAE6FD] transition-colors"
                >
                  <Expand className="h-3.5 w-3.5" /> Zoom Route Map
                </button>
              </div>

              <div
                onClick={() => {
                  setMapModalOpen(true);
                  trackEvent("MAP_OPENED", `Opened route map lightbox (${activeVariant.routeMapTitle})`);
                }}
                className="mt-4 cursor-zoom-in overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              >
                <img
                  src={activeVariant.routeMapImage}
                  alt={activeVariant.routeMapTitle}
                  className="w-full h-auto object-contain"
                />
              </div>

              {/* Destination Photography Strip */}
              <div className="mt-5">
                <div className="text-xs font-semibold text-slate-600 mb-2.5">
                  Sacred Landmarks Along the Route
                </div>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {KAILASH_GALLERY_IMAGES.map((img) => (
                    <button
                      key={img.src}
                      type="button"
                      onClick={() => setGalleryImage(img)}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200"
                    >
                      <img
                        src={img.src}
                        alt={img.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1.5 text-left">
                        <div className="text-[10px] font-semibold text-white truncate">{img.title}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* TABBED ITINERARY / HOTELS / INCLUSIONS */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="flex border-b border-slate-200 bg-slate-50">
                {[
                  { id: "itinerary", label: `Day-Wise Itinerary (${activeVariant.durationDays} Days)` },
                  { id: "hotels", label: "Hotels & Camps" },
                  { id: "inclusions", label: "Inclusions & Exclusions" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex-1 px-4 py-3.5 text-xs sm:text-sm font-semibold transition-colors border-b-2 ${
                      activeTab === tab.id
                        ? "border-[#0B2545] bg-white text-[#0B2545]"
                        : "border-transparent text-slate-500 hover:text-[#0B2545]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-6">
                {activeTab === "itinerary" && (
                  <div className="space-y-2.5">
                    {activeVariant.itinerary.map((day) => {
                      const isOpen = expandedDays.includes(day.day);
                      return (
                        <div
                          key={day.day}
                          className="rounded-xl border border-slate-200 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => toggleItineraryDay(day.day)}
                            className="flex w-full items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 text-left hover:bg-slate-100/70 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <span className="flex h-7 w-14 shrink-0 items-center justify-center rounded-md bg-[#0B2545] text-[11px] font-bold text-white">
                                Day {String(day.day).padStart(2, "0")}
                              </span>
                              <span className="text-sm font-semibold text-[#0B2545]">
                                {day.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {day.elevation && (
                                <span className="hidden sm:inline-block rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#0B2545]">
                                  {day.elevation}
                                </span>
                              )}
                              <ChevronDown
                                className={`h-4 w-4 text-slate-500 transition-transform ${
                                  isOpen ? "rotate-180" : ""
                                }`}
                              />
                            </div>
                          </button>
                          {isOpen && (
                            <div className="border-t border-slate-100 bg-white px-4 py-3 text-xs text-slate-600 leading-relaxed">
                              <p>{day.summary}</p>
                              {day.highlights.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {day.highlights.map((hl) => (
                                    <span
                                      key={hl}
                                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#0B2545]"
                                    >
                                      {hl}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeTab === "hotels" && (
                  <div className="space-y-3">
                    {activeVariant.hotels.map((h) => (
                      <div
                        key={h.location}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5"
                      >
                        <div className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
                          <MapPin className="h-4 w-4 text-[#C8A253]" />
                          {h.location}
                        </div>
                        <div className="text-xs text-slate-600">{h.hotel}</div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === "inclusions" && (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#0B2545] mb-2.5">What&apos;s Included</h4>
                      <ul className="space-y-2">
                        {activeVariant.inclusions.map((inc) => (
                          <li key={inc} className="flex items-start gap-2 text-xs text-slate-700">
                            <Check className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                            <span>{inc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-[#0B2545] mb-2.5">What&apos;s Excluded</h4>
                      <ul className="space-y-2">
                        {activeVariant.exclusions.map((exc) => (
                          <li key={exc} className="flex items-start gap-2 text-xs text-slate-600">
                            <X className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
                            <span>{exc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (5 cols): STICKY AUTHORITATIVE PRICING & ENQUIRY FORM */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-[#0B2545]/15 bg-white p-6 shadow-lg">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">
                    Authoritative 2027 Tariff
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    {!customerCategory ? (
                      <span className="font-serif text-xl font-bold text-slate-400">
                        Select booking category...
                      </span>
                    ) : !localQuote.priceAvailable ? (
                      <span className="font-serif text-2xl font-bold text-[#0B2545]">
                        Price on Request (INR)
                      </span>
                    ) : localQuote.isTemporaryConversion && displayedTotalInr !== null ? (
                      <>
                        <span className="font-serif text-3xl font-bold text-[#0B2545]">
                          ₹{displayedTotalInr.toLocaleString("en-IN")}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          Temp. INR Est.
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-serif text-3xl font-bold text-[#0B2545]">
                          ${displayedTotalUsd.toLocaleString("en-US")}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">USD Total Est.</span>
                      </>
                    )}
                    {serverQuoteLoading && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {!customerCategory
                      ? "Choose Indian Resident or NRI to view pricing"
                      : !localQuote.priceAvailable
                      ? `INR quote on request • ${bookingType} (${adultsCount} Adults) • ${localQuote.departure.code}`
                      : localQuote.isTemporaryConversion && localQuote.unitPriceInr !== null
                      ? `₹${localQuote.unitPriceInr.toLocaleString("en-IN")} / adult (Rate ₹${localQuote.appliedExchangeRate}/USD) • ${bookingType} • ${localQuote.departure.code}`
                      : `$${localQuote.unitPriceUsd.toLocaleString("en-US")} USD / adult • ${bookingType} • ${localQuote.departure.code} (${localQuote.departure.startDateDisplay})`}
                  </div>
                </div>
                <span className="rounded-lg bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-bold text-[#0B2545]">
                  {activeVariant.durationNights}N / {activeVariant.durationDays}D
                </span>
              </div>

              {/* Price Breakdown */}
              <div className="mt-4 space-y-2 border-b border-slate-100 pb-4 text-xs">
                {localQuote.breakdown.map((row) => (
                  <div key={row.label} className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-700">{row.label}</div>
                      <div className="text-[11px] text-slate-500">{row.quantityLabel}</div>
                    </div>
                    <div className="font-bold text-[#0B2545] shrink-0">
                      {localQuote.isTemporaryConversion && row.totalInr !== null && row.totalInr !== undefined
                        ? `₹${row.totalInr.toLocaleString("en-IN")}`
                        : row.totalUsd !== null
                        ? `$${row.totalUsd.toLocaleString("en-US")}`
                        : row.note || "Quote req."}
                    </div>
                  </div>
                ))}

                <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 flex items-center justify-between">
                  <span>Booking Advance Required:</span>
                  <strong className="text-[#0B2545]">
                    ${localQuote.bookingDepositUsd.toLocaleString("en-US")} USD (₹{localQuote.bookingDepositInr.toLocaleString("en-IN")})
                  </strong>
                </div>

                {localQuote.requiresManualConfirmation && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
                    <Info className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <strong>Confirmed Quotation Required:</strong>{" "}
                      {localQuote.confirmationReasons.join(" ")}
                    </div>
                  </div>
                )}
              </div>

              {/* ENQUIRY FORM */}
              {submitSuccess ? (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Check className="h-5 w-5" />
                  </div>
                  <h4 className="mt-3 font-serif text-lg font-bold text-emerald-950">
                    Kailash Enquiry Registered!
                  </h4>
                  <p className="mt-1 text-xs text-emerald-800">{submitSuccess.message}</p>
                  <div className="mt-3 inline-block rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#0B2545] border border-emerald-200">
                    Reference: {submitSuccess.referenceId}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubmitSuccess(null)}
                    className="mt-4 block w-full rounded-lg border border-emerald-300 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    Submit Another Enquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
                    Request Official Booking &amp; Permit Checklist
                  </div>

                  {submitError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {submitError}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Full Name (as per Passport) *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rajeshbhai Patel"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B2545] focus:border-[#0B2545] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B2545] focus:border-[#0B2545] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      WhatsApp / Mobile Number *
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={phoneCountryCode}
                        onChange={(e) => setPhoneCountryCode(e.target.value)}
                        className="w-24 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm text-[#0B2545]"
                      >
                        <option value="+1">🇺🇸 +1</option>
                        <option value="+44">🇬🇧 +44</option>
                        <option value="+91">🇮🇳 +91</option>
                        <option value="+61">🇦🇺 +61</option>
                        <option value="+971">🇦🇪 +971</option>
                        <option value="+65">🇸🇬 +65</option>
                      </select>
                      <input
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="Phone number"
                        className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B2545] focus:border-[#0B2545] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Passport Nationality / Special Notes
                    </label>
                    <textarea
                      rows={2}
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      placeholder="e.g. US Passport, Jain meals, senior citizen assistance..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-[#0B2545] focus:border-[#0B2545] focus:outline-none"
                    />
                  </div>

                  <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whatsappConsent}
                      onChange={(e) => setWhatsappConsent(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#0B2545]"
                    />
                    <span>
                      I agree to receive Yatra updates, permit checklists, and quotation details from
                      Varni Holidays via WhatsApp.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#0B2545] py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#133863] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Submitting Enquiry...
                      </>
                    ) : (
                      <>
                        <Users className="h-4 w-4 text-[#C8A253]" /> Lock 2027 Tariff &amp; Enquire
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ROUTE MAP LIGHTBOX MODAL */}
      {mapModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setMapModalOpen(false)}
        >
          <div
            className="relative max-w-5xl w-full rounded-2xl bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
              <div>
                <h4 className="font-serif text-lg font-bold text-[#0B2545]">
                  {activeVariant.routeMapTitle}
                </h4>
                <p className="text-xs text-slate-500">{activeVariant.routeSummary}</p>
              </div>
              <button
                type="button"
                onClick={() => setMapModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={activeVariant.routeMapImage}
              alt={activeVariant.routeMapTitle}
              className="w-full max-h-[78vh] object-contain rounded-lg"
            />
          </div>
        </div>
      )}

      {/* GALLERY LIGHTBOX MODAL */}
      {galleryImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setGalleryImage(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl bg-[#0B2545] p-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setGalleryImage(null)}
              className="absolute right-4 top-4 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/80"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={galleryImage.src}
              alt={galleryImage.title}
              className="w-full max-h-[75vh] object-contain rounded-xl"
            />
            <div className="mt-2.5 px-2 pb-1">
              <div className="font-serif text-base font-bold">{galleryImage.title}</div>
              <div className="text-xs text-[#E0F2FE]">{galleryImage.location}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
