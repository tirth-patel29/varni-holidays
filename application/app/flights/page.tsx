import React from 'react';
import type { Metadata } from 'next';
import FlightSearchSection from '@/components/FlightSearchSection';

export const metadata: Metadata = {
  title: 'Book a Flight | Domestic & International Flight Desk — Varni Holidays',
  description:
    'Request curated domestic and international flight quotes with group fare optimization, multi-city routing, and 24/7 travel counselor support from Varni Holidays.',
  alternates: {
    canonical: '/flights',
  },
};

export default function FlightsPage() {
  return (
    <div className="w-full min-h-[70vh] py-6 sm:py-10 bg-surface">
      <div className="max-w-[1380px] mx-auto px-4 md:px-8 mb-4">
        <span className="text-xs font-bold text-secondary uppercase tracking-widest block mb-1">
          Varni Holidays Air Desk
        </span>
        <h1 className="font-headline text-3xl sm:text-4xl font-bold text-primary">
          Book a Flight
        </h1>
        <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
          One-way, round-trip, and multi-city airfare consultation with fare hold support, meal/seat preferences, and dedicated human assistance.
        </p>
      </div>
      <FlightSearchSection />
    </div>
  );
}
