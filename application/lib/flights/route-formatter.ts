import airportsData from '@/data/airports.json';

interface AirportEntry {
  iata: string;
  name: string;
  city: string;
  country: string;
}

const airportsList = airportsData as AirportEntry[];
const AIRPORT_BY_IATA = new Map<string, AirportEntry>();
for (const a of airportsList) {
  if (a?.iata) {
    AIRPORT_BY_IATA.set(a.iata.toUpperCase(), a);
  }
}

/**
 * Extracts a 3-letter IATA code from strings like:
 * - "AMD"
 * - "Ahmedabad (AMD)"
 * - "AMD - Sardar Vallabh Patel International Airport"
 */
export function extractAirportIata(raw?: string | null): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (/^[A-Za-z]{3}$/.test(s)) return s.toUpperCase();
  const paren = s.match(/\(([A-Za-z]{3})\)/);
  if (paren) return paren[1].toUpperCase();
  const dashPrefix = s.match(/^([A-Za-z]{3})\s*[-–—]/);
  if (dashPrefix) return dashPrefix[1].toUpperCase();
  const wordMatch = s.match(/\b([A-Z]{3})\b/);
  if (wordMatch) return wordMatch[1].toUpperCase();
  return '';
}

/**
 * Resolves an airport string or IATA code into a human-friendly "City/Airport (IATA)" label.
 * For cities with multiple distinct airports (e.g. London Heathrow LHR vs London Gatwick LGW),
 * includes the distinguishing airport name when helpful.
 */
export function formatAirportLabel(raw?: string | null, explicitIata?: string | null): string {
  const iata = (explicitIata || extractAirportIata(raw) || '').trim().toUpperCase();
  if (!iata) {
    return (raw || '').trim() || 'Unknown Airport';
  }

  const entry = AIRPORT_BY_IATA.get(iata);
  if (!entry) {
    const cleanedRaw = (raw || '').trim();
    if (cleanedRaw && cleanedRaw.toUpperCase() !== iata) {
      return cleanedRaw.includes(`(${iata})`) ? cleanedRaw : `${cleanedRaw} (${iata})`;
    }
    return `${iata} (Unresolved Airport)`;
  }

  // Disambiguate multi-airport cities like London (LHR vs LGW), New York (JFK vs EWR), etc.
  const nameLower = entry.name.toLowerCase();
  const cityLower = entry.city.toLowerCase();
  if (
    cityLower === 'london' ||
    cityLower === 'new york' ||
    cityLower === 'tokyo' ||
    cityLower === 'paris' ||
    cityLower === 'milan' ||
    cityLower === 'moscow'
  ) {
    const shortName = entry.name
      .replace(/\s+International\s+Airport$/i, '')
      .replace(/\s+Airport$/i, '')
      .trim();
    if (shortName.toLowerCase().includes(cityLower)) {
      return `${shortName} (${iata})`;
    }
    return `${entry.city} ${shortName} (${iata})`;
  }

  return `${entry.city} (${iata})`;
}

/**
 * Converts Unicode arrows/symbols to WinAnsi-safe ASCII for jsPDF built-in Helvetica font.
 */
export function toPdfSafeRouteText(text: string): string {
  return (text || '')
    .replace(/↔/g, '<->')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/•/g, '|')
    .replace(/–|—/g, '-');
}

export interface RouteSegmentInput {
  origin?: string | null;
  originAirport?: string | null;
  originIata?: string | null;
  destination?: string | null;
  destinationAirport?: string | null;
  destinationIata?: string | null;
  legType?: string | null;
  segmentOrder?: number | null;
}

export interface CanonicalFlightRoute {
  originIata: string;
  destinationIata: string;
  originLabel: string;
  destinationLabel: string;
  isRoundTrip: boolean;
  onwardStops: string[];
  returnStops: string[];
  onwardFullRoute: string;
  returnFullRoute: string;
  headlineRoute: string;
  compactRoute: string;
  headlineRouteAscii: string;
  onwardFullRouteAscii: string;
  returnFullRouteAscii: string;
  compactRouteAscii: string;
}

function buildChain(segs: RouteSegmentInput[]): string[] {
  const stops: string[] = [];
  for (const seg of segs) {
    const orig = formatAirportLabel(seg.origin || seg.originAirport, seg.originIata);
    const dest = formatAirportLabel(seg.destination || seg.destinationAirport, seg.destinationIata);
    if (orig && (stops.length === 0 || stops[stops.length - 1] !== orig)) {
      stops.push(orig);
    }
    if (dest && (stops.length === 0 || stops[stops.length - 1] !== dest)) {
      stops.push(dest);
    }
  }
  return stops;
}

