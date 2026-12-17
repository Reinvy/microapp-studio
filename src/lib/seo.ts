import type { Metadata } from 'next';
import { getEnv } from '@/lib/env';
import { copy } from '@/lib/copy';

export function siteBaseUrl(): string {
  return getEnv().APP_URL.replace(/\/+$/g, '');
}

export function absoluteUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${siteBaseUrl()}${normalized}`;
}

export interface PublicMetadataInput {
  path: string;
  title: string;
  description: string;
}

export function publicPageMetadata({
  path,
  title,
  description,
}: PublicMetadataInput): Metadata {
  const url = absoluteUrl(path);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: copy.brand.name,
      locale: 'id_ID',
      type: 'website',
    },
    robots: { index: true, follow: true },
  };
}
