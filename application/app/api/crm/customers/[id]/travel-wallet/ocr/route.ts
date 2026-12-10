import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';
import { validateTravelDocumentMagicBytes } from '@/lib/security/travel-doc-crypto';

export const dynamic = 'force-dynamic';

interface ExtractedPassportFields {
  firstName: string;
  lastName: string;
  fullName: string;
  passportNumber: string;
  dateOfBirth: string;
  gender: string;
  nationality: string;
  issuingCountry: string;
  issueDate: string;
  expiryDate: string;
}

const EMPTY_FIELDS: ExtractedPassportFields = {
  firstName: '',
  lastName: '',
  fullName: '',
  passportNumber: '',
  dateOfBirth: '',
  gender: '',
  nationality: '',
  issuingCountry: '',
  issueDate: '',
  expiryDate: '',
};

function parseMrzFromText(text: string): Partial<ExtractedPassportFields> {
  const lines = text
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+/g, '').toUpperCase())
    .filter((l) => l.length >= 30 && l.includes('<'));

  const out: Partial<ExtractedPassportFields> = {};
  for (let i = 0; i < lines.length - 1; i++) {
    const l1 = lines[i];
    const l2 = lines[i + 1];
    if (l1.startsWith('P<') && l2.length >= 28) {
      out.issuingCountry = l1.slice(2, 5).replace(/</g, '');
      const namePart = l1.slice(5).split('<<');
      out.lastName = (namePart[0] || '').replace(/</g, ' ').trim();
      out.firstName = (namePart[1] || '').replace(/</g, ' ').trim();
      out.fullName = `${out.firstName} ${out.lastName}`.trim();
      out.passportNumber = l2.slice(0, 9).replace(/</g, '');
      out.nationality = l2.slice(10, 13).replace(/</g, '');
      const dobRaw = l2.slice(13, 19);
      if (/^\d{6}$/.test(dobRaw)) {
        const yy = parseInt(dobRaw.slice(0, 2), 10);
        const yyyy = yy > 30 ? 1900 + yy : 2000 + yy;
        out.dateOfBirth = `${yyyy}-${dobRaw.slice(2, 4)}-${dobRaw.slice(4, 6)}`;
      }
      const g = l2.slice(20, 21);
      if (g === 'M') out.gender = 'Male';
      else if (g === 'F') out.gender = 'Female';
      const expRaw = l2.slice(21, 27);
      if (/^\d{6}$/.test(expRaw)) {
        const yy = parseInt(expRaw.slice(0, 2), 10);
        out.expiryDate = `${2000 + yy}-${expRaw.slice(2, 4)}-${expRaw.slice(4, 6)}`;
      }
      break;
    }
  }
  return out;
}

async function extractWithGemini(
  buf: Buffer,
  mimeType: string,
  apiKey: string
): Promise<Partial<ExtractedPassportFields> | null> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt =
    'Extract ONLY clearly legible passport fields from this document as strict JSON with keys: firstName, lastName, fullName, passportNumber, dateOfBirth (YYYY-MM-DD), gender (Male/Female/Other), nationality, issuingCountry, issueDate (YYYY-MM-DD), expiryDate (YYYY-MM-DD). Use empty string "" for any missing or uncertain field. Never guess or invent values.';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: buf.toString('base64') } },
          ],
        },
      ],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    }),
  });

  if (!res.ok) return null;
  const json = await res.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;
  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

async function extractWithOcrSpace(
  buf: Buffer,
  mimeType: string,
  fileName: string,
  apiKey: string
): Promise<Partial<ExtractedPassportFields> | null> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buf)], { type: mimeType });
  form.append('file', blob, fileName);
  form.append('OCREngine', '2');
  form.append('isTable', 'false');

  const res = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    headers: { apikey: apiKey },
    body: form,
  });
  if (!res.ok) return null;
  const data = await res.json();
  const parsedText = (data?.ParsedResults || []).map((r: any) => r.ParsedText || '').join('\n');
  if (!parsedText) return null;
  return parseMrzFromText(parsedText);
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (
      user.role !== 'SUPER_ADMIN' &&
      !hasPermission(user.permissions, 'customers.edit')
    ) {
      return NextResponse.json({ error: 'Forbidden: customers.edit required' }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No passport document file provided.' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    const check = validateTravelDocumentMagicBytes(buf);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    let extractedPartial: Partial<ExtractedPassportFields> | null = null;
    let providerUsed: string = 'manual';

    const geminiKey = process.env.GEMINI_API_KEY;
    const ocrSpaceKey = process.env.OCR_SPACE_API_KEY;

    if (geminiKey) {
      extractedPartial = await extractWithGemini(buf, check.mimeType, geminiKey).catch(() => null);
      if (extractedPartial) providerUsed = 'gemini_document_ocr';
    } else if (ocrSpaceKey) {
      extractedPartial = await extractWithOcrSpace(buf, check.mimeType, `passport.${check.ext}`, ocrSpaceKey).catch(
        () => null
      );
      if (extractedPartial) providerUsed = 'ocr_space_mrz';
    } else if (check.mimeType === 'application/pdf') {
      const pdfText = buf.toString('latin1');
      const mrz = parseMrzFromText(pdfText);
      if (Object.keys(mrz).length > 0) {
        extractedPartial = mrz;
        providerUsed = 'pdf_text_mrz';
      }
    }

    const merged: ExtractedPassportFields = {
      ...EMPTY_FIELDS,
      ...(extractedPartial || {}),
    };

    const uncertainFields = (Object.keys(EMPTY_FIELDS) as Array<keyof ExtractedPassportFields>).filter(
      (k) => !merged[k] || String(merged[k]).trim() === ''
    );

    return NextResponse.json({
      success: true,
      provider: providerUsed,
      ocrConfigured: Boolean(geminiKey || ocrSpaceKey),
      detectedMimeType: check.mimeType,
      fileName: file.name,
      fileDataBase64: buf.toString('base64'),
      extracted: merged,
      uncertainFields,
      message:
        providerUsed === 'manual'
          ? 'Document validated cleanly. External OCR API key is not configured on this environment—please review and enter fields manually before confirming.'
          : 'OCR extracted available fields. Please verify every field and explicitly confirm before saving.',
    });
  } catch (err) {
    console.error('[Passport OCR Route Error]:', err);
    return NextResponse.json(
      { error: 'Unable to process document right now. You can continue with manual entry.' },
      { status: 500 }
    );
  }
}
