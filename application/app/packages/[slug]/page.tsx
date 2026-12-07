import React from 'react';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { getPublishedPackageBySlug } from '@/lib/packages/package-service';
import { TOUR_PACKAGES_CATALOGUE } from '@/lib/quotations/catalogue';
import { resolveDestinationTheme } from '@/lib/themes/registry';
import UniversalPackageDetailView from '@/components/packages/UniversalPackageDetailView';
import DestinationPackageView from '@/components/themes/DestinationPackageView';

export const dynamic = 'force-dynamic';

const BASE_URL = 'https://www.varnitours.com';

interface PackagePageProps {
  params: {
    slug: string;
  };
}

export async function generateMetadata({ params }: PackagePageProps): Promise<Metadata> {
  const pkg = await getPublishedPackageBySlug(params.slug);
  if (pkg) {
    const canonicalUrl = `${BASE_URL}/packages/${pkg.slug}`;
    const metaTitle =
      pkg.seo?.metaTitle ||
      `${pkg.title} (${pkg.durationNights}N/${pkg.durationDays}D) — Varni Holidays`;
    const metaDescription =
      pkg.seo?.metaDescription ||
      pkg.shortDescription ||
      pkg.overview ||
      `Book ${pkg.title} with Varni Holidays.`;
    const socialImage = pkg.seo?.socialImageUrl || pkg.heroImageUrl;

    return {
      title: metaTitle,
      description: metaDescription,
      alternates: { canonical: canonicalUrl },
      openGraph: {
        title: metaTitle,
        description: metaDescription,
        url: canonicalUrl,
        type: 'website',
        images: socialImage ? [{ url: socialImage }] : undefined,
      },
    };
  }

  const staticPkg = TOUR_PACKAGES_CATALOGUE.find((p) => p.slug === params.slug);
  if (!staticPkg) return { title: 'Package Not Found — Varni Holidays' };

  const theme = resolveDestinationTheme(staticPkg.destination);
  return {
    title: `${staticPkg.title} (${staticPkg.durationNights}N/${staticPkg.durationDays}D) — Varni Holidays`,
    description: `${staticPkg.overview} Book with verified chauffeur, curated hotels, and authentic Gujarati meal guidance from Anand.`,
    alternates: { canonical: `${BASE_URL}/packages/${staticPkg.slug}` },
    openGraph: {
      title: `${staticPkg.title} | ${theme.name} Holiday Package`,
      description: staticPkg.overview,
      images: [{ url: theme.hero.image }],
    },
  };
}

export default async function PackageDetailPage({ params }: PackagePageProps) {
  const pkg = await getPublishedPackageBySlug(params.slug);
  if (pkg) {
    const jsonLd: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'TouristTrip',
      name: pkg.title,
      description: pkg.shortDescription || pkg.overview,
      touristType: pkg.suitableFor?.length > 0 ? pkg.suitableFor : undefined,
      url: `${BASE_URL}/packages/${pkg.slug}`,
      image: pkg.heroImageUrl || undefined,
      provider: {
        '@type': 'TravelAgency',
        name: 'Varni Holidays',
        url: BASE_URL,
      },
      ...(!pkg.isEnquiryOnly && typeof pkg.startingPrice === 'number' && pkg.startingPrice > 0
        ? {
            offers: {
              '@type': 'Offer',
              price: pkg.startingPrice,
              priceCurrency: pkg.currency || 'INR',
              availability: 'https://schema.org/InStock',
            },
          }
        : {}),
    };

    return (
      <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <UniversalPackageDetailView pkg={pkg} />
      </>
    );
  }

  const staticPkg = TOUR_PACKAGES_CATALOGUE.find((p) => p.slug === params.slug);
  if (!staticPkg) {
    notFound();
  }

  const theme = resolveDestinationTheme(staticPkg.destination);
  return <DestinationPackageView packageItem={staticPkg} theme={theme} />;
}
