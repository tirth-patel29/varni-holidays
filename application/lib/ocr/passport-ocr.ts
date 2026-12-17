/**
 * Browser-side Passport OCR Utility (Tesseract.js + PDF.js + ICAO 9303 MRZ & Visual Parser)
 * - Supports JPG, JPEG, PNG, and PDF (up to 10 MB)
 * - Zero external paid API keys required
 * - Privacy-safe: runs locally in the browser, revokes object URLs immediately, never logs PII/images
 */

export interface PassportOcrFields {
  passportNumber: string;
  firstName: string;
  lastName: string;
  fullName: string;
  dateOfBirth: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  nationality: string;
  issuingCountry: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  issueDate: string; // YYYY-MM-DD
  placeOfIssue: string;
}

export interface PassportOcrResult {
  success: boolean;
  fields: PassportOcrFields;
  mrzDetected: boolean;
  uncertainFields: Array<keyof PassportOcrFields>;
  error?: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const EMPTY_FIELDS: PassportOcrFields = {
  passportNumber: '',
  firstName: '',
  lastName: '',
  fullName: '',
  dateOfBirth: '',
  expiryDate: '',
  nationality: '',
  issuingCountry: '',
  gender: '',
  issueDate: '',
  placeOfIssue: '',
};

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

function computeMrzCheckDigit(input: string): number {
  const weights = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    let val = 0;
    if (ch >= '0' && ch <= '9') val = ch.charCodeAt(0) - 48;
    else if (ch >= 'A' && ch <= 'Z') val = ch.charCodeAt(0) - 55;
    else if (ch === '<') val = 0;
    sum += val * weights[i % 3];
  }
  return sum % 10;
}

function normalizeDateToken(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[.,]/g, '');
  // DD/MM/YYYY or DD-MM-YYYY
  let m = cleaned.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
  if (m) {
    const dd = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    const yyyy = parseInt(m[3], 10);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 1900 && yyyy <= 2100) {
      return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  // YYYY-MM-DD
  m = cleaned.match(/^(\d{4})[\/\-](\d{2})[\/\-](\d{2})$/);
  if (m) {
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
  // DD MMM YYYY
  m = cleaned.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$/);
  if (m && MONTH_MAP[m[2]]) {
    return `${m[3]}-${MONTH_MAP[m[2]]}-${String(parseInt(m[1], 10)).padStart(2, '0')}`;
  }
  return '';
}

