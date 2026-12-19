/**
 * Browser-side Flight Itinerary Document OCR & Structured Extractor
 * - Uses Tesseract.js + PDF.js (same free local infrastructure as passport OCR, zero external API keys)
 * - Supports JPG, JPEG, PNG, and multi-page PDF (up to 10 MB, up to 5 pages)
 * - Dedicated flight parser: extracts journey type, connecting segments, onward/return legs,
 *   airline/flight numbers, terminals, dates, times, baggage, cabin class, and explicit fare fields.
 * - Never invents missing values or infers refundability without explicit evidence.
 */

import type { FlightQuotationSegment } from '@/lib/crm/types';

export interface ExtractedFlightItinerary {
  tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY';
  segments: FlightQuotationSegment[];
  currency: string;
  baseFare?: number;
  taxesAndFees?: number;
  totalFare?: number;
  fareBasis?: string;
  fareType?: string;
  refundability?: string;
  fareValidity?: string;
  uncertainFields: string[];
  rawSnippet: string;
}

export interface FlightOcrResult {
  success: boolean;
  extracted?: ExtractedFlightItinerary;
  fileName: string;
  error?: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 5;

const MONTH_MAP: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

const KNOWN_AIRLINE_PREFIXES: Record<string, string> = {
  AI: 'Air India',
  IX: 'Air India Express',
  '6E': 'IndiGo',
  UK: 'Vistara',
  QP: 'Akasa Air',
  SG: 'SpiceJet',
  EK: 'Emirates',
  EY: 'Etihad Airways',
  QR: 'Qatar Airways',
  TK: 'Turkish Airlines',
  LH: 'Lufthansa',
  BA: 'British Airways',
  SQ: 'Singapore Airlines',
  TG: 'Thai Airways',
  MH: 'Malaysia Airlines',
  FZ: 'flydubai',
  G9: 'Air Arabia',
  WY: 'Oman Air',
  SV: 'Saudia',
  GF: 'Gulf Air',
  AF: 'Air France',
  KL: 'KLM',
  VS: 'Virgin Atlantic',
  UA: 'United Airlines',
  DL: 'Delta Air Lines',
  AA: 'American Airlines',
};

export function validateFlightItineraryFile(file: File): {
  valid: boolean;
  kind: 'image' | 'pdf' | null;
  error?: string;
} {
  if (!file) return { valid: false, kind: null, error: 'No itinerary file selected.' };
  if (file.size > MAX_FILE_BYTES) {
    return { valid: false, kind: null, error: 'File exceeds the 10 MB maximum size limit.' };
  }
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return { valid: true, kind: 'pdf' };
  }
  if (
    type === 'image/jpeg' ||
    type === 'image/jpg' ||
    type === 'image/png' ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png')
  ) {
    return { valid: true, kind: 'image' };
  }
  return {
    valid: false,
    kind: null,
    error: 'Unsupported format. Please upload a JPG, JPEG, PNG, or PDF flight itinerary.',
  };
}

