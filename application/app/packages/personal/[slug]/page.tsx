import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicPackageDetailWithSimilar } from '@/lib/packages/public-catalogue';
import PersonalPackageDetailView from '@/components/packages/PersonalPackageDetailView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const data = await getPublicPackageDetailWithSimilar(params.slug);
  if (!data) {
    return { title: 'Personal Tour Not Found | Varni Holidays' };
  }
  const pkg = data.package;
  const title = pkg.seo?.metaTitle || `${pkg.title} — Personal Holiday | Varni Holidays`;
  const description =
    pkg.seo?.metaDescription ||
    pkg.shortDescription ||
    `Private ${pkg.durationNights}N/${pkg.durationDays}D ${pkg.destination} holiday package customizable by Varni Holidays.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://www.varnitours.com/packages/personal/${pkg.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://www.varnitours.com/packages/personal/${pkg.slug}`,
      images: pkg.heroImageUrl ? [{ url: pkg.heroImageUrl }] : undefined,
    },
  };
}

export default async function PersonalPackageDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const data = await getPublicPackageDetailWithSimilar(params.slug);
  if (!data) {
    notFound();
  }

  return <PersonalPackageDetailView pkg={data.package} similarTours={data.similarTours} />;
}
