import { NextRequest, NextResponse } from 'next/server';
import { getQuotationAttachmentByToken } from '@/lib/quotations/attachment-service';

export const dynamic = 'force-dynamic';

/**
 * GET /api/quotations/attachments/[token]
 * Secure token-gated PDF preview or download for uploaded supplier/airline quotation attachments.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const attachment = await getQuotationAttachmentByToken(token);

    if (!attachment) {
      return NextResponse.json({ error: 'Attachment not found or invalid token.' }, { status: 404 });
    }

    const forceDownload = request.nextUrl.searchParams.get('download') === '1';
    const disposition = forceDownload ? 'attachment' : 'inline';

    return new NextResponse(new Uint8Array(attachment.buffer), {
      status: 200,
      headers: {
        'Content-Type': attachment.mimeType || 'application/pdf',
        'Content-Disposition': `${disposition}; filename="${attachment.fileName}"`,
        'Content-Length': String(attachment.buffer.length),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
      },
    });
  } catch (error) {
    console.error('[QuotationAttachmentRoute] Failed to serve attachment:', error);
    return NextResponse.json({ error: 'Failed to retrieve attachment.' }, { status: 500 });
  }
}
