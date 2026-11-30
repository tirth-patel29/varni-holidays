/**
 * VARNI HOLIDAYS — Quotation PDF Attachment Service
 * Validates, stores, lists, retrieves, and deletes uploaded supplier/airline PDF attachments
 * in PostgreSQL using the same secure token + magic-byte validation pattern as FlightTicketDocument.
 */

import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { validateTicketPdf } from '@/lib/flights/ticket-document-service';
import type { QuotationAttachmentMeta } from '@/lib/crm/types';

export async function uploadQuotationPdfAttachment(params: {
  quotationId: string;
  fileName: string;
  buffer: Buffer;
  uploadedByUserId?: string;
}): Promise<{ success: boolean; attachment?: QuotationAttachmentMeta; error?: string }> {
  const validation = validateTicketPdf(params.buffer, params.fileName);
  if (!validation.valid) {
    return { success: false, error: validation.error || 'Invalid PDF file' };
  }

  const cleanFileName = validation.cleanFileName || 'supplier-itinerary.pdf';
  const downloadToken = crypto.randomBytes(32).toString('hex');
  const fileData = params.buffer.toString('base64');

  const created = await prisma.quotationAttachment.create({
    data: {
      quotationId: params.quotationId,
      fileName: cleanFileName,
      fileSize: params.buffer.length,
      mimeType: 'application/pdf',
      fileData,
      downloadToken,
      uploadedByUserId: params.uploadedByUserId || null,
    },
    select: {
      id: true,
      quotationId: true,
      fileName: true,
      fileSize: true,
      mimeType: true,
      downloadToken: true,
      uploadedByUserId: true,
      createdAt: true,
    },
  });

  return {
    success: true,
    attachment: {
      ...created,
      createdAt: created.createdAt.toISOString(),
    },
  };
}

export async function listQuotationAttachments(
  quotationId: string
): Promise<QuotationAttachmentMeta[]> {
  const rows = await prisma.quotationAttachment.findMany({
    where: { quotationId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      quotationId: true,
      fileName: true,
      fileSize: true,
      mimeType: true,
      downloadToken: true,
      uploadedByUserId: true,
      createdAt: true,
    },
  });

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getQuotationAttachmentByToken(token: string) {
  if (!token || token.length < 16) return null;
  const doc = await prisma.quotationAttachment.findUnique({
    where: { downloadToken: token },
    select: {
      id: true,
      quotationId: true,
      fileName: true,
      fileSize: true,
      mimeType: true,
      fileData: true,
      quotation: {
        select: {
          isDeleted: true,
        },
      },
    },
  });
  if (!doc || doc.quotation.isDeleted) return null;
  return {
    id: doc.id,
    quotationId: doc.quotationId,
    fileName: doc.fileName,
    fileSize: doc.fileSize,
    mimeType: doc.mimeType,
    buffer: Buffer.from(doc.fileData, 'base64'),
  };
}

export async function getQuotationAttachmentBuffersByIds(
  quotationId: string,
  attachmentIds: string[]
): Promise<Array<{ id: string; filename: string; content: string }>> {
  if (!attachmentIds || attachmentIds.length === 0) return [];
  const rows = await prisma.quotationAttachment.findMany({
    where: {
      quotationId,
      id: { in: attachmentIds },
    },
    select: {
      id: true,
      fileName: true,
      fileData: true,
    },
  });
  return rows.map((r) => ({
    id: r.id,
    filename: r.fileName,
    content: r.fileData,
  }));
}

export async function deleteQuotationAttachment(
  quotationId: string,
  attachmentId: string
): Promise<{ success: boolean; error?: string }> {
  const existing = await prisma.quotationAttachment.findFirst({
    where: { id: attachmentId, quotationId },
    select: { id: true },
  });
  if (!existing) {
    return { success: false, error: 'Attachment not found.' };
  }
  await prisma.quotationAttachment.delete({
    where: { id: attachmentId },
  });
  return { success: true };
}
