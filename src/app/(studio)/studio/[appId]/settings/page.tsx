import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CopyUrlButton } from '@/components/studio/CopyUrlButton.client';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/ErrorState';
import { Link } from '@/components/ui/Link';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { getAppSettings } from '@/modules/apps/server/apps';
import { AppThemeForm, DeleteAppForm, RenameAppForm } from './AppSettingsForms.client';
import styles from '../../studio.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.appSettings.metaTitle,
  description: copy.appSettings.metaDescription,
};

interface AppSettingsPageProps {
  params: Promise<{ appId: string }>;
}

export default async function AppSettingsPage({ params }: AppSettingsPageProps) {
  const { appId } = await params;
  const user = await requireUserForPage(`/studio/${appId}/settings`);
  const result = await getAppSettings(user.id, appId);

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') notFound();
    return (
      <div className={styles.settingsPage}>
        <ErrorState
          title={copy.appSettings.title}
          description={actionErrorMessage(result.code)}
          action={
            <Link href={`/studio/${appId}/settings`} variant="ctaSecondary">
              {copy.common.retry}
            </Link>
          }
        />
      </div>
    );
  }

  const app = result.data;
  const publicUrl =
    app.status === 'published' && app.slug
      ? `${getEnv().APP_URL.replace(/\/+$/, '')}/a/${app.slug}`
      : null;

  return (
    <div className={styles.settingsPage}>
      <Link href={`/studio/${app.id}`} variant="subtle" className={styles.backLink}>
        <ArrowLeftIcon />
        <span>{copy.appSettings.backToEditor}</span>
      </Link>
      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.appSettings.title}</h1>
          <p className={styles.lead}>{app.name}</p>
        </div>
      </header>

      <section className={styles.settingsSection} aria-labelledby="app-details-heading">
        <h2 id="app-details-heading" className={styles.sectionTitle}>
          {copy.appSettings.detailsHeading}
        </h2>
        <RenameAppForm appId={app.id} initialName={app.name} />
      </section>

      <section className={styles.settingsSection} aria-labelledby="app-theme-heading">
        <h2 id="app-theme-heading" className={styles.sectionTitle}>
          {copy.appSettings.themeHeading}
        </h2>
        <p className={styles.settingsText}>{copy.appSettings.themeHelp}</p>
        <AppThemeForm
          appId={app.id}
          currentTheme={app.theme}
          draftRevision={app.draftRevision}
        />
      </section>

      <section className={styles.settingsSection} aria-labelledby="app-public-url-heading">
        <h2 id="app-public-url-heading" className={styles.sectionTitle}>
          {copy.appSettings.publicUrlHeading}
        </h2>
        {publicUrl ? (
          <div className={styles.urlRow}>
            <code className={styles.monoValue}>{publicUrl}</code>
            <CopyUrlButton url={publicUrl} />
          </div>
        ) : (
          <p className={styles.mutedText}>{copy.appSettings.publicUrlEmpty}</p>
        )}
        <p className={styles.mutedText}>
          <Link href={`/studio/${app.id}/versions`} variant="inline">
            {copy.appSettings.versionsLink}
          </Link>
        </p>
      </section>

      <section
        className={`${styles.settingsSection} ${styles.dangerSection}`}
        aria-labelledby="app-danger-heading"
      >
        <h2 id="app-danger-heading" className={styles.sectionTitle}>
          {copy.appSettings.dangerHeading}
        </h2>
        <p className={styles.settingsText}>{copy.appSettings.dangerBody}</p>
        <DeleteAppForm appId={app.id} expectedName={app.name} />
      </section>
    </div>
  );
}
