/**
 * Browser-side Flight Itinerary Document OCR & Fixed-Table Structured Extractor
 * - Uses Tesseract.js + PDF.js (same free local infrastructure as passport OCR, zero external API keys)
 * - Supports JPG, JPEG, PNG, and multi-page PDF (up to 10 MB, up to 5 pages)
 * - Performs canvas image preprocessing (EXIF orientation, upscaling, grayscale + contrast enhancement)
 * - Uses Tesseract TSV bounding-box coordinates to detect fixed 9-column flight quotation tables:
 *     Airline | Departure | Arrival | Baggage | Duration | Class | Base Fare (ignored) | Total Fare | Fare Type
 * - Handles vertically merged cells (Onward/Return Duration, Class, Total Fare, Fare Type),
 *   layover rows between segments, full airport name -> IATA resolution via airports.json,
 *   and multiple airline comparison options in a single document.
 * - Never extracts or populates Base Fare. Never invents missing values.
 */

import type { FlightQuotationSegment } from '@/lib/crm/types';
import airportsData from '@/data/airports.json';

export interface OcrWordBox {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  conf: number;
}

export interface ExtractedFlightItinerary {
  optionTitle?: string;
  tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY';
  segments: FlightQuotationSegment[];
  currency: string;
  baseFare?: number;
  totalFare?: number;
  fareBasis?: string;
  fareType?: string;
  refundability?: string;
  fareValidity?: string;
  onwardDuration?: string;
  returnDuration?: string;
  uncertainFields: string[];
  rawSnippet: string;
}

export interface FlightOcrResult {
  success: boolean;
  extracted?: ExtractedFlightItinerary;
  options?: ExtractedFlightItinerary[];
  fileName: string;
  error?: string;
}

interface AirportRecord {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  countryCode: string;
  type: string;
}

const AIRPORTS: AirportRecord[] = airportsData as AirportRecord[];

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 5;

const MONTH_MAP: Record<string, string> = {
  JAN: '01',
  JANUARY: '01',
  FEB: '02',
  FEBRUARY: '02',
  MAR: '03',
  MARCH: '03',
  APR: '04',
  APRIL: '04',
  MAY: '05',
  JUN: '06',
  JUNE: '06',
  JUL: '07',
  JULY: '07',
  AUG: '08',
  AUGUST: '08',
  SEP: '09',
  SEPT: '09',
  SEPTEMBER: '09',
  OCT: '10',
  OCTOBER: '10',
  NOV: '11',
  NOVEMBER: '11',
  DEC: '12',
  DECEMBER: '12',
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
  LX: 'Swiss International Air Lines',
  OS: 'Austrian Airlines',
  CX: 'Cathay Pacific',
  NH: 'ANA',
  JL: 'Japan Airlines',
  UL: 'SriLankan Airlines',
  KU: 'Kuwait Airways',
  J9: 'Jazeera Airways',
  OD: 'Batik Air Malaysia',
  AK: 'AirAsia',
};

const AIRLINE_NAME_TO_CODE: Array<[RegExp, string, string]> = [
  [/turkish\s*airlines?/i, 'TK', 'Turkish Airlines'],
  [/air\s*india\s*express/i, 'IX', 'Air India Express'],
  [/air\s*india/i, 'AI', 'Air India'],
  [/indigo/i, '6E', 'IndiGo'],
  [/vistara/i, 'UK', 'Vistara'],
  [/akasa/i, 'QP', 'Akasa Air'],
  [/spicejet/i, 'SG', 'SpiceJet'],
  [/emirates/i, 'EK', 'Emirates'],
  [/etihad/i, 'EY', 'Etihad Airways'],
  [/qatar\s*airways?/i, 'QR', 'Qatar Airways'],
  [/lufthansa/i, 'LH', 'Lufthansa'],
  [/british\s*airways?/i, 'BA', 'British Airways'],
  [/singapore\s*airlines?/i, 'SQ', 'Singapore Airlines'],
  [/thai\s*airways?/i, 'TG', 'Thai Airways'],
  [/flydubai/i, 'FZ', 'flydubai'],
  [/air\s*arabia/i, 'G9', 'Air Arabia'],
  [/oman\s*air/i, 'WY', 'Oman Air'],
  [/saudia/i, 'SV', 'Saudia'],
  [/gulf\s*air/i, 'GF', 'Gulf Air'],
  [/air\s*france/i, 'AF', 'Air France'],
  [/\bklm\b/i, 'KL', 'KLM'],
  [/virgin\s*atlantic/i, 'VS', 'Virgin Atlantic'],
  [/cathay\s*pacific/i, 'CX', 'Cathay Pacific'],
  [/kuwait\s*airways?/i, 'KU', 'Kuwait Airways'],
  [/american\s*airlines?/i, 'AA', 'American Airlines'],
  [/united\s*airlines?/i, 'UA', 'United Airlines'],
  [/delta\s*air\s*lines?/i, 'DL', 'Delta Air Lines'],
  [/swiss\s*international/i, 'LX', 'Swiss International Air Lines'],
  [/austrian\s*airlines?/i, 'OS', 'Austrian Airlines'],
  [/malaysia\s*airlines?/i, 'MH', 'Malaysia Airlines'],
  [/srilankan\s*airlines?/i, 'UL', 'SriLankan Airlines'],
  [/jazeera\s*airways?/i, 'J9', 'Jazeera Airways'],
  [/batik\s*air/i, 'OD', 'Batik Air Malaysia'],
  [/air\s*asia/i, 'AK', 'AirAsia'],
];

