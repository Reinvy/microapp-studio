import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicAppView } from '@/components/public-app/PublicAppView';
import { copy } from '@/lib/copy';
import { validateDocument } from '@/modules/apps/document';
import type { AppDocumentV2, PageV2 } from '@/modules/apps/document';
import { getPublishedRuntime } from '@/modules/apps/server/publish';
import { loadPublicPageData } from '@/modules/records/server/public-read';
import { submitPublicFormAction } from './actions';

const NOT_FOUND_METADATA: Metadata = {
  title: { absolute: copy.publicApp.notFoundTitle },
  robots: { index: false, follow: false },
};

function resolveRuntimePage(
  doc: AppDocumentV2,
  fallbackPageId: string | undefined,
  pagePath?: string | null,
): PageV2 | undefined {
  if (pagePath !== undefined && pagePath !== null) {
    return doc.pages.find((candidate) => candidate.path === pagePath);
  }
  return (
    doc.pages.find((candidate) => candidate.path === '') ??
    doc.pages[0] ??
    doc.pages.find((candidate) => candidate.id === fallbackPageId)
  );
}

export async function publishedPageMetadata(
  slug: string,
  pagePath?: string | null,
): Promise<Metadata> {
  const result = await getPublishedRuntime(slug, pagePath);
  if (!result.ok) return NOT_FOUND_METADATA;
  const normalized = validateDocument(result.data.document);
  if (!normalized.ok) return NOT_FOUND_METADATA;
  const doc = normalized.document;
  const page = resolveRuntimePage(doc, result.data.page?.id, pagePath);
  if (!page) return NOT_FOUND_METADATA;

  const label = page.title || copy.render.untitledPage;
  return {
    title: { absolute: `${label} — ${copy.meta.siteName}` },
    ...(page.seoDescription ? { description: page.seoDescription } : {}),
    robots: { index: false, follow: false },
  };
}

export async function renderPublishedPage(slug: string, pagePath?: string | null) {
  const result = await getPublishedRuntime(slug, pagePath);
  if (!result.ok) notFound();
  const normalized = validateDocument(result.data.document);
  if (!normalized.ok) notFound();
  const doc = normalized.document;
  const page = resolveRuntimePage(doc, result.data.page?.id, pagePath);
  if (!page) notFound();

  const { recordsByNode, countsByCollection } = await loadPublicPageData(
    result.data.appId,
    doc,
    page,
  );

  return (
    <PublicAppView
      slug={result.data.slug}
      document={doc}
      page={page}
      recordsByNode={recordsByNode}
      countsByCollection={countsByCollection}
      submitAction={submitPublicFormAction}
    />
  );
}
