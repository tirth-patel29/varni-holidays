'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { useCrm } from '@/components/crm/CrmContext';
import {
  createQuotationAction,
  updateQuotationDraftAction,
  getQuotationDetailsAction,
  searchCrmCustomersAndLeadsAction,
  getPackageCatalogueAction,
  getPackageCatalogueItemAction,
  getHotelCatalogueAction,
  saveManualHotelAction,
} from '@/app/actions/quotations';
import { calculateQuotationPricing, QuotationPricingInput } from '@/lib/quotations/pricing';
import type { FlightQuotationDetails } from '@/lib/crm/types';
import FlightQuotationBuilder, {
  createDefaultFlightOption,
} from '@/components/admin/quotations/FlightQuotationBuilder';
import {
  Compass,
  Building2,
  Plane,
  Users,
  Search,
  Plus,
  Trash2,
  Calendar,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Tag,
  CreditCard,
  FileText,
  AlertCircle,
  HelpCircle,
  ChevronDown,
  Loader2,
} from 'lucide-react';

export default function CreateQuotationPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] bg-[#F7F8FA]">
          <div className="w-6 h-6 border-2 border-[#153650] border-t-transparent rounded-none animate-spin mb-3" />
          <p className="text-xs font-semibold text-[#718096] uppercase font-mono">
            Loading Quotation Builder...
          </p>
        </div>
      }
    >
      <CreateQuotationContent />
    </Suspense>
  );
}

function CreateQuotationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useCrm();

  const paramCustomerId = searchParams.get('customerId');
  const paramLeadId = searchParams.get('leadId');
  const paramCustomerName = searchParams.get('customerName');
  const paramCustomerPhone = searchParams.get('customerPhone');
  const paramCustomerEmail = searchParams.get('customerEmail');
  const paramDestination = searchParams.get('destination');
  const paramType = searchParams.get('type');
  const paramEditId = searchParams.get('editId');

  // Step 1: Quotation Type
  const [quotationType, setQuotationType] = useState<'PACKAGE' | 'HOTEL' | 'FLIGHT'>(
    paramType === 'FLIGHT' ? 'FLIGHT' : paramType === 'HOTEL' ? 'HOTEL' : 'PACKAGE'
  );
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(paramEditId);

  // Flight Quotation State
  const [flightDetails, setFlightDetails] = useState<FlightQuotationDetails>(() => {
    const firstOpt = createDefaultFlightOption(0, 1, 0, 0, true);
    return {
      tripType: 'ONE_WAY',
      adultsCount: 1,
      childrenCount: 0,
      infantsCount: 0,
      currency: 'INR',
      quotationDate: new Date().toISOString().split('T')[0],
      recommendedOptionId: firstOpt.id,
      fareRemarks: '',
      options: [firstOpt],
    };
  });
  const [pendingFlightFiles, setPendingFlightFiles] = useState<File[]>([]);

  // Step 2: CRM & Customer Link
  const [customerMode, setCustomerMode] = useState<'ENQUIRY' | 'EXISTING_CUSTOMER' | 'MANUAL'>('ENQUIRY');
  const [crmSearch, setCrmSearch] = useState('');
  const [searchResults, setSearchResults] = useState<{ customers: any[]; leads: any[] }>({ customers: [], leads: [] });
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [quotationCurrency, setQuotationCurrency] = useState<'INR' | 'USD'>('INR');
  const [originalEnquiryCurrency, setOriginalEnquiryCurrency] = useState<string | null>(null);
  const [currencyOverrideReason, setCurrencyOverrideReason] = useState('');
  const [exchangeRateUsed, setExchangeRateUsed] = useState('');
  const [enquiryClassificationBanner, setEnquiryClassificationBanner] = useState<string | null>(null);

  // Step 3: Catalogues
  const [packages, setPackages] = useState<any[]>([]);
  const [hotels, setHotels] = useState<any[]>([]);
  const [selectedPackageSlug, setSelectedPackageSlug] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedPackageVariantId, setSelectedPackageVariantId] = useState('');
  const [packageSearchQuery, setPackageSearchQuery] = useState('');
  const [loadingPackageDetails, setLoadingPackageDetails] = useState(false);
  const [selectedPackageMeta, setSelectedPackageMeta] = useState<{
    highlights?: string[];
    accommodations?: Array<{ hotelName: string; destination: string; nightsCount: number; mealPlan?: string | null }>;
    bestTravelSeason?: string | null;
    pickupLocation?: string;
    dropLocation?: string;
    packageOptions?: Array<{
      id: string;
      name: string;
      code: string;
      startingPriceInr: number;
      hotelCategory?: string | null;
      mealPlan?: string | null;
      transportType?: string | null;
      hotelNames?: string[];
      notes?: string | null;
    }>;
  } | null>(null);
  const [selectedHotelId, setSelectedHotelId] = useState('');

  // Proposal Meta
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [durationNights, setDurationNights] = useState<number>(6);
  const [durationDays, setDurationDays] = useState<number>(7);
  const [travelStartDate, setTravelStartDate] = useState('');
  const [travelEndDate, setTravelEndDate] = useState('');
  const [hotelCategory, setHotelCategory] = useState('Deluxe (3-Star Premium)');
  const [mealPlan, setMealPlan] = useState('CPAI (Breakfast Included)');
  const [transportType, setTransportType] = useState('AC Sedan (Etios / Dzire)');

  // Itinerary (for Package)
  const [itineraryDays, setItineraryDays] = useState<
    Array<{ dayNumber: number; title: string; description: string; meals: string; stayDestination: string }>
  >([]);

  // Hotel Details (for Hotel)
  const [hotelName, setHotelName] = useState('');
  const [hotelLocation, setHotelLocation] = useState('');
  const [roomType, setRoomType] = useState('');
  const [hotelMealPlan, setHotelMealPlan] = useState('CP');
  const [checkInTime, setCheckInTime] = useState('02:00 PM');
  const [checkOutTime, setCheckOutTime] = useState('11:00 AM');
  const [hotelPerks, setHotelPerks] = useState<string[]>([]);

  // Inclusions & Exclusions
  const [inclusions, setInclusions] = useState<string[]>([]);
  const [exclusions, setExclusions] = useState<string[]>([]);
  const [newInclusion, setNewInclusion] = useState('');
  const [newExclusion, setNewExclusion] = useState('');

  // Step 4: Editable Pricing Engine
  const [pricingBasis, setPricingBasis] = useState<'PER_PERSON' | 'TOTAL_GROUP'>('TOTAL_GROUP');
  const [basePrice, setBasePrice] = useState<number>(24500);
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [childPricePerPax, setChildPricePerPax] = useState<number>(0);
  const [infantsCount, setInfantsCount] = useState<number>(0);
  const [infantPricePerPax, setInfantPricePerPax] = useState<number>(0);
  const [roomsCount, setRoomsCount] = useState<number>(1);
  const [savingHotel, setSavingHotel] = useState(false);
  const [hotelSaveNotice, setHotelSaveNotice] = useState<string | null>(null);
  const [transportCharges, setTransportCharges] = useState<number>(0);
  const [extraCharges, setExtraCharges] = useState<number>(0);
  const [additionalServices, setAdditionalServices] = useState<
    Array<{ id: string; title: string; quantity: number; unitPriceInr: number }>
  >([]);
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('FIXED');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [taxPercent, setTaxPercent] = useState<number>(5);

  // Terms & Validity
  const [terms, setTerms] = useState(
    '1. 25% booking advance required to confirm reservation.\n2. 50% payable upon voucher issuance.\n3. Balance 25% payable 7 days prior to travel.\n4. Standard airline and hotel cancellation terms apply.\n5. Quotation valid for 7 days from issue date.'
  );
  const [customerNotes, setCustomerNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load Catalogues on Mount
  useEffect(() => {
    async function loadCatalogues() {
      const [pkgRes, hotelRes] = await Promise.all([
        getPackageCatalogueAction(),
        getHotelCatalogueAction(),
      ]);
      if (pkgRes.success) setPackages(pkgRes.packages || []);
      if (hotelRes.success) setHotels(hotelRes.hotels || []);
    }
    loadCatalogues();
  }, []);

  // Load Existing Draft when ?editId= is passed
  useEffect(() => {
    async function loadDraftForEdit() {
      if (!paramEditId) return;
      const res = await getQuotationDetailsAction(paramEditId);
      if (res.success && res.quotation) {
        const q = res.quotation;
        setEditingQuotationId(q.id);
        setQuotationType(q.quotationType === 'FLIGHT' ? 'FLIGHT' : q.quotationType === 'HOTEL' ? 'HOTEL' : 'PACKAGE');
        setSelectedCustomerId(q.customerId || null);
        setSelectedLeadId(q.leadId || null);
        setCustomerName(q.customerName || res.customer?.fullName || '');
        setCustomerPhone(q.customerPhone || res.customer?.phoneNumber || '');
        setCustomerEmail(q.customerEmail || res.customer?.email || '');
        setCustomerCity(res.customer?.city || '');
        setTitle(q.title || '');
        setDestination(q.destination || '');
        if (q.durationNights) setDurationNights(q.durationNights);
        if (q.durationDays) setDurationDays(q.durationDays);
        if (q.travelStartDate) setTravelStartDate(String(q.travelStartDate).slice(0, 10));
        if (q.travelEndDate) setTravelEndDate(String(q.travelEndDate).slice(0, 10));
        if (q.adultsCount) setAdultsCount(q.adultsCount);
        if (q.childrenCount !== undefined) setChildrenCount(q.childrenCount);
        if (q.roomsCount) setRoomsCount(q.roomsCount);
        if (q.basePriceInr !== undefined) setBasePrice(q.basePriceInr);
        if (q.transportChargesInr !== undefined) setTransportCharges(q.transportChargesInr);
        if (q.extraChargesInr !== undefined) setExtraCharges(q.extraChargesInr);
        if (q.discountType) setDiscountType(q.discountType);
        if (q.discountValue !== undefined) setDiscountValue(q.discountValue);
        if (q.taxPercent !== undefined) setTaxPercent(q.taxPercent);
        if (q.inclusions) setInclusions(q.inclusions);
        if (q.exclusions) setExclusions(q.exclusions);
        if (Array.isArray(q.itineraryDays)) {
          setItineraryDays(
            q.itineraryDays.map((d: any, idx: number) => ({
              dayNumber: d.dayNumber ?? idx + 1,
              title: d.title || '',
              description: d.description || '',
              meals: d.meals || '',
              stayDestination: d.stayDestination || '',
            }))
          );
        }
        if (q.hotelDetails) {
          setHotelName(q.hotelDetails.hotelName || '');
          setHotelLocation(q.hotelDetails.location || '');
          setRoomType(q.hotelDetails.roomType || '');
          setHotelMealPlan(q.hotelDetails.mealPlan || 'CP');
          setCheckInTime(q.hotelDetails.checkInTime || '02:00 PM');
          setCheckOutTime(q.hotelDetails.checkOutTime || '11:00 AM');
          setHotelPerks(Array.isArray(q.hotelDetails.perks) ? q.hotelDetails.perks : []);
        }
        const qSnap = (q as any).pricingSnapshot || (q as any).pricingSnapshotJson;
        if (qSnap) {
          if (qSnap.pricingBasis) setPricingBasis(qSnap.pricingBasis);
          if (qSnap.childPricePerPaxInr !== undefined) setChildPricePerPax(qSnap.childPricePerPaxInr);
          if (qSnap.infantsCount !== undefined) setInfantsCount(qSnap.infantsCount);
          if (qSnap.infantPricePerPaxInr !== undefined) setInfantPricePerPax(qSnap.infantPricePerPaxInr);
          if (Array.isArray(qSnap.additionalServices)) {
            setAdditionalServices(qSnap.additionalServices);
          }
        }
        if (q.flightDetails) setFlightDetails(q.flightDetails);
        if (q.terms) setTerms(q.terms);
        if (q.internalNotes) setInternalNotes(q.internalNotes);
        if (q.customerNotes) setCustomerNotes(q.customerNotes);
        if (q.validUntil) setValidUntil(String(q.validUntil).slice(0, 10));
      }
    }
    loadDraftForEdit();
  }, [paramEditId]);

  // Pre-fill from URL query parameters (Customer Dossier / Lead Actions)
  useEffect(() => {
    async function initFromParams() {
      if (paramCustomerId) {
        setCustomerMode('EXISTING_CUSTOMER');
        setSelectedCustomerId(paramCustomerId);

        const res = await searchCrmCustomersAndLeadsAction(paramCustomerId);
        if (res.success && res.customers && res.customers.length > 0) {
          const match = res.customers.find((c: any) => c.id === paramCustomerId) || res.customers[0];
          setCustomerName(match.fullName || '');
          setCustomerPhone(match.phoneNumber || '');
          setCustomerEmail(match.email || '');
          setCustomerCity(match.city || '');
        } else {
          if (paramCustomerName) setCustomerName(paramCustomerName);
          if (paramCustomerPhone) setCustomerPhone(paramCustomerPhone);
          if (paramCustomerEmail) setCustomerEmail(paramCustomerEmail);
        }
      }

      if (paramLeadId) {
        setSelectedLeadId(paramLeadId);
        const res = await searchCrmCustomersAndLeadsAction(paramLeadId);
        if (res.success && res.leads && res.leads.length > 0) {
          const match = res.leads.find((l: any) => l.id === paramLeadId) || res.leads[0];
          handleSelectLead(match);
        }
      }

      if (paramDestination) {
        setDestination(paramDestination);
      }
    }
    initFromParams();
  }, [paramCustomerId, paramLeadId, paramCustomerName, paramCustomerPhone, paramCustomerEmail, paramDestination]);

  // Real-time Pricing Preview
  const pricingPreview = calculateQuotationPricing({
    pricingBasis,
    basePriceInr: basePrice,
    adultsCount,
    childrenCount,
    childPricePerPaxInr: childPricePerPax,
    infantsCount,
    infantPricePerPaxInr: infantPricePerPax,
    roomsCount,
    transportChargesInr: transportCharges,
    additionalServices,
    extraChargesInr: extraCharges,
    discountType,
    discountValue,
    taxPercent,
  });

  // Handle CRM Search
  useEffect(() => {
    if (!crmSearch.trim()) {
      setSearchResults({ customers: [], leads: [] });
      return;
    }
    const timer = setTimeout(async () => {
      const res = await searchCrmCustomersAndLeadsAction(crmSearch);
      if (res.success) {
        setSearchResults({ customers: res.customers, leads: res.leads });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [crmSearch]);

  // Handle selecting a Lead from CRM
  const handleSelectLead = (lead: any) => {
    setSelectedLeadId(lead.id);
    setSelectedCustomerId(null);
    setCustomerName(lead.customerName || '');
    setCustomerPhone(lead.customerPhone || '');
    setCustomerEmail(lead.customerEmail || '');

    // Auto-populate from lead details if available
    if (lead.serviceType === 'FLIGHT' || lead.flightDetail) {
      setQuotationType('FLIGHT');
      const fd = lead.flightDetail;
      if (fd) {
        const adults = Math.max(1, Number(fd.adultsCount) || 1);
        const children = Math.max(0, Number(fd.childrenCount) || 0);
        const infants = Math.max(0, Number(fd.infantsCount) || 0);
        const segs = Array.isArray(fd.segments) && fd.segments.length > 0 ? fd.segments : [];
        const firstSeg = segs[0];
        if (firstSeg) {
          setTitle(`Flight Quotation: ${firstSeg.origin} to ${firstSeg.destination}`);
        }
        setFlightDetails((prev) => {
          const opt = prev.options[0] || createDefaultFlightOption(0, adults, children, infants, true);
          const updatedSegments =
            segs.length > 0
              ? segs.map((s: any, idx: number) => ({
                  ...(opt.segments[idx] || opt.segments[0]),
                  id: `seg-${Date.now()}-${idx}`,
                  segmentOrder: idx + 1,
                  origin: s.origin || '',
                  destination: s.destination || '',
                  departureDate: s.departureDate || '',
                  arrivalDate: (s as any).arrivalDate || s.departureDate || '',
                  cabinClass: fd.cabinClass || 'ECONOMY',
                }))
              : opt.segments;
          return {
            ...prev,
            tripType: fd.tripType || prev.tripType,
            adultsCount: adults,
            childrenCount: children,
            infantsCount: infants,
            options: [{ ...opt, segments: updatedSegments }, ...prev.options.slice(1)],
          };
        });
      }
    } else if (lead.packageDetail) {
      const p = lead.packageDetail;
      const enqCur = (p.currency || 'INR').toUpperCase() === 'USD' ? 'USD' : 'INR';
      setOriginalEnquiryCurrency(enqCur);
      setQuotationCurrency(enqCur);
      setCurrencyOverrideReason('');
      const snap = p.priceSnapshotJson as any;
      setExchangeRateUsed(snap?.appliedExchangeRate ? String(snap.appliedExchangeRate) : '');
      const pkgTitle =
        p.packageNameSnapshot ||
        snap?.variantTitle ||
        snap?.departure?.title ||
        p.packageName ||
        lead.title;
      if (pkgTitle) setTitle(pkgTitle);
      if (lead.destination) setDestination(lead.destination);
      if (p.adultsCount) setAdultsCount(p.adultsCount);
      if (p.childrenWithBedCount || p.childrenNoBedCount) {
        setChildrenCount((p.childrenWithBedCount || 0) + (p.childrenNoBedCount || 0));
      }
      if (p.roomsCount) setRoomsCount(p.roomsCount);
      if (p.preferredTravelDate) setTravelStartDate(String(p.preferredTravelDate).slice(0, 10));
      const unitAmt = Number(p.quotedUnitPriceInr ?? snap?.unitPriceUsd ?? snap?.pricePerPersonInr ?? 0);
      if (unitAmt > 0) setBasePrice(unitAmt);

      const catLabel = p.customerCategory || snap?.customerCategory || (enqCur === 'USD' ? 'NRI' : 'INDIAN_RESIDENT');
      const bkType = p.bookingType || snap?.bookingType || ((p.adultsCount || 2) >= 11 ? 'GROUP' : 'PERSONAL');
      setEnquiryClassificationBanner(`${bkType} • ${catLabel} • ${enqCur}`);

      const targetSlug =
        snap?.type === 'KAILASH' || p.rateBasis?.startsWith('Kailash ')
          ? 'kailash-mansarovar-yatra-2027'
          : p.packageSlug;
      if (targetSlug) {
        handleSelectPackage(targetSlug, snap?.variantSlug || undefined, true);
      }
    }
    setCrmSearch('');
  };

  // Handle selecting a Customer from CRM
  const handleSelectCustomer = (cust: any) => {
    setSelectedCustomerId(cust.id);
    setSelectedLeadId(null);
    setCustomerName(cust.fullName || '');
    setCustomerPhone(cust.phoneNumber || '');
    setCustomerEmail(cust.email || '');
    setCustomerCity(cust.city || '');
    setCrmSearch('');
  };

  const applyPackageDataToForm = (
    pkg: any,
    preferredVariantCode?: string,
    preservePricing = false
  ) => {
    if (!pkg) return;
    setSelectedPackageId(pkg.id || '');
    setTitle(pkg.title || '');
    setDestination(pkg.destination || '');
    if (pkg.durationNights) setDurationNights(pkg.durationNights);
    if (pkg.durationDays) setDurationDays(pkg.durationDays);
    if (!preservePricing) {
      if (pkg.currency === 'USD' || pkg.currency === 'INR') {
        setQuotationCurrency(pkg.currency);
      }
      if (typeof pkg.defaultPriceInr === 'number' && pkg.defaultPriceInr > 0) {
        setBasePrice(pkg.defaultPriceInr);
        setPricingBasis('PER_PERSON');
      }
    }
    if (pkg.hotelCategory) setHotelCategory(pkg.hotelCategory);
    if (pkg.mealPlan) setMealPlan(pkg.mealPlan);
    if (pkg.transportType) setTransportType(pkg.transportType);
    const opts = Array.isArray(pkg.packageOptions) ? pkg.packageOptions : [];
    const matchedOpt = preferredVariantCode
      ? opts.find((o: any) => o.code === preferredVariantCode || o.id === preferredVariantCode) || opts[0]
      : opts[0];

    const activeInclusions =
      Array.isArray(matchedOpt?.inclusions) && matchedOpt.inclusions.length > 0
        ? matchedOpt.inclusions
        : Array.isArray(pkg.inclusions)
        ? pkg.inclusions
        : [];
    const activeExclusions =
      Array.isArray(matchedOpt?.exclusions) && matchedOpt.exclusions.length > 0
        ? matchedOpt.exclusions
        : Array.isArray(pkg.exclusions)
        ? pkg.exclusions
        : [];
    const activeItinerary =
      Array.isArray(matchedOpt?.itineraryDays) && matchedOpt.itineraryDays.length > 0
        ? matchedOpt.itineraryDays
        : Array.isArray(pkg.itineraryDays)
        ? pkg.itineraryDays
        : [];

    setInclusions([...activeInclusions]);
    setExclusions([...activeExclusions]);
    setItineraryDays(
      activeItinerary.map((d: any) => ({
        dayNumber: d.dayNumber,
        title: d.title || '',
        description: d.description || '',
        meals: d.meals || '',
        stayDestination: d.stayDestination || '',
      }))
    );
    if (activeItinerary.length > 1) {
      setDurationDays(activeItinerary.length);
      setDurationNights(activeItinerary.length - 1);
    }
    setTaxPercent(5); // 5% GST standard for tour packages
    setSelectedPackageVariantId(matchedOpt?.id || '');
    if (matchedOpt && !preservePricing && typeof matchedOpt.startingPriceInr === 'number' && matchedOpt.startingPriceInr > 0) {
      setBasePrice(matchedOpt.startingPriceInr);
    }
    setSelectedPackageMeta({
      highlights: Array.isArray(pkg.highlights) ? pkg.highlights : [],
      accommodations: Array.isArray(pkg.accommodations) ? pkg.accommodations : [],
      bestTravelSeason: pkg.bestTravelSeason || null,
      pickupLocation: pkg.pickupLocation || '',
      dropLocation: pkg.dropLocation || '',
      packageOptions: opts,
    });
  };

  // Handle Selecting a Tour Package from Catalogue (async, no page refresh, preserves customer fields)
  const handleSelectPackage = async (
    slugOrId: string,
    preferredVariantCode?: string,
    preservePricing = false
  ) => {
    setSelectedPackageSlug(slugOrId);
    if (!slugOrId) {
      setSelectedPackageId('');
      setSelectedPackageVariantId('');
      setSelectedPackageMeta(null);
      return;
    }

    const cachedPkg = packages.find((p) => p.slug === slugOrId || p.id === slugOrId);
    if (cachedPkg) {
      applyPackageDataToForm(cachedPkg, preferredVariantCode, preservePricing);
    }

    setLoadingPackageDetails(true);
    try {
      const res = await getPackageCatalogueItemAction(slugOrId);
      if (res.success && res.package) {
        applyPackageDataToForm(res.package, preferredVariantCode, preservePricing);
      }
    } catch (err) {
      console.warn('Async package detail fetch warning:', err);
    } finally {
      setLoadingPackageDetails(false);
    }
  };

  const handleSelectPackageVariant = (variantId: string) => {
    setSelectedPackageVariantId(variantId);
    const opt: any = selectedPackageMeta?.packageOptions?.find((o) => o.id === variantId);
    if (!opt) return;
    if (typeof opt.startingPriceInr === 'number' && opt.startingPriceInr > 0) {
      setBasePrice(opt.startingPriceInr);
    }
    if (opt.hotelCategory) setHotelCategory(opt.hotelCategory);
    if (opt.mealPlan) setMealPlan(opt.mealPlan);
    if (opt.transportType) setTransportType(opt.transportType);
    if (Array.isArray(opt.inclusions) && opt.inclusions.length > 0) {
      setInclusions([...opt.inclusions]);
    }
    if (Array.isArray(opt.exclusions) && opt.exclusions.length > 0) {
      setExclusions([...opt.exclusions]);
    }
    if (Array.isArray(opt.itineraryDays) && opt.itineraryDays.length > 0) {
      setItineraryDays(
        opt.itineraryDays.map((d: any) => ({
          dayNumber: d.dayNumber,
          title: d.title || '',
          description: d.description || '',
          meals: d.meals || '',
          stayDestination: d.stayDestination || '',
        }))
      );
      setDurationDays(opt.itineraryDays.length);
      setDurationNights(opt.itineraryDays.length - 1);
    }
  };

  // Handle Selecting a Hotel from Catalogue
  const handleSelectHotel = (hotelId: string) => {
    setSelectedHotelId(hotelId);
    if (!hotelId) return;
    const h = hotels.find((item) => item.id === hotelId);
    if (h) {
      setTitle(`${h.name} Luxury Stay Proposal`);
      setDestination(h.location);
      setHotelName(h.name);
      setHotelLocation(h.location);
      setHotelPerks([...h.perks]);
      setCheckInTime(h.checkInTime);
      setCheckOutTime(h.checkOutTime);
      if (h.roomTypes && h.roomTypes.length > 0) {
        setRoomType(h.roomTypes[0].name);
        setBasePrice(h.roomTypes[0].basePricePerNightInr);
      }
      setInclusions([
        `Accommodation in ${h.roomTypes?.[0]?.name || 'Standard Room'}`,
        'Daily breakfast (Continental Plan)',
        ...h.perks,
      ]);
      setExclusions([
        'Airfare / train transfers to hotel',
        'Personal laundry, beverages, and tips',
        '18% GST applicable on standalone hotel accommodation',
      ]);
      setTaxPercent(18); // 18% GST standard for standalone hotels
    }
  };

  // Itinerary Manipulation
  const handleAddItineraryDay = () => {
    const nextNum = itineraryDays.length + 1;
    setItineraryDays([
      ...itineraryDays,
      {
        dayNumber: nextNum,
        title: `Day ${nextNum}: Local Sightseeing & Leisure`,
        description: 'Guided sightseeing and leisurely local discoveries.',
        meals: 'Breakfast at hotel',
        stayDestination: destination || 'Hotel',
      },
    ]);
  };

  const handleRemoveItineraryDay = (index: number) => {
    const updated = itineraryDays.filter((_, i) => i !== index);
    // Renumber days
    const renumbered = updated.map((d, i) => ({ ...d, dayNumber: i + 1 }));
    setItineraryDays(renumbered);
  };

  // Additional Services
  const handleAddService = () => {
    setAdditionalServices([
      ...additionalServices,
      {
        id: `srv-${Date.now()}`,
        title: 'Airport Private Transfer / Houseboat Upgrade',
        quantity: 1,
        unitPriceInr: 2500,
      },
    ]);
  };

  const handleRemoveService = (id: string) => {
    setAdditionalServices(additionalServices.filter((s) => s.id !== id));
  };

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!customerName.trim()) {
      setErrorMsg('Customer / Guest name is required.');
      return;
    }
    if (!customerPhone.trim()) {
      setErrorMsg('Customer mobile number is required.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Proposal Title is required.');
      return;
    }

    if (quotationType === 'FLIGHT') {
      if (!flightDetails.options || flightDetails.options.length === 0) {
        setErrorMsg('Please add at least one flight option.');
        return;
      }
      for (let i = 0; i < flightDetails.options.length; i++) {
        const opt = flightDetails.options[i];
        if (!opt.segments || opt.segments.length === 0) {
          setErrorMsg(`${opt.optionLabel || `Option ${i + 1}`} must have at least one flight segment.`);
          return;
        }
        for (let s = 0; s < opt.segments.length; s++) {
          const seg = opt.segments[s];
          if (!seg.airlineName.trim() || !seg.flightNumber.trim() || !seg.origin.trim() || !seg.destination.trim() || !seg.departureDate) {
            setErrorMsg(
              `${opt.optionLabel || `Option ${i + 1}`} • Segment #${s + 1}: Airline, Flight No., Origin, Destination, and Departure Date are required.`
            );
            return;
          }
        }
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        quotationType,
        leadId: selectedLeadId || undefined,
        customerId: selectedCustomerId || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || null,
        city: customerCity.trim(),
        actorId: currentUser.id,

        title: title.trim(),
        destination:
          quotationType === 'HOTEL'
            ? (hotelLocation.trim() || destination.trim())
            : destination.trim(),
        durationNights: quotationType === 'FLIGHT' ? undefined : durationNights,
        durationDays: quotationType === 'FLIGHT' ? undefined : durationDays,
        travelStartDate: quotationType === 'FLIGHT' ? undefined : travelStartDate || undefined,
        travelEndDate: quotationType === 'FLIGHT' ? undefined : travelEndDate || undefined,
        adultsCount: quotationType === 'FLIGHT' ? flightDetails.adultsCount : adultsCount,
        childrenCount: quotationType === 'FLIGHT' ? flightDetails.childrenCount : childrenCount,
        infantsCount: quotationType === 'FLIGHT' ? flightDetails.infantsCount : 0,
        roomsCount,
        currency: quotationType === 'FLIGHT' ? flightDetails.currency : quotationCurrency,
        currencyOverrideReason:
          originalEnquiryCurrency && quotationCurrency !== originalEnquiryCurrency
            ? currencyOverrideReason.trim()
            : undefined,
        exchangeRateUsed:
          originalEnquiryCurrency && quotationCurrency !== originalEnquiryCurrency && exchangeRateUsed
            ? Number(exchangeRateUsed)
            : undefined,
        quotationDate: quotationType === 'FLIGHT' ? flightDetails.quotationDate : undefined,
        hotelCategory,
        mealPlan,
        transportType,
        sourcePackageSlug: quotationType === 'PACKAGE' ? selectedPackageSlug || undefined : undefined,
        packageId: quotationType === 'PACKAGE' ? selectedPackageId || undefined : undefined,
        packageVariantId: quotationType === 'PACKAGE' ? selectedPackageVariantId || undefined : undefined,
        sourceHotelId: quotationType === 'HOTEL' ? selectedHotelId || undefined : undefined,

        pricing: {
          pricingBasis,
          basePriceInr: basePrice,
          adultsCount,
          childrenCount,
          childPricePerPaxInr: childPricePerPax,
          infantsCount,
          infantPricePerPaxInr: infantPricePerPax,
          roomsCount,
          transportChargesInr: transportCharges,
          additionalServices,
          extraChargesInr: extraCharges,
          discountType,
          discountValue,
          taxPercent,
        },

        inclusions: quotationType === 'FLIGHT' ? [] : inclusions,
        exclusions: quotationType === 'FLIGHT' ? [] : exclusions,
        itineraryDays: quotationType === 'PACKAGE' ? itineraryDays : undefined,
        hotelDetails:
          quotationType === 'HOTEL'
            ? {
                hotelName,
                location: hotelLocation,
                roomType,
                mealPlan: hotelMealPlan,
                checkInTime,
                checkOutTime,
                perks: hotelPerks,
              }
            : undefined,
        flightDetails: quotationType === 'FLIGHT' ? flightDetails : undefined,
        terms,
        internalNotes,
        customerNotes,
        validUntil,
      };

      const res = editingQuotationId
        ? await updateQuotationDraftAction(editingQuotationId, payload)
        : await createQuotationAction(payload);
      if (res.success && res.quotation) {
        if (quotationType === 'FLIGHT' && pendingFlightFiles.length > 0) {
          const fd = new FormData();
          for (const file of pendingFlightFiles) {
            fd.append('files', file);
          }
          await fetch(`/api/quotations/${res.quotation.id}/attachments`, {
            method: 'POST',
            body: fd,
          }).catch((err) => console.warn('Attachment upload warning:', err));
        }
        router.push(`/admin/quotations/${res.quotation.id}`);
      } else {
        setErrorMsg(res.error || 'Failed to create quotation');
      }
    } catch (err: any) {
      console.error('Error creating quotation:', err);
      setErrorMsg(err.message || 'Server error creating proposal');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const hasUnsavedInput = Boolean(customerName.trim() || title.trim() || destination.trim());
    if (!hasUnsavedInput || submitting) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [customerName, title, destination, submitting]);

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA] text-[#172B45]">
      <PageHeader
        title="Create New Quotation"
        subtitle="Generate itemized travel proposals with editable pricing, automated catalogue fetching, and verifiable PDF exports"
        breadcrumbs={[
          { label: 'Sales & Finance', href: '/admin/quotations' },
          { label: 'Quotations', href: '/admin/quotations' },
          { label: 'Create Quotation' },
        ]}
      />

      <main className="p-4 sm:p-6 lg:p-8 flex-1 flex flex-col min-w-0 max-w-7xl mx-auto w-full">
        {errorMsg && (
          <div className="mb-6 p-4 bg-[#FEF2F2] border border-[#FCDAD7] text-[#D54747] text-xs font-semibold rounded-none flex items-center gap-2">
            <AlertCircle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 space-y-6">
          {/* ========================================= */}
          {/* STEP 1: SELECT QUOTATION TYPE */}
          {/* ========================================= */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block mb-2">
              STEP 1 • QUOTATION TYPE
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label
                onClick={() => {
                  setQuotationType('PACKAGE');
                  if (packages.length > 0 && !selectedPackageSlug) {
                    handleSelectPackage(packages[0].slug);
                  }
                }}
                className={`p-4 border cursor-pointer transition-all flex items-start gap-3.5 ${
                  quotationType === 'PACKAGE'
                    ? 'border-[#002037] bg-[#F0F5FA] ring-1 ring-[#002037]'
                    : 'border-[#E5E8ED] bg-[#FFFFFF] hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="p-2 bg-[#002037] text-white">
                  <Compass size={20} className="text-[#E9B95E]" />
                </div>
                <div>
                  <span className="font-bold text-sm text-[#153650] block">Tour Package Quotation</span>
                  <p className="text-xs text-[#718096] mt-0.5">
                    Multi-day itineraries, sightseeing transfers, hotel tiers, inclusions & exclusions.
                  </p>
                </div>
              </label>

              <label
                onClick={() => {
                  setQuotationType('FLIGHT');
                  setSelectedPackageSlug('');
                  setSelectedPackageId('');
                  setSelectedPackageVariantId('');
                  setSelectedPackageMeta(null);
                  setItineraryDays([]);
                  if (!title.trim() || packages.some((p) => p.title === title)) {
                    setTitle('');
                  }
                }}
                className={`p-4 border cursor-pointer transition-all flex items-start gap-3.5 ${
                  quotationType === 'FLIGHT'
                    ? 'border-[#002037] bg-[#F0F5FA] ring-1 ring-[#002037]'
                    : 'border-[#E5E8ED] bg-[#FFFFFF] hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="p-2 bg-[#24689B] text-white">
                  <Plane size={20} className="text-white" />
                </div>
                <div>
                  <span className="font-bold text-sm text-[#153650] block">Flight Quotation</span>
                  <p className="text-xs text-[#718096] mt-0.5">
                    Manual flight options, multi-segment routes, baggage, fare comparison & PDF uploads.
                  </p>
                </div>
              </label>

              <label
                onClick={() => {
                  setQuotationType('HOTEL');
                  // Clear any stale tour-package state so Hotel quotes never inherit package destination/itinerary
                  setSelectedPackageSlug('');
                  setSelectedPackageId('');
                  setSelectedPackageVariantId('');
                  setSelectedPackageMeta(null);
                  setItineraryDays([]);
                  if (packages.some((p) => p.destination === destination || p.title === title)) {
                    setDestination(hotelLocation || '');
                    setTitle('');
                  }
                  if (hotels.length > 0 && !selectedHotelId && !hotelName.trim()) {
                    handleSelectHotel(hotels[0].id);
                  }
                }}
                className={`p-4 border cursor-pointer transition-all flex items-start gap-3.5 ${
                  quotationType === 'HOTEL'
                    ? 'border-[#002037] bg-[#F0F5FA] ring-1 ring-[#002037]'
                    : 'border-[#E5E8ED] bg-[#FFFFFF] hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="p-2 bg-[#B45309] text-white">
                  <Building2 size={20} className="text-white" />
                </div>
                <div>
                  <span className="font-bold text-sm text-[#153650] block">Hotel Stay Quotation</span>
                  <p className="text-xs text-[#718096] mt-0.5">
                    Resort & hotel stays, room categories, meal plans (EP/CP/MAP/AP), and confirmed perks.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* ========================================= */}
          {/* STEP 2: CUSTOMER & CRM INTEGRATION */}
          {/* ========================================= */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
            <div className="border-b border-[#E5E8ED] pb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
                  STEP 2 • CUSTOMER & CRM INTEGRATION
                </span>
                <h3 className="text-sm font-bold text-[#153650]">Client Identification</h3>
              </div>
              <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 border border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={() => setCustomerMode('ENQUIRY')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-none ${
                    customerMode === 'ENQUIRY' ? 'bg-[#153650] text-white' : 'text-[#718096] hover:text-[#153650]'
                  }`}
                >
                  From Enquiry
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMode('EXISTING_CUSTOMER')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-none ${
                    customerMode === 'EXISTING_CUSTOMER' ? 'bg-[#153650] text-white' : 'text-[#718096] hover:text-[#153650]'
                  }`}
                >
                  Existing Customer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerMode('MANUAL');
                    setSelectedLeadId(null);
                    setSelectedCustomerId(null);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-none ${
                    customerMode === 'MANUAL' ? 'bg-[#153650] text-white' : 'text-[#718096] hover:text-[#153650]'
                  }`}
                >
                  Manual Entry
                </button>
              </div>
            </div>

            {/* CRM Search Autocomplete */}
            {customerMode !== 'MANUAL' && (
              <div className="relative">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  {customerMode === 'ENQUIRY' ? 'Search CRM Enquiries (Ref / Customer Name)' : 'Search Customer Directory'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={crmSearch}
                    onChange={(e) => setCrmSearch(e.target.value)}
                    placeholder="Type to search existing leads or customers..."
                    className="w-full h-9 pl-9 pr-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
                </div>

                {/* Dropdown Results */}
                {crmSearch.trim() && (
                  <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-[#CBD5E1] shadow-lg max-h-48 overflow-y-auto">
                    {customerMode === 'ENQUIRY' &&
                      searchResults.leads.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => handleSelectLead(l)}
                          className="w-full px-3 py-2 text-left hover:bg-[#F0F5FA] border-b border-[#F1F5F9] text-xs flex items-center justify-between"
                        >
                          <div>
                            <span className="font-mono font-bold text-[#153650]">{l.referenceId}</span>
                            <span className="text-[#4A5568] ml-2 font-medium">{l.customerName}</span>
                          </div>
                          <span className="text-[10px] text-[#718096] font-mono">{l.customerPhone}</span>
                        </button>
                      ))}

                    {customerMode === 'EXISTING_CUSTOMER' &&
                      searchResults.customers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectCustomer(c)}
                          className="w-full px-3 py-2 text-left hover:bg-[#F0F5FA] border-b border-[#F1F5F9] text-xs flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-[#153650]">{c.fullName}</span>
                            <span className="text-[#718096] ml-2 text-[11px]">{c.city || 'Gujarat'}</span>
                          </div>
                          <span className="text-[10px] text-[#718096] font-mono">{c.phoneNumber}</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* Customer Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Full Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  placeholder="e.g. Chirag Patel"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  placeholder="+91 98250 12345"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  placeholder="client@example.com"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  City / Location
                </label>
                <input
                  type="text"
                  value={customerCity}
                  onChange={(e) => setCustomerCity(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  placeholder="Anand, Gujarat"
                />
              </div>
            </div>
          </div>

          {quotationType === 'FLIGHT' ? (
            <FlightQuotationBuilder
              value={flightDetails}
              onChange={setFlightDetails}
              title={title}
              onTitleChange={setTitle}
              validUntil={validUntil}
              onValidUntilChange={setValidUntil}
              terms={terms}
              onTermsChange={setTerms}
              internalNotes={internalNotes}
              onInternalNotesChange={setInternalNotes}
              pendingFiles={pendingFlightFiles}
              onPendingFilesChange={setPendingFlightFiles}
            />
          ) : (
            <>
          {/* ========================================= */}
          {/* STEP 3: TOUR PACKAGE OR HOTEL SELECTION */}
          {/* ========================================= */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
            <div className="border-b border-[#E5E8ED] pb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
                  STEP 3 • {quotationType === 'PACKAGE' ? 'TOUR PACKAGE' : 'HOTEL STAY'} SPECIFICATIONS
                </span>
                <h3 className="text-sm font-bold text-[#153650]">
                  {quotationType === 'PACKAGE' ? 'Itinerary & Destination Details' : 'Hotel & Room Configurations'}
                </h3>
              </div>

              {/* Catalogue Dropdown */}
              <div className="w-full sm:w-80 space-y-1.5">
                {quotationType === 'PACKAGE' ? (
                  <>
                    <div className="relative">
                      <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#718096]" />
                      <input
                        type="text"
                        value={packageSearchQuery}
                        onChange={(e) => setPackageSearchQuery(e.target.value)}
                        placeholder="Search catalogue packages..."
                        className="w-full h-7 pl-7 pr-2 text-[11px] bg-white border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                      />
                    </div>
                    {(() => {
                      const q = packageSearchQuery.trim().toLowerCase();
                      const filteredPackages = q
                        ? packages.filter(
                            (p) =>
                              p.title?.toLowerCase().includes(q) ||
                              p.destination?.toLowerCase().includes(q) ||
                              p.category?.toLowerCase().includes(q)
                          )
                        : packages;
                      const groupTours = filteredPackages.filter(
                        (p) => p.tourType === 'GROUP' || p.tourType === 'BOTH'
                      );
                      const personalTours = filteredPackages.filter(
                        (p) => !p.tourType || p.tourType === 'PERSONAL' || p.tourType === 'BOTH'
                      );
                      const customizedTours = filteredPackages.filter(
                        (p) => p.tourType === 'CUSTOMIZED' || p.tourType === 'CUSTOM'
                      );
                      return (
                        <select
                          value={selectedPackageSlug}
                          onChange={(e) => handleSelectPackage(e.target.value)}
                          className="w-full h-8 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#153650] font-semibold rounded-none"
                        >
                          <option value="">-- Choose Catalogue Package ({filteredPackages.length}) --</option>
                          {groupTours.length > 0 && (
                            <optgroup label="Group Tours">
                              {groupTours.map((p) => (
                                <option key={`grp-${p.slug}`} value={p.slug}>
                                  {p.title} ({p.durationNights}N/{p.durationDays}D)
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {personalTours.length > 0 && (
                            <optgroup label="Personal Tours">
                              {personalTours.map((p) => (
                                <option key={`per-${p.slug}`} value={p.slug}>
                                  {p.title} ({p.durationNights}N/{p.durationDays}D)
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {customizedTours.length > 0 && (
                            <optgroup label="Customized Tours">
                              {customizedTours.map((p) => (
                                <option key={`cus-${p.slug}`} value={p.slug}>
                                  {p.title} ({p.durationNights}N/{p.durationDays}D)
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      );
                    })()}
                    {loadingPackageDetails && (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#24689B] font-medium">
                        <Loader2 size={12} className="animate-spin" />
                        <span>Fetching package details...</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <select
                      value={selectedHotelId}
                      onChange={(e) => handleSelectHotel(e.target.value)}
                      className="w-full h-8 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#153650] font-semibold rounded-none"
                    >
                      <option value="">-- Choose Catalogue Hotel or Enter Manually Below --</option>
                      {hotels.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.location})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* General Meta Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Proposal Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-semibold rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  placeholder="e.g. Scenic Kerala & Backwaters Grand Tour"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Destination / Region
                </label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] focus:bg-white"
                  placeholder="e.g. Munnar, Thekkady, Alleppey"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Travel Start Date
                </label>
                <input
                  type="date"
                  value={travelStartDate}
                  onChange={(e) => setTravelStartDate(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Travel End Date
                </label>
                <input
                  type="date"
                  value={travelEndDate}
                  onChange={(e) => setTravelEndDate(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              {quotationType === 'PACKAGE' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                      Nights
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationNights}
                      onChange={(e) => setDurationNights(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                      Days
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationDays}
                      onChange={(e) => setDurationDays(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Room Category
                  </label>
                  <input
                    type="text"
                    value={roomType}
                    onChange={(e) => setRoomType(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none"
                    placeholder="e.g. Heritage Lake View Villa"
                  />
                </div>
              )}
            </div>

            {/* Manual Hotel Details & Catalogue Persistence (for Hotel Quotations) */}
            {quotationType === 'HOTEL' && (
              <div className="p-3.5 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#153650]">
                    Hotel / Resort Details (Editable &amp; Synced to Catalogue)
                  </span>
                  <button
                    type="button"
                    disabled={savingHotel || !hotelName.trim() || !hotelLocation.trim()}
                    onClick={async () => {
                      setSavingHotel(true);
                      setHotelSaveNotice(null);
                      const res = await saveManualHotelAction({
                        id: selectedHotelId || undefined,
                        name: hotelName,
                        location: hotelLocation,
                        roomType,
                        basePricePerNightInr: basePrice,
                        checkInTime,
                        checkOutTime,
                        perks: hotelPerks,
                      });
                      setSavingHotel(false);
                      if (res.success && res.hotel) {
                        setHotels(res.hotels || []);
                        setSelectedHotelId(res.hotel.id);
                        setHotelSaveNotice(`Saved "${res.hotel.name} (${res.hotel.location})" to catalogue.`);
                      } else {
                        setHotelSaveNotice(res.error || 'Failed to save hotel.');
                      }
                    }}
                    className="px-3 py-1 bg-[#153650] hover:bg-[#24689B] text-white text-[11px] font-bold rounded-none disabled:opacity-50"
                  >
                    {savingHotel ? 'Saving...' : selectedHotelId ? 'Update Hotel in Catalogue' : 'Save New Hotel to Catalogue'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      Hotel / Resort Name *
                    </label>
                    <input
                      type="text"
                      value={hotelName}
                      onChange={(e) => setHotelName(e.target.value)}
                      placeholder="e.g. Royal Tulip Springhill Resort"
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      Hotel City / Location *
                    </label>
                    <input
                      type="text"
                      value={hotelLocation}
                      onChange={(e) => setHotelLocation(e.target.value)}
                      placeholder="e.g. Jimbaran, Bali"
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                </div>
                {hotelSaveNotice && (
                  <p className="text-[11px] font-semibold text-[#168653]">{hotelSaveNotice}</p>
                )}
              </div>
            )}

            {/* Package Specifications (Hotel, Meal Plan, Transport, Variant) */}
            {quotationType === 'PACKAGE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-[#E5E8ED]">
                {selectedPackageMeta?.packageOptions && selectedPackageMeta.packageOptions.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                      Package Tier / Variant
                    </label>
                    <select
                      value={selectedPackageVariantId}
                      onChange={(e) => handleSelectPackageVariant(e.target.value)}
                      className="w-full h-9 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#153650] font-semibold rounded-none"
                    >
                      {selectedPackageMeta.packageOptions.map((opt: any) => {
                        const cur = (opt.currency || quotationCurrency || 'INR').toUpperCase();
                        return (
                          <option key={opt.id} value={opt.id}>
                            {opt.name} ({cur === 'USD' ? '$' : '₹'}
                            {Number(opt.startingPriceInr || 0).toLocaleString(cur === 'USD' ? 'en-US' : 'en-IN')} {cur})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Hotel Category
                  </label>
                  <input
                    type="text"
                    value={hotelCategory}
                    onChange={(e) => setHotelCategory(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none"
                    placeholder="e.g. Deluxe (3-Star Premium)"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Meal Plan
                  </label>
                  <input
                    type="text"
                    value={mealPlan}
                    onChange={(e) => setMealPlan(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none"
                    placeholder="e.g. CPAI (Breakfast Included)"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Transportation
                  </label>
                  <input
                    type="text"
                    value={transportType}
                    onChange={(e) => setTransportType(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none"
                    placeholder="e.g. AC Sedan (Etios / Dzire)"
                  />
                </div>
              </div>
            )}

            {/* Selected Catalogue Snapshot (Highlights & Hotels) */}
            {quotationType === 'PACKAGE' &&
              selectedPackageMeta &&
              ((selectedPackageMeta.highlights?.length ?? 0) > 0 ||
                (selectedPackageMeta.accommodations?.length ?? 0) > 0) && (
                <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-2">
                  {selectedPackageMeta.highlights && selectedPackageMeta.highlights.length > 0 && (
                    <div>
                      <span className="font-bold text-[#153650] uppercase tracking-wider text-[10px] block mb-1">
                        Package Highlights (Autofilled Reference)
                      </span>
                      <ul className="list-disc pl-4 space-y-0.5 text-[#475569]">
                        {selectedPackageMeta.highlights.slice(0, 5).map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {selectedPackageMeta.accommodations && selectedPackageMeta.accommodations.length > 0 && (
                    <div>
                      <span className="font-bold text-[#153650] uppercase tracking-wider text-[10px] block mb-1">
                        Suggested Accommodations
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {selectedPackageMeta.accommodations.map((a, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 bg-white border border-[#CBD5E1] text-[11px] text-[#334155]"
                          >
                            {a.destination} ({a.nightsCount}N): {a.hotelName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Package Itinerary Editor */}
            {quotationType === 'PACKAGE' && (
              <div className="mt-4 pt-3 border-t border-[#E5E8ED]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#153650]">Day-by-Day Tour Itinerary ({itineraryDays.length} Days)</span>
                  <button
                    type="button"
                    onClick={handleAddItineraryDay}
                    className="px-2.5 py-1 bg-[#F4F6F9] hover:bg-[#E5E8ED] border border-[#CBD5E1] text-xs font-semibold text-[#153650] inline-flex items-center gap-1"
                  >
                    <Plus size={12} /> Add Day
                  </button>
                </div>

                <div className="space-y-3">
                  {itineraryDays.map((day, idx) => (
                    <div key={idx} className="p-3 bg-[#F8FAFC] border border-[#E5E8ED] rounded-none space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-xs font-bold text-[#002037] shrink-0">Day {day.dayNumber}</span>
                        <input
                          type="text"
                          value={day.title}
                          onChange={(e) => {
                            const updated = [...itineraryDays];
                            updated[idx].title = e.target.value;
                            setItineraryDays(updated);
                          }}
                          className="flex-1 h-7 px-2 text-xs font-semibold bg-white border border-[#CBD5E1]"
                          placeholder="Day Title (e.g. Arrival in Cochin & Transfer to Munnar)"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveItineraryDay(idx)}
                          className="text-[#D54747] hover:opacity-75 p-1"
                          title="Remove Day"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={day.description}
                        onChange={(e) => {
                          const updated = [...itineraryDays];
                          updated[idx].description = e.target.value;
                          setItineraryDays(updated);
                        }}
                        className="w-full p-2 text-xs bg-white border border-[#CBD5E1]"
                        placeholder="Sightseeing highlights and details..."
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ========================================= */}
          {/* STEP 4: EDITABLE PRICING ENGINE */}
          {/* ========================================= */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
            <div className="border-b border-[#E5E8ED] pb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
                  STEP 4 • EDITABLE PRICING ENGINE
                </span>
                <h3 className="text-sm font-bold text-[#153650]">Live Financial Breakdown &amp; GST Configuration</h3>
              </div>
              <div className="inline-flex border border-[#CBD5E1] bg-[#F8FAFC]">
                <button
                  type="button"
                  onClick={() => setPricingBasis('PER_PERSON')}
                  className={`px-2.5 py-1 text-[10px] font-bold uppercase transition-colors ${
                    pricingBasis === 'PER_PERSON'
                      ? 'bg-[#153650] text-white'
                      : 'text-[#718096] hover:text-[#153650]'
                  }`}
                >
                  Per Person (× Pax)
                </button>
                <button
                  type="button"
                  onClick={() => setPricingBasis('TOTAL_GROUP')}
                  className={`px-2.5 py-1 text-[10px] font-bold uppercase transition-colors ${
                    pricingBasis === 'TOTAL_GROUP'
                      ? 'bg-[#153650] text-white'
                      : 'text-[#718096] hover:text-[#153650]'
                  }`}
                >
                  Total Group Price
                </button>
              </div>
            </div>

            <div className="mb-4 p-3 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#153650] block">
                    Quotation Currency
                  </span>
                  {enquiryClassificationBanner && (
                    <span className="text-[11px] text-[#0F766E] font-semibold">
                      Inherited from Enquiry: {enquiryClassificationBanner}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {(['INR', 'USD'] as const).map((curOption) => (
                    <button
                      key={curOption}
                      type="button"
                      onClick={() => setQuotationCurrency(curOption)}
                      className={`px-3 py-1.5 text-xs font-bold border ${
                        quotationCurrency === curOption
                          ? 'bg-[#153650] text-white border-[#153650]'
                          : 'bg-white text-[#475569] border-[#CBD5E1]'
                      }`}
                    >
                      {curOption === 'INR' ? 'INR (₹)' : 'USD ($)'}
                    </button>
                  ))}
                </div>
              </div>

              {originalEnquiryCurrency && quotationCurrency !== originalEnquiryCurrency && (
                <div className="p-3 bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-2">
                  <div className="font-bold">
                    Currency Override Warning: Original enquiry currency is {originalEnquiryCurrency}, changing to {quotationCurrency}.
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={currencyOverrideReason}
                      onChange={(e) => setCurrencyOverrideReason(e.target.value)}
                      placeholder="Mandatory reason for currency override *"
                      className="h-8 px-2.5 text-xs bg-white border border-amber-400 text-[#153650]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={exchangeRateUsed}
                      onChange={(e) => setExchangeRateUsed(e.target.value)}
                      placeholder="Exchange rate used (optional, e.g. 85.50)"
                      className="h-8 px-2.5 text-xs bg-white border border-amber-400 text-[#153650]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  {pricingBasis === 'PER_PERSON'
                    ? `Adult Fare / Person (${quotationCurrency}) × ${adultsCount} *`
                    : `Total Group / Room Price (${quotationCurrency}) *`}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={basePrice}
                  onChange={(e) => setBasePrice(Number(e.target.value))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#153650] font-mono font-bold rounded-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Adults Count
                </label>
                <input
                  type="number"
                  min={1}
                  value={adultsCount}
                  onChange={(e) => setAdultsCount(Number(e.target.value))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Children Count
                </label>
                <input
                  type="number"
                  min={0}
                  value={childrenCount}
                  onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                />
              </div>

              {pricingBasis === 'PER_PERSON' && childrenCount > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Child Fare / Person ({quotationCurrency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={childPricePerPax}
                    onChange={(e) => setChildPricePerPax(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Infants Count
                </label>
                <input
                  type="number"
                  min={0}
                  value={infantsCount}
                  onChange={(e) => setInfantsCount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                />
              </div>

              {pricingBasis === 'PER_PERSON' && infantsCount > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Infant Fare / Person ({quotationCurrency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={infantPricePerPax}
                    onChange={(e) => setInfantPricePerPax(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Rooms Count
                </label>
                <input
                  type="number"
                  min={1}
                  value={roomsCount}
                  onChange={(e) => setRoomsCount(Number(e.target.value))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Transportation / Transfers ({quotationCurrency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={transportCharges}
                  onChange={(e) => setTransportCharges(Number(e.target.value))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Peak / Extra Surcharge ({quotationCurrency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={extraCharges}
                  onChange={(e) => setExtraCharges(Number(e.target.value))}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono rounded-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Discount Type & Value
                </label>
                <div className="flex items-center gap-1">
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as any)}
                    className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-semibold"
                  >
                    <option value="FIXED">₹ (Fixed)</option>
                    <option value="PERCENTAGE">% (Pct)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    className="w-full h-9 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono"
                    placeholder="0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  GST Rate Configuration
                </label>
                <select
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(Number(e.target.value))}
                  className="w-full h-9 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#153650] font-semibold"
                >
                  <option value={5}>5% GST (Tour Package)</option>
                  <option value={18}>18% GST (Hotel / Standard Service)</option>
                  <option value={0}>0% GST (Exempt / SEZ)</option>
                  <option value={12}>12% GST (Custom Rate)</option>
                </select>
              </div>
            </div>

            {/* Additional Services Table */}
            <div className="pt-3 border-t border-[#E5E8ED]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#153650]">Additional Services & Upgrades</span>
                <button
                  type="button"
                  onClick={handleAddService}
                  className="px-2.5 py-1 bg-[#F4F6F9] hover:bg-[#E5E8ED] border border-[#CBD5E1] text-xs font-semibold text-[#153650] inline-flex items-center gap-1"
                >
                  <Plus size={12} /> Add Item
                </button>
              </div>

              {additionalServices.map((srv, idx) => (
                <div key={srv.id} className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={srv.title}
                    onChange={(e) => {
                      const updated = [...additionalServices];
                      updated[idx].title = e.target.value;
                      setAdditionalServices(updated);
                    }}
                    className="flex-1 h-8 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1]"
                    placeholder="Service title (e.g. Candlelight Dinner)"
                  />
                  <input
                    type="number"
                    min={1}
                    value={srv.quantity}
                    onChange={(e) => {
                      const updated = [...additionalServices];
                      updated[idx].quantity = Number(e.target.value);
                      setAdditionalServices(updated);
                    }}
                    className="w-16 h-8 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] font-mono text-center"
                    placeholder="Qty"
                  />
                  <input
                    type="number"
                    min={0}
                    value={srv.unitPriceInr}
                    onChange={(e) => {
                      const updated = [...additionalServices];
                      updated[idx].unitPriceInr = Number(e.target.value);
                      setAdditionalServices(updated);
                    }}
                    className="w-28 h-8 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] font-mono text-right"
                    placeholder="Rate"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveService(srv.id)}
                    className="text-[#D54747] p-1.5"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {/* REAL-TIME CALCULATION SUMMARY CARD */}
            <div className="p-4 bg-[#F0F5FA] border border-[#BFDBFE] mt-4">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#24689B] block mb-2">
                CALCULATION VERIFICATION ({quotationCurrency})
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[#718096] block">Gross Subtotal:</span>
                  <span className="font-mono font-bold text-[#153650]">
                    {quotationCurrency === 'USD' ? '$' : '₹'}
                    {pricingPreview.grossSubtotalInr.toLocaleString(quotationCurrency === 'USD' ? 'en-US' : 'en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[#718096] block">Discount:</span>
                  <span className="font-mono font-bold text-[#D54747]">
                    - {quotationCurrency === 'USD' ? '$' : '₹'}
                    {pricingPreview.discountAmountInr.toLocaleString(quotationCurrency === 'USD' ? 'en-US' : 'en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[#718096] block">GST ({taxPercent}%):</span>
                  <span className="font-mono font-bold text-[#153650]">
                    + {quotationCurrency === 'USD' ? '$' : '₹'}
                    {pricingPreview.taxAmountInr.toLocaleString(quotationCurrency === 'USD' ? 'en-US' : 'en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[#718096] block">Total Payable:</span>
                  <span className="font-mono font-extrabold text-[#168653] text-base">
                    {quotationCurrency === 'USD' ? '$' : '₹'}
                    {pricingPreview.totalPayableAmountInr.toLocaleString(quotationCurrency === 'USD' ? 'en-US' : 'en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================= */}
          {/* STEP 5: TERMS & INCLUSIONS */}
          {/* ========================================= */}
          <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
            <div className="border-b border-[#E5E8ED] pb-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
                STEP 5 • TERMS, VALIDITY & REMARKS
              </span>
              <h3 className="text-sm font-bold text-[#153650]">Policy and Notes</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Terms & Conditions
                </label>
                <textarea
                  rows={4}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full p-2.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Quotation Validity Date
                </label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none mb-3"
                />

                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                  Internal Notes (Confidential)
                </label>
                <input
                  type="text"
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] text-[#172B45] rounded-none"
                  placeholder="e.g. Rate negotiated with Las Palms Resort Munnar"
                />
              </div>
            </div>
          </div>
            </>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#E5E8ED]">
            <Link
              href="/admin/quotations"
              className="px-4 py-2 border border-[#CBD5E1] text-xs font-semibold text-[#718096] hover:text-[#153650] hover:bg-white"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-[#002037] hover:bg-[#153650] text-[#FFFFFF] text-xs font-bold rounded-none inline-flex items-center gap-2 transition-colors shadow-xs"
            >
              {submitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Generating Quotation...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} className="text-[#E9B95E]" />
                  <span>Create Quotation & View Dossier</span>
                  <ArrowRight size={13} />
                </>
              )}
            </button>
          </div>
          </div>

          {/* Sticky Live Quotation Summary & Submit Rail */}
          <aside className="xl:col-span-4 xl:sticky xl:top-6 bg-white border border-[#E5E8ED] p-5 shadow-xs space-y-4">
            <div className="border-b border-[#E5E8ED] pb-3">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#24689B] block">
                LIVE QUOTATION SUMMARY
              </span>
              <h3 className="text-sm font-bold text-[#002037] mt-0.5 truncate">
                {title || 'Untitled Travel Proposal'}
              </h3>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#718096]">Type</span>
                <span className="font-semibold text-[#153650]">{quotationType}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#718096]">Client</span>
                <span className="font-semibold text-[#153650] truncate max-w-[180px]">
                  {customerName || 'Not entered'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#718096]">Destination</span>
                <span className="font-semibold text-[#153650] truncate max-w-[180px]">
                  {destination || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#718096]">Travellers</span>
                <span className="font-mono font-semibold text-[#153650]">
                  {quotationType === 'FLIGHT'
                    ? `${flightDetails.adultsCount}A / ${flightDetails.childrenCount}C / ${flightDetails.infantsCount}I`
                    : `${adultsCount} Adults${childrenCount ? ` · ${childrenCount} Child` : ''}`}
                </span>
              </div>
            </div>

            {quotationType === 'FLIGHT' ? (() => {
              const recOpt =
                flightDetails.options.find(
                  (o) => o.isRecommended || o.id === flightDetails.recommendedOptionId
                ) || flightDetails.options[0];
              const p = recOpt?.pricing;
              const cur = flightDetails.currency || 'INR';
              if (!p) return null;
              const isGroup = p.pricingBasis === 'TOTAL_GROUP';
              const aUnit = p.adultFarePerPax ?? p.baseFarePerPax ?? 0;
              const aTot = p.adultFareTotal ?? (isGroup ? aUnit : flightDetails.adultsCount * aUnit);
              const cUnit = p.childFarePerPax ?? p.baseFarePerPax ?? 0;
              const cTot = p.childFareTotal ?? (isGroup ? cUnit : flightDetails.childrenCount * cUnit);
              const iUnit = p.infantFarePerPax ?? p.baseFarePerPax ?? 0;
              const iTot = p.infantFareTotal ?? (isGroup ? iUnit : flightDetails.infantsCount * iUnit);
              return (
                <div className="border-t border-[#E5E8ED] pt-3 space-y-1.5 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#718096]">
                      {isGroup
                        ? `Adults (${flightDetails.adultsCount} Group)`
                        : `Adults (${flightDetails.adultsCount} × ${cur} ${aUnit.toLocaleString('en-IN')})`}
                    </span>
                    <span className="font-mono font-semibold text-[#153650]">
                      {cur} {aTot.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {flightDetails.childrenCount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#718096]">
                        {isGroup
                          ? `Children (${flightDetails.childrenCount} Group)`
                          : `Children (${flightDetails.childrenCount} × ${cur} ${cUnit.toLocaleString('en-IN')})`}
                      </span>
                      <span className="font-mono font-semibold text-[#153650]">
                        {cur} {cTot.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {flightDetails.infantsCount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#718096]">
                        {isGroup
                          ? `Infants (${flightDetails.infantsCount} Group)`
                          : `Infants (${flightDetails.infantsCount} × ${cur} ${iUnit.toLocaleString('en-IN')})`}
                      </span>
                      <span className="font-mono font-semibold text-[#153650]">
                        {cur} {iTot.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {p.taxesAndFees > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#718096]">Taxes &amp; Fees</span>
                      <span className="font-mono font-semibold text-[#153650]">
                        {cur} {p.taxesAndFees.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {p.additionalCharges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#718096]">Additional Charges</span>
                      <span className="font-mono font-semibold text-[#153650]">
                        {cur} {p.additionalCharges.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {p.discountInr > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#718096]">Discount</span>
                      <span className="font-mono font-semibold text-[#D54747]">
                        - {cur} {p.discountInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline border-t border-[#E5E8ED] pt-2.5">
                    <span className="font-bold text-[#002037]">Recommended Total</span>
                    <span className="font-mono font-extrabold text-[#168653] text-lg">
                      {cur} {p.totalAmountInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              );
            })() : (
              <div className="border-t border-[#E5E8ED] pt-3 space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#718096]">Gross Subtotal</span>
                  <span className="font-mono font-semibold text-[#153650]">
                    ₹{pricingPreview.grossSubtotalInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096]">Discount</span>
                  <span className="font-mono font-semibold text-[#D54747]">
                    - ₹{pricingPreview.discountAmountInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096]">GST ({taxPercent}%)</span>
                  <span className="font-mono font-semibold text-[#153650]">
                    + ₹{pricingPreview.taxAmountInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between items-baseline border-t border-[#E5E8ED] pt-2.5">
                  <span className="font-bold text-[#002037]">Total Payable</span>
                  <span className="font-mono font-extrabold text-[#168653] text-lg">
                    ₹{pricingPreview.totalPayableAmountInr.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-[#002037] hover:bg-[#24689B] text-white text-xs font-bold rounded-none inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Generating Quotation...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} className="text-[#E9B95E]" />
                  <span>{editingQuotationId ? 'Save Draft Changes' : 'Create Quotation'}</span>
                </>
              )}
            </button>
          </aside>
        </form>
      </main>
    </div>
  );
}

