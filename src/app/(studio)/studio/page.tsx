import type { Metadata } from 'next';
import { AppList } from '@/components/studio/AppList.client';
import type { AppListItemData } from '@/components/studio/AppList.client';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Link } from '@/components/ui/Link';
import { PlusIcon } from '@/components/ui/icons';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { MAX_APPS_PER_ACCOUNT, listApps } from '@/modules/apps/server/apps';
import styles from './studio.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.studio.metaTitle,
  description: copy.studio.metaDescription,
};

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export default async function StudioPage() {
  const user = await requireUserForPage('/studio');
  const result = await listApps(user.id);

  if (!result.ok) {
    return (
      <div className={styles.page}>
        <ErrorState
          headingLevel={1}
          title={copy.errors.boundary.title}
          description={actionErrorMessage(result.code)}
          action={
            <Link href="/studio" variant="cta">
              {copy.common.retry}
            </Link>
          }
        />
      </div>
    );
  }

  const apps: AppListItemData[] = result.data.map((item) => {
    const extra = item as typeof item & { pageCount?: number; componentCount?: number };
    return {
      id: item.id,
      name: item.name,
      slug: item.slug,
      status: item.status,
      theme: String(item.theme),
      recordCount: item.recordCount,
      createdAt: toIsoString(item.createdAt),
      updatedAt: toIsoString(item.updatedAt),
      ...(extra.pageCount !== undefined ? { pageCount: extra.pageCount } : {}),
      ...(extra.componentCount !== undefined ? { componentCount: extra.componentCount } : {}),
    };
  });

  const publishedCount = apps.filter((app) => app.status === 'published').length;
  const draftCount = apps.length - publishedCount;
  const totalRecords = apps.reduce((sum, app) => sum + app.recordCount, 0);
  const limitReached = apps.length >= MAX_APPS_PER_ACCOUNT;

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.studio.title}</h1>
          <p className={styles.lead}>{copy.studio.intro}</p>
        </div>
        <div className={styles.headerActions}>
          {limitReached ? (
            <div className={styles.headerActionGroup}>
              <Button type="button" disabled aria-describedby="studio-app-limit-note">
                {copy.studio.limitButton}
              </Button>
              <p id="studio-app-limit-note" className={styles.limitNotice}>
                {copy.studio.limitBody}
              </p>
            </div>
          ) : (
            <Link href="/studio/new" variant="cta">
              <PlusIcon size={18} aria-hidden="true" />
              <span>{copy.studio.newApp}</span>
            </Link>
          )}
        </div>
      </header>

      {apps.length > 0 ? (
        <>
          <dl className={styles.summaryStrip}>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>{copy.dashboard.summaryTotal}</dt>
              <dd className={styles.summaryValue}>{apps.length}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>{copy.dashboard.summaryPublished}</dt>
              <dd className={styles.summaryValue}>{publishedCount}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>{copy.dashboard.summaryDraft}</dt>
              <dd className={styles.summaryValue}>{draftCount}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt className={styles.summaryLabel}>{copy.dashboard.summaryRecords}</dt>
              <dd className={styles.summaryValue}>{totalRecords}</dd>
            </div>
          </dl>
          <AppList apps={apps} />
        </>
      ) : (
        <EmptyState
          title={copy.studio.emptyTitle}
          description={copy.studio.emptyBody}
          action={
            <Link href="/studio/new" variant="cta">
              {copy.studio.emptyAction}
            </Link>
          }
        />
      )}
    </div>
  );
}
