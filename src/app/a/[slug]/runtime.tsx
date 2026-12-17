import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicAppView } from '@/components/public-app/PublicAppView';
import { copy } from '@/lib/copy';
import { getPublishedRuntime } from '@/modules/apps/server/publish';
import { loadPublicRecords } from '@/modules/records/server/records';
import { submitPublicFormAction } from './actions';

export async function publishedPageMetadata(
  slug: string,
  pagePath?: string | null,
): Promise<Metadata> {
  const result = await getPublishedRuntime(slug, pagePath);
  if (!result.ok) {
    return {
      title: copy.publicApp.notFoundTitle,
      robots: { index: false, follow: false },
    };
  }
  return {
    title: result.data.page.title,
    robots: { index: false, follow: false },
  };
}

export async function renderPublishedPage(slug: string, pagePath?: string | null) {
  const result = await getPublishedRuntime(slug, pagePath);
  if (!result.ok) notFound();
  const records = await loadPublicRecords(result.data.appId);
  return (
    <PublicAppView
      slug={result.data.slug}
      document={result.data.document}
      page={result.data.page}
      recordsByCollection={records}
      submitAction={submitPublicFormAction}
    />
  );
}
