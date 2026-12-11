import React from 'react';
import { Metadata } from 'next';
import CustomizedTripBuilder from '@/components/packages/CustomizedTripBuilder';

export const metadata: Metadata = {
  title: 'Customized Trip Builder — Plan a Tailor-Made Holiday | Varni Holidays',
  description:
    'Design your bespoke India or international holiday in 7 steps — choose destinations, dates, travellers, budget, hotel tier, and activities.',
  alternates: {
    canonical: 'https://www.varnitours.com/packages/customized',
  },
};

export default function CustomizedToursPage() {
  return <CustomizedTripBuilder />;
}
