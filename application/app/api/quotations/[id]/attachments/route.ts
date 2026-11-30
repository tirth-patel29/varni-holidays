import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/rbac';
import prisma from '@/lib/prisma';
import {
  deleteQuotationAttachment,
  listQuotationAttachments,
  uploadQuotationPdfAttachment,
} from '@/lib/quotations/attachment-service';

export const dynamic = 'force-dynamic';

/**
 * GET /api/quotations/[id]/attachments
 * Lists uploaded PDF attachments for a quotation (staff authenticated).
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await context.params;
    const attachments = await listQuotationAttachments(id);
    return NextResponse.json({ success: true, attachments });
  } catch (error) {
    console.error('[QuotationAttachments GET]:', error);
    return NextResponse.json({ error: 'Failed to list attachments' }, { status: 500 });
  }
}

/**
 * POST /api/quotations/[id]/attachments
 * Uploads one or more PDF files (FormData field "files" or "file") for a quotation.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: quotationId } = await context.params;
    const quotation = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
        isDeleted: false,
      },
      select: { id: true },
    });

    if (!quotation) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }

    const formData = await request.formData();
    const fileEntries = [
      ...formData.getAll('files'),
      ...formData.getAll('file'),
    ].filter((f): f is File => f instanceof File && f.size > 0);

    if (fileEntries.length === 0) {
      return NextResponse.json({ error: 'No PDF files provided.' }, { status: 400 });
    }

    const uploaded = [];
    const errors: string[] = [];

    for (const file of fileEntries) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const res = await uploadQuotationPdfAttachment({
        quotationId: quotation.id,
        fileName: file.name || 'supplier-itinerary.pdf',
        buffer,
        uploadedByUserId: user.id,
      });
      if (res.success && res.attachment) {
        uploaded.push(res.attachment);
      } else {
        errors.push(`${file.name}: ${res.error || 'Upload failed'}`);
      }
    }

    if (uploaded.length === 0) {
      return NextResponse.json(
        { success: false, error: errors.join('; ') || 'All PDF uploads failed' },
        { status: 400 }
      );
    }

    const attachments = await listQuotationAttachments(quotation.id);
    return NextResponse.json({
      success: true,
      uploaded,
      attachments,
      warnings: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error('[QuotationAttachments POST]:', error);
    return NextResponse.json({ error: 'Failed to upload PDF attachment' }, { status: 500 });
  }
}

/**
 * DELETE /api/quotations/[id]/attachments?attachmentId=...
 * Removes an uploaded PDF attachment.
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: quotationId } = await context.params;
    const attachmentId = request.nextUrl.searchParams.get('attachmentId');
    if (!attachmentId) {
      return NextResponse.json({ error: 'attachmentId is required' }, { status: 400 });
    }

    const res = await deleteQuotationAttachment(quotationId, attachmentId);
    if (!res.success) {
      return NextResponse.json({ error: res.error || 'Attachment not found' }, { status: 404 });
    }

    const attachments = await listQuotationAttachments(quotationId);
    return NextResponse.json({ success: true, attachments });
  } catch (error) {
    console.error('[QuotationAttachments DELETE]:', error);
    return NextResponse.json({ error: 'Failed to delete attachment' }, { status: 500 });
  }
}
