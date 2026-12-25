/**
 * Unified Lead / Enquiry display extractor across Website forms, Prisma Lead + child tables, and CRM Store.
 * Ensures routes, travel dates, passenger breakdowns, and special remarks are resolved consistently
 * without hardcoded fake defaults like "AMD -> DXB".
 */

import {
  computeCanonicalFlightRoute,
  extractAirportIata,
  formatAirportLabel,
} from '@/lib/flights/route-formatter';

export interface ResolvedLeadDisplay {
  routeOrDestination: string;
  origin: string | null;
  destination: string | null;
  departureDate: string | null;
  returnDate: string | null;
  formattedDateRange: string;
  totalPassengers: number;
  adultsCount: number | null;
  childrenCount: number | null;
  infantsCount: number | null;
  hasPassengerBreakdown: boolean;
  paxBreakdown: string;
  specialRemarks: string | null;
  flightSegments: Array<{
    segmentOrder: number;
    originAirport: string;
    destinationAirport: string;
    departureDate: string;
  }>;
  mealPreference: string | null;
  wheelchairAssistance: string | null;
}

function toIsoDateOnly(val: any): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
}

export function formatShortDate(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function extractAirportDisplay(raw?: string | null): string {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';
  const iataMatch = str.match(/\(([A-Z]{3})\)/i);
  if (iataMatch) return str; // Preserve full "Madrid (MAD)" or "Ahmedabad (AMD)"
  return str.split(' - ')[0].trim();
}

export function extractAirportCodeOrCity(raw?: string | null): string {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';
  const iataMatch = str.match(/\(([A-Z]{3})\)/i);
  if (iataMatch) return iataMatch[1].toUpperCase();
  return str.split('-')[0].trim();
}

export function resolveLeadDisplayDetails(lead: any): ResolvedLeadDisplay {
  const serviceType = lead?.serviceType || 'GENERAL';
  const fd = lead?.flightDetail || null;
  const pd = lead?.packageDetail || null;
  const vd = lead?.visaDetail || null;
  const cd = lead?.customHolidayDetail || null;
  const id = lead?.insuranceDetail || null;

  // Normalize flight segments (from Prisma FlightSegment[] or mapped flightDetail)
  const rawSegments: any[] = Array.isArray(fd?.segments) ? [...fd.segments] : [];
  rawSegments.sort((a, b) => (a.segmentOrder || 0) - (b.segmentOrder || 0));

  const flightSegments = rawSegments.map((seg, idx) => ({
    segmentOrder: seg.segmentOrder || idx + 1,
    originAirport: seg.originAirport || '',
    destinationAirport: seg.destinationAirport || '',
    departureDate: toIsoDateOnly(seg.departureDate) || '',
  }));

  let origin: string | null = lead?.origin || null;
  let destination: string | null = lead?.destination || null;
  let departureDate: string | null = toIsoDateOnly(lead?.travelStartDate);
  let returnDate: string | null = toIsoDateOnly(lead?.travelEndDate);
  let totalPassengers = Number(lead?.passengerCount || lead?.passengersCount || 0) || 0;
  let adultsCount: number | null = null;
  let childrenCount: number | null = null;
  let infantsCount: number | null = null;
  let hasPassengerBreakdown = false;
  let paxBreakdown = '';
  let specialRemarks: string | null = null;
  let routeOrDestination = lead?.title || 'General Enquiry';
  let mealPreference: string | null = null;
  let wheelchairAssistance: string | null = null;

  if (serviceType === 'FLIGHT') {
    const leg1 = flightSegments[0];
    const leg2 = flightSegments[1];

    // If lead has a linked quotation with full segments (e.g. legacy leads where segments weren't saved), use it as fallback
    let fallbackQuoteSegments: any[] = [];
    const latestQuote = Array.isArray(lead?.quotations) ? lead.quotations[0] : null;
    const qOpts = latestQuote?.flightDetailsJson?.options;
    if (flightSegments.length === 0 && Array.isArray(qOpts) && qOpts[0]?.segments?.length) {
      fallbackQuoteSegments = qOpts[0].segments;
    }

    const activeSegmentsForRoute = flightSegments.length > 0 ? flightSegments : fallbackQuoteSegments;
    const canonical =
      activeSegmentsForRoute.length > 0
        ? computeCanonicalFlightRoute({
            segments: activeSegmentsForRoute,
            tripType: fd?.tripType,
            originFallback: fd?.originAirport || origin,
            destinationFallback: fd?.destinationAirport || destination,
          })
        : null;

    if (canonical) {
      origin = canonical.originLabel || fd?.originAirport || leg1?.originAirport || origin;
      destination = canonical.destinationLabel || fd?.destinationAirport || destination;
      routeOrDestination =
        canonical.onwardStops.length > 2
          ? canonical.onwardFullRoute
          : canonical.headlineRoute || canonical.compactRoute;
    } else {
      origin = fd?.originAirport || leg1?.originAirport || origin;
      destination = fd?.destinationAirport || leg1?.destinationAirport || destination;
      const origIata = extractAirportIata(origin);
      const destIata = extractAirportIata(destination);
      if (origin && destination && origIata && destIata && origIata === destIata) {
        routeOrDestination = `${formatAirportLabel(origin, origIata)} (Round Trip)`;
      } else if (origin && destination) {
        routeOrDestination = `${formatAirportLabel(origin)} → ${formatAirportLabel(destination)}`;
      } else if (destination || origin) {
        routeOrDestination = formatAirportLabel(destination || origin);
      } else {
        routeOrDestination = lead?.title || 'Flight Enquiry';
      }
    }

    departureDate = toIsoDateOnly(fd?.departureDate) || leg1?.departureDate || departureDate;
    returnDate =
      toIsoDateOnly(fd?.returnDate) ||
      (fd?.tripType === 'ROUND_TRIP' && leg2 ? leg2.departureDate : null) ||
      returnDate;

    const adults = Number(fd?.adultsCount ?? 0);
    const children = Number(fd?.childrenCount ?? 0);
    const infants = Number(fd?.infantsCount ?? 0);
    const flightPax = adults + children + infants;
    if (flightPax > 0) {
      totalPassengers = flightPax;
      adultsCount = adults;
      childrenCount = children;
      infantsCount = infants;
      hasPassengerBreakdown = true;
      paxBreakdown = `Adults: ${adults}, Children: ${children}, Infants: ${infants} (Total: ${flightPax})`;
    }

    specialRemarks = fd?.specialRequirements?.trim() || null;

    if (fd?.mealPreferenceCode && fd.mealPreferenceCode !== 'NO_PREFERENCE') {
      mealPreference = fd.mealPreferenceDescription || fd.mealPreferenceCode;
    }
    if (
      fd?.wheelchairAssistanceCode &&
      fd.wheelchairAssistanceCode !== 'NO_ASSISTANCE' &&
      fd.wheelchairAssistanceCode !== 'NONE'
    ) {
      wheelchairAssistance = fd.wheelchairAssistanceDescription || fd.wheelchairAssistanceCode;
    }
  } else if (serviceType === 'PACKAGE') {
    const pkgTitle = pd?.package?.title || pd?.packageName || destination || lead?.title || 'Tour Package';
    destination = pd?.package?.destination || pd?.packageName || destination;
    routeOrDestination = pkgTitle;
    departureDate = toIsoDateOnly(pd?.preferredTravelDate) || departureDate;

    const adults = Number(pd?.adultsCount ?? 0);
    const children = Number(pd?.childrenWithBedCount ?? 0) + Number(pd?.childrenNoBedCount ?? 0);
    const infants = Number(pd?.infantsCount ?? 0);
    const pkgPax = adults + children + infants;
    if (pkgPax > 0) {
      totalPassengers = pkgPax;
      adultsCount = adults;
      childrenCount = children;
      infantsCount = infants;
      hasPassengerBreakdown = true;
      paxBreakdown = `Adults: ${adults}, Children: ${children}, Infants: ${infants} (Total: ${pkgPax})`;
    }
    specialRemarks = pd?.specialRequests?.trim() || null;
  } else if (serviceType === 'VISA') {
    const country =
      vd?.destinationCountry === 'Other' || vd?.destinationCountry === 'OTHER'
        ? vd?.otherCountryName || 'Other Country'
        : vd?.destinationCountry || destination || 'International';
    destination = country;
    routeOrDestination = `${country} Visa${vd?.visaCategory ? ` (${vd.visaCategory})` : ''}`;
    departureDate = toIsoDateOnly(vd?.plannedTravelDate) || departureDate;
    const apps = Number(vd?.applicantCount ?? 0);
    if (apps > 0) {
      totalPassengers = apps;
      paxBreakdown = `${apps} Applicant${apps === 1 ? '' : 's'}`;
    }
    specialRemarks = vd?.specialCircumstances?.trim() || vd?.travelPurpose?.trim() || null;
  } else if (serviceType === 'CUSTOM_HOLIDAY') {
    destination = cd?.destinations || destination;
    routeOrDestination = destination || lead?.title || 'Custom Holiday';
    departureDate = toIsoDateOnly(cd?.departureDate) || departureDate;
    returnDate = toIsoDateOnly(cd?.returnDate) || returnDate;
    const adults = Number(cd?.adultsCount ?? 0);
    const children = Number(cd?.childrenCount ?? 0);
    const infants = Number(cd?.infantsCount ?? 0);
    const holPax = adults + children + infants;
    if (holPax > 0) {
      totalPassengers = holPax;
      adultsCount = adults;
      childrenCount = children;
      infantsCount = infants;
      hasPassengerBreakdown = true;
      paxBreakdown = `Adults: ${adults}, Children: ${children}, Infants: ${infants} (Total: ${holPax})`;
    }
    specialRemarks = cd?.specialRequirements?.trim() || null;
  } else if (serviceType === 'TRAVEL_INSURANCE') {
    destination = id?.destinationCountry || destination;
    routeOrDestination = `${destination || 'International'} Insurance`;
    departureDate = toIsoDateOnly(id?.travelDate || id?.departureDate) || departureDate;
    if (!totalPassengers) totalPassengers = 1;
    paxBreakdown = `${totalPassengers} Insured`;
  } else {
    routeOrDestination =
      origin && destination
        ? `${origin} → ${destination}`
        : destination || lead?.title || 'General Enquiry';
  }

  if (!totalPassengers || totalPassengers < 1) totalPassengers = 1;
  if (!paxBreakdown) paxBreakdown = `${totalPassengers} Traveler${totalPassengers === 1 ? '' : 's'}`;

  if (!specialRemarks && lead?.description && !lead.description.startsWith('Inbound ') && lead.description !== routeOrDestination) {
    // Only surface description as remarks if it adds extra context or contains "Remarks:"
    const remarksMatch = String(lead.description).match(/Remarks:\s*([\s\S]+)/i);
    if (remarksMatch) {
      specialRemarks = remarksMatch[1].trim();
    }
  }

  const depFormatted = formatShortDate(departureDate);
  const retFormatted = formatShortDate(returnDate);
  const formattedDateRange =
    depFormatted && retFormatted && (retFormatted !== depFormatted || fd?.tripType === 'ROUND_TRIP')
      ? `${depFormatted} → ${retFormatted}`
      : depFormatted || 'Flexible';

  return {
    routeOrDestination,
    origin,
    destination,
    departureDate,
    returnDate,
    formattedDateRange,
    totalPassengers,
    adultsCount,
    childrenCount,
    infantsCount,
    hasPassengerBreakdown,
    paxBreakdown,
    specialRemarks,
    flightSegments,
    mealPreference,
    wheelchairAssistance,
  };
}
