import React from 'react';
import type { Metadata } from 'next';
import AndamanPackageConfigurator from '@/components/packages/AndamanPackageConfigurator';
import { getAndamanAdminConfig } from '@/app/api/packages/andaman-price/route';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Discover Andaman — Island Escape (4N to 6N Winter Packages) | Varni Holidays',
  description:
    'Explore Andaman Tour Packages (4 Nights 5 Days, 5N/6D, 6N/7D) across Havelock and Neil Island Tour options, 6 hotel categories, ferry transfers, and Ross & North Bay.',
  keywords: [
    'Andaman Tour Packages',
    'Andaman 4 Nights 5 Days',
    'Havelock and Neil Island Tour',
    'Andaman Family Holiday',
    'Andaman Luxury Packages',
  ],
  alternates: {
    canonical: 'https://www.varnitours.com/packages/andaman-winter-island-escape',
  },
  openGraph: {
    title: 'Discover Andaman — Island Escape | Varni Holidays',
    description:
      '5 Winter Ready Andaman itineraries across Port Blair, Havelock & Neil Island in 6 hotel tiers starting from ₹20,500 per person.',
    url: 'https://www.varnitours.com/packages/andaman-winter-island-escape',
    images: [{ url: '/images/packages/andaman/radhanagar-beach.jpg' }],
  },
};

export default async function AndamanPackagePage() {
  const cfg = await getAndamanAdminConfig();
  return (
    <AndamanPackageConfigurator
      initialMaxPaxLimit={cfg.maxPaxLimit}
      initialMatrixOverride={cfg.matrixOverride}
    />
  );
}
