import React from 'react';
import { Metadata } from 'next';
import { queryFilteredPackages } from '@/lib/packages/public-catalogue';
import CatalogueListingView from '@/components/packages/CatalogueListingView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Personal India Holidays — Private Domestic Tours | Varni Holidays',
  description:
    'Private India holiday packages across Kerala, Himachal, Rajasthan, Uttarakhand, Kashmir, and Goa with flexible dates.',
  alternates: {
    canonical: 'https://www.varnitours.com/packages/personal/india',
  },
};

export default async function PersonalIndiaToursPage({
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

  const durationRaw = str('duration', 'ALL').toUpperCase();
  const duration: 'ALL' | 'SHORT' | 'MEDIUM' | 'LONG' =
    durationRaw === 'SHORT' || durationRaw === 'MEDIUM' || durationRaw === 'LONG'
      ? durationRaw
      : 'ALL';

  const sortRaw = str('sort', 'popular');
  const sort = (
    ['popular', 'price_asc', 'price_desc', 'duration'].includes(sortRaw)
      ? sortRaw
      : 'popular'
  ) as 'popular' | 'price_asc' | 'price_desc' | 'duration';

  const result = await queryFilteredPackages({
    mode: 'PERSONAL',
    region: 'INDIA',
    destination: str('destination', 'ALL'),
    departureCity: str('departureCity', 'ALL'),
    duration,
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    category: str('category', 'ALL'),
    search: str('search', ''),
    sort,
    page: Math.max(1, Number(str('page', '1')) || 1),
    pageSize: 12,
  });

  return (
    <CatalogueListingView
      mode="PERSONAL"
      title="Personal India Holidays"
      subtitle="Private domestic holidays across India for couples, families, and small private groups."
      items={result.items}
      total={result.total}
      page={result.page}
      totalPages={result.totalPages}
      facets={result.facets}
      lockRegion
      initialFilters={{
        region: 'INDIA',
        destination: str('destination', 'ALL'),
        departureCity: str('departureCity', 'ALL'),
        duration,
        minPrice: str('minPrice', ''),
        maxPrice: str('maxPrice', ''),
        month: 'ALL',
        category: str('category', 'ALL'),
        search: str('search', ''),
        sort,
      }}
    />
  );
}