export function computeCanonicalFlightRoute(input: {
  segments?: RouteSegmentInput[] | null;
  tripType?: string | null;
  originFallback?: string | null;
  destinationFallback?: string | null;
}): CanonicalFlightRoute {
  const rawSegs = Array.isArray(input.segments) ? [...input.segments] : [];
  rawSegs.sort((a, b) => (a.segmentOrder || 0) - (b.segmentOrder || 0));

  const tripUpper = (input.tripType || 'ONE_WAY').toUpperCase();
  const hasExplicitLegTypes = rawSegs.some((s) => s.legType === 'ONWARD' || s.legType === 'RETURN');

  let onwardSegs: RouteSegmentInput[] = [];
  let returnSegs: RouteSegmentInput[] = [];

  if (hasExplicitLegTypes) {
    onwardSegs = rawSegs.filter((s) => s.legType !== 'RETURN');
    returnSegs = rawSegs.filter((s) => s.legType === 'RETURN');
  } else if (tripUpper === 'ROUND_TRIP' && rawSegs.length >= 2) {
    // Infer split point where destination returns to the initial origin IATA
    const firstOriginIata = extractAirportIata(rawSegs[0].origin || rawSegs[0].originAirport || rawSegs[0].originIata);
    let splitIdx = -1;
    for (let i = 0; i < rawSegs.length; i++) {
      const dIata = extractAirportIata(rawSegs[i].destination || rawSegs[i].destinationAirport || rawSegs[i].destinationIata);
      if (i > 0 && firstOriginIata && dIata === firstOriginIata) {
        // The return leg ends at i; find where return started
        splitIdx = Math.ceil(rawSegs.length / 2);
        break;
      }
    }
    if (splitIdx > 0) {
      onwardSegs = rawSegs.slice(0, splitIdx);
      returnSegs = rawSegs.slice(splitIdx);
    } else if (rawSegs.length === 2) {
      onwardSegs = [rawSegs[0]];
      returnSegs = [rawSegs[1]];
    } else {
      onwardSegs = rawSegs;
    }
  } else {
    onwardSegs = rawSegs;
  }

  if (onwardSegs.length === 0 && rawSegs.length > 0) {
    onwardSegs = rawSegs;
  }

  const isRoundTrip = tripUpper === 'ROUND_TRIP' || returnSegs.length > 0;
  const onwardStops = buildChain(onwardSegs);
  const returnStops = buildChain(returnSegs);

  const firstOnward = onwardSegs[0];
  const lastOnward = onwardSegs[onwardSegs.length - 1];

  const originIata =
    extractAirportIata(firstOnward?.originIata || firstOnward?.origin || firstOnward?.originAirport || input.originFallback) ||
    '';
  const destinationIata =
    extractAirportIata(lastOnward?.destinationIata || lastOnward?.destination || lastOnward?.destinationAirport || input.destinationFallback) ||
    '';

  const originLabel =
    onwardStops[0] ||
    (input.originFallback ? formatAirportLabel(input.originFallback, originIata) : '');
  const destinationLabel =
    onwardStops[onwardStops.length - 1] ||
    (input.destinationFallback ? formatAirportLabel(input.destinationFallback, destinationIata) : '');

  const onwardFullRoute = onwardStops.join(' → ');
  const returnFullRoute = returnStops.join(' → ');

  const compactRoute =
    originLabel && destinationLabel && originLabel !== destinationLabel
      ? `${originLabel} → ${destinationLabel}`
      : onwardFullRoute || originLabel || destinationLabel || 'Flight Itinerary';

  const headlineRoute =
    originLabel && destinationLabel && originLabel !== destinationLabel
      ? `${originLabel} ${isRoundTrip ? '↔' : '→'} ${destinationLabel}`
      : compactRoute;

  return {
    originIata,
    destinationIata,
    originLabel,
    destinationLabel,
    isRoundTrip,
    onwardStops,
    returnStops,
    onwardFullRoute,
    returnFullRoute,
    headlineRoute,
    compactRoute,
    headlineRouteAscii: toPdfSafeRouteText(headlineRoute),
    onwardFullRouteAscii: toPdfSafeRouteText(onwardFullRoute),
    returnFullRouteAscii: toPdfSafeRouteText(returnFullRoute),
    compactRouteAscii: toPdfSafeRouteText(compactRoute),
  };
}
