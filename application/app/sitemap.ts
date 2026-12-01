import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const BASE_URL = 'https://varnitours.com';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${BASE_URL}/packages`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/hotels`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE_URL}/visa`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE_URL}/travel-insurance`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/about`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE_URL}/contact`, changeFrequency: 'monthly', priority: 0.7 },
  ];

  try {
    const publishedPackages = await prisma.package.findMany({
      where: { status: 'PUBLISHED', isDeleted: false },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
    });

    const packageRoutes: MetadataRoute.Sitemap = publishedPackages.map((pkg) => ({
      url: `${BASE_URL}/packages/${pkg.slug}`,
      lastModified: pkg.updatedAt,
      changeFrequency: 'weekly',
      priority: 0.85,
    }));

    return [...staticRoutes, ...packageRoutes];
  } catch {
    return staticRoutes;
  }
}
