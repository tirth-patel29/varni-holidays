import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';
import { decryptSensitiveText } from '@/lib/security/travel-doc-crypto';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string; docId: string } }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    if (user.role !== 'SUPER_ADMIN' && !hasPermission(user.permissions, 'customers.edit')) {
      return NextResponse.json({ error: 'Forbidden: customers.edit required to download sensitive documents' }, { status: 403 });
    }

    const doc = await prisma.customerTravelDocument.findFirst({
      where: { id: params.docId, customerId: params.id },
      select: { fileDataEncrypted: true, fileMimeType: true, fileName: true },
    });

    if (!doc || !doc.fileDataEncrypted) {
      return NextResponse.json({ error: 'Document file not found' }, { status: 404 });
    }

    const b64 = decryptSensitiveText(doc.fileDataEncrypted);
    if (!b64) {
      return NextResponse.json({ error: 'Unable to decrypt document' }, { status: 500 });
    }

    const buf = Buffer.from(b64, 'base64');
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': doc.fileMimeType || 'application/octet-stream',
        'Content-Disposition': `inline; filename="${(doc.fileName || 'travel-document').replace(/"/g, '')}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('[TravelWallet File Download Error]:', err);
    return NextResponse.json({ error: 'Download failed' }, { status: 500 });
  }
}
