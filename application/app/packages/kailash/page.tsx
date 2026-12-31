import React from "react";
import type { Metadata } from "next";
import KailashExperienceClient from "@/components/packages/KailashExperienceClient";

export const metadata: Metadata = {
  title: "Sacred Kailash Mansarovar Yatra 2027 — NRI Special | Varni Holidays",
  description:
    "Explore 2027 Mount Kailash & Lake Mansarovar Yatra packages via Lhasa, Everest Base Camp, Kathmandu, and China Sky Train with official Tibet permits and verified pricing.",
  alternates: {
    canonical: "https://www.varnitours.com/packages/kailash",
  },
  openGraph: {
    title: "Sacred Kailash Mansarovar Yatra 2027 | Varni Holidays",
    description:
      "4 sacred Kailash routes, 11 fixed 2027 departures, Everest Base Camp & China Sky Train options for NRI and foreign passport holders.",
    url: "https://www.varnitours.com/packages/kailash",
  },
};

export default function KailashPackagesPage() {
  return <KailashExperienceClient />;
}