// High-confidence aliases for airport names that appear in GDS/OTA tables (including historical names)
const AIRPORT_ALIASES: Array<[RegExp, string, string]> = [
  [/ahmedabad/i, 'AMD', 'Ahmedabad'],
  [/chhatrapati\s*shivaji|mumbai/i, 'BOM', 'Mumbai'],
  [/indira\s*gandhi|ndira\s*gandhi|new\s*delhi|\bdelhi\b/i, 'DEL', 'Delhi'],
  [/kempegowda|bengaluru|bangalore/i, 'BLR', 'Bengaluru'],
  [/rajiv\s*gandhi|hyderabad/i, 'HYD', 'Hyderabad'],
  [/chennai|madras/i, 'MAA', 'Chennai'],
  [/netaji\s*subhas|kolkata/i, 'CCU', 'Kolkata'],
  [/cochin|kochi/i, 'COK', 'Kochi'],
  [/istanbul.*ataturk|ataturk|istanbul\s*airport/i, 'IST', 'Istanbul'],
  [/sabiha\s*gokcen/i, 'SAW', 'Istanbul'],
  [/heathrow/i, 'LHR', 'London'],
  [/gatwick/i, 'LGW', 'London'],
  [/stansted/i, 'STN', 'London'],
  [/luton/i, 'LTN', 'London'],
  [/dubai\s*(?:intl|international)?/i, 'DXB', 'Dubai'],
  [/zayed|abu\s*dhabi/i, 'AUH', 'Abu Dhabi'],
  [/hamad|\bdoha\b/i, 'DOH', 'Doha'],
  [/changi|singapore/i, 'SIN', 'Singapore'],
  [/suvarnabhumi|bangkok/i, 'BKK', 'Bangkok'],
  [/frankfurt/i, 'FRA', 'Frankfurt'],
  [/munich/i, 'MUC', 'Munich'],
  [/charles\s*de\s*gaulle|\bparis\b/i, 'CDG', 'Paris'],
  [/schiphol|amsterdam/i, 'AMS', 'Amsterdam'],
  [/zurich/i, 'ZRH', 'Zurich'],
  [/[jl]ohn\s*f\.?\s*kennedy|new\s*york.*kennedy|\bjfk\b/i, 'JFK', 'New York'],
  [/newark/i, 'EWR', 'Newark'],
  [/pearson|toronto/i, 'YYZ', 'Toronto'],
  [/muscat/i, 'MCT', 'Muscat'],
  [/jeddah/i, 'JED', 'Jeddah'],
  [/riyadh/i, 'RUH', 'Riyadh'],
  [/kuwait/i, 'KWI', 'Kuwait'],
  [/bahrain/i, 'BAH', 'Bahrain'],
  [/kuala\s*lumpur/i, 'KUL', 'Kuala Lumpur'],
];

const NON_IATA_TOKENS = new Set([
  'INR', 'USD', 'EUR', 'AED', 'GBP', 'KGS', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN',
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
  'PNR', 'BAG', 'NDC', 'ECO', 'FLY', 'ALL', 'AIR', 'INT', 'LON',
]);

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

export function resolveAirportFromText(rawText: string): {
  iata: string;
  city: string;
  display: string;
} {
  const cleaned = rawText
    .replace(/\b(?:Mon|Tue|Tues|Wed|Thu|Thur|Fri|Sat|Sun),?\s*\d{1,2}\s*[A-Za-z]{3,9}\s*\d{2,4}\b.*$/i, '')
    .replace(/\b\d{1,2}:\d{2}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return { iata: '', city: '', display: '' };

  // 1. Explicit (IATA) in parentheses
  const parenMatch = cleaned.match(/\(([A-Z]{3})\)/);
  if (parenMatch && !NON_IATA_TOKENS.has(parenMatch[1])) {
    const code = parenMatch[1];
    const hit = AIRPORTS.find((a) => a.iata === code);
    return {
      iata: code,
      city: hit?.city || cleaned.replace(/\([A-Z]{3}\)/, '').trim(),
      display: hit ? `${hit.iata} - ${hit.name}` : `${code} - ${cleaned}`,
    };
  }

  // 2. High-confidence known aliases (handles historical names like Ataturk, hyphenated names like Ahmedabad-Ahmedabad Airport)
  for (const [rx, iata, city] of AIRPORT_ALIASES) {
    if (rx.test(cleaned)) {
      const hit = AIRPORTS.find((a) => a.iata === iata);
      return {
        iata,
        city: hit?.city || city,
        display: hit ? `${hit.iata} - ${hit.name}` : `${iata} - ${city}`,
      };
    }
  }

  // 3. Fuzzy match against airports.json tokens
  const lower = cleaned.toLowerCase();
  const tokens = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !['airport', 'international', 'intl', 'airports', 'all'].includes(t));

  if (tokens.length > 0) {
    let best: AirportRecord | null = null;
    let bestScore = 0;
    for (const a of AIRPORTS) {
      const hay = `${a.city} ${a.name}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (a.city.toLowerCase() === tok) score += 10;
        else if (hay.includes(tok)) score += 3;
      }
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best && bestScore >= 6) {
      return {
        iata: best.iata,
        city: best.city,
        display: `${best.iata} - ${best.name}`,
      };
    }
  }

  return { iata: '', city: '', display: cleaned };
}

function isValidDay(dayNum: number): boolean {
  return Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 31;
}

export function normalizeFlightDate(raw: string): string {
  const s = raw
    .trim()
    .toUpperCase()
    .replace(/\b(20|19)([O0])([0-9O]{2})\b/g, (_, p1, _o, p3) => `${p1}0${p3.replace(/O/g, '0')}`)
    .replace(/['’]/g, ' ')
    .replace(/[,]+/g, ' ')
    .replace(/\s+/g, ' ');

  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  let m = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (m && isValidDay(Number(m[3])) && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  m = s.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/);
  if (m && isValidDay(Number(m[1])) && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }

  // DD MMM YYYY / DD-MMM-YYYY / DD Month YYYY (with optional weekday prefix or trailing time)
  m = s.match(/(?:^|[^0-9])(\d{1,2})[\s.\-\/]+([A-Z]{3,9})[\s.\-\/]+(\d{2,4})(?=$|[^0-9])/);
  if (m && isValidDay(Number(m[1]))) {
    const monKey = m[2]
      .replace(/^JSN$|^JAU$|^JAM$|^1AN$|^IAN$/, 'JAN')
      .replace(/^[P0]EC$/, 'DEC');
    if (MONTH_MAP[monKey]) {
      const dd = m[1].padStart(2, '0');
      const yyyy = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${yyyy}-${MONTH_MAP[monKey]}-${dd}`;
    }
  }

  // MMM DD YYYY (e.g. Jan 25, 2027)
  m = s.match(/(?:^|[^A-Z])([A-Z]{3,9})[\s.\-\/]+(\d{1,2})[\s.\-\/]+(\d{4})(?=$|[^0-9])/);
  if (m && MONTH_MAP[m[1]] && isValidDay(Number(m[2]))) {
    return `${m[3]}-${MONTH_MAP[m[1]]}-${m[2].padStart(2, '0')}`;
  }
  return '';
}

function normalizeDuration(raw: string): string {
  const m = raw.match(/(\d{1,2})\s*H(?:RS?|OURS?)?\s*[:\s]*(\d{1,2})\s*M(?:INS?)?/i);
  if (m) {
    return `${parseInt(m[1], 10)}H ${m[2].padStart(2, '0')}M`;
  }
  return raw.replace(/\s+/g, ' ').trim();
}

function normalizeFareType(raw: string): string {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/:\s*[-–—]/g, ' – ')
    .replace(/\s*[-–—]\s*/g, ' – ')
    .trim();
  return cleaned;
}

