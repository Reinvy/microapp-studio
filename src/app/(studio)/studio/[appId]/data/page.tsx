import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Link } from '@/components/ui/Link';
import { Pagination } from '@/components/ui/Pagination';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { cx } from '@/components/ui/cx';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import {
  getRecordManagementContext,
  listCollectionRecords,
  type CollectionRecordsPage,
} from '@/modules/records/server/data';
import { RecordsManager } from './RecordsManager.client';
import styles from './data.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.records.metaTitle,
  description: copy.records.metaDescription,
};

type SearchValue = string | string[] | undefined;

function firstValue(value: SearchValue): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

interface DataPageProps {
  params: Promise<{ appId: string }>;
  searchParams: Promise<Record<string, SearchValue>>;
}

export default async function DataPage({ params, searchParams }: DataPageProps) {
  const { appId } = await params;
  const queryParams = await searchParams;
  const user = await requireUserForPage(`/studio/${appId}/data`);
  const context = await getRecordManagementContext(user.id, appId);

  if (!context.ok) {
    if (context.code === 'NOT_FOUND') notFound();
    return (
      <div className={styles.page}>
        <ErrorState title={actionErrorMessage(context.code)} />
      </div>
    );
  }

  const data = context.data;
  const query = firstValue(queryParams.q).trim().slice(0, 200);
  const requestedCollection = firstValue(queryParams.collection);
  const collection =
    data.collections.find((item) => item.key === requestedCollection) ?? data.collections[0];
  const parsedPage = Number.parseInt(firstValue(queryParams.page), 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  let recordsPage: CollectionRecordsPage | null = null;
  if (collection) {
    const result = await listCollectionRecords(user.id, appId, {
      collectionKey: collection.key,
      query,
      page: requestedPage,
    });
    if (!result.ok) {
      return (
        <div className={styles.page}>
          <ErrorState title={actionErrorMessage(result.code)} />
        </div>
      );
    }
    recordsPage = result.data;
  }

  const buildHref = (page?: number): string => {
    const search = new URLSearchParams();
    if (collection) search.set('collection', collection.key);
    if (query) search.set('q', query);
    if (page && page > 1) search.set('page', String(page));
    const serialized = search.toString();
    return `/studio/${appId}/data${serialized ? `?${serialized}` : ''}`;
  };

  return (
    <div className={styles.page}>
      <Link href={`/studio/${data.appId}`} variant="subtle" className={styles.backLink}>
        <ArrowLeftIcon />
        <span>{copy.records.backToEditor}</span>
      </Link>

      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.records.title}</h1>
          <p className={styles.lead}>{data.name}</p>
        </div>
        <Badge tone={data.published ? 'published' : 'draft'}>
          {data.published ? copy.versions.publishedStatus : copy.versions.draftStatus}
        </Badge>
      </header>

      <p className={styles.sourceNote}>
        {data.published ? copy.records.sourcePublished : copy.records.sourceDraft}
      </p>

      {!collection ? (
        <EmptyState
          title={copy.records.noCollectionsTitle}
          description={copy.records.noCollectionsBody}
          action={
            <Link href={`/studio/${data.appId}`} variant="cta">
              {copy.records.backToEditor}
            </Link>
          }
        />
      ) : (
        <>
          <nav className={styles.tabs} aria-label={copy.records.tabsLabel}>
            {data.collections.map((item) => {
              const selected = item.key === collection.key;
              return (
                <Link
                  key={item.key}
                  href={`/studio/${appId}/data?collection=${encodeURIComponent(item.key)}`}
                  variant="subtle"
                  className={cx(styles.tab, selected && styles.tabActive)}
                  aria-current={selected ? 'page' : undefined}
                >
                  {item.name}
                </Link>
              );
            })}
          </nav>

          <div className={styles.toolbar}>
            <form
              method="get"
              action={`/studio/${appId}/data`}
              className={styles.searchForm}
              role="search"
            >
              <input type="hidden" name="collection" value={collection.key} />
              <div className={styles.searchField}>
                <Field id="record-search" label={copy.records.searchLabel}>
                  <Input id="record-search" name="q" type="search" defaultValue={query} />
                </Field>
              </div>
              <Button type="submit" variant="secondary">
                {copy.records.searchAction}
              </Button>
              {query ? (
                <Link
                  href={`/studio/${appId}/data?collection=${encodeURIComponent(collection.key)}`}
                  variant="inline"
                >
                  {copy.records.clearSearch}
                </Link>
              ) : null}
            </form>
            <a
              className={styles.exportLink}
              href={`/api/apps/${appId}/export/${collection.key}`}
              download
            >
              {copy.records.export}
            </a>
          </div>

          {recordsPage ? (
            <>
              <RecordsManager
                key={collection.key}
                appId={data.appId}
                collection={collection}
                records={recordsPage.items}
                total={recordsPage.total}
                query={query}
              />
              {recordsPage.totalPages > 1 ? (
                <Pagination
                  page={recordsPage.page}
                  totalPages={recordsPage.totalPages}
                  previousHref={
                    recordsPage.page > 1 ? buildHref(recordsPage.page - 1) : null
                  }
                  nextHref={
                    recordsPage.page < recordsPage.totalPages
                      ? buildHref(recordsPage.page + 1)
                      : null
                  }
                />
              ) : null}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
