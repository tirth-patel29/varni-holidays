import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/packages', '/packages/*', '/hotels', '/visa', '/travel-insurance', '/about', '/contact'],
        disallow: ['/admin/', '/employee/', '/quotation/', '/api/'],
      },
    ],
    sitemap: 'https://varnitours.com/sitemap.xml',
  };
}
