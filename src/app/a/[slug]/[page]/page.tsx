import type { Metadata } from 'next';
import { publishedPageMetadata, renderPublishedPage } from '../runtime';

export const dynamic = 'force-dynamic';

interface PublicAppSubPageProps {
  params: Promise<{ slug: string; page: string }>;
}

export async function generateMetadata({ params }: PublicAppSubPageProps): Promise<Metadata> {
  const { slug, page } = await params;
  return publishedPageMetadata(slug, page);
}

export default async function PublicAppSubPage({ params }: PublicAppSubPageProps) {
  const { slug, page } = await params;
  return renderPublishedPage(slug, page);
}
