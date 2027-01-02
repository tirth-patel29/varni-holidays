import React from 'react';
import type { Metadata } from 'next';
import AyodhyaPackageConfigurator from '@/components/packages/AyodhyaPackageConfigurator';

export const metadata: Metadata = {
  title: 'Sacred Ayodhya & Varanasi Journey (3N/4D) — Ayodhya Ram Mandir & Kashi Tour | Varni Holidays',
  description:
    'Book the 3 Nights / 4 Days Ayodhya Prayagraj Varanasi Package with 4-star hotels, MAP meals, Chhapaiya & Triveni Sangam transfers, and private AC vehicle.',
  keywords: [
    'Ayodhya Varanasi Tour Package',
    'Ayodhya Ram Mandir Tour',
    'Varanasi Ganga Aarti Tour',
    'Ayodhya Prayagraj Varanasi Package',
  ],
  alternates: {
    canonical: 'https://www.varnitours.com/packages/ayodhya-varanasi-3n4d',
  },
  openGraph: {
    title: 'Sacred Ayodhya & Varanasi Journey (3N/4D) | Varni Holidays',
    description:
      'Ayodhya (1N) & Varanasi (2N) via Chhapaiya and Prayagraj with 4-star MAP stays and private AC car starting from ₹23,600 per person (2 adults).',
    url: 'https://www.varnitours.com/packages/ayodhya-varanasi-3n4d',
    images: [{ url: '/images/packages/ayodhya/ram-mandir-ayodhya.jpg' }],
  },
};

export default function AyodhyaPackagePage() {
  return <AyodhyaPackageConfigurator />;
}
