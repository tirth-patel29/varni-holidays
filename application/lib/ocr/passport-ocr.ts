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

function resolveAmbiguousDigits(raw: string, expectedCheckDigit: number): { value: string; verified: boolean } {
  const clean = raw.toUpperCase();
  if (/^\d+$/.test(clean) && computeMrzCheckDigit(clean) === expectedCheckDigit) {
    return { value: clean, verified: true };
  }
  const map: Record<string, string> = {
    O: '0',
    Q: '0',
    D: '0',
    I: '1',
    L: '1',
    Z: '2',
    S: '5',
    G: '6',
    B: '8',
  };
  const candidate = clean
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('');
  if (/^\d+$/.test(candidate) && computeMrzCheckDigit(candidate) === expectedCheckDigit) {
    return { value: candidate, verified: true };
  }
  return { value: clean, verified: false };
}

function resolvePassportNumberWithCheckDigit(
  raw9: string,
  checkChar: string
): { passportNumber: string; verified: boolean } {
  const expected = /^\d$/.test(checkChar) ? parseInt(checkChar, 10) : -1;
  const trimmed = raw9.replace(/</g, '').trim();
  if (expected < 0) {
    return { passportNumber: trimmed, verified: false };
  }
  if (computeMrzCheckDigit(raw9) === expected) {
    return { passportNumber: trimmed, verified: true };
  }
  // Try targeted single-pass ambiguity fixes only if they satisfy the check digit
  const ambigMap: Record<string, string> = { O: '0', Q: '0', I: '1', B: '8', S: '5', Z: '2' };
  const chars = raw9.split('');
  for (let idx = 0; idx < chars.length; idx++) {
    const repl = ambigMap[chars[idx]];
    if (!repl) continue;
    const trial = [...chars];
    trial[idx] = repl;
    const trialStr = trial.join('');
    if (computeMrzCheckDigit(trialStr) === expected) {
      return { passportNumber: trialStr.replace(/</g, '').trim(), verified: true };
    }
  }
  return { passportNumber: trimmed, verified: false };
}