function detectAirlineFromText(text: string): { code: string; name: string } {
  const withoutOperatedBy = text.replace(/Operated\s*By\s*[:\-]?\s*[A-Z0-9]{2}\b/gi, ' ');
  for (const [rx, code, name] of AIRLINE_NAME_TO_CODE) {
    if (rx.test(withoutOperatedBy)) return { code, name };
  }
  const fltPrefix = withoutOperatedBy.match(/(?:^|\s)([A-Z0-9]{2})[\s\-]?\d{2,4}\b/i);
  if (fltPrefix) {
    const code = fltPrefix[1].toUpperCase();
    if (KNOWN_AIRLINE_PREFIXES[code]) {
      return { code, name: KNOWN_AIRLINE_PREFIXES[code] };
    }
  }
  return { code: '', name: '' };
}

function parseTerminalFromCell(cellText: string): string {
  const m = cellText.match(/(?:\bTerminal\b|\bT(?=\s*[:\-]?\s*\d{1,2}\b(?!\s*:)))\s*[:\-]?\s*([A-Z0-9]{1,2})\b(?!\s*:)/i);
  return m ? m[1].toUpperCase() : '';
}

export function parseDateAndTimeFromCell(cellText: string): { date: string; time: string } {
  const time = parseTimeFromCell(cellText);
  const date = parseDateFromCell(cellText);
  return { date, time };
}

function joinWordsInReadingOrder(words: OcrWordBox[]): string {
  if (words.length === 0) return '';
  const lines = groupWordsIntoRowBands(words, 10);
  return lines
    .map((line) =>
      [...line.words]
        .sort((a, b) => a.x0 - b.x0)
        .map((w) => w.text)
        .join(' ')
    )
    .join('\n')
    .trim();
}

function parseDateFromCell(cellText: string): string {
  // 1. Combined weekday + date + optional time (handles missing space before HH:mm or punctuation noise)
  const combinedMatch = cellText.match(
    /(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Fri|Sat|Sun)[a-z]*[.,\s]*)?(\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{1,2}[\s.\-\/]+[A-Za-z0-9]{3,9}[\s.,\-\/'’]+\d{2,4}|[A-Za-z]{3,9}[\s.\-\/]+\d{1,2}[,\s.\-\/]+\d{4})/i
  );
  if (combinedMatch) {
    const normalized = normalizeFlightDate(combinedMatch[1]);
    if (normalized) return normalized;
  }

  // 2. Fallback: pass full cellText to normalizeFlightDate
  const direct = normalizeFlightDate(cellText);
  if (direct) return direct;

  // 3. Handle mild OCR noise on month names like "pec 2026" -> "Dec 2026"
  const fuzzyMonth = cellText.match(/(\d{1,2})\s*(Dec|Pec|0ec|Jan|Jsn|Jau|Jam|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov)\s*(20\d{2})/i);
  if (fuzzyMonth && isValidDay(Number(fuzzyMonth[1]))) {
    const rawMon = fuzzyMonth[2]
      .toUpperCase()
      .replace(/^[P0]/, 'D')
      .replace(/^J(?:SN|AU|AM)$/, 'JAN');
    if (MONTH_MAP[rawMon]) {
      return `${fuzzyMonth[3]}-${MONTH_MAP[rawMon]}-${fuzzyMonth[1].padStart(2, '0')}`;
    }
  }
  return '';
}

function parseTimeFromCell(cellText: string): string {
  const m = cellText.match(/\b([01]?\d|2[0-3])\s*:\s*([0-5]\d)\b/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
}

function parseBaggageFromCell(cellText: string): string {
  const m = cellText.match(/(\d{1,2}|[Il|])\s*(KG|KGS|PC|PE|PIECES?)\b/i);
  if (!m) return '';
  const qty = /^[Il|]$/.test(m[1]) ? '1' : m[1];
  const unit = m[2].toUpperCase().startsWith('K') ? 'KG' : 'PC';
  return `${qty} ${unit}`;
}

export function parseTsvWords(tsv: string): OcrWordBox[] {
  if (!tsv) return [];
  const words: OcrWordBox[] = [];
  const lines = tsv.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split('\t');
    if (cols.length < 12) continue;
    if (cols[0] !== '5') continue; // level 5 = word
    const text = cols.slice(11).join('\t').trim();
    if (!text) continue;
    const x0 = Number(cols[6]);
    const y0 = Number(cols[7]);
    const w = Number(cols[8]);
    const h = Number(cols[9]);
    const conf = Number(cols[10]);
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || w <= 0 || h <= 0) continue;
    words.push({
      text,
      x0,
      y0,
      x1: x0 + w,
      y1: y0 + h,
      cx: x0 + w / 2,
      cy: y0 + h / 2,
      conf: Number.isFinite(conf) ? conf : 0,
    });
  }
  return words;
}

interface RowBand {
  y0: number;
  y1: number;
  cy: number;
  words: OcrWordBox[];
  text: string;
}

function groupWordsIntoRowBands(words: OcrWordBox[], yTolerance = 14): RowBand[] {
  const sorted = [...words].sort((a, b) => a.cy - b.cy || a.x0 - b.x0);
  const bands: RowBand[] = [];
  for (const w of sorted) {
    const last = bands[bands.length - 1];
    if (last && Math.abs(w.cy - last.cy) <= yTolerance) {
      last.words.push(w);
      last.y0 = Math.min(last.y0, w.y0);
      last.y1 = Math.max(last.y1, w.y1);
      last.cy = (last.y0 + last.y1) / 2;
    } else {
      bands.push({
        y0: w.y0,
        y1: w.y1,
        cy: w.cy,
        words: [w],
        text: '',
      });
    }
  }
  for (const b of bands) {
    b.words.sort((a, b2) => a.x0 - b2.x0);
    b.text = b.words.map((w) => w.text).join(' ');
  }
  return bands;
}

type TableColKey =
  | 'airline'
  | 'departure'
  | 'arrival'
  | 'baggage'
  | 'duration'
  | 'class'
  | 'baseFare'
  | 'totalFare'
  | 'fareType';

interface ColumnSpan {
  key: TableColKey;
  xMin: number;
  xMax: number;
  cx: number;
}

