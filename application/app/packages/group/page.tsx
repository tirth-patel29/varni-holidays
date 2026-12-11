import React from 'react';
import { Metadata } from 'next';
import { queryFilteredPackages } from '@/lib/packages/public-catalogue';
import CatalogueListingView from '@/components/packages/CatalogueListingView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Group Tours — Fixed Departure Packages | Varni Holidays',
  description:
    'Browse fixed-departure Group Tours across India and international destinations with transparent occupancy pricing and curated itineraries.',
  alternates: {
    canonical: 'https://www.varnitours.com/packages/group',
  },
  openGraph: {
    title: 'Group Tours — Fixed Departure Packages | Varni Holidays',
    description:
      'Browse fixed-departure Group Tours across India and international destinations.',
    url: 'https://www.varnitours.com/packages/group',
  },
};

export default async function GroupToursPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const str = (k: string, fallback = '') =>
    typeof searchParams?.[k] === 'string' ? (searchParams[k] as string) : fallback;
  const num = (k: string) => {
    const v = str(k);
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const regionRaw = str('region', 'ALL').toUpperCase();
  const region: 'ALL' | 'INDIA' | 'INTERNATIONAL' =
    regionRaw === 'INDIA' || regionRaw === 'INTERNATIONAL' ? regionRaw : 'ALL';

  const durationRaw = str('duration', 'ALL').toUpperCase();
  const duration: 'ALL' | 'SHORT' | 'MEDIUM' | 'LONG' =
    durationRaw === 'SHORT' || durationRaw === 'MEDIUM' || durationRaw === 'LONG'
      ? durationRaw
      : 'ALL';

  const sortRaw = str('sort', 'popular');
  const sort = (
    ['popular', 'price_asc', 'price_desc', 'duration', 'departure'].includes(sortRaw)
      ? sortRaw
      : 'popular'
  ) as 'popular' | 'price_asc' | 'price_desc' | 'duration' | 'departure';

  const result = await queryFilteredPackages({
    mode: 'GROUP',
    region,
    destination: str('destination', 'ALL'),
    departureCity: str('departureCity', 'ALL'),
    duration,
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    month: str('month', 'ALL'),
    category: str('category', 'ALL'),
    search: str('search', ''),
    sort,
    page: Math.max(1, Number(str('page', '1')) || 1),
    pageSize: 12,
  });

  return (
    <CatalogueListingView
      mode="GROUP"
      title="Group Tours"
      subtitle="Fixed-departure curated journeys with transparent sharing occupancy pricing and dedicated tour support."
      items={result.items}
      total={result.total}
      page={result.page}
      totalPages={result.totalPages}
      facets={result.facets}
      initialFilters={{
        region,
        destination: str('destination', 'ALL'),
        departureCity: str('departureCity', 'ALL'),
        duration,
        minPrice: str('minPrice', ''),
        maxPrice: str('maxPrice', ''),
        month: str('month', 'ALL'),
        category: str('category', 'ALL'),
        search: str('search', ''),
        sort,
      }}
    />
  );
}