export function parsePassportOcrText(rawText: string): {
  fields: PassportOcrFields;
  mrzDetected: boolean;
  lowConfidenceFields: Array<keyof PassportOcrFields>;
} {
  const fields: PassportOcrFields = { ...EMPTY_FIELDS };
  let mrzDetected = false;
  const lowConfidenceSet = new Set<keyof PassportOcrFields>();

  const normalizedLines = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Parse ICAO 9303 TD3 (44-char) or TD2 (36-char) MRZ (2 lines)
  const mrzCandidates = normalizedLines
    .map((l) => l.replace(/\s+/g, '').toUpperCase().replace(/[^A-Z0-9<]/g, ''))
    .filter((l) => l.length >= 28 && (l.includes('<') || /^[PF][A-Z<]/.test(l)));

  for (let i = 0; i < mrzCandidates.length - 1; i++) {
    const l1 = mrzCandidates[i];
    const l2 = mrzCandidates[i + 1];
    const looksLikePassportL1 = (l1.startsWith('P') || l1.includes('<<')) && l1.includes('<');
    if (looksLikePassportL1 && l2.length >= 28) {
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

      const rawPassport9 = l2.slice(0, 9);
      const passportCheck = l2.slice(9, 10);
      const ppRes = resolvePassportNumberWithCheckDigit(rawPassport9, passportCheck);
      if (ppRes.passportNumber.length >= 5 && /^[A-Z0-9]{5,9}$/.test(ppRes.passportNumber)) {
        fields.passportNumber = ppRes.passportNumber;
        if (!ppRes.verified) lowConfidenceSet.add('passportNumber');
      }

      const nat = l2.slice(10, 13).replace(/</g, '');
      if (/^[A-Z]{3}$/.test(nat)) fields.nationality = nat;

      const dobRaw = l2.slice(13, 19);
      const dobCheck = l2.slice(19, 20);
      const dobExpected = /^\d$/.test(dobCheck) ? parseInt(dobCheck, 10) : -1;
      const dobResolved =
        dobExpected >= 0 ? resolveAmbiguousDigits(dobRaw, dobExpected) : { value: dobRaw, verified: false };
      const dob = parseMrzDate(dobResolved.value, false);
      if (dob) {
        fields.dateOfBirth = dob;
        if (!dobResolved.verified) lowConfidenceSet.add('dateOfBirth');
      }

      const sex = l2.slice(20, 21);
      if (sex === 'M') fields.gender = 'Male';
      else if (sex === 'F') fields.gender = 'Female';
      else if (sex === 'X' || sex === '<') fields.gender = 'Other';

      const expRaw = l2.slice(21, 27);
      const expCheck = l2.slice(27, 28);
      const expExpected = /^\d$/.test(expCheck) ? parseInt(expCheck, 10) : -1;
      const expResolved =
        expExpected >= 0 ? resolveAmbiguousDigits(expRaw, expExpected) : { value: expRaw, verified: false };
      const exp = parseMrzDate(expResolved.value, true);
      if (exp) {
        fields.expiryDate = exp;
        if (!expResolved.verified) lowConfidenceSet.add('expiryDate');
      }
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
    if (ppMatch) {
      fields.passportNumber = ppMatch[1];
      lowConfidenceSet.add('passportNumber');
    }
  }

  if (!fields.dateOfBirth) {
    const dobMatch = fullUpper.match(
      /(?:DATE\s*OF\s*BIRTH|DOB)[^\n\r\d]{0,20}(\d{2}[\/\-]\d{2}[\/\-]\d{4}|\d{4}[\/\-]\d{2}[\/\-]\d{2})/
    );
    if (dobMatch) {
      fields.dateOfBirth = normalizeDateToken(dobMatch[1]);
      if (fields.dateOfBirth) lowConfidenceSet.add('dateOfBirth');
    }
  }

  if (!fields.expiryDate) {
    const expMatch = fullUpper.match(
      /(?:DATE\s*OF\s*EXPIRY|EXPIRY\s*DATE|VALID\s*UNTIL)[^\n\r\d]{0,20}(\d{2}[\/\-]\d{2}[\/\-]\d{4}|\d{4}[\/\-]\d{2}[\/\-]\d{2})/
    );
    if (expMatch) {
      fields.expiryDate = normalizeDateToken(expMatch[1]);
      if (fields.expiryDate) lowConfidenceSet.add('expiryDate');
    }
  }

  return { fields, mrzDetected, lowConfidenceFields: Array.from(lowConfidenceSet) };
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

async function preprocessImageForOcr(
  src: string,
  rotationDeg: 0 | 90 | 180 | 270 = 0,
  bottomStripOnly = false
): Promise<string> {
  if (typeof document === 'undefined') return src;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const swap = rotationDeg === 90 || rotationDeg === 270;
        const rawW = swap ? img.naturalHeight || img.height : img.naturalWidth || img.width;
        const rawH = swap ? img.naturalWidth || img.width : img.naturalHeight || img.height;
        const scale = rawW > 0 && rawW < 1600 ? Math.min(2.5, 1600 / rawW) : 1;
        const targetW = Math.max(1, Math.round(rawW * scale));
        const targetH = Math.max(1, Math.round(rawH * scale));

        const fullCanvas = document.createElement('canvas');
        fullCanvas.width = targetW;
        fullCanvas.height = targetH;
        const ctx = fullCanvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.save();
        ctx.translate(targetW / 2, targetH / 2);
        ctx.rotate((rotationDeg * Math.PI) / 180);
        const drawW = (img.naturalWidth || img.width) * scale;
        const drawH = (img.naturalHeight || img.height) * scale;
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        // Crop bottom 38% for dedicated MRZ pass if requested
        let workCanvas = fullCanvas;
        if (bottomStripOnly) {
          const stripY = Math.floor(targetH * 0.62);
          const stripH = Math.max(1, targetH - stripY);
          const stripCanvas = document.createElement('canvas');
          stripCanvas.width = targetW;
          stripCanvas.height = stripH;
          const sctx = stripCanvas.getContext('2d');
          if (sctx) {
            sctx.drawImage(fullCanvas, 0, stripY, targetW, stripH, 0, 0, targetW, stripH);
            workCanvas = stripCanvas;
          }
        }

        // Grayscale + contrast stretch (2%..98% clip) for faded/older scans
        const wctx = workCanvas.getContext('2d');
        if (wctx) {
          const imgData = wctx.getImageData(0, 0, workCanvas.width, workCanvas.height);
          const d = imgData.data;
          let minL = 255;
          let maxL = 0;
          const lum = new Uint8Array(d.length / 4);
          for (let i = 0, p = 0; i < d.length; i += 4, p++) {
            const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            lum[p] = g;
            if (g < minL) minL = g;
            if (g > maxL) maxL = g;
          }
          const span = Math.max(20, maxL - minL);
          for (let i = 0, p = 0; i < d.length; i += 4, p++) {
            let v = Math.round(((lum[p] - minL) / span) * 255);
            v = Math.max(0, Math.min(255, v));
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = v;
          }
          wctx.putImageData(imgData, 0, 0);
        }

        const out = workCanvas.toDataURL('image/png');
        fullCanvas.width = 0;
        fullCanvas.height = 0;
        if (workCanvas !== fullCanvas) {
          workCanvas.width = 0;
          workCanvas.height = 0;
        }
        resolve(out);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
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
    let bestResult: {
      fields: PassportOcrFields;
      mrzDetected: boolean;
      lowConfidenceFields: Array<keyof PassportOcrFields>;
    } = {
      fields: { ...EMPTY_FIELDS },
      mrzDetected: false,
      lowConfidenceFields: [],
    };

    for (let i = 0; i < imagesToScan.length; i++) {
      onProgress?.(20 + i * 35, `Enhancing & scanning passport page ${i + 1}...`);
      const enhancedFull = await preprocessImageForOcr(imagesToScan[i], 0, false);
      const ocr = await Tesseract.recognize(enhancedFull, 'eng', {
        logger: (m: any) => {
          if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
            const pct = Math.min(85, Math.round(25 + (i * 30 + m.progress * 30)));
            onProgress?.(pct, 'Reading passport MRZ & details...');
          }
        },
      });
      const text = ocr?.data?.text || '';
      combinedText += '\n' + text;
      let parsed = parsePassportOcrText(combinedText);

      // Dedicated MRZ strip pass with strict MRZ character whitelist if MRZ missing or uncertain
      if (!parsed.mrzDetected || parsed.lowConfidenceFields.length > 0) {
        onProgress?.(88, 'Running high-contrast MRZ strip pass...');
        const mrzStrip = await preprocessImageForOcr(imagesToScan[i], 0, true);
        const mrzOcr = await Tesseract.recognize(mrzStrip, 'eng', {
          tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
        } as any);
        combinedText += '\n' + (mrzOcr?.data?.text || '');
        parsed = parsePassportOcrText(combinedText);
      }

      // Orientation fallback (90 / 180 / 270) if still no MRZ detected
      if (!parsed.mrzDetected) {
        for (const deg of [90, 180, 270] as const) {
          onProgress?.(92, `Checking ${deg}° rotated orientation...`);
          const rotStrip = await preprocessImageForOcr(imagesToScan[i], deg, true);
          const rotOcr = await Tesseract.recognize(rotStrip, 'eng', {
            tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
          } as any);
          const rotParsed = parsePassportOcrText(rotOcr?.data?.text || '');
          if (rotParsed.mrzDetected) {
            const rotFull = await preprocessImageForOcr(imagesToScan[i], deg, false);
            const fullRotOcr = await Tesseract.recognize(rotFull, 'eng');
            combinedText += '\n' + (rotOcr?.data?.text || '') + '\n' + (fullRotOcr?.data?.text || '');
            parsed = parsePassportOcrText(combinedText);
            break;
          }
        }
      }

      bestResult = parsed;
      if (parsed.mrzDetected && parsed.fields.passportNumber && parsed.fields.fullName) {
        break;
      }
    }

    onProgress?.(100, 'Extraction complete');

    const uncertainSet = new Set<keyof PassportOcrFields>(bestResult.lowConfidenceFields || []);
    for (const k of Object.keys(EMPTY_FIELDS) as Array<keyof PassportOcrFields>) {
      if (!bestResult.fields[k] || String(bestResult.fields[k]).trim() === '') {
        uncertainSet.add(k);
      }
    }
    const uncertainFields = Array.from(uncertainSet);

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