function detectColumnsFromHeaderBand(band: RowBand): ColumnSpan[] | null {
  const anchors: Array<{ key: TableColKey; cx: number }> = [];
  const words = band.words;

  for (let i = 0; i < words.length; i++) {
    const w = words[i].text.toLowerCase().replace(/[^a-z]/g, '');
    const nextW = (words[i + 1]?.text || '').toLowerCase().replace(/[^a-z]/g, '');
    if (w === 'airline') {
      anchors.push({ key: 'airline', cx: words[i].cx });
    } else if (w === 'departure') {
      anchors.push({ key: 'departure', cx: words[i].cx });
    } else if (w === 'arrival') {
      anchors.push({ key: 'arrival', cx: words[i].cx });
    } else if (w === 'baggage') {
      anchors.push({ key: 'baggage', cx: words[i].cx });
    } else if (w === 'duration') {
      anchors.push({ key: 'duration', cx: words[i].cx });
    } else if (w === 'class') {
      anchors.push({ key: 'class', cx: words[i].cx });
    } else if (w === 'base' && nextW === 'fare') {
      anchors.push({ key: 'baseFare', cx: (words[i].x0 + words[i + 1].x1) / 2 });
    } else if (w === 'basefare') {
      anchors.push({ key: 'baseFare', cx: words[i].cx });
    } else if (w === 'total' && nextW === 'fare') {
      anchors.push({ key: 'totalFare', cx: (words[i].x0 + words[i + 1].x1) / 2 });
    } else if (w === 'totalfare') {
      anchors.push({ key: 'totalFare', cx: words[i].cx });
    } else if (w === 'fare' && nextW === 'type') {
      anchors.push({ key: 'fareType', cx: (words[i].x0 + words[i + 1].x1) / 2 });
    } else if (w === 'faretype') {
      anchors.push({ key: 'fareType', cx: words[i].cx });
    }
  }

  // Deduplicate by key
  const unique = new Map<TableColKey, number>();
  for (const a of anchors) {
    if (!unique.has(a.key)) unique.set(a.key, a.cx);
  }

  // If "Departure" header was garbled by white-on-gray contrast, infer its center between Airline and Arrival
  if (!unique.has('departure') && unique.has('airline') && unique.has('arrival')) {
    const aCx = unique.get('airline')!;
    const rCx = unique.get('arrival')!;
    if (rCx > aCx + 40) {
      unique.set('departure', aCx + (rCx - aCx) * 0.45);
    }
  }

  // Must match at least Airline + Departure + Arrival + one more column
  if (!unique.has('airline') || !unique.has('departure') || !unique.has('arrival') || unique.size < 4) {
    return null;
  }

  const ordered = Array.from(unique.entries())
    .map(([key, cx]) => ({ key, cx }))
    .sort((a, b) => a.cx - b.cx);

  return ordered.map((col, idx) => {
    const prev = ordered[idx - 1];
    const next = ordered[idx + 1];
    const leftWeight =
      prev && prev.key === 'airline' && col.key === 'departure'
        ? 0.38
        : prev && prev.key === 'arrival' && col.key === 'baggage'
        ? 0.68
        : 0.5;
    const rightWeight =
      next && col.key === 'airline' && next.key === 'departure'
        ? 0.38
        : next && col.key === 'arrival' && next.key === 'baggage'
        ? 0.68
        : 0.5;
    const xMin = prev ? prev.cx + (col.cx - prev.cx) * leftWeight : 0;
    const xMax = next ? col.cx + (next.cx - col.cx) * rightWeight : Number.MAX_SAFE_INTEGER;
    return { key: col.key, xMin, xMax, cx: col.cx };
  });
}

function assignWordToColumn(word: OcrWordBox, cols: ColumnSpan[]): TableColKey | null {
  for (const c of cols) {
    if (word.cx >= c.xMin && word.cx < c.xMax) return c.key;
  }
  return null;
}

