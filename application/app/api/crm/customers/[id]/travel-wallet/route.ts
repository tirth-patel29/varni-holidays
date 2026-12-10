import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';
import {
  decryptSensitiveText,
  encryptSensitiveText,
  maskDocumentNumber,
  validateTravelDocumentMagicBytes,
} from '@/lib/security/travel-doc-crypto';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const canView =
      user.role === 'SUPER_ADMIN' ||
      hasPermission(user.permissions, 'customers.view');
    if (!canView) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const canReveal =
      user.role === 'SUPER_ADMIN' ||
      hasPermission(user.permissions, 'customers.edit');

    const revealDocId = req.nextUrl.searchParams.get('revealDocId');
    const revealPan = req.nextUrl.searchParams.get('revealPan') === '1';

    const customer = await prisma.customer.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        panEncrypted: true,
        panMasked: true,
        nationality: true,
        frequentFlyerAirline: true,
        frequentFlyerNumber: true,
        windowOrAisle: true,
        wheelchairRequired: true,
      },
    });
    if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });

    const docs = await prisma.customerTravelDocument.findMany({
      where: { customerId: params.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        documentType: true,
        documentNumberEncrypted: true,
        documentNumberMasked: true,
        fullNameOnDoc: true,
        firstName: true,
        lastName: true,
        gender: true,
        dateOfBirth: true,
        nationality: true,
        issuingCountry: true,
        issueDate: true,
        expiryDate: true,
        fileMimeType: true,
        fileName: true,
        fileDataEncrypted: true,
        ocrVerified: true,
        verifiedAt: true,
        createdAt: true,
      },
    });

    const sanitizedDocs = docs.map((d) => {
      const revealedNumber =
        canReveal && revealDocId === d.id
          ? decryptSensitiveText(d.documentNumberEncrypted)
          : null;
      return {
        id: d.id,
        documentType: d.documentType,
        documentNumberMasked: d.documentNumberMasked || '••••',
        revealedNumber,
        fullNameOnDoc: d.fullNameOnDoc,
        firstName: d.firstName,
        lastName: d.lastName,
        gender: d.gender,
        dateOfBirth: d.dateOfBirth,
        nationality: d.nationality,
        issuingCountry: d.issuingCountry,
        issueDate: d.issueDate,
        expiryDate: d.expiryDate,
        hasFile: Boolean(d.fileDataEncrypted),
        fileMimeType: d.fileMimeType,
        fileName: d.fileName,
        ocrVerified: d.ocrVerified,
        verifiedAt: d.verifiedAt,
        createdAt: d.createdAt,
      };
    });

    return NextResponse.json({
      panMasked: customer.panMasked || null,
      revealedPan: canReveal && revealPan ? decryptSensitiveText(customer.panEncrypted) : null,
      canRevealSensitive: canReveal,
      documents: sanitizedDocs,
    });
  } catch (err) {
    console.error('[TravelWallet GET Error]:', err);
    return NextResponse.json({ error: 'Failed to load Travel Wallet' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    if (user.role !== 'SUPER_ADMIN' && !hasPermission(user.permissions, 'customers.edit')) {
      return NextResponse.json({ error: 'Forbidden: customers.edit required' }, { status: 403 });
    }

    const body = await req.json();
    if (!body?.confirmedByStaff) {
      return NextResponse.json(
        { error: 'Explicit staff verification confirmation is required before saving Travel Wallet documents.' },
        { status: 400 }
      );
    }

    const docType = String(body.documentType || 'PASSPORT').toUpperCase();
    const docNumber = String(body.documentNumber || '').trim().toUpperCase();

    let encryptedFile: string | null = null;
    let verifiedMime: string | null = null;
    let safeFileName: string | null = null;

    if (body.fileDataBase64) {
      const buf = Buffer.from(String(body.fileDataBase64), 'base64');
      const check = validateTravelDocumentMagicBytes(buf);
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      encryptedFile = encryptSensitiveText(buf.toString('base64'));
      verifiedMime = check.mimeType;
      safeFileName = String(body.fileName || `document.${check.ext}`).slice(0, 120);
    }

    const doc = await prisma.customerTravelDocument.create({
      data: {
        customerId: params.id,
        documentType: docType,
        documentNumberEncrypted: docNumber ? encryptSensitiveText(docNumber) : null,
        documentNumberMasked: docNumber ? maskDocumentNumber(docNumber) : null,
        fullNameOnDoc: body.fullNameOnDoc ? String(body.fullNameOnDoc).trim() : null,
        firstName: body.firstName ? String(body.firstName).trim() : null,
        lastName: body.lastName ? String(body.lastName).trim() : null,
        gender: body.gender ? String(body.gender).trim() : null,
        dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
        nationality: body.nationality ? String(body.nationality).trim() : null,
        issuingCountry: body.issuingCountry ? String(body.issuingCountry).trim() : null,
        issueDate: body.issueDate ? new Date(body.issueDate) : null,
        expiryDate: body.expiryDate ? new Date(body.expiryDate) : null,
        fileDataEncrypted: encryptedFile,
        fileMimeType: verifiedMime,
        fileName: safeFileName,
        ocrVerified: Boolean(body.ocrVerified),
        verifiedByUserId: user.id,
        verifiedAt: new Date(),
      },
      select: {
        id: true,
        documentType: true,
        documentNumberMasked: true,
        fullNameOnDoc: true,
        expiryDate: true,
      },
    });

    if (docType === 'PAN' && docNumber) {
      await prisma.customer.update({
        where: { id: params.id },
        data: {
          panEncrypted: encryptSensitiveText(docNumber),
          panMasked: maskDocumentNumber(docNumber),
        },
      });
    } else if (docType === 'PASSPORT' && body.nationality) {
      await prisma.customer.update({
        where: { id: params.id },
        data: {
          nationality: String(body.nationality).trim(),
        },
      });
    }

    return NextResponse.json({ success: true, document: doc });
  } catch (err) {
    console.error('[TravelWallet POST Error]:', err);
    return NextResponse.json({ error: 'Failed to save Travel Wallet document' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    if (user.role !== 'SUPER_ADMIN' && !hasPermission(user.permissions, 'customers.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const docId = req.nextUrl.searchParams.get('docId');
    if (!docId) return NextResponse.json({ error: 'Missing docId' }, { status: 400 });

    await prisma.customerTravelDocument.deleteMany({
      where: { id: docId, customerId: params.id },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[TravelWallet DELETE Error]:', err);
    return NextResponse.json({ error: 'Failed to delete document' }, { status: 500 });
  }
}
