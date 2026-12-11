import React from 'react';
import { Metadata } from 'next';
import { getPackagesHomepageData } from '@/lib/packages/public-catalogue';
import PackagesHomepage from '@/components/packages/PackagesHomepage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Holiday Packages — Group, Personal & Customized Tours | Varni Holidays',
  description:
    'Discover fixed-departure Group Tours, private Personal Holidays, and 100% Customized travel packages across India and international destinations with Varni Holidays.',
  alternates: {
    canonical: 'https://www.varnitours.com/packages',
  },
  openGraph: {
    title: 'Holiday Packages — Group, Personal & Customized Tours | Varni Holidays',
    description:
      'Discover fixed-departure Group Tours, private Personal Holidays, and Customized travel packages from Varni Holidays.',
    url: 'https://www.varnitours.com/packages',
  },
};

export default async function PackagesHomePage() {
  const data = await getPackagesHomepageData();
  return <PackagesHomepage {...data} />;
}