function parseSingleFixedTable(
  tableWords: OcrWordBox[],
  cols: ColumnSpan[],
  headerY: number,
  headingText: string
): ExtractedFlightItinerary {
  const uncertainFields: string[] = [];
  const bodyWords = tableWords.filter((w) => w.y0 > headerY + 4);

  // Partition words by column (IGNORING baseFare completely!)
  const colWords: Record<TableColKey, OcrWordBox[]> = {
    airline: [],
    departure: [],
    arrival: [],
    baggage: [],
    duration: [],
    class: [],
    baseFare: [],
    totalFare: [],
    fareType: [],
  };

  for (const w of bodyWords) {
    const key = assignWordToColumn(w, cols);
    if (!key) continue;
    colWords[key].push(w);
  }

  // 1. Extract merged right-hand columns (Duration, Class, Total Fare, Fare Type)
  const durationBands = groupWordsIntoRowBands(colWords.duration, 18);
  const extractedDurations: Array<{ cy: number; text: string }> = [];
  for (const b of durationBands) {
    const m = b.text.match(/(\d{1,2}\s*H\s*[:\s]*\d{1,2}\s*M)/i);
    if (m) extractedDurations.push({ cy: b.cy, text: normalizeDuration(m[1]) });
  }
  const onwardDuration = extractedDurations[0]?.text;
  const returnDuration = extractedDurations.length >= 2 ? extractedDurations[1].text : undefined;
  const durationSplitY =
    extractedDurations.length >= 2
      ? (extractedDurations[0].cy + extractedDurations[1].cy) / 2
      : undefined;

  const classText = colWords.class
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
    .map((w) => w.text)
    .join(' ')
    .replace(/\s+/g, '')
    .trim();
  const fareBasis = classText || undefined;

  const baseFareRaw = colWords.baseFare
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
    .map((w) => w.text)
    .join(' ');
  const baseFareNumMatch = baseFareRaw.match(/([\d,]{3,12}(?:\.\d{1,2})?)/);
  const baseFareVal = baseFareNumMatch ? Number(baseFareNumMatch[1].replace(/,/g, '')) : undefined;
  const baseFare = baseFareVal && Number.isFinite(baseFareVal) && baseFareVal > 0 ? baseFareVal : undefined;

  const totalFareRaw = colWords.totalFare
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
    .map((w) => w.text)
    .join(' ');
  const totalFareNumMatch = totalFareRaw.match(/([\d,]{3,12}(?:\.\d{1,2})?)/);
  const totalFareVal = totalFareNumMatch ? Number(totalFareNumMatch[1].replace(/,/g, '')) : undefined;
  const totalFare = totalFareVal && Number.isFinite(totalFareVal) && totalFareVal > 0 ? totalFareVal : undefined;

  let currency = 'INR';
  if (/USD|\$/i.test(totalFareRaw)) currency = 'USD';
  else if (/EUR|€/i.test(totalFareRaw)) currency = 'EUR';
  else if (/AED/i.test(totalFareRaw)) currency = 'AED';

  const fareTypeRaw = colWords.fareType
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
    .map((w) => w.text)
    .join(' ');
  const fareType = fareTypeRaw ? normalizeFareType(fareTypeRaw) : undefined;

  // 2. Group left 4 columns into horizontal bands to separate Flight Rows vs Layover Rows
  const leftWords = [
    ...colWords.airline,
    ...colWords.departure,
    ...colWords.arrival,
    ...colWords.baggage,
  ];
  // Use a tighter vertical band tolerance (8px) for layover detection so bottom date/time lines
  // of the preceding flight cell never get merged into the layover row's bounding box.
  const tightLeftBands = groupWordsIntoRowBands(leftWords, 8);

  // Identify layover bands first — they act as exact horizontal dividers between flight rows!
  const layoverMarkers: Array<{ cy: number; y0: number; y1: number; duration: string }> = [];
  for (const band of tightLeftBands) {
    if (/layover/i.test(band.text)) {
      const layoverWord = band.words.find((w) => /layover/i.test(w.text));
      const anchorCy = layoverWord ? layoverWord.cy : band.cy;
      const pureLayoverWords = band.words.filter((w) => Math.abs(w.cy - anchorCy) <= 8);
      const y0 = pureLayoverWords.length > 0 ? Math.min(...pureLayoverWords.map((w) => w.y0)) : band.y0;
      const y1 = pureLayoverWords.length > 0 ? Math.max(...pureLayoverWords.map((w) => w.y1)) : band.y1;
      const pureText = pureLayoverWords.map((w) => w.text).join(' ');
      const dm = pureText.match(/(\d{1,2}\s*H\s*[:\s]*\d{1,2}\s*M)/i);
      layoverMarkers.push({
        cy: anchorCy,
        y0,
        y1,
        duration: dm ? normalizeDuration(dm[1]) : pureText.replace(/layover\s*time\s*[:\-]?/i, '').trim(),
      });
    }
  }

  // Detect flight-row start anchors from Airline + Departure/Arrival bands
  // Each flight row ends at the next layover marker, or at the next flight row anchor ("Operated By" / flight number / Return badge)
  const airlineBands = groupWordsIntoRowBands(colWords.airline, 14);
  const rowBreakYs: number[] = [];

  for (const l of layoverMarkers) {
    rowBreakYs.push(l.cy);
  }

  // Also detect segment boundaries where no layover row exists (e.g. between Onward last segment and Return first segment)
  // Using "Operated By" bottom Y or "Return" badge top Y
  for (let i = 0; i < airlineBands.length; i++) {
    const b = airlineBands[i];
    if (/\bReturn\b/i.test(b.text)) {
      rowBreakYs.push(b.y0 - 4);
    } else if (/Operated\s*By/i.test(b.text) && i + 1 < airlineBands.length) {
      const nextB = airlineBands[i + 1];
      const midY = (b.y1 + nextB.y0) / 2;
      const alreadyHasBreak = rowBreakYs.some((ry) => Math.abs(ry - midY) < 35);
      if (!alreadyHasBreak) {
        rowBreakYs.push(midY);
      }
    }
  }

  // Also if durationSplitY exists (Onward vs Return merged cells), ensure we have a split near durationSplitY
  if (durationSplitY !== undefined) {
    const nearBreak = rowBreakYs.some((ry) => Math.abs(ry - durationSplitY) < 50);
    if (!nearBreak) {
      // Find closest gap in departure bands around durationSplitY
      const depBands = groupWordsIntoRowBands(colWords.departure, 14);
      let bestGapY = durationSplitY;
      let bestDist = Infinity;
      for (let i = 0; i < depBands.length - 1; i++) {
        const gapMid = (depBands[i].y1 + depBands[i + 1].y0) / 2;
        const d = Math.abs(gapMid - durationSplitY);
        if (d < bestDist && depBands[i + 1].y0 - depBands[i].y1 > 12) {
          bestDist = d;
          bestGapY = gapMid;
        }
      }
      rowBreakYs.push(bestGapY);
    }
  }

  const sortedBreaks = Array.from(new Set(rowBreakYs)).sort((a, b) => a - b);

  // Build vertical slices [sliceMinY, sliceMaxY]
  const minBodyY = Math.min(...leftWords.map((w) => w.y0), headerY + 5);
  const maxBodyY = Math.max(...leftWords.map((w) => w.y1), headerY + 20) + 5;
  const sliceBounds: Array<{ yMin: number; yMax: number }> = [];
  let prevY = minBodyY - 2;
  for (const br of sortedBreaks) {
    if (br > prevY + 18) {
      sliceBounds.push({ yMin: prevY, yMax: br });
      prevY = br;
    }
  }
  if (maxBodyY > prevY + 18) {
    sliceBounds.push({ yMin: prevY, yMax: maxBodyY });
  }

  // Parse each slice into a FlightQuotationSegment
  const segments: FlightQuotationSegment[] = [];
  let currentLegType: 'ONWARD' | 'RETURN' = 'ONWARD';

  for (let sIdx = 0; sIdx < sliceBounds.length; sIdx++) {
    const { yMin, yMax } = sliceBounds[sIdx];
    const isDateOrTimeToken = (t: string) =>
      /\b(?:Mon|Tue|Tues|Wed|Thu|Thur|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b|\d{1,2}:\d{2}|\b20\d{2}\b/i.test(t);
    const inLayoverBand = (w: OcrWordBox) =>
      !isDateOrTimeToken(w.text) &&
      layoverMarkers.some((l) => w.cy >= l.y0 - 4 && w.cy <= l.y1 + 4);
    const inSlice = (w: OcrWordBox) =>
      w.cy >= yMin && w.cy < yMax && !inLayoverBand(w) && !/layover/i.test(w.text);

    const aWords = colWords.airline.filter(inSlice);
    const dWords = colWords.departure.filter(inSlice);
    const rWords = colWords.arrival.filter(inSlice);
    const bWords = colWords.baggage.filter(inSlice);

    const aText = joinWordsInReadingOrder(aWords).replace(/\s+/g, ' ').trim();
    const dText = joinWordsInReadingOrder(dWords).replace(/\s+/g, ' ').trim();
    const rText = joinWordsInReadingOrder(rWords).replace(/\s+/g, ' ').trim();
    const bText = joinWordsInReadingOrder(bWords).replace(/\s+/g, ' ').trim();

    // Skip empty or pure-layover slices
    if (!dText && !rText) continue;
    if (/^layover\s*time/i.test(dText) || /^layover\s*time/i.test(aText)) continue;

    // Determine legType (Onward vs Return)
    if (/\bRETURN\b/i.test(aText)) {
      currentLegType = 'RETURN';
    } else if (/\bONWARD\b/i.test(aText)) {
      currentLegType = 'ONWARD';
    } else if (durationSplitY !== undefined && (yMin + yMax) / 2 >= durationSplitY) {
      currentLegType = 'RETURN';
    }

    // Airline & flight number
    const detectedAirline = detectAirlineFromText(aText);
    let airlineCode = detectedAirline.code;
    let airlineName = detectedAirline.name;
    let flightNumber = '';

    // Try standard flight number match on marketing airline portion (excluding "Operated By : XX")
    const marketingText = aText.replace(/Operated\s*By\s*[:\-]?\s*[A-Z0-9]{2}\b/gi, ' ');
    const fltMatch = marketingText.match(/(?:^|\s)([A-Z0-9]{2})[\s\-]?(\d{2,4})(?=[:\]\s,]|$)/i);
    const matchedPrefix = fltMatch ? fltMatch[1].toUpperCase() : '';
    const isKnownOrMatchingPrefix =
      Boolean(matchedPrefix) &&
      (Boolean(KNOWN_AIRLINE_PREFIXES[matchedPrefix]) ||
        matchedPrefix === '1K' ||
        matchedPrefix === airlineCode);

    if (fltMatch && isKnownOrMatchingPrefix) {
      const resolvedPrefix =
        matchedPrefix === '1K' && (airlineCode === 'TK' || /turkish/i.test(aText))
          ? 'TK'
          : matchedPrefix;
      airlineCode = airlineCode || resolvedPrefix;
      airlineName = airlineName || KNOWN_AIRLINE_PREFIXES[airlineCode] || airlineCode;
      flightNumber = `${airlineCode} ${fltMatch[2]}`;
    } else if (airlineCode) {
      const numOnly = marketingText.match(/\b[A-Za-z]?(\d{3,4})(?=[:\]\s,]|$)/);
      if (numOnly) {
        flightNumber = `${airlineCode} ${numOnly[1]}`;
      }
    }

    const opMatch = aText.match(/Operated\s*By\s*[:\-]?\s*([A-Z0-9]{2})\b/i);
    const operatingAirline = opMatch ? opMatch[1].toUpperCase() : undefined;

    // Departure & Arrival airports, terminals, dates, times
    const depAirport = resolveAirportFromText(dText);
    const arrAirport = resolveAirportFromText(rText);
    const originTerminal = parseTerminalFromCell(dText);
    const destinationTerminal = parseTerminalFromCell(rText);
    const depDateTime = parseDateAndTimeFromCell(dText);
    const arrDateTime = parseDateAndTimeFromCell(rText);
    const depTime = depDateTime.time;
    const arrTime = arrDateTime.time;
    let depDate = depDateTime.date;
    let rawArrDate = arrDateTime.date;

    // Targeted secondary date extraction pass on raw column words (handles split lines / slight slice boundary jitter)
    if (!depDate) {
      const expandedDepWords = colWords.departure.filter(
        (w) => w.cy >= yMin - 12 && w.cy <= yMax + 12 && !/layover/i.test(w.text)
      );
      const secondaryDepText = joinWordsInReadingOrder(expandedDepWords).replace(/\s+/g, ' ').trim();
      depDate = parseDateFromCell(secondaryDepText);
    }
    if (!rawArrDate) {
      const expandedArrWords = colWords.arrival.filter(
        (w) => w.cy >= yMin - 12 && w.cy <= yMax + 12 && !/layover/i.test(w.text)
      );
      const secondaryArrText = joinWordsInReadingOrder(expandedArrWords).replace(/\s+/g, ' ').trim();
      rawArrDate = parseDateFromCell(secondaryArrText);
    }

    const arrDate = rawArrDate || depDate;
    if (!depDate && rawArrDate && depTime && arrTime && depTime < arrTime) {
      depDate = rawArrDate;
    }
    const baggage = parseBaggageFromCell(bText);

    // Find layover immediately following this slice (before next slice)
    const nextSliceY = sliceBounds[sIdx + 1]?.yMin ?? maxBodyY;
    const layoverAfter = layoverMarkers.find((l) => l.cy >= yMax - 12 && l.cy <= nextSliceY + 12);

    segments.push({
      id: `ocr-seg-${Date.now()}-${segments.length + 1}`,
      segmentOrder: segments.length + 1,
      legType: currentLegType,
      airlineName,
      airlineCode: airlineCode || undefined,
      operatingAirline,
      flightNumber,
      origin: depAirport.display || dText,
      originIata: depAirport.iata || undefined,
      originCity: depAirport.city || undefined,
      originTerminal: originTerminal || undefined,
      destination: arrAirport.display || rText,
      destinationIata: arrAirport.iata || undefined,
      destinationCity: arrAirport.city || undefined,
      destinationTerminal: destinationTerminal || undefined,
      departureDate: depDate,
      departureTime: depTime,
      arrivalDate: arrDate,
      arrivalTime: arrTime,
      cabinClass: 'ECONOMY',
      checkInBaggage: baggage,
      cabinBaggage: '',
      stops: 0,
      layoverDuration: layoverAfter?.duration || undefined,
      layoverAirport: layoverAfter && arrAirport.iata ? arrAirport.iata : undefined,
      transitInfo:
        layoverAfter?.duration && arrAirport.iata
          ? `${layoverAfter.duration} layover at ${arrAirport.iata}`
          : layoverAfter?.duration || undefined,
    });
  }

  // Fallback check: if segments exist and loop returns to origin without RETURN label, split at turnaround
  const hasReturnSeg = segments.some((s) => s.legType === 'RETURN');
  let tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY' = 'ONE_WAY';
  if (hasReturnSeg) {
    tripType = 'ROUND_TRIP';
  } else if (segments.length >= 2) {
    const firstOrig = segments[0].originIata;
    const lastDest = segments[segments.length - 1].destinationIata;
    if (firstOrig && lastDest && firstOrig === lastDest) {
      tripType = 'ROUND_TRIP';
    }
  }

  // Flag uncertain/missing fields for employee review
  if (segments.length === 0) uncertainFields.push('segments');
  segments.forEach((s, idx) => {
    if (!s.airlineName) uncertainFields.push(`Segment #${idx + 1} Airline`);
    if (!s.flightNumber) uncertainFields.push(`Segment #${idx + 1} Flight No.`);
    if (!s.originIata) uncertainFields.push(`Segment #${idx + 1} Origin IATA`);
    if (!s.destinationIata) uncertainFields.push(`Segment #${idx + 1} Destination IATA`);
    if (!s.departureDate) uncertainFields.push(`Segment #${idx + 1} Departure Date`);
    if (!s.arrivalDate) uncertainFields.push(`Segment #${idx + 1} Arrival Date`);
    if (!s.departureTime) uncertainFields.push(`Segment #${idx + 1} Departure Time`);
    if (!s.arrivalTime) uncertainFields.push(`Segment #${idx + 1} Arrival Time`);
    if (!s.checkInBaggage) uncertainFields.push(`Segment #${idx + 1} Baggage`);
  });
  if (!totalFare) uncertainFields.push('Total Fare');

  const optionAirline = segments[0]?.airlineName || 'Flight Option';

  return {
    optionTitle: headingText || optionAirline,
    tripType,
    segments,
    currency,
    baseFare,
    totalFare,
    fareBasis,
    fareType,
    onwardDuration,
    returnDuration,
    uncertainFields: Array.from(new Set(uncertainFields)),
    rawSnippet: [headingText, `${segments.length} segments`, totalFare ? `Total ${currency} ${totalFare}` : '']
      .filter(Boolean)
      .join(' | '),
  };
}

