import type { Metadata } from 'next';
import { publishedPageMetadata, renderPublishedPage } from './runtime';

export const dynamic = 'force-dynamic';

interface PublicAppPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PublicAppPageProps): Promise<Metadata> {
  const { slug } = await params;
  return publishedPageMetadata(slug);
}

export default async function PublicAppPage({ params }: PublicAppPageProps) {
  const { slug } = await params;
  return renderPublishedPage(slug);
}
