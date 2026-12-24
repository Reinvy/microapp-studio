import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Link } from '@/components/ui/Link';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy, interpolate } from '@/lib/copy';
import { formatDateTime } from '@/lib/format';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { listVersions } from '@/modules/apps/server/publish';
import { RestoreVersionButton, UnpublishControl } from './VersionActions.client';
import styles from './versions.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.versions.metaTitle,
  description: copy.versions.intro,
};

interface VersionsPageProps {
  params: Promise<{ appId: string }>;
}

export default async function VersionsPage({ params }: VersionsPageProps) {
  const { appId } = await params;
  const user = await requireUserForPage(`/studio/${appId}/versions`);
  const result = await listVersions(user.id, appId);

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') notFound();
    return (
      <div className={styles.page}>
        <ErrorState
          title={copy.versions.title}
          description={actionErrorMessage(result.code)}
          action={
            <Link href={`/studio/${appId}/versions`} variant="ctaSecondary">
              {copy.common.retry}
            </Link>
          }
        />
      </div>
    );
  }

  const data = result.data;
  const published =
    data.status === 'published' && data.slug !== null && data.publishedVersionId !== null;
  const publicPath = published && data.slug ? `/a/${data.slug}` : null;

  return (
    <div className={styles.page}>
      <Link href={`/studio/${data.appId}`} variant="subtle" className={styles.backLink}>
        <ArrowLeftIcon />
        <span>{copy.versions.backToEditor}</span>
      </Link>

      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.versions.title}</h1>
          <p className={styles.lead}>{data.name}</p>
        </div>
        <Badge tone={published ? 'published' : 'draft'}>
          {published ? copy.versions.publishedStatus : copy.versions.draftStatus}
        </Badge>
      </header>

      <section className={styles.statusSection} aria-labelledby="versions-status-heading">
        <h2 id="versions-status-heading" className={styles.sectionTitle}>
          {copy.versions.unpublishHeading}
        </h2>
        <p className={styles.intro}>
          {published ? copy.versions.publishedStatus : copy.versions.draftStatus}
        </p>
        <div className={styles.statusActions}>
          <UnpublishControl appId={data.appId} published={published} />
          {publicPath ? (
            <Link
              href={publicPath}
              variant="ctaSecondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy.versions.openApp}
            </Link>
          ) : (
            <Link href={`/studio/${data.appId}`} variant="ctaSecondary">
              {copy.editor.publish}
            </Link>
          )}
        </div>
      </section>

      <section className={styles.listSection} aria-labelledby="versions-list-heading">
        <div className={styles.sectionHeader}>
          <h2 id="versions-list-heading" className={styles.sectionTitle}>
            {copy.versions.listHeading}
          </h2>
          <p className={styles.intro}>{copy.versions.intro}</p>
        </div>

        {data.versions.length === 0 ? (
          <EmptyState
            title={copy.versions.emptyTitle}
            description={copy.versions.emptyBody}
            action={
              <Link href={`/studio/${data.appId}`} variant="cta">
                {copy.versions.backToEditor}
              </Link>
            }
          />
        ) : (
          <ol className={styles.versionList}>
            {data.versions.map((version) => {
              const headingId = `version-heading-${version.id}`;
              return (
                <li key={version.id} className={styles.versionItem}>
                  <div className={styles.versionTop}>
                    <h3 id={headingId} className={styles.versionTitle}>
                      {interpolate(copy.versions.versionLabel, { version: version.version })}
                    </h3>
                    {version.isCurrent ? (
                      <Badge tone="published">{copy.versions.currentBadge}</Badge>
                    ) : null}
                  </div>
                  <p className={styles.versionMeta}>
                    <span>
                      {interpolate(copy.versions.createdLabel, {
                        date: formatDateTime(version.createdAt),
                      })}
                    </span>
                    <span>
                      {interpolate(copy.versions.pagesLabel, { count: version.pageCount })}
                    </span>
                  </p>
                  <div className={styles.versionActions}>
                    <RestoreVersionButton
                      appId={data.appId}
                      versionId={version.id}
                      versionNumber={version.version}
                      headingId={headingId}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {data.versions.length > 0 ? (
          <p className={styles.note}>{copy.versions.noDelete}</p>
        ) : null}
      </section>
    </div>
  );
}
