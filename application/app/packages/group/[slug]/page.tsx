import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicPackageDetailWithSimilar } from '@/lib/packages/public-catalogue';
import GroupPackageDetailView from '@/components/packages/GroupPackageDetailView';
import BaliPackageConfigurator from '@/components/packages/BaliPackageConfigurator';
import { BALI_PACKAGE_SLUG } from '@/lib/pricing/bali';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const data = await getPublicPackageDetailWithSimilar(params.slug);
  if (!data) {
    return { title: 'Group Tour Not Found | Varni Holidays' };
  }
  const pkg = data.package;
  const title = pkg.seo?.metaTitle || `${pkg.title} — Group Tour | Varni Holidays`;
  const description =
    pkg.seo?.metaDescription ||
    pkg.shortDescription ||
    `Explore ${pkg.title} (${pkg.durationNights}N/${pkg.durationDays}D) in ${pkg.destination} with fixed group departures from Varni Holidays.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://www.varnitours.com/packages/group/${pkg.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://www.varnitours.com/packages/group/${pkg.slug}`,
      images: pkg.heroImageUrl ? [{ url: pkg.heroImageUrl }] : undefined,
    },
  };
}

export default async function GroupPackageDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const data = await getPublicPackageDetailWithSimilar(params.slug);
  if (!data) {
    notFound();
  }

  const pkg = data.package;
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: pkg.title,
    description: pkg.shortDescription || pkg.overview,
    touristType: 'Group Tour',
    itinerary: (pkg.itineraries || []).map((d: any) => ({
      '@type': 'ListItem',
      position: d.dayNumber,
      name: d.title,
    })),
  };

  if (pkg.startingPrice && !pkg.isEnquiryOnly) {
    jsonLd.offers = {
      '@type': 'Offer',
      price: pkg.startingPrice,
      priceCurrency: pkg.currency || 'INR',
      availability: 'https://schema.org/InStock',
    };
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {pkg.slug === BALI_PACKAGE_SLUG ? (
        <BaliPackageConfigurator similarTours={data.similarTours} />
      ) : (
        <GroupPackageDetailView pkg={pkg} similarTours={data.similarTours} />
      )}
    </>
  );
}
