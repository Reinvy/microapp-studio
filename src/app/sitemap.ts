import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo';
import { TEMPLATE_SLUGS } from '@/modules/templates/catalog';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    '/',
    '/templates',
    ...TEMPLATE_SLUGS.map((slug) => `/templates/${slug}`),
    '/privacy',
    '/terms',
  ];
  return paths.map((path) => ({ url: absoluteUrl(path) }));
}
