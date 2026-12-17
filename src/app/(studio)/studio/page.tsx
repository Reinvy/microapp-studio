import type { Metadata } from 'next';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Link } from '@/components/ui/Link';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy, interpolate } from '@/lib/copy';
import { formatDateTime } from '@/lib/format';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { MAX_APPS_PER_ACCOUNT, listApps } from '@/modules/apps/server/apps';
import styles from './studio.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.studio.metaTitle,
  description: copy.studio.metaDescription,
};

export default async function StudioPage() {
  const user = await requireUserForPage('/studio');
  const result = await listApps(user.id);

  if (!result.ok) {
    return (
      <div className={styles.page}>
        <ErrorState title={actionErrorMessage(result.code)} />
      </div>
    );
  }

  const apps = result.data;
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
            <>
              <Button disabled>{copy.studio.limitButton}</Button>
              <p className={styles.limitNotice}>{copy.studio.limitBody}</p>
            </>
          ) : (
            <Link href="/studio/new" variant="cta">
              {copy.studio.newApp}
            </Link>
          )}
        </div>
      </header>

      {apps.length === 0 ? (
        <EmptyState
          title={copy.studio.emptyTitle}
          description={copy.studio.emptyBody}
          action={
            <Link href="/studio/new" variant="cta">
              {copy.studio.emptyAction}
            </Link>
          }
        />
      ) : (
        <ul className={styles.appList} aria-label={copy.studio.listLabel}>
          {apps.map((app) => (
            <li key={app.id} className={styles.appItem}>
              <div className={styles.appItemTop}>
                <h2 className={styles.appName}>
                  <Link href={`/studio/${app.id}`} variant="inline">
                    {app.name}
                  </Link>
                </h2>
                <div className={styles.badgeRow}>
                  <Badge tone={app.status === 'published' ? 'published' : 'draft'}>
                    {app.status === 'published'
                      ? copy.studio.statusPublished
                      : copy.studio.statusDraft}
                  </Badge>
                </div>
              </div>
              <p className={styles.appMeta}>
                <span>{copy.studio.themeLabels[app.theme]}</span>
                <span>{interpolate(copy.studio.recordsCount, { count: app.recordCount })}</span>
                <span>
                  {interpolate(copy.studio.updatedAt, { date: formatDateTime(app.updatedAt) })}
                </span>
              </p>
              <div className={styles.appActions}>
                <Link href={`/studio/${app.id}`} variant="inline">
                  {copy.studio.openEditor}
                </Link>
                <Link href={`/studio/${app.id}/data`} variant="subtle">
                  {copy.studio.dataLink}
                </Link>
                <Link href={`/studio/${app.id}/settings`} variant="subtle">
                  {copy.studio.settingsLink}
                </Link>
                {app.status === 'published' && app.slug ? (
                  <Link href={`/a/${app.slug}`} variant="subtle">
                    {copy.studio.openPublic}
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