export function parseFlightItineraryFromOcrData(
  rawText: string,
  words: OcrWordBox[]
): ExtractedFlightItinerary[] {
  if (words.length > 0) {
    const allBands = groupWordsIntoRowBands(words, 14);
    const headerTables: Array<{ bandIdx: number; y: number; cols: ColumnSpan[]; heading: string }> = [];

    for (let i = 0; i < allBands.length; i++) {
      const cols = detectColumnsFromHeaderBand(allBands[i]);
      if (cols) {
        const heading = i > 0 ? allBands[i - 1].text : '';
        headerTables.push({ bandIdx: i, y: allBands[i].y1, cols, heading });
      }
    }

    if (headerTables.length > 0) {
      const extractedOptions: ExtractedFlightItinerary[] = [];
      for (let t = 0; t < headerTables.length; t++) {
        const cur = headerTables[t];
        const nextY = headerTables[t + 1]?.y ? allBands[headerTables[t + 1].bandIdx].y0 - 25 : Number.MAX_SAFE_INTEGER;
        const tableWords = words.filter((w) => w.y0 >= cur.y - 2 && w.y1 <= nextY);
        const parsed = parseSingleFixedTable(tableWords, cur.cols, cur.y, cur.heading);
        if (parsed.segments.length > 0 || parsed.totalFare) {
          extractedOptions.push(parsed);
        }
      }
      if (extractedOptions.length > 0) {
        return extractedOptions;
      }
    }
  }

  // Fallback to plain-text parser if no table header coordinates were detected
  return [parseFlightItineraryText(rawText)];
}