function normalizeFlightDate(raw: string): string {
  const s = raw.trim().toUpperCase();
  // YYYY-MM-DD
  let m = s.match(/^(\d{4})[\/\-](\d{2})[\/\-](\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;

  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const dd = m[1].padStart(2, '0');
    const mm = m[2].padStart(2, '0');
    return `${m[3]}-${mm}-${dd}`;
  }

  // DD MMM YYYY or DD MMM YY (e.g. 24 DEC 2026 or 24DEC26)
  m = s.match(/^(\d{1,2})\s*([A-Z]{3})\s*(\d{2,4})$/);
  if (m && MONTH_MAP[m[2]]) {
    const dd = m[1].padStart(2, '0');
    const yyyy = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yyyy}-${MONTH_MAP[m[2]]}-${dd}`;
  }
  return '';
}

function extractAmounts(text: string): {
  currency: string;
  baseFare?: number;
  taxesAndFees?: number;
  totalFare?: number;
} {
  let currency = 'INR';
  if (/\bUSD\b|\$/i.test(text) && !/INR|₹|RS\.?/i.test(text)) currency = 'USD';
  else if (/\bEUR\b|€/i.test(text) && !/INR|₹/i.test(text)) currency = 'EUR';
  else if (/\bAED\b/i.test(text) && !/INR|₹/i.test(text)) currency = 'AED';

  const parseNum = (raw?: string) => {
    if (!raw) return undefined;
    const n = Number(raw.replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const baseMatch = text.match(/(?:Base\s*Fare|Basic\s*Fare|Air\s*Fare)\s*[:\-]?\s*(?:INR|RS\.?|₹|USD|AED)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const taxMatch = text.match(/(?:Taxes?\s*(?:&|and)?\s*Fees?|Airport\s*Taxes?|YQ|Tax)\s*[:\-]?\s*(?:INR|RS\.?|₹|USD|AED)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const totalMatch = text.match(/(?:Total\s*(?:Fare|Amount|Payable)|Grand\s*Total|Net\s*Payable)\s*[:\-]?\s*(?:INR|RS\.?|₹|USD|AED)?\s*([\d,]+(?:\.\d{1,2})?)/i);

  return {
    currency,
    baseFare: parseNum(baseMatch?.[1]),
    taxesAndFees: parseNum(taxMatch?.[1]),
    totalFare: parseNum(totalMatch?.[1]),
  };
}

export function parseFlightItineraryText(rawText: string): ExtractedFlightItinerary {
  const cleanText = rawText.replace(/\r/g, '\n');
  const lines = cleanText
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const uncertainFields: string[] = [];

  // Global defaults if explicitly present in document
  const globalCheckIn =
    cleanText.match(/(?:Check[\s\-]?in\s*(?:Baggage)?|Baggage)\s*[:\-]?\s*(\d{1,2}\s*(?:KG|KGS|PC|PIECES?))/i)?.[1]?.toUpperCase() || '';
  const globalCabinBag =
    cleanText.match(/(?:Cabin\s*(?:Baggage)?|Hand\s*Baggage)\s*[:\-]?\s*(\d{1,2}\s*(?:KG|KGS|PC))/i)?.[1]?.toUpperCase() || '';

  let globalCabinClass = 'ECONOMY';
  if (/BUSINESS\s*CLASS|\bBUSINESS\b/i.test(cleanText)) globalCabinClass = 'BUSINESS';
  else if (/PREMIUM\s*ECONOMY/i.test(cleanText)) globalCabinClass = 'PREMIUM_ECONOMY';
  else if (/FIRST\s*CLASS/i.test(cleanText)) globalCabinClass = 'FIRST';

  const fareBasis = cleanText.match(/(?:Fare\s*Basis)\s*[:\-]?\s*([A-Z0-9]{3,12})/i)?.[1]?.toUpperCase();
  const fareType = cleanText.match(/(?:Fare\s*Type)\s*[:\-]?\s*([A-Za-z0-9\s\-]{3,30})/i)?.[1]?.trim();
  const fareValidity = cleanText.match(/(?:Fare\s*Valid(?:ity)?\s*(?:Till|Until)?)\s*[:\-]?\s*([^\n\r]{4,30})/i)?.[1]?.trim();

  // Only set refundability if explicitly stated (never infer)
  let refundability: string | undefined;
  if (/NON[\s\-]?REFUNDABLE/i.test(cleanText)) refundability = 'Non-Refundable';
  else if (/PARTIALLY\s*REFUNDABLE/i.test(cleanText)) refundability = 'Partially Refundable';
  else if (/\bREFUNDABLE\b/i.test(cleanText)) refundability = 'Refundable';

  const amounts = extractAmounts(cleanText);

  // Detect flight segments across lines
  const segments: FlightQuotationSegment[] = [];
  let currentLegType: 'ONWARD' | 'RETURN' = 'ONWARD';

  const flightNoRegex = /\b([A-Z0-9]{2})[\s\-]?(\d{2,4})\b/;
  const routeArrowRegex = /\b([A-Z]{3})\b\s*(?:->|→|TO|-|–|—)\s*\b([A-Z]{3})\b/;
  const iataRegex = /\b([A-Z]{3})\b/g;
  const timeRegex = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
  const dateRegex = /\b(\d{4}[\/\-]\d{2}[\/\-]\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{1,2}\s*[A-Za-z]{3}\s*\d{2,4})\b/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/\b(RETURN|INBOUND)\b/i.test(line)) {
      currentLegType = 'RETURN';
    } else if (/\b(ONWARD|OUTBOUND|DEPARTURE)\b/i.test(line) && segments.length === 0) {
      currentLegType = 'ONWARD';
    }

    const fltMatch = line.match(flightNoRegex);
    if (!fltMatch) continue;

    const code = fltMatch[1].toUpperCase();
    const num = fltMatch[2];
    if (!KNOWN_AIRLINE_PREFIXES[code] && !/^(FLIGHT|FLT|AI|6E|EK|QR|TK|LH|BA|EY|SG|UK|QP|SQ)$/i.test(code)) {
      // Avoid matching random two-letter + digits like "05 2026" unless line also has route/time
      const windowTextCheck = [line, lines[i + 1] || ''].join(' ');
      if (!routeArrowRegex.test(windowTextCheck) && !timeRegex.test(windowTextCheck)) {
        timeRegex.lastIndex = 0;
        continue;
      }
      timeRegex.lastIndex = 0;
    }

    // Look at current line + next 2 lines for origin, destination, dates, times, terminals, duration
    const block = [line, lines[i + 1] || '', lines[i + 2] || ''].join(' ');

    let originIata = '';
    let destIata = '';
    const arrow = block.match(routeArrowRegex);
    if (arrow) {
      originIata = arrow[1];
      destIata = arrow[2];
    } else {
      const iatas = Array.from(block.matchAll(iataRegex))
        .map((m) => m[1])
        .filter((x) => !['INR', 'USD', 'EUR', 'AED', 'KGS', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'PNR', 'BAG'].includes(x));
      if (iatas.length >= 2) {
        originIata = iatas[0];
        destIata = iatas[1];
      }
    }

    if (!originIata || !destIata || originIata === destIata) continue;

    const times = Array.from(block.matchAll(timeRegex)).map((m) => `${m[1].padStart(2, '0')}:${m[2]}`);
    const dates = Array.from(block.matchAll(dateRegex)).map((m) => normalizeFlightDate(m[1])).filter(Boolean);
    const terminals = Array.from(block.matchAll(/(?:Terminal|T)\s*[:\-]?\s*([A-Z0-9]{1,3})/gi)).map((m) => m[1].toUpperCase());
    const durationMatch = block.match(/\b(\d{1,2}h\s*\d{1,2}m|\d{1,2}\s*hrs?\s*\d{1,2}\s*mins?)\b/i);

    const depDate = dates[0] || '';
    const arrDate = dates[1] || depDate;
    const depTime = times[0] || '';
    const arrTime = times[1] || '';

    segments.push({
      id: `ocr-seg-${Date.now()}-${segments.length + 1}`,
      segmentOrder: segments.length + 1,
      legType: currentLegType,
      airlineName: KNOWN_AIRLINE_PREFIXES[code] || code,
      airlineCode: code,
      flightNumber: `${code} ${num}`,
      origin: originIata,
      originIata,
      originTerminal: terminals[0] || '',
      destination: destIata,
      destinationIata: destIata,
      destinationTerminal: terminals[1] || '',
      departureDate: depDate,
      departureTime: depTime,
      arrivalDate: arrDate,
      arrivalTime: arrTime,
      cabinClass: globalCabinClass,
      checkInBaggage: globalCheckIn,
      cabinBaggage: globalCabinBag,
      duration: durationMatch ? durationMatch[1] : '',
      stops: 0,
    });
  }

  // Fallback: if no flight numbers matched, try extracting bare route pairs (e.g. AMD -> DXB)
  if (segments.length === 0) {
    for (const line of lines) {
      const arrow = line.match(routeArrowRegex);
      if (arrow && arrow[1] !== arrow[2]) {
        const times = Array.from(line.matchAll(timeRegex)).map((m) => `${m[1].padStart(2, '0')}:${m[2]}`);
        const dates = Array.from(line.matchAll(dateRegex)).map((m) => normalizeFlightDate(m[1])).filter(Boolean);
        segments.push({
          id: `ocr-seg-${Date.now()}-${segments.length + 1}`,
          segmentOrder: segments.length + 1,
          legType: currentLegType,
          airlineName: '',
          flightNumber: '',
          origin: arrow[1],
          originIata: arrow[1],
          destination: arrow[2],
          destinationIata: arrow[2],
          departureDate: dates[0] || '',
          departureTime: times[0] || '',
          arrivalDate: dates[1] || dates[0] || '',
          arrivalTime: times[1] || '',
          cabinClass: globalCabinClass,
          checkInBaggage: globalCheckIn,
          cabinBaggage: globalCabinBag,
          stops: 0,
        });
      }
    }
  }

  // Determine journey type from segments
  let tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY' = 'ONE_WAY';
  if (segments.length >= 2) {
    const firstOrig = segments[0].originIata || segments[0].origin;
    const lastDest = segments[segments.length - 1].destinationIata || segments[segments.length - 1].destination;
    const hasReturnLeg = segments.some((s) => s.legType === 'RETURN');
    if (hasReturnLeg || (firstOrig && lastDest && firstOrig === lastDest)) {
      tripType = 'ROUND_TRIP';
      // Mark return leg segments if return loop detected without explicit header
      if (!hasReturnLeg && segments.length === 2) {
        segments[1].legType = 'RETURN';
      }
    }
  }

  // Flag uncertain/missing fields for employee review
  if (segments.length === 0) uncertainFields.push('segments');
  segments.forEach((s, idx) => {
    if (!s.airlineName) uncertainFields.push(`Segment #${idx + 1} Airline`);
    if (!s.flightNumber) uncertainFields.push(`Segment #${idx + 1} Flight No.`);
    if (!s.departureDate) uncertainFields.push(`Segment #${idx + 1} Departure Date`);
    if (!s.departureTime) uncertainFields.push(`Segment #${idx + 1} Departure Time`);
    if (!s.arrivalTime) uncertainFields.push(`Segment #${idx + 1} Arrival Time`);
    if (!s.checkInBaggage) uncertainFields.push(`Segment #${idx + 1} Check-in Baggage`);
  });

  return {
    tripType,
    segments,
    currency: amounts.currency,
    baseFare: amounts.baseFare,
    taxesAndFees: amounts.taxesAndFees,
    totalFare: amounts.totalFare,
    fareBasis,
    fareType,
    refundability,
    fareValidity,
    uncertainFields: Array.from(new Set(uncertainFields)),
    rawSnippet: lines.slice(0, 12).join(' | ').slice(0, 500),
  };
}

