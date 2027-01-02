import React from 'react';
import { Metadata } from 'next';
import BaliPackageConfigurator from '@/components/packages/BaliPackageConfigurator';
import { getPublicPackageDetailWithSimilar } from '@/lib/packages/public-catalogue';
import { BALI_PACKAGE_SLUG } from '@/lib/pricing/bali';
import { getUsdToInrExchangeRate } from '@/lib/pricing/exchange-rate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bali Air-Inclusive Group Series (Ex-Ahmedabad) | Varni Holidays',
  description:
    'Configure your Bali Air-Inclusive Group Package Ex-Ahmedabad (6N/7D & 7N/8D) across 5 departures and 13 hotel combinations starting at ₹59,999 per person.',
  alternates: {
    canonical: `https://www.varnitours.com/packages/group/${BALI_PACKAGE_SLUG}`,
  },
};

export default async function BaliPackageConfiguratorPage() {
  const [data, rateCfg] = await Promise.all([
    getPublicPackageDetailWithSimilar(BALI_PACKAGE_SLUG).catch(() => null),
    getUsdToInrExchangeRate(),
  ]);

  return (
    <BaliPackageConfigurator
      similarTours={data?.similarTours || []}
      initialExchangeRate={rateCfg.rate}
    />
  );
}