function extractTotalFareFromText(text: string): {
  currency: string;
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

  // NOTE: Intentionally NEVER extracts Base Fare per client specification.
  const totalMatch = text.match(
    /(?:Total\s*(?:Fare|Amount|Payable)|Grand\s*Total|Net\s*Payable)\s*[:\-]?\s*(?:INR|RS\.?|₹|USD|AED)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );

  return {
    currency,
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

  const globalCheckIn =
    cleanText.match(/(?:Check[\s\-]?in\s*(?:Baggage)?|Baggage)\s*[:\-]?\s*(\d{1,2}\s*(?:KG|KGS|PC|PIECES?))/i)?.[1]?.toUpperCase() || '';
  const globalCabinBag =
    cleanText.match(/(?:Cabin\s*(?:Baggage)?|Hand\s*Baggage)\s*[:\-]?\s*(\d{1,2}\s*(?:KG|KGS|PC))/i)?.[1]?.toUpperCase() || '';

  let globalCabinClass = 'ECONOMY';
  if (/BUSINESS\s*CLASS|\bBUSINESS\b/i.test(cleanText)) globalCabinClass = 'BUSINESS';
  else if (/PREMIUM\s*ECONOMY/i.test(cleanText)) globalCabinClass = 'PREMIUM_ECONOMY';
  else if (/FIRST\s*CLASS/i.test(cleanText)) globalCabinClass = 'FIRST';

  const fareBasis = cleanText.match(/(?:Fare\s*Basis)\s*[:\-]?\s*([A-Z0-9,\-]{3,16})/i)?.[1]?.toUpperCase();
  const fareType = cleanText.match(/(?:Fare\s*Type)\s*[:\-]?\s*([A-Za-z0-9\s\-–:]{3,35})/i)?.[1]?.trim();
  const fareValidity = cleanText.match(/(?:Fare\s*Valid(?:ity)?\s*(?:Till|Until)?)\s*[:\-]?\s*([^\n\r]{4,30})/i)?.[1]?.trim();

  let refundability: string | undefined;
  if (/NON[\s\-]?REFUNDABLE/i.test(cleanText)) refundability = 'Non-Refundable';
  else if (/PARTIALLY\s*REFUNDABLE/i.test(cleanText)) refundability = 'Partially Refundable';
  else if (/\bREFUNDABLE\b/i.test(cleanText)) refundability = 'Refundable';

  const amounts = extractTotalFareFromText(cleanText);

  const segments: FlightQuotationSegment[] = [];
  let currentLegType: 'ONWARD' | 'RETURN' = 'ONWARD';

  const flightNoRegex = /\b([A-Z0-9]{2})[\s\-]?(\d{2,4})\b/;
  const routeArrowRegex = /\b([A-Z]{3})\b\s*(?:->|→|TO|-|–|—)\s*\b([A-Z]{3})\b/;
  const iataRegex = /\b([A-Z]{3})\b/g;
  const timeRegex = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
  const dateRegex = /\b(\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{1,2}[\s.\-\/]+[A-Za-z]{3,9}[,\s.\-\/]+\d{2,4}|[A-Za-z]{3,9}[\s.\-\/]+\d{1,2}[,\s.\-\/]+\d{4})\b/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/layover/i.test(line)) {
      const dm = line.match(/(\d{1,2}\s*H\s*[:\s]*\d{1,2}\s*M)/i);
      if (dm && segments.length > 0) {
        segments[segments.length - 1].layoverDuration = normalizeDuration(dm[1]);
      }
      continue;
    }

    if (/\b(RETURN|INBOUND)\b/i.test(line)) {
      currentLegType = 'RETURN';
    } else if (/\b(ONWARD|OUTBOUND)\b/i.test(line) && segments.length === 0) {
      currentLegType = 'ONWARD';
    }

    const fltMatch = line.match(flightNoRegex);
    if (!fltMatch) continue;

    const code = fltMatch[1].toUpperCase();
    const num = fltMatch[2];
    if (!KNOWN_AIRLINE_PREFIXES[code]) {
      const windowTextCheck = [line, lines[i + 1] || ''].join(' ');
      if (!routeArrowRegex.test(windowTextCheck) && !timeRegex.test(windowTextCheck)) {
        timeRegex.lastIndex = 0;
        continue;
      }
      timeRegex.lastIndex = 0;
    }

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
        .filter((x) => !NON_IATA_TOKENS.has(x));
      if (iatas.length >= 2) {
        originIata = iatas[0];
        destIata = iatas[1];
      }
    }

    if (!originIata || !destIata || originIata === destIata) continue;

    const times = Array.from(block.matchAll(timeRegex)).map((m) => `${m[1].padStart(2, '0')}:${m[2]}`);
    const dates = Array.from(block.matchAll(dateRegex)).map((m) => normalizeFlightDate(m[1])).filter(Boolean);
    const terminals = Array.from(block.matchAll(/(?:Terminal|T)\s*[:\-]?\s*([A-Z0-9]{1,3})/gi)).map((m) => m[1].toUpperCase());
    const durationMatch = block.match(/\b(\d{1,2}\s*h\s*\d{1,2}\s*m)\b/i);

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
      departureDate: dates[0] || '',
      departureTime: times[0] || '',
      arrivalDate: dates[1] || dates[0] || '',
      arrivalTime: times[1] || '',
      cabinClass: globalCabinClass,
      checkInBaggage: globalCheckIn,
      cabinBaggage: globalCabinBag,
      duration: durationMatch ? normalizeDuration(durationMatch[1]) : '',
      stops: 0,
    });
  }

  let tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY' = 'ONE_WAY';
  if (segments.length >= 2) {
    const firstOrig = segments[0].originIata || segments[0].origin;
    const lastDest = segments[segments.length - 1].destinationIata || segments[segments.length - 1].destination;
    const hasReturnLeg = segments.some((s) => s.legType === 'RETURN');
    if (hasReturnLeg || (firstOrig && lastDest && firstOrig === lastDest)) {
      tripType = 'ROUND_TRIP';
      if (!hasReturnLeg && segments.length === 2) {
        segments[1].legType = 'RETURN';
      }
    }
  }

  if (segments.length === 0) uncertainFields.push('segments');
  segments.forEach((s, idx) => {
    if (!s.airlineName) uncertainFields.push(`Segment #${idx + 1} Airline`);
    if (!s.flightNumber) uncertainFields.push(`Segment #${idx + 1} Flight No.`);
    if (!s.departureDate) uncertainFields.push(`Segment #${idx + 1} Departure Date`);
    if (!s.arrivalDate) uncertainFields.push(`Segment #${idx + 1} Arrival Date`);
    if (!s.departureTime) uncertainFields.push(`Segment #${idx + 1} Departure Time`);
    if (!s.arrivalTime) uncertainFields.push(`Segment #${idx + 1} Arrival Time`);
    if (!s.checkInBaggage) uncertainFields.push(`Segment #${idx + 1} Baggage`);
  });

  return {
    tripType,
    segments,
    currency: amounts.currency,
    totalFare: amounts.totalFare,
    fareBasis,
    fareType: fareType ? normalizeFareType(fareType) : undefined,
    refundability,
    fareValidity,
    uncertainFields: Array.from(new Set(uncertainFields)),
    rawSnippet: lines.slice(0, 12).join(' | ').slice(0, 500),
  };
}