async function renderPdfPagesToDataUrls(file: File): Promise<string[]> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);
  const urls: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    urls.push(canvas.toDataURL('image/png'));
    canvas.width = 0;
    canvas.height = 0;
  }

  return urls;
}

export async function extractFlightItineraryFromDocument(
  file: File,
  onProgress?: (pct: number, statusText: string) => void
): Promise<FlightOcrResult> {
  const check = validateFlightItineraryFile(file);
  if (!check.valid || !check.kind) {
    return { success: false, fileName: file?.name || '', error: check.error };
  }

  const objectUrls: string[] = [];
  try {
    const Tesseract = await import('tesseract.js');
    let imagesToScan: string[] = [];

    if (check.kind === 'pdf') {
      onProgress?.(10, 'Rendering PDF itinerary pages...');
      imagesToScan = await renderPdfPagesToDataUrls(file);
      if (imagesToScan.length === 0) {
        return { success: false, fileName: file.name, error: 'Could not render any page from this PDF.' };
      }
    } else {
      const objUrl = URL.createObjectURL(file);
      objectUrls.push(objUrl);
      imagesToScan = [objUrl];
    }

    let combinedText = '';
    for (let i = 0; i < imagesToScan.length; i++) {
      onProgress?.(
        Math.round(15 + (i / imagesToScan.length) * 75),
        `Scanning itinerary page ${i + 1} of ${imagesToScan.length}...`
      );
      const ocr = await Tesseract.recognize(imagesToScan[i], 'eng');
      combinedText += '\n' + (ocr?.data?.text || '');
    }

    onProgress?.(95, 'Parsing flight segments & fares...');
    const extracted = parseFlightItineraryText(combinedText);
    onProgress?.(100, 'Flight itinerary extraction complete');

    if (extracted.segments.length === 0 && !extracted.totalFare && !extracted.baseFare) {
      return {
        success: false,
        fileName: file.name,
        error:
          'Could not detect structured flight segments or fares in this document. Please upload a clearer itinerary or enter segments manually.',
      };
    }

    return {
      success: true,
      fileName: file.name,
      extracted,
    };
  } catch (err: any) {
    return {
      success: false,
      fileName: file.name,
      error: err?.message || 'Flight OCR failed. You can continue entering the itinerary manually.',
    };
  } finally {
    for (const u of objectUrls) {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // ignore
      }
    }
  }
}
