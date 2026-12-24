import type { MetadataRoute } from 'next';
import { siteBaseUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/studio', '/api', '/a'],
      },
    ],
    sitemap: `${siteBaseUrl()}/sitemap.xml`,
  };
}