/**
 * Preprocess image in browser canvas:
 * - Auto-orients via createImageBitmap({ imageOrientation: 'from-image' })
 * - Upscales low-res images to >= 2400px wide for crisp small-font OCR
 * - Applies mild grayscale contrast stretch
 */
async function preprocessImageForOcr(blobOrUrl: Blob | string): Promise<string> {
  if (typeof document === 'undefined') {
    return typeof blobOrUrl === 'string' ? blobOrUrl : '';
  }

  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;
  let tempUrl: string | null = null;

  try {
    let blob: Blob;
    if (typeof blobOrUrl === 'string') {
      const resp = await fetch(blobOrUrl);
      blob = await resp.blob();
    } else {
      blob = blobOrUrl;
    }

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } else {
      tempUrl = URL.createObjectURL(blob);
      fallbackImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = tempUrl!;
      });
    }

    const srcW = bitmap ? bitmap.width : fallbackImg!.naturalWidth || fallbackImg!.width;
    const srcH = bitmap ? bitmap.height : fallbackImg!.naturalHeight || fallbackImg!.height;
    if (!srcW || !srcH) {
      return typeof blobOrUrl === 'string' ? blobOrUrl : '';
    }

    const scale = srcW < 2200 ? Math.min(2.5, 2400 / srcW) : 1;
    const dstW = Math.round(srcW * scale);
    const dstH = Math.round(srcH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return typeof blobOrUrl === 'string' ? blobOrUrl : '';

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, dstW, dstH);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, dstW, dstH);
    }

    // Mild grayscale + contrast stretch to sharpen table text
    const imgData = ctx.getImageData(0, 0, dstW, dstH);
    const d = imgData.data;
    const contrast = 1.25;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = Math.max(0, Math.min(255, Math.round((lum - 128) * contrast + 128)));
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);

    const out = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    return out;
  } catch {
    return typeof blobOrUrl === 'string' ? blobOrUrl : '';
  } finally {
    try {
      bitmap?.close();
    } catch {
      // ignore
    }
    if (tempUrl) {
      try {
        URL.revokeObjectURL(tempUrl);
      } catch {
        // ignore
      }
    }
  }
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
    const viewport = page.getViewport({ scale: 2.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const rawDataUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    urls.push(await preprocessImageForOcr(rawDataUrl));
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

  try {
    const { createWorker } = await import('tesseract.js');
    let imagesToScan: string[] = [];

    if (check.kind === 'pdf') {
      onProgress?.(10, 'Rendering PDF itinerary pages...');
      imagesToScan = await renderPdfPagesToDataUrls(file);
      if (imagesToScan.length === 0) {
        return { success: false, fileName: file.name, error: 'Could not render any page from this PDF.' };
      }
    } else {
      onProgress?.(10, 'Enhancing image contrast & resolution...');
      const processed = await preprocessImageForOcr(file);
      imagesToScan = [processed];
    }

    const worker = await createWorker('eng');
    const allOptions: ExtractedFlightItinerary[] = [];

    try {
      for (let i = 0; i < imagesToScan.length; i++) {
        onProgress?.(
          Math.round(20 + (i / imagesToScan.length) * 70),
          `Scanning itinerary page ${i + 1} of ${imagesToScan.length}...`
        );
        const ocr = await worker.recognize(
          imagesToScan[i],
          {},
          { text: true, blocks: true, tsv: true }
        );
        const words = parseTsvWords(ocr?.data?.tsv || '');
        const pageOptions = parseFlightItineraryFromOcrData(ocr?.data?.text || '', words);
        for (const opt of pageOptions) {
          if (opt.segments.length > 0 || opt.totalFare) {
            allOptions.push(opt);
          }
        }
      }
    } finally {
      await worker.terminate();
    }

    onProgress?.(100, 'Flight itinerary extraction complete');

    if (allOptions.length === 0) {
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
      extracted: allOptions[0],
      options: allOptions,
    };
  } catch (err: any) {
    return {
      success: false,
      fileName: file.name,
      error: err?.message || 'Flight OCR failed. You can continue entering the itinerary manually.',
    };
  }
}
