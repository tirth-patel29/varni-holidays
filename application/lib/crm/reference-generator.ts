import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';

function formatYyyymmddUtc(date = new Date()): string {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Compute the next sequential 4-digit reference for a prefix on today's UTC date,
 * e.g. WP-LEAD-20261205-0001.
 */
export async function getNextDailyLeadReference(prefix: string): Promise<string> {
  const day = formatYyyymmddUtc();
  const base = `${prefix}-${day}-`;

  const latest = await prisma.lead.findFirst({
    where: { referenceId: { startsWith: base } },
    orderBy: { referenceId: 'desc' },
    select: { referenceId: true },
  });

  let nextSeq = 1;
  if (latest?.referenceId) {
    const tail = latest.referenceId.slice(base.length);
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${base}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Create a Lead row with collision-safe unique referenceId generation.
 * Retries on Prisma P2002 unique constraint violation so concurrent webhooks
 * never create duplicate references.
 */
export async function createLeadWithUniqueReference<T extends Prisma.LeadCreateArgs>(
  prefix: string,
  buildArgs: (referenceId: string) => Omit<T, 'data'> & { data: Omit<T['data'], 'referenceId'> }
) {
  const day = formatYyyymmddUtc();
  const base = `${prefix}-${day}-`;

  for (let attempt = 0; attempt < 12; attempt++) {
    const candidateRef =
      attempt < 10
        ? await (async () => {
            const first = await getNextDailyLeadReference(prefix);
            if (attempt === 0) return first;
            const seq = Number.parseInt(first.slice(base.length), 10) + attempt;
            return `${base}${String(seq).padStart(4, '0')}`;
          })()
        : `${base}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const args = buildArgs(candidateRef);
    try {
      return await prisma.lead.create({
        ...args,
        data: {
          ...args.data,
          referenceId: candidateRef,
        },
      } as T);
    } catch (err: any) {
      if (err?.code === 'P2002') {
        continue;
      }
      throw err;
    }
  }

  throw new Error(`Failed to allocate unique lead reference for prefix ${prefix}`);
}
