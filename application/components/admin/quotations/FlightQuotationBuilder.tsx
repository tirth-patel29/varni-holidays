'use client';

import React, { useState } from 'react';
import {
  Plane,
  Plus,
  Trash2,
  Copy,
  Star,
  AlertTriangle,
  Upload,
  FileText,
  Eye,
  Clock,
  ArrowRightLeft,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type {
  FlightQuotationDetails,
  FlightQuotationOption,
  FlightQuotationSegment,
} from '@/lib/crm/types';
import {
  calculateFlightOptionPricing,
  computeFlightDateDayDiff,
} from '@/lib/quotations/pricing';
import AirportAutocomplete from '@/components/AirportAutocomplete';
import {
  extractFlightItineraryFromDocument,
  type ExtractedFlightItinerary,
} from '@/lib/ocr/flight-itinerary-ocr';

function extractIata(val: string): string {
  const s = (val || '').trim().toUpperCase();
  const paren = s.match(/\(([A-Z]{3})\)/);
  if (paren) return paren[1];
  const prefix = s.match(/^([A-Z]{3})(?:\s*-|\s+|$)/);
  if (prefix) return prefix[1];
  return s.length === 3 ? s : '';
}

interface FlightQuotationBuilderProps {
  value: FlightQuotationDetails;
  onChange: (next: FlightQuotationDetails) => void;
  title?: string;
  onTitleChange?: (title: string) => void;
  validUntil?: string;
  onValidUntilChange?: (date: string) => void;
  terms?: string;
  onTermsChange?: (terms: string) => void;
  internalNotes?: string;
  onInternalNotesChange?: (notes: string) => void;
  pendingFiles?: File[];
  onPendingFilesChange?: (files: File[]) => void;
  mode?: 'quotation' | 'enquiry';
}

export function createDefaultSegment(order = 1): FlightQuotationSegment {
  return {
    id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    segmentOrder: order,
    airlineName: '',
    flightNumber: '',
    origin: '',
    destination: '',
    departureDate: '',
    departureTime: '',
    arrivalDate: '',
    arrivalTime: '',
    cabinClass: 'ECONOMY',
    checkInBaggage: '',
    cabinBaggage: '7 kg',
    stops: 0,
    transitInfo: '',
    remarks: '',
  };
}

export function createDefaultFlightOption(
  index: number,
  adultsCount: number,
  childrenCount: number,
  infantsCount: number,
  isRecommended = false
): FlightQuotationOption {
  const pricing = calculateFlightOptionPricing({
    baseFarePerPax: 0,
    adultFarePerPax: 0,
    childFarePerPax: 0,
    infantFarePerPax: 0,
    adultsCount,
    childrenCount,
    infantsCount,
    taxesAndFees: 0,
    additionalCharges: 0,
    discountType: 'FIXED',
    discountValue: 0,
  });

  return {
    id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    optionLabel: `Option ${index + 1}`,
    isRecommended,
    airlineSummary: '',
    customerRemarks: '',
    internalRemarks: '',
    generalPolicies: '',
    cancellationReschedulingDetails: '',
    internalStaffNotes: '',
    segments: [createDefaultSegment(1)],
    pricing: {
      baseFarePerPax: pricing.baseFarePerPax,
      adultFarePerPax: pricing.adultFarePerPax,
      childFarePerPax: pricing.childFarePerPax,
      infantFarePerPax: pricing.infantFarePerPax,
      adultFareTotal: pricing.adultFareTotal,
      childFareTotal: pricing.childFareTotal,
      infantFareTotal: pricing.infantFareTotal,
      passengerFareSubtotalInr: pricing.passengerFareSubtotalInr,
      adultsCount: pricing.adultsCount,
      childrenCount: pricing.childrenCount,
      infantsCount: pricing.infantsCount,
      taxesAndFees: pricing.taxesAndFees,
      additionalCharges: pricing.additionalCharges,
      discountType: pricing.discountType,
      discountValue: pricing.discountValue,
      discountInr: pricing.discountInr,
      subtotalInr: pricing.subtotalInr,
      totalAmountInr: pricing.totalAmountInr,
      fareRemarks: '',
    },
  };
}

export default function FlightQuotationBuilder({
  value,
  onChange,
  title = '',
  onTitleChange = () => {},
  validUntil = '',
  onValidUntilChange = () => {},
  terms = '',
  onTermsChange = () => {},
  internalNotes = '',
  onInternalNotesChange = () => {},
  pendingFiles = [],
  onPendingFilesChange = () => {},
  mode = 'quotation',
}: FlightQuotationBuilderProps) {
  const [activeOptionIdx, setActiveOptionIdx] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [ocrState, setOcrState] = useState<{
    scanning: boolean;
    progress: number;
    statusText: string;
    fileName?: string;
    error?: string;
    preview?: ExtractedFlightItinerary;
    options?: ExtractedFlightItinerary[];
  }>({ scanning: false, progress: 0, statusText: '' });

  const safeIdx = Math.min(activeOptionIdx, Math.max(0, value.options.length - 1));
  const activeOption = value.options[safeIdx];

  const recalcAllOptions = (
    options: FlightQuotationOption[],
    adultsCount: number,
    childrenCount: number,
    infantsCount: number
  ): FlightQuotationOption[] => {
    return options.map((opt) => {
      const calc = calculateFlightOptionPricing({
        pricingBasis: opt.pricing.pricingBasis || 'PER_PASSENGER',
        baseFarePerPax: opt.pricing.baseFarePerPax,
        adultFarePerPax: opt.pricing.adultFarePerPax,
        childFarePerPax: opt.pricing.childFarePerPax,
        infantFarePerPax: opt.pricing.infantFarePerPax,
        adultsCount,
        childrenCount,
        infantsCount,
        taxesAndFees: opt.pricing.taxesAndFees,
        additionalCharges: opt.pricing.additionalCharges,
        discountType: opt.pricing.discountType,
        discountValue: opt.pricing.discountValue,
        fareRemarks: opt.pricing.fareRemarks,
      });
      return {
        ...opt,
        pricing: {
          pricingBasis: calc.pricingBasis,
          baseFarePerPax: calc.baseFarePerPax,
          adultFarePerPax: calc.adultFarePerPax,
          childFarePerPax: calc.childFarePerPax,
          infantFarePerPax: calc.infantFarePerPax,
          adultFareTotal: calc.adultFareTotal,
          childFareTotal: calc.childFareTotal,
          infantFareTotal: calc.infantFareTotal,
          passengerFareSubtotalInr: calc.passengerFareSubtotalInr,
          adultsCount: calc.adultsCount,
          childrenCount: calc.childrenCount,
          infantsCount: calc.infantsCount,
          taxesAndFees: calc.taxesAndFees,
          additionalCharges: calc.additionalCharges,
          discountType: calc.discountType,
          discountValue: calc.discountValue,
          discountInr: calc.discountInr,
          subtotalInr: calc.subtotalInr,
          totalAmountInr: calc.totalAmountInr,
          fareRemarks: calc.fareRemarks,
        },
      };
    });
  };

  const updateTopField = <K extends keyof FlightQuotationDetails>(
    field: K,
    val: FlightQuotationDetails[K]
  ) => {
    const next = { ...value, [field]: val };
    if (field === 'adultsCount' || field === 'childrenCount' || field === 'infantsCount') {
      next.options = recalcAllOptions(
        next.options,
        next.adultsCount,
        next.childrenCount,
        next.infantsCount
      );
    }
    onChange(next);
  };

  const updateActiveOption = (updater: (opt: FlightQuotationOption) => FlightQuotationOption) => {
    const nextOptions = value.options.map((opt, idx) => (idx === safeIdx ? updater(opt) : opt));
    onChange({ ...value, options: nextOptions });
  };

  const handleAddOption = () => {
    const newOpt = createDefaultFlightOption(
      value.options.length,
      value.adultsCount,
      value.childrenCount,
      value.infantsCount,
      false
    );
    const nextOptions = [...value.options, newOpt];
    onChange({ ...value, options: nextOptions });
    setActiveOptionIdx(nextOptions.length - 1);
  };

  const handleDuplicateOption = (idx: number) => {
    const src = value.options[idx];
    if (!src) return;
    const copy: FlightQuotationOption = {
      ...src,
      id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      optionLabel: `Option ${value.options.length + 1}`,
      isRecommended: false,
      isSelectedByCustomer: false,
      // Keep policy and remarks fields independent on duplicated options
      generalPolicies: '',
      cancellationReschedulingDetails: '',
      internalStaffNotes: '',
      customerRemarks: '',
      internalRemarks: '',
      segments: src.segments.map((s) => ({
        ...s,
        id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
      pricing: { ...src.pricing },
    };
    const nextOptions = [...value.options, copy];
    onChange({ ...value, options: nextOptions });
    setActiveOptionIdx(nextOptions.length - 1);
  };

  const handleRemoveOption = (idx: number) => {
    if (value.options.length <= 1) return;
    const label = value.options[idx]?.optionLabel || `Option ${idx + 1}`;
    if (!window.confirm(`Remove "${label}" from this flight quotation?`)) return;

    const nextOptions = value.options.filter((_, i) => i !== idx);
    let nextRec = value.recommendedOptionId;
    if (value.options[idx]?.id === nextRec) {
      nextRec = nextOptions[0]?.id || null;
      if (nextOptions[0]) nextOptions[0] = { ...nextOptions[0], isRecommended: true };
    }
    onChange({ ...value, options: nextOptions, recommendedOptionId: nextRec });
    setActiveOptionIdx(Math.max(0, Math.min(safeIdx, nextOptions.length - 1)));
  };

  const handleToggleRecommended = (optId: string) => {
    const nextOptions = value.options.map((o) => ({
      ...o,
      isRecommended: o.id === optId,
    }));
    onChange({ ...value, options: nextOptions, recommendedOptionId: optId });
  };

  const handleToggleCustomerSelected = (optId: string) => {
    const nextOptions = value.options.map((o) => ({
      ...o,
      isSelectedByCustomer: o.id === optId ? !o.isSelectedByCustomer : false,
    }));
    const selected = nextOptions.find((o) => o.isSelectedByCustomer)?.id || null;
    onChange({ ...value, options: nextOptions, selectedOptionId: selected });
  };

  const handleMoveOption = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= value.options.length) return;
    const next = [...value.options];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    onChange({ ...value, options: next });
    setActiveOptionIdx(targetIdx);
  };

  const handleFlightOcrUpload = async (file: File | null) => {
    if (!file || !activeOption) return;
    setOcrState({
      scanning: true,
      progress: 5,
      statusText: 'Starting flight itinerary OCR...',
      fileName: file.name,
    });
    const res = await extractFlightItineraryFromDocument(file, (progress, statusText) => {
      setOcrState((prev) => ({ ...prev, scanning: true, progress, statusText }));
    });
    if (!res.success || !res.extracted) {
      setOcrState({
        scanning: false,
        progress: 0,
        statusText: '',
        fileName: file.name,
        error: res.error || 'Could not extract itinerary details.',
      });
      return;
    }
    const extractedList = res.options && res.options.length > 0 ? res.options : [res.extracted];
    setOcrState({
      scanning: false,
      progress: 100,
      statusText: 'Ready for review',
      fileName: file.name,
      preview: extractedList[0],
      options: extractedList,
    });
  };

  const buildOptionFromOcr = (
    extracted: ExtractedFlightItinerary,
    baseOpt: FlightQuotationOption,
    idxForLabel: number
  ): FlightQuotationOption => {
    const nextSegments = (extracted.segments.length > 0 ? extracted.segments : baseOpt.segments).map((seg) => ({
      ...seg,
      cabinBaggage: seg.cabinBaggage?.trim() || '7 kg',
    }));
    // Ignore Base Fare completely per client spec; map extracted Total Fare directly into total payable
    const hasTotalFare = typeof extracted.totalFare === 'number' && extracted.totalFare > 0;
    const totalPax = Math.max(1, value.adultsCount + value.childrenCount + value.infantsCount);
    const nextPricingBasis: 'PER_PASSENGER' | 'TOTAL_GROUP' = hasTotalFare
      ? totalPax > 1
        ? 'TOTAL_GROUP'
        : 'PER_PASSENGER'
      : baseOpt.pricing.pricingBasis || 'PER_PASSENGER';
    const nextAdultFare = hasTotalFare
      ? extracted.totalFare!
      : baseOpt.pricing.adultFarePerPax ?? baseOpt.pricing.baseFarePerPax;

    const calc = calculateFlightOptionPricing({
      pricingBasis: nextPricingBasis,
      baseFarePerPax: hasTotalFare ? nextAdultFare : baseOpt.pricing.baseFarePerPax,
      adultFarePerPax: nextAdultFare,
      childFarePerPax: hasTotalFare ? 0 : baseOpt.pricing.childFarePerPax ?? 0,
      infantFarePerPax: hasTotalFare ? 0 : baseOpt.pricing.infantFarePerPax ?? 0,
      adultsCount: value.adultsCount,
      childrenCount: value.childrenCount,
      infantsCount: value.infantsCount,
      taxesAndFees: hasTotalFare ? 0 : baseOpt.pricing.taxesAndFees,
      additionalCharges: hasTotalFare ? 0 : baseOpt.pricing.additionalCharges,
      discountType: hasTotalFare ? 'FIXED' : baseOpt.pricing.discountType,
      discountValue: hasTotalFare ? 0 : baseOpt.pricing.discountValue,
      fareRemarks: baseOpt.pricing.fareRemarks,
    });

    const firstAirline = nextSegments[0]?.airlineName;
    const nextLabel =
      baseOpt.optionLabel && !/^Option \d+$/i.test(baseOpt.optionLabel)
        ? baseOpt.optionLabel
        : firstAirline
        ? `Option ${idxForLabel + 1} (${firstAirline})`
        : `Option ${idxForLabel + 1}`;

    return {
      ...baseOpt,
      optionLabel: nextLabel,
      tripType: extracted.tripType || value.tripType,
      fareType: extracted.fareType || baseOpt.fareType,
      refundability: extracted.refundability || baseOpt.refundability,
      fareBasis: extracted.fareBasis || baseOpt.fareBasis,
      fareValidity: extracted.fareValidity || baseOpt.fareValidity,
      onwardDuration: extracted.onwardDuration || baseOpt.onwardDuration,
      returnDuration: extracted.returnDuration || baseOpt.returnDuration,
      ocrSourceFileName: ocrState.fileName,
      ocrUncertainFields: extracted.uncertainFields,
      segments: nextSegments,
      pricing: {
        ...baseOpt.pricing,
        baseFarePerPax: calc.baseFarePerPax,
        adultFarePerPax: calc.adultFarePerPax,
        childFarePerPax: calc.childFarePerPax,
        infantFarePerPax: calc.infantFarePerPax,
        adultFareTotal: calc.adultFareTotal,
        childFareTotal: calc.childFareTotal,
        infantFareTotal: calc.infantFareTotal,
        passengerFareSubtotalInr: calc.passengerFareSubtotalInr,
        taxesAndFees: calc.taxesAndFees,
        additionalCharges: calc.additionalCharges,
        discountType: calc.discountType,
        discountValue: calc.discountValue,
        discountInr: calc.discountInr,
        subtotalInr: calc.subtotalInr,
        totalAmountInr: calc.totalAmountInr,
      },
    };
  };

  const handleApplyOcrToOption = () => {
    const extractedList =
      ocrState.options && ocrState.options.length > 0
        ? ocrState.options
        : ocrState.preview
        ? [ocrState.preview]
        : [];
    if (extractedList.length === 0 || !activeOption) return;

    const hasExistingData = activeOption.segments.some(
      (s) => s.airlineName.trim() || s.flightNumber.trim() || s.origin.trim() || s.destination.trim()
    );
    if (
      hasExistingData &&
      !window.confirm(
        extractedList.length > 1
          ? `Replace/populate ${extractedList.length} flight option(s) from the extracted OCR data?`
          : `Replace existing segments/fares in "${activeOption.optionLabel}" with the extracted OCR data?`
      )
    ) {
      return;
    }

    let nextOptions: FlightQuotationOption[];
    if (extractedList.length === 1) {
      nextOptions = value.options.map((opt, idx) =>
        idx !== safeIdx ? opt : buildOptionFromOcr(extractedList[0], opt, idx)
      );
    } else {
      nextOptions = extractedList.map((ext, idx) => {
        const template =
          value.options[idx] ||
          createDefaultFlightOption(idx, value.adultsCount, value.childrenCount, value.infantsCount);
        const built = buildOptionFromOcr(ext, template, idx);
        return {
          ...built,
          id: template.id || `opt-${Date.now()}-${idx + 1}`,
          isRecommended: idx === 0,
        };
      });
      setActiveOptionIdx(0);
    }

    onChange({
      ...value,
      tripType: extractedList[0].tripType || value.tripType,
      currency: extractedList[0].currency || value.currency,
      options: nextOptions,
    });
    setOcrState({ scanning: false, progress: 0, statusText: '' });
  };

  const handleAddSegment = (isReturnLeg = false) => {
    if (!activeOption) return;
    const lastSeg = activeOption.segments[activeOption.segments.length - 1];
    const newSeg = createDefaultSegment(activeOption.segments.length + 1);
    newSeg.legType = isReturnLeg ? 'RETURN' : value.tripType === 'MULTI_CITY' ? 'LEG' : 'ONWARD';
    if (isReturnLeg && lastSeg) {
      newSeg.origin = lastSeg.destination;
      newSeg.originIata = lastSeg.destinationIata;
      newSeg.destination = lastSeg.origin;
      newSeg.destinationIata = lastSeg.originIata;
      newSeg.airlineName = lastSeg.airlineName;
      newSeg.airlineCode = lastSeg.airlineCode;
      newSeg.cabinClass = lastSeg.cabinClass;
      newSeg.checkInBaggage = lastSeg.checkInBaggage;
      newSeg.cabinBaggage = lastSeg.cabinBaggage;
    }
    updateActiveOption((opt) => ({
      ...opt,
      segments: [...opt.segments, newSeg],
    }));
  };

  const handleUpdateSegment = (
    segIdx: number,
    patch: Partial<FlightQuotationSegment>
  ) => {
    updateActiveOption((opt) => ({
      ...opt,
      segments: opt.segments.map((s, i) => {
        if (i !== segIdx) return s;
        const merged = { ...s, ...patch };
        if (patch.departureDate && !merged.arrivalDate) {
          merged.arrivalDate = patch.departureDate;
        }
        return merged;
      }),
    }));
  };

  const handleRemoveSegment = (segIdx: number) => {
    if (!activeOption || activeOption.segments.length <= 1) return;
    if (!window.confirm(`Remove Segment #${segIdx + 1}?`)) return;
    updateActiveOption((opt) => ({
      ...opt,
      segments: opt.segments
        .filter((_, i) => i !== segIdx)
        .map((s, i) => ({ ...s, segmentOrder: i + 1 })),
    }));
  };

  const handlePricingChange = (patch: Partial<FlightQuotationOption['pricing']>) => {
    if (!activeOption) return;
    const merged = { ...activeOption.pricing, ...patch };
    const calc = calculateFlightOptionPricing({
      pricingBasis: merged.pricingBasis || 'PER_PASSENGER',
      baseFarePerPax: merged.baseFarePerPax,
      adultFarePerPax: merged.adultFarePerPax,
      childFarePerPax: merged.childFarePerPax,
      infantFarePerPax: merged.infantFarePerPax,
      adultsCount: value.adultsCount,
      childrenCount: value.childrenCount,
      infantsCount: value.infantsCount,
      taxesAndFees: merged.taxesAndFees,
      additionalCharges: merged.additionalCharges,
      discountType: merged.discountType,
      discountValue: merged.discountValue,
      fareRemarks: merged.fareRemarks,
    });
    updateActiveOption((opt) => ({
      ...opt,
      pricing: {
        pricingBasis: calc.pricingBasis,
        baseFarePerPax: calc.baseFarePerPax,
        adultFarePerPax: calc.adultFarePerPax,
        childFarePerPax: calc.childFarePerPax,
        infantFarePerPax: calc.infantFarePerPax,
        adultFareTotal: calc.adultFareTotal,
        childFareTotal: calc.childFareTotal,
        infantFareTotal: calc.infantFareTotal,
        passengerFareSubtotalInr: calc.passengerFareSubtotalInr,
        adultsCount: calc.adultsCount,
        childrenCount: calc.childrenCount,
        infantsCount: calc.infantsCount,
        taxesAndFees: calc.taxesAndFees,
        additionalCharges: calc.additionalCharges,
        discountType: calc.discountType,
        discountValue: calc.discountValue,
        discountInr: calc.discountInr,
        subtotalInr: calc.subtotalInr,
        totalAmountInr: calc.totalAmountInr,
        fareRemarks: calc.fareRemarks,
      },
    }));
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const chosen = Array.from(e.target.files || []);
    if (chosen.length === 0) return;

    const valid: File[] = [];
    const errors: string[] = [];

    for (const f of chosen) {
      const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        errors.push(`${f.name}: Only PDF files are allowed.`);
        continue;
      }
      if (f.size > 10 * 1024 * 1024) {
        errors.push(`${f.name}: Exceeds 10MB limit.`);
        continue;
      }
      valid.push(f);
    }

    if (errors.length > 0) setFileError(errors.join(' '));
    if (valid.length > 0) onPendingFilesChange([...pendingFiles, ...valid]);
    e.target.value = '';
  };

  const handleRemovePendingFile = (idx: number) => {
    const file = pendingFiles[idx];
    if (!window.confirm(`Remove attached PDF "${file?.name}"?`)) return;
    onPendingFilesChange(pendingFiles.filter((_, i) => i !== idx));
  };

  const previewLocalFile = (file: File) => {
    const url = URL.createObjectURL(file);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const currency = value.currency || 'INR';

  return (
    <div className="space-y-6">
      {/* Supplier Verification Reminder Banner */}
      <div className="bg-amber-50 border border-amber-300 p-4 flex items-start gap-3">
        <AlertTriangle size={18} className="text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900">
          <p className="font-bold uppercase tracking-wider text-[11px] mb-0.5">
            Manual Flight Quotation • Supplier Verification Required
          </p>
          <p className="leading-relaxed">
            Verify live airline fares, taxes, baggage allowances, and seat availability directly on your supplier/GDS portal before sending. Do not estimate or invent fares.
          </p>
        </div>
      </div>

      {/* STEP 3: FLIGHT QUOTATION METADATA & PASSENGER BREAKDOWN */}
      <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
        <div className="border-b border-[#E5E8ED] pb-2 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
              STEP 3 • FLIGHT QUOTATION PARAMETERS
            </span>
            <h3 className="text-sm font-bold text-[#153650] flex items-center gap-2">
              <Plane size={15} className="text-[#24689B]" />
              Trip Type, Dates & Passenger Breakdown
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#718096]">
            Ref auto-assigned on save
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Quotation Title / Route Headline *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="e.g. Ahmedabad to Dubai Round-Trip Flight Options"
              className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Trip Type *
            </label>
            <select
              value={value.tripType}
              onChange={(e) =>
                updateTopField('tripType', e.target.value as FlightQuotationDetails['tripType'])
              }
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            >
              <option value="ONE_WAY">One-Way</option>
              <option value="ROUND_TRIP">Round-Trip</option>
              <option value="MULTI_CITY">Multi-City</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => updateTopField('currency', e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            >
              <option value="INR">INR (Indian Rupee)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="AED">AED (UAE Dirham)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="GBP">GBP (British Pound)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Quotation Date
            </label>
            <input
              type="date"
              value={value.quotationDate}
              onChange={(e) => updateTopField('quotationDate', e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Valid Until *
            </label>
            <input
              type="date"
              required
              value={validUntil}
              onChange={(e) => onValidUntilChange(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Adults (12+ yrs) *
            </label>
            <input
              type="number"
              min={1}
              value={value.adultsCount}
              onChange={(e) =>
                updateTopField('adultsCount', Math.max(1, Number(e.target.value) || 1))
              }
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Children (2-11 yrs)
            </label>
            <input
              type="number"
              min={0}
              value={value.childrenCount}
              onChange={(e) =>
                updateTopField('childrenCount', Math.max(0, Number(e.target.value) || 0))
              }
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Infants (Under 2)
            </label>
            <input
              type="number"
              min={0}
              value={value.infantsCount}
              onChange={(e) =>
                updateTopField('infantsCount', Math.max(0, Number(e.target.value) || 0))
              }
              className="w-full h-9 px-2.5 text-xs bg-[#FFFFFF] border border-[#CBD5E1] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
            />
          </div>
        </div>
      </div>

      {/* STEP 4: MULTI-OPTION FLIGHT SEGMENTS & PRICING */}
      <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
        <div className="border-b border-[#E5E8ED] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
              STEP 4 • FLIGHT OPTIONS & SEGMENTS
            </span>
            <h3 className="text-sm font-bold text-[#153650]">
              Compare Alternative Flight Options ({value.options.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={handleAddOption}
            className="px-3 py-1.5 bg-[#002037] text-white text-xs font-semibold hover:bg-[#153650] inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus size={14} /> Add Flight Option
          </button>
        </div>

        {/* Option Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E8ED] pb-3">
          {value.options.map((opt, idx) => {
            const isRec = Boolean(opt.isRecommended || value.recommendedOptionId === opt.id);
            const isActive = idx === safeIdx;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActiveOptionIdx(idx)}
                className={`px-3 py-2 text-xs font-semibold border transition-colors flex items-center gap-2 ${
                  isActive
                    ? 'bg-[#002037] text-white border-[#002037]'
                    : 'bg-[#F8FAFC] text-[#172B45] border-[#CBD5E1] hover:bg-[#EDF2F7]'
                }`}
              >
                <span>{opt.optionLabel || `Option ${idx + 1}`}</span>
                {isRec && (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#D49A32] text-[#002037]">
                    Recommended
                  </span>
                )}
                <span className="font-mono text-[10px] opacity-80">
                  {currency} {opt.pricing.totalAmountInr.toLocaleString('en-IN')}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Option Editor */}
        {activeOption && (
          <div className="space-y-5">
            {/* Option Header Controls */}
            <div className="bg-[#F8FAFC] border border-[#E5E8ED] p-3.5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Option Label
                  </label>
                  <input
                    type="text"
                    value={activeOption.optionLabel}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, optionLabel: e.target.value }))
                    }
                    placeholder="e.g. Option 1 – Emirates Direct"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                    Airline / Summary Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={activeOption.airlineSummary || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, airlineSummary: e.target.value }))
                    }
                    placeholder="e.g. Fastest • 1 Stop via DXB"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleRecommended(activeOption.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold border inline-flex items-center gap-1 ${
                    activeOption.isRecommended || value.recommendedOptionId === activeOption.id
                      ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
                      : 'bg-white text-[#4A5568] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Star size={13} />
                  {activeOption.isRecommended || value.recommendedOptionId === activeOption.id
                    ? 'Recommended'
                    : 'Mark Recommended'}
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleCustomerSelected(activeOption.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold border inline-flex items-center gap-1 ${
                    activeOption.isSelectedByCustomer || value.selectedOptionId === activeOption.id
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-400'
                      : 'bg-white text-[#4A5568] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <CheckCircle2 size={13} />
                  {activeOption.isSelectedByCustomer || value.selectedOptionId === activeOption.id
                    ? 'Customer Selected'
                    : 'Mark Selected'}
                </button>

                {value.options.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={safeIdx === 0}
                      onClick={() => handleMoveOption(safeIdx, -1)}
                      title="Move Option Up"
                      className="px-2 py-1.5 text-xs font-semibold bg-white border border-[#CBD5E1] text-[#172B45] disabled:opacity-40"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={safeIdx === value.options.length - 1}
                      onClick={() => handleMoveOption(safeIdx, 1)}
                      title="Move Option Down"
                      className="px-2 py-1.5 text-xs font-semibold bg-white border border-[#CBD5E1] text-[#172B45] disabled:opacity-40"
                    >
                      <ArrowDown size={13} />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleDuplicateOption(safeIdx)}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#CBD5E1] text-[#172B45] hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                >
                  <Copy size={13} /> Duplicate
                </button>

                {value.options.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOption(safeIdx)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 inline-flex items-center gap-1"
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </div>
            </div>

            {/* Flight Itinerary Document OCR Upload & Review */}
            <div className="bg-[#F0F5FA] border border-[#BFDBFE] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#153650] block">
                    Flight Itinerary OCR (JPG, PNG, PDF)
                  </span>
                  <span className="text-[11px] text-[#4A5568]">
                    Upload an airline itinerary screenshot or PDF to extract segments &amp; fares into {activeOption.optionLabel}.
                  </span>
                </div>
                <label className="px-3 py-1.5 bg-[#153650] hover:bg-[#0E273B] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <Upload size={13} />
                  <span>Upload Flight Itinerary</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      handleFlightOcrUpload(f);
                    }}
                  />
                </label>
              </div>

              {ocrState.scanning && (
                <div className="flex items-center gap-2 text-xs text-[#153650] font-medium">
                  <Loader2 size={14} className="animate-spin" />
                  <span>{ocrState.statusText} ({ocrState.progress}%)</span>
                </div>
              )}

              {ocrState.error && (
                <div className="p-2 bg-red-50 border border-red-200 text-xs text-red-700">
                  {ocrState.error}
                </div>
              )}

              {ocrState.preview && (
                <div className="bg-white border border-[#CBD5E1] p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-2">
                    <span className="font-bold text-[#153650]">
                      Extracted from {ocrState.fileName}:{' '}
                      {(ocrState.options?.length || 1) > 1
                        ? `${ocrState.options!.length} Airline Option(s)`
                        : `${ocrState.preview.segments.length} Segment(s) • ${ocrState.preview.tripType.replace('_', ' ')}`}
                      {ocrState.preview.onwardDuration ? ` • Onward ${ocrState.preview.onwardDuration}` : ''}
                      {ocrState.preview.returnDuration ? ` • Return ${ocrState.preview.returnDuration}` : ''}
                      {ocrState.preview.totalFare
                        ? ` • Total ${ocrState.preview.currency} ${ocrState.preview.totalFare.toLocaleString('en-IN')}`
                        : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyOcrToOption}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        {(ocrState.options?.length || 1) > 1
                          ? `Apply All ${ocrState.options!.length} Options`
                          : `Apply to ${activeOption.optionLabel}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setOcrState({ scanning: false, progress: 0, statusText: '' })}
                        className="px-2 py-1 border border-[#CBD5E1] text-xs text-[#4A5568]"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                  {ocrState.preview.segments.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      {ocrState.preview.segments.map((seg, sIdx) => (
                        <div key={seg.id || sIdx} className="bg-[#F8FAFC] border border-[#E5E8ED] p-2.5 text-[11px] space-y-1">
                          <div className="flex items-center justify-between font-bold text-[#153650]">
                            <span>Flight Segment {sIdx + 1}</span>
                            <span>
                              {seg.airlineName || 'Airline ?'} {seg.flightNumber ? `(${seg.flightNumber})` : ''}
                              {seg.operatingAirline ? ` • Op: ${seg.operatingAirline}` : ''}
                            </span>
                          </div>
                          <div className="text-slate-700">
                            <strong>Dep:</strong> {seg.origin}
                            {seg.originTerminal ? ` (T${seg.originTerminal})` : ''} • {seg.departureDate || '—'} {seg.departureTime || ''}
                          </div>
                          <div className="text-slate-700">
                            <strong>Arr:</strong> {seg.destination}
                            {seg.destinationTerminal ? ` (T${seg.destinationTerminal})` : ''} • {seg.arrivalDate || '—'} {seg.arrivalTime || ''}
                          </div>
                          {(seg.checkInBaggage || seg.layoverDuration) && (
                            <div className="text-slate-500">
                              {seg.checkInBaggage ? `Baggage: ${seg.checkInBaggage}` : ''}
                              {seg.checkInBaggage && seg.layoverDuration ? ' • ' : ''}
                              {seg.layoverDuration ? `Layover: ${seg.layoverDuration}` : ''}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {ocrState.preview.uncertainFields.length > 0 && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2">
                      <strong>Review uncertain / missing fields after applying:</strong>{' '}
                      {ocrState.preview.uncertainFields.join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Flight Segments List */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#153650]">
                  Flight Segments ({activeOption.segments.length})
                </h4>
                <div className="flex items-center gap-2">
                  {value.tripType === 'ROUND_TRIP' && (
                    <button
                      type="button"
                      onClick={() => handleAddSegment(true)}
                      className="px-2.5 py-1 text-xs font-semibold bg-[#F0F5FA] border border-[#24689B] text-[#153650] hover:bg-[#E2EDF7] inline-flex items-center gap-1"
                    >
                      <ArrowRightLeft size={13} /> Add Return Leg
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAddSegment(false)}
                    className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#CBD5E1] text-[#153650] hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                  >
                    <Plus size={13} /> Add Segment
                  </button>
                </div>
              </div>

              {activeOption.segments.map((seg, sIdx) => {
                const dayDiff = computeFlightDateDayDiff(seg.departureDate, seg.arrivalDate);
                return (
                  <div
                    key={seg.id}
                    className="border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#002037] text-white">
                          SEGMENT #{sIdx + 1}
                        </span>
                        {dayDiff > 0 && (
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
                            <Clock size={11} /> +{dayDiff} Day{dayDiff > 1 ? 's' : ''} Overnight Arrival
                          </span>
                        )}
                      </div>
                      {activeOption.segments.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSegment(sIdx)}
                          className="text-xs text-red-600 hover:text-red-800 inline-flex items-center gap-1"
                        >
                          <Trash2 size={13} /> Remove Segment
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Journey Leg
                        </label>
                        <select
                          value={seg.legType || 'ONWARD'}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, {
                              legType: e.target.value as 'ONWARD' | 'RETURN' | 'LEG',
                            })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        >
                          <option value="ONWARD">Onward</option>
                          <option value="RETURN">Return</option>
                          <option value="LEG">Multi-City Leg</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Airline Name &amp; Code *
                        </label>
                        <div className="flex gap-1">
                          <input
                            type="text"
                            maxLength={3}
                            value={seg.airlineCode || ''}
                            onChange={(e) =>
                              handleUpdateSegment(sIdx, { airlineCode: e.target.value.toUpperCase() })
                            }
                            placeholder="EK"
                            className="w-12 h-8 px-1.5 text-xs font-mono border border-[#CBD5E1] text-[#172B45]"
                          />
                          <input
                            type="text"
                            required
                            value={seg.airlineName}
                            onChange={(e) =>
                              handleUpdateSegment(sIdx, { airlineName: e.target.value })
                            }
                            placeholder="e.g. Emirates"
                            className="flex-1 h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Flight Number *
                        </label>
                        <input
                          type="text"
                          required
                          value={seg.flightNumber}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { flightNumber: e.target.value })
                          }
                          placeholder="e.g. EK 541"
                          className="w-full h-8 px-2.5 text-xs font-mono border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Operating Airline (If Diff.)
                        </label>
                        <input
                          type="text"
                          value={seg.operatingAirline || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { operatingAirline: e.target.value })
                          }
                          placeholder="Optional"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <AirportAutocomplete
                          label="Origin Airport"
                          required
                          value={seg.origin}
                          placeholder="Search origin city or IATA (e.g. AMD)"
                          onChange={(iata, item) => {
                            const display = item ? `${item.city} (${item.iata})` : iata;
                            const nextPatch: Partial<FlightQuotationSegment> = {
                              origin: display,
                              originIata: iata,
                              originCity: item?.city,
                            };
                            if (iata && extractIata(seg.destination) === iata.toUpperCase()) {
                              nextPatch.destination = '';
                              nextPatch.destinationIata = '';
                            }
                            handleUpdateSegment(sIdx, nextPatch);
                          }}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <AirportAutocomplete
                          label="Destination Airport"
                          required
                          value={seg.destination}
                          excludeIata={seg.originIata || extractIata(seg.origin)}
                          placeholder="Search destination city or IATA (e.g. DXB)"
                          onChange={(iata, item) => {
                            const display = item ? `${item.city} (${item.iata})` : iata;
                            handleUpdateSegment(sIdx, {
                              destination: display,
                              destinationIata: iata,
                              destinationCity: item?.city,
                            });
                          }}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Origin Terminal
                        </label>
                        <input
                          type="text"
                          value={seg.originTerminal || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { originTerminal: e.target.value.toUpperCase() })
                          }
                          placeholder="e.g. T2"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Destination Terminal
                        </label>
                        <input
                          type="text"
                          value={seg.destinationTerminal || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { destinationTerminal: e.target.value.toUpperCase() })
                          }
                          placeholder="e.g. T3"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Segment Duration
                        </label>
                        <input
                          type="text"
                          value={seg.duration || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { duration: e.target.value })
                          }
                          placeholder="e.g. 3h 45m"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Layover Airport / Dur.
                        </label>
                        <input
                          type="text"
                          value={seg.layoverDuration || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { layoverDuration: e.target.value })
                          }
                          placeholder="e.g. 2h 15m @ BOM"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Departure Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={seg.departureDate}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { departureDate: e.target.value })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Departure Time
                        </label>
                        <input
                          type="time"
                          value={seg.departureTime}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { departureTime: e.target.value })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Arrival Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={seg.arrivalDate}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { arrivalDate: e.target.value })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Arrival Time
                        </label>
                        <input
                          type="time"
                          value={seg.arrivalTime}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { arrivalTime: e.target.value })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Cabin Class
                        </label>
                        <select
                          value={seg.cabinClass}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { cabinClass: e.target.value })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        >
                          <option value="ECONOMY">Economy</option>
                          <option value="PREMIUM_ECONOMY">Premium Economy</option>
                          <option value="BUSINESS">Business</option>
                          <option value="FIRST">First Class</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Check-in Baggage
                        </label>
                        <input
                          type="text"
                          value={seg.checkInBaggage}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { checkInBaggage: e.target.value })
                          }
                          placeholder="e.g. 30 Kg (or 2 x 23 Kg)"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Cabin Baggage (Default 7 kg)
                        </label>
                        <input
                          type="text"
                          value={seg.cabinBaggage || '7 kg'}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { cabinBaggage: e.target.value })
                          }
                          placeholder="7 kg"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Stops
                        </label>
                        <select
                          value={seg.stops}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { stops: Number(e.target.value) || 0 })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#CBD5E1] text-[#172B45]"
                        >
                          <option value={0}>Non-stop</option>
                          <option value={1}>1 Stop</option>
                          <option value={2}>2 Stops</option>
                          <option value={3}>3+ Stops</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Transit / Layover Info
                        </label>
                        <input
                          type="text"
                          value={seg.transitInfo || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { transitInfo: e.target.value })
                          }
                          placeholder="e.g. 2h 15m layover in Mumbai (BOM)"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                          Segment Remarks
                        </label>
                        <input
                          type="text"
                          value={seg.remarks || ''}
                          onChange={(e) =>
                            handleUpdateSegment(sIdx, { remarks: e.target.value })
                          }
                          placeholder="e.g. Refundable / Meal included"
                          className="w-full h-8 px-2.5 text-xs border border-[#CBD5E1] text-[#172B45]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Manual Pricing Section for Active Option */}
            <div className="bg-[#F8FAFC] border border-[#CBD5E1] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8ED] pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#153650]">
                  Manual Fare &amp; Pricing — {activeOption.optionLabel}
                </h4>
                <div className="flex items-center gap-3">
                  <div className="inline-flex border border-[#CBD5E1] bg-white">
                    <button
                      type="button"
                      onClick={() => handlePricingChange({ pricingBasis: 'PER_PASSENGER' })}
                      className={`px-2.5 py-1 text-[10px] font-bold uppercase transition-colors ${
                        (activeOption.pricing.pricingBasis || 'PER_PASSENGER') === 'PER_PASSENGER'
                          ? 'bg-[#153650] text-white'
                          : 'text-[#718096] hover:text-[#153650]'
                      }`}
                    >
                      Per Passenger (× Pax)
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePricingChange({ pricingBasis: 'TOTAL_GROUP' })}
                      className={`px-2.5 py-1 text-[10px] font-bold uppercase transition-colors ${
                        activeOption.pricing.pricingBasis === 'TOTAL_GROUP'
                          ? 'bg-[#153650] text-white'
                          : 'text-[#718096] hover:text-[#153650]'
                      }`}
                    >
                      Total Group Fare
                    </button>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#002037]">
                    Total: {currency} {activeOption.pricing.totalAmountInr.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {value.adultsCount > 0 && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      {activeOption.pricing.pricingBasis === 'TOTAL_GROUP'
                        ? `Adult Group Fare (${value.adultsCount} Adults, ${currency})`
                        : `Adult Fare / Pax (${currency}) × ${value.adultsCount}`}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={activeOption.pricing.adultFarePerPax ?? activeOption.pricing.baseFarePerPax}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        handlePricingChange({ adultFarePerPax: val, baseFarePerPax: val });
                      }}
                      className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                )}

                {value.childrenCount > 0 && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      {activeOption.pricing.pricingBasis === 'TOTAL_GROUP'
                        ? `Child Group Fare (${value.childrenCount} Children, ${currency})`
                        : `Child Fare / Pax (${currency}) × ${value.childrenCount}`}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={activeOption.pricing.childFarePerPax ?? activeOption.pricing.baseFarePerPax}
                      onChange={(e) =>
                        handlePricingChange({ childFarePerPax: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                )}

                {value.infantsCount > 0 && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      {activeOption.pricing.pricingBasis === 'TOTAL_GROUP'
                        ? `Infant Group Fare (${value.infantsCount} Infants, ${currency})`
                        : `Infant Fare / Pax (${currency}) × ${value.infantsCount}`}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={activeOption.pricing.infantFarePerPax ?? activeOption.pricing.baseFarePerPax}
                      onChange={(e) =>
                        handlePricingChange({ infantFarePerPax: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Taxes & Fees ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={activeOption.pricing.taxesAndFees}
                    onChange={(e) =>
                      handlePricingChange({ taxesAndFees: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Additional Charges ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={activeOption.pricing.additionalCharges}
                    onChange={(e) =>
                      handlePricingChange({ additionalCharges: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Discount Type
                  </label>
                  <select
                    value={activeOption.pricing.discountType}
                    onChange={(e) =>
                      handlePricingChange({
                        discountType: e.target.value as 'FIXED' | 'PERCENTAGE',
                      })
                    }
                    className="w-full h-8 px-2 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  >
                    <option value="FIXED">Fixed ({currency})</option>
                    <option value="PERCENTAGE">Percentage (%)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Discount Value
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={activeOption.pricing.discountValue}
                    onChange={(e) =>
                      handlePricingChange({ discountValue: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Option Fare Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={activeOption.pricing.fareRemarks || ''}
                    onChange={(e) => handlePricingChange({ fareRemarks: e.target.value })}
                    placeholder="e.g. Fare subject to availability at ticketing"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>

                <div className="bg-white border border-[#E5E8ED] p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#718096]">
                    {value.adultsCount + value.childrenCount + value.infantsCount} Pax • Subtotal:{' '}
                    <strong className="text-[#172B45]">
                      {currency} {activeOption.pricing.subtotalInr.toLocaleString('en-IN')}
                    </strong>
                    {activeOption.pricing.discountInr > 0 && (
                      <>
                        {' '}
                        • Discount:{' '}
                        <strong className="text-emerald-700">
                          -{currency} {activeOption.pricing.discountInr.toLocaleString('en-IN')}
                        </strong>
                      </>
                    )}
                  </span>
                  <span className="font-bold text-[#002037] font-mono">
                    Payable: {currency}{' '}
                    {activeOption.pricing.totalAmountInr.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#E5E8ED]">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Onward Journey Duration
                  </label>
                  <input
                    type="text"
                    value={activeOption.onwardDuration || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, onwardDuration: e.target.value }))
                    }
                    placeholder="e.g. 12H 35M"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Return Journey Duration
                  </label>
                  <input
                    type="text"
                    value={activeOption.returnDuration || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, returnDuration: e.target.value }))
                    }
                    placeholder="e.g. 11H 50M"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Fare Type
                  </label>
                  <input
                    type="text"
                    value={activeOption.fareType || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, fareType: e.target.value }))
                    }
                    placeholder="e.g. Regular / Flexi / Corporate"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Refundability (Only if Known)
                  </label>
                  <select
                    value={activeOption.refundability || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, refundability: e.target.value }))
                    }
                    className="w-full h-8 px-2 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  >
                    <option value="">Not specified</option>
                    <option value="Refundable">Refundable</option>
                    <option value="Partially Refundable">Partially Refundable</option>
                    <option value="Non-Refundable">Non-Refundable</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Fare Basis
                  </label>
                  <input
                    type="text"
                    value={activeOption.fareBasis || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, fareBasis: e.target.value.toUpperCase() }))
                    }
                    placeholder="e.g. YEE1M"
                    className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Fare Validity
                  </label>
                  <input
                    type="text"
                    value={activeOption.fareValidity || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, fareValidity: e.target.value }))
                    }
                    placeholder="e.g. Valid till 20 Dec 18:00"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Customer-Facing Option Remarks
                  </label>
                  <input
                    type="text"
                    value={activeOption.customerRemarks || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, customerRemarks: e.target.value }))
                    }
                    placeholder="Shown on quotation PDF"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                    Option Internal Remarks (Private)
                  </label>
                  <input
                    type="text"
                    value={activeOption.internalRemarks || ''}
                    onChange={(e) =>
                      updateActiveOption((opt) => ({ ...opt, internalRemarks: e.target.value }))
                    }
                    placeholder="Not shown to customer"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                  />
                </div>
              </div>

              {/* Option-Specific Booking & Cancellation Policies */}
              <div key={`policies-${activeOption.id}`} className="pt-3 border-t border-[#E5E8ED] space-y-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#153650]">
                  {activeOption.optionLabel || `Option ${safeIdx + 1}`} • Option-Specific Policies
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      General Policies
                    </label>
                    <textarea
                      rows={3}
                      value={activeOption.generalPolicies || ''}
                      onChange={(e) =>
                        updateActiveOption((opt) => ({ ...opt, generalPolicies: e.target.value }))
                      }
                      placeholder="General terms & conditions for this option (shown to customer)..."
                      className="w-full p-2 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#718096] mb-1">
                      Cancellation &amp; Rescheduling Details
                    </label>
                    <textarea
                      rows={3}
                      value={activeOption.cancellationReschedulingDetails || ''}
                      onChange={(e) =>
                        updateActiveOption((opt) => ({
                          ...opt,
                          cancellationReschedulingDetails: e.target.value,
                        }))
                      }
                      placeholder="Airline/supplier cancellation, refund & date-change terms for this option..."
                      className="w-full p-2 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#92400E] mb-1">
                      Internal Staff Notes (Private)
                    </label>
                    <textarea
                      rows={3}
                      value={activeOption.internalStaffNotes || ''}
                      onChange={(e) =>
                        updateActiveOption((opt) => ({ ...opt, internalStaffNotes: e.target.value }))
                      }
                      placeholder="Private staff-only notes (NEVER shown in PDFs, emails, or customer links)..."
                      className="w-full p-2 text-xs bg-[#FFFBEB] border border-[#FDE68A] text-[#172B45]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* STEP 5: SUPPLIER PDF ATTACHMENTS & TERMS (Quotation mode only) */}
      {mode === 'quotation' && (
      <div className="bg-[#FFFFFF] border border-[#E5E8ED] p-5 shadow-xs space-y-4">
        <div className="border-b border-[#E5E8ED] pb-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#718096] block">
            STEP 5 • SUPPLIER PDF ATTACHMENTS & NOTES
          </span>
          <h3 className="text-sm font-bold text-[#153650]">
            Upload Airline / Supplier PDFs (Optional)
          </h3>
        </div>

        <div className="border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#4A5568]">
            <p className="font-semibold text-[#153650]">
              Attach airline itinerary PDFs, fare sheets, or supplier confirmations
            </p>
            <p className="text-[11px] text-[#718096] mt-0.5">
              Valid PDF files only (.pdf, max 10MB each). Stored privately and attachable when emailing the client.
            </p>
          </div>

          <label className="px-3.5 py-2 bg-[#002037] text-white text-xs font-semibold cursor-pointer hover:bg-[#153650] inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
            <Upload size={14} />
            Select PDF Files
            <input
              type="file"
              multiple
              accept=".pdf,application/pdf"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>
        </div>

        {fileError && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-xs text-red-700">
            {fileError}
          </div>
        )}

        {pendingFiles.length > 0 && (
          <div className="space-y-2">
            {pendingFiles.map((file, idx) => (
              <div
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between p-2.5 border border-[#E5E8ED] bg-[#FFFFFF] text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText size={15} className="text-[#24689B] shrink-0" />
                  <span className="font-medium text-[#172B45] truncate">{file.name}</span>
                  <span className="text-[11px] font-mono text-[#718096] shrink-0">
                    ({(file.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => previewLocalFile(file)}
                    className="px-2 py-1 border border-[#CBD5E1] text-[#153650] hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                  >
                    <Eye size={12} /> Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemovePendingFile(idx)}
                    className="px-2 py-1 border border-red-200 text-red-700 hover:bg-red-50 inline-flex items-center gap-1"
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              General Fare & Baggage Remarks (Shown on PDF)
            </label>
            <textarea
              rows={3}
              value={value.fareRemarks || ''}
              onChange={(e) => updateTopField('fareRemarks', e.target.value)}
              placeholder="e.g. Fares are dynamic and subject to seat availability at the time of ticketing."
              className="w-full p-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
              Terms & Conditions
            </label>
            <textarea
              rows={3}
              value={terms}
              onChange={(e) => onTermsChange(e.target.value)}
              className="w-full p-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
            Cancellation and Reissue Details (Shown on Customer PDF &amp; Email)
          </label>
          <textarea
            rows={3}
            value={value.cancellationReissueDetails || ''}
            onChange={(e) => updateTopField('cancellationReissueDetails', e.target.value)}
            placeholder="Enter airline cancellation charges, date-change / reissue rules, no-show penalties, and refund timeline..."
            className="w-full p-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#718096] mb-1">
            Internal Staff Notes (Private — Not shown to customer)
          </label>
          <input
            type="text"
            value={internalNotes}
            onChange={(e) => onInternalNotesChange(e.target.value)}
            placeholder="Supplier quote ID, GDS PNR hold note, markup notes..."
            className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
          />
        </div>
      </div>
      )}
    </div>
  );
}