function parseMrzDate(yyMMdd: string, isExpiry: boolean): string {
  if (!/^\d{6}$/.test(yyMMdd)) return '';
  const yy = parseInt(yyMMdd.slice(0, 2), 10);
  const mm = parseInt(yyMMdd.slice(2, 4), 10);
  const dd = parseInt(yyMMdd.slice(4, 6), 10);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
  const currentTwoDigitYear = new Date().getFullYear() % 100;
  const yyyy = isExpiry
    ? 2000 + yy
    : yy > currentTwoDigitYear + 1
    ? 1900 + yy
    : 2000 + yy;
  return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export function parsePassportOcrText(rawText: string): {
  fields: PassportOcrFields;
  mrzDetected: boolean;
} {
  const fields: PassportOcrFields = { ...EMPTY_FIELDS };
  let mrzDetected = false;

  const normalizedLines = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Parse ICAO 9303 TD3 MRZ (2 lines)
  const mrzCandidates = normalizedLines
    .map((l) => l.replace(/\s+/g, '').toUpperCase().replace(/[^A-Z0-9<]/g, ''))
    .filter((l) => l.length >= 28 && (l.includes('<') || /^P[A-Z<]/.test(l)));

  for (let i = 0; i < mrzCandidates.length - 1; i++) {
    const l1 = mrzCandidates[i];
    const l2 = mrzCandidates[i + 1];
    if (l1.startsWith('P') && l1.includes('<') && l2.length >= 28) {
      mrzDetected = true;
      const issuing = l1.slice(2, 5).replace(/</g, '');
      if (/^[A-Z]{3}$/.test(issuing)) fields.issuingCountry = issuing;

      const nameSection = l1.slice(5);
      const [rawSurname, ...restGiven] = nameSection.split('<<');
      const surname = (rawSurname || '').replace(/</g, ' ').replace(/\s+/g, ' ').trim();
      const given = restGiven.join(' ').replace(/</g, ' ').replace(/\s+/g, ' ').trim();
      if (surname) fields.lastName = surname;
      if (given) fields.firstName = given;
      fields.fullName = [given, surname].filter(Boolean).join(' ').trim();

      const rawPassport = l2.slice(0, 9).replace(/</g, '').trim();
      const passportCheck = l2.slice(9, 10);
      if (
        rawPassport.length >= 5 &&
        (!/^\d$/.test(passportCheck) || computeMrzCheckDigit(l2.slice(0, 9)) === parseInt(passportCheck, 10))
      ) {
        fields.passportNumber = rawPassport;
      } else if (/^[A-Z0-9]{6,9}$/.test(rawPassport)) {
        fields.passportNumber = rawPassport;
      }

      const nat = l2.slice(10, 13).replace(/</g, '');
      if (/^[A-Z]{3}$/.test(nat)) fields.nationality = nat;

      const dobRaw = l2.slice(13, 19);
      const dob = parseMrzDate(dobRaw, false);
      if (dob) fields.dateOfBirth = dob;

      const sex = l2.slice(20, 21);
      if (sex === 'M') fields.gender = 'Male';
      else if (sex === 'F') fields.gender = 'Female';
      else if (sex === 'X' || sex === '<') fields.gender = 'Other';

      const expRaw = l2.slice(21, 27);
      const exp = parseMrzDate(expRaw, true);
      if (exp) fields.expiryDate = exp;
      break;
    }
  }

  // 2. Parse Visual Inspection Zone (Issue Date, Place of Issue, and fallbacks)
  const fullUpper = rawText.toUpperCase();

  const issueDateMatch = fullUpper.match(
    /(?:DATE\s*OF\s*ISSUE|ISSUE\s*DATE|ISSUED\s*ON)[^\n\r\d]{0,20}(\d{2}[\/\-]\d{2}[\/\-]\d{4}|\d{4}[\/\-]\d{2}[\/\-]\d{2}|\d{1,2}\s+[A-Z]{3}\s+\d{4})/
  );
  if (issueDateMatch) {
    const parsedIssue = normalizeDateToken(issueDateMatch[1]);
    if (parsedIssue) fields.issueDate = parsedIssue;
  }

  const placeMatch = rawText.match(
    /(?:Place\s*of\s*Issue|PLACE\s*OF\s*ISSUE|Issuing\s*Authority)[^\n\r:]{0,12}[:\s]+([A-Za-z][A-Za-z\s,.-]{2,40})/i
  );
  if (placeMatch) {
    const cleanedPlace = placeMatch[1].replace(/\s+/g, ' ').trim();
    if (cleanedPlace.length >= 2) fields.placeOfIssue = cleanedPlace;
  }

  if (!fields.passportNumber) {
    const ppMatch = fullUpper.match(/(?:PASSPORT\s*(?:NO|NUMBER)\.?)\s*[:\-]?\s*([A-Z0-9]{6,12})/);
    if (ppMatch) fields.passportNumber = ppMatch[1];
  }

  if (!fields.dateOfBirth) {
    const dobMatch = fullUpper.match(
      /(?:DATE\s*OF\s*BIRTH|DOB)[^\n\r\d]{0,20}(\d{2}[\/\-]\d{2}[\/\-]\d{4}|\d{4}[\/\-]\d{2}[\/\-]\d{2})/
    );
    if (dobMatch) fields.dateOfBirth = normalizeDateToken(dobMatch[1]);
  }

  if (!fields.expiryDate) {
    const expMatch = fullUpper.match(
      /(?:DATE\s*OF\s*EXPIRY|EXPIRY\s*DATE|VALID\s*UNTIL)[^\n\r\d]{0,20}(\d{2}[\/\-]\d{2}[\/\-]\d{4}|\d{4}[\/\-]\d{2}[\/\-]\d{2})/
    );
    if (expMatch) fields.expiryDate = normalizeDateToken(expMatch[1]);
  }

  return { fields, mrzDetected };
}

export function validatePassportFile(file: File): { valid: boolean; kind: 'image' | 'pdf' | null; error?: string } {
  if (!file) return { valid: false, kind: null, error: 'No file selected.' };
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
    error: 'Unsupported file format. Please upload a JPG, JPEG, PNG, or PDF passport document.',
  };
}

