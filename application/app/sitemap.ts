import { MetadataRoute } from 'next';
import { getCachedPublishedCards } from '@/lib/packages/public-catalogue';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://www.varnitours.com';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${BASE_URL}/packages`, changeFrequency: 'daily', priority: 0.95 },
    { url: `${BASE_URL}/packages/group`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/packages/personal`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/packages/personal/india`, changeFrequency: 'daily', priority: 0.85 },
    { url: `${BASE_URL}/packages/personal/international`, changeFrequency: 'daily', priority: 0.85 },
    { url: `${BASE_URL}/packages/customized`, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${BASE_URL}/flights`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/hotels`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/visa`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/travel-insurance`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/about`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE_URL}/contact`, changeFrequency: 'monthly', priority: 0.6 },
  ];

  try {
    const cards = await getCachedPublishedCards();
    const packageRoutes: MetadataRoute.Sitemap = cards.flatMap((pkg) => {
      const entries: MetadataRoute.Sitemap = [];
      if (pkg.tourType === 'GROUP' || pkg.tourType === 'BOTH') {
        entries.push({
          url: `${BASE_URL}/packages/group/${pkg.slug}`,
          changeFrequency: 'daily',
          priority: 0.85,
        });
      }
      if (pkg.tourType === 'PERSONAL' || pkg.tourType === 'BOTH') {
        entries.push({
          url: `${BASE_URL}/packages/personal/${pkg.slug}`,
          changeFrequency: 'daily',
          priority: 0.85,
        });
      }
      return entries;
    });
    return [...staticRoutes, ...packageRoutes];
  } catch {
    return staticRoutes;
  }
}
