import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import KailashExperienceClient from "@/components/packages/KailashExperienceClient";
import { KAILASH_VARIANTS, type KailashVariantSlug } from "@/lib/data/kailashCatalog";
import { getUsdToInrExchangeRate } from "@/lib/pricing/exchange-rate";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const variant = KAILASH_VARIANTS[slug as KailashVariantSlug];
  if (!variant) {
    return { title: "Kailash Mansarovar Tours | Varni Holidays" };
  }
  return {
    title: `${variant.title} | Varni Holidays`,
    description: `${variant.durationLabel} — ${variant.routeSummary}. Starting from $${variant.startingPriceUsd.toLocaleString("en-US")} USD.`,
    alternates: {
      canonical: `https://www.varnitours.com/packages/kailash/${variant.slug}`,
    },
  };
}

export default async function KailashVariantPage({ params }: PageProps) {
  const { slug } = await params;
  if (!(slug in KAILASH_VARIANTS)) {
    notFound();
  }
  const rateCfg = await getUsdToInrExchangeRate();
  return (
    <KailashExperienceClient
      initialVariantSlug={slug as KailashVariantSlug}
      initialExchangeRate={rateCfg.rate}
    />
  );
}