async function renderPdfPagesToDataUrls(file: File, maxPages = 2): Promise<string[]> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pageCount = Math.min(pdf.numPages, maxPages);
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

export async function extractPassportFromDocument(
  file: File,
  onProgress?: (progressPct: number, statusText: string) => void
): Promise<PassportOcrResult> {
  const check = validatePassportFile(file);
  if (!check.valid || !check.kind) {
    return {
      success: false,
      fields: { ...EMPTY_FIELDS },
      mrzDetected: false,
      uncertainFields: Object.keys(EMPTY_FIELDS) as Array<keyof PassportOcrFields>,
      error: check.error,
    };
  }

  const objectUrls: string[] = [];
  try {
    const Tesseract = await import('tesseract.js');
    let imagesToScan: string[] = [];

    if (check.kind === 'pdf') {
      onProgress?.(10, 'Rendering PDF passport page...');
      imagesToScan = await renderPdfPagesToDataUrls(file, 2);
      if (imagesToScan.length === 0) {
        return {
          success: false,
          fields: { ...EMPTY_FIELDS },
          mrzDetected: false,
          uncertainFields: Object.keys(EMPTY_FIELDS) as Array<keyof PassportOcrFields>,
          error: 'Could not render any readable page from this PDF.',
        };
      }
    } else {
      const objUrl = URL.createObjectURL(file);
      objectUrls.push(objUrl);
      imagesToScan = [objUrl];
    }

    let combinedText = '';
    let bestResult: { fields: PassportOcrFields; mrzDetected: boolean } = {
      fields: { ...EMPTY_FIELDS },
      mrzDetected: false,
    };

    for (let i = 0; i < imagesToScan.length; i++) {
      onProgress?.(20 + i * 35, `Scanning passport page ${i + 1} with Tesseract OCR...`);
      const ocr = await Tesseract.recognize(imagesToScan[i], 'eng', {
        logger: (m: any) => {
          if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
            const pct = Math.min(95, Math.round(25 + (i * 35 + m.progress * 35)));
            onProgress?.(pct, 'Reading passport MRZ & details...');
          }
        },
      });
      const text = ocr?.data?.text || '';
      combinedText += '\n' + text;
      const parsed = parsePassportOcrText(combinedText);
      bestResult = parsed;
      if (parsed.mrzDetected && parsed.fields.passportNumber && parsed.fields.fullName) {
        break;
      }
    }

    onProgress?.(100, 'Extraction complete');

    const uncertainFields = (Object.keys(EMPTY_FIELDS) as Array<keyof PassportOcrFields>).filter(
      (k) => !bestResult.fields[k] || String(bestResult.fields[k]).trim() === ''
    );

    const hasAnyUsefulData = Boolean(
      bestResult.fields.passportNumber ||
        bestResult.fields.fullName ||
        bestResult.fields.dateOfBirth ||
        bestResult.fields.expiryDate
    );

    if (!hasAnyUsefulData) {
      return {
        success: false,
        fields: bestResult.fields,
        mrzDetected: bestResult.mrzDetected,
        uncertainFields,
        error:
          'Could not read passport fields clearly from this file. Please upload a sharper image/PDF or enter details manually.',
      };
    }

    return {
      success: true,
      fields: bestResult.fields,
      mrzDetected: bestResult.mrzDetected,
      uncertainFields,
    };
  } catch (err: any) {
    return {
      success: false,
      fields: { ...EMPTY_FIELDS },
      mrzDetected: false,
      uncertainFields: Object.keys(EMPTY_FIELDS) as Array<keyof PassportOcrFields>,
      error: err?.message || 'Passport OCR failed. You can still enter passenger details manually.',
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
