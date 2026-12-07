import React from 'react';
import { Metadata } from 'next';
import { listPublishedPackages } from '@/lib/packages/package-service';
import PublicPackagesCatalogue from '@/components/packages/PublicPackagesCatalogue';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Holiday Packages — Domestic & International Tours | Varni Holidays',
  description:
    'Explore curated holiday packages, pilgrimage yatras, honeymoon escapes, and family tours from Varni Holidays, Anand.',
  alternates: {
    canonical: 'https://www.varnitours.com/packages',
  },
  openGraph: {
    title: 'Holiday Packages — Domestic & International Tours | Varni Holidays',
    description:
      'Explore curated holiday packages, pilgrimage yatras, honeymoon escapes, and family tours from Varni Holidays.',
    url: 'https://www.varnitours.com/packages',
  },
};

export default async function PackagesListingPage({
  searchParams,
}: {
  searchParams?: { search?: string; category?: string; destination?: string };
}) {
  const packages = await listPublishedPackages();
  return (
    <PublicPackagesCatalogue
      packages={packages}
      initialSearch={typeof searchParams?.search === 'string' ? searchParams.search : ''}
      initialCategory={typeof searchParams?.category === 'string' ? searchParams.category : 'ALL'}
      initialDestination={typeof searchParams?.destination === 'string' ? searchParams.destination : 'ALL'}
    />
  );
}
