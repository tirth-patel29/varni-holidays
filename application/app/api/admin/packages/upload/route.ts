import { NextRequest, NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { requirePermission } from '@/lib/auth/rbac';

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10MB

export async function POST(request: NextRequest) {
  try {
    await requirePermission('packages.manage');

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'Missing file in upload payload.' }, { status: 400 });
    }

    const mime = file.type.toLowerCase();
    const isPdf = mime === 'application/pdf';
    const imageExt = ALLOWED_IMAGE_TYPES[mime];

    if (!isPdf && !imageExt) {
      return NextResponse.json(
        { success: false, error: 'Only JPG, PNG, WebP images and PDF brochures are allowed.' },
        { status: 400 }
      );
    }

    const maxBytes = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json(
        { success: false, error: `File size must be under ${isPdf ? '10MB' : '5MB'}.` },
        { status: 400 }
      );
    }

    const ext = isPdf ? '.pdf' : imageExt;
    const baseName = file.name
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 48) || 'package-asset';
    const uniqueName = `${baseName}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    // Vercel Blob storage in production / when configured
    const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
    if (blobToken) {
      const blobRes = await fetch(`https://blob.vercel-storage.com/packages/${uniqueName}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${blobToken}`,
          'Content-Type': mime,
          'x-api-version': '7',
        },
        body: bytes,
      });
      if (!blobRes.ok) {
        return NextResponse.json(
          { success: false, error: `Vercel Blob upload failed (${blobRes.status}).` },
          { status: 502 }
        );
      }
      const blobData = await blobRes.json();
      return NextResponse.json({
        success: true,
        url: blobData.url,
        fileName: file.name,
        mimeType: mime,
        size: file.size,
      });
    }

    if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        {
          success: false,
          error:
            'File upload storage is not configured in production (BLOB_READ_WRITE_TOKEN missing). Please paste a hosted image or PDF URL instead.',
        },
        { status: 503 }
      );
    }

    // Local development writable filesystem fallback under public/uploads/packages
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'packages');
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, uniqueName), bytes);

    return NextResponse.json({
      success: true,
      url: `/uploads/packages/${uniqueName}`,
      fileName: file.name,
      mimeType: mime,
      size: file.size,
    });
  } catch (err: any) {
    const msg = err?.message || 'Upload failed';
    const status = msg.toLowerCase().includes('authentication') || msg.toLowerCase().includes('sign in')
      ? 401
      : msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('forbidden')
      ? 403
      : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
