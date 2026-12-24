import type { Metadata } from 'next';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { loadStudioThemePreference } from '@/modules/accounts/server/accounts';
import { accountHasPassword } from '@/modules/accounts/server/password';
import {
  DeleteAccountForm,
  SetPasswordForm,
  StudioThemeForm,
  UpdateProfileForm,
} from './AccountForms.client';
import { signOutAction } from './actions';
import styles from '../studio/studio.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.settings.metaTitle,
  description: copy.settings.metaDescription,
};

export default async function SettingsPage() {
  const user = await requireUserForPage('/settings');
  const studioTheme = await loadStudioThemePreference(user.id);
  const hasPassword = await accountHasPassword(user.id);

  return (
    <div className={styles.settingsPage}>
      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.settings.title}</h1>
        </div>
      </header>

      <section className={styles.settingsSection} aria-labelledby="profile-heading">
        <h2 id="profile-heading" className={styles.sectionTitle}>
          {copy.settings.profileHeading}
        </h2>
        <div className={styles.infoRow}>
          <span className={styles.templateMeta}>{copy.settings.emailLabel}</span>
          <span className={styles.monoValue}>{user.email}</span>
        </div>
        <UpdateProfileForm initialName={user.name} />
      </section>

      <section className={styles.settingsSection} aria-labelledby="studio-theme-heading">
        <h2 id="studio-theme-heading" className={styles.sectionTitle}>
          {copy.settings.themeHeading}
        </h2>
        <p className={styles.settingsText}>{copy.settings.themeHelp}</p>
        <StudioThemeForm currentTheme={studioTheme} />
      </section>

      <section className={styles.settingsSection} aria-labelledby="password-heading">
        <h2 id="password-heading" className={styles.sectionTitle}>
          {copy.settings.passwordHeading}
        </h2>
        <p className={styles.settingsText}>
          {hasPassword ? copy.settings.passwordChangeHelp : copy.settings.passwordSetHelp}
        </p>
        <SetPasswordForm hasPassword={hasPassword} />
      </section>

      <section className={styles.settingsSection} aria-labelledby="session-heading">
        <h2 id="session-heading" className={styles.sectionTitle}>
          {copy.settings.sessionHeading}
        </h2>
        <form action={signOutAction} className={styles.actionForm}>
          <Button type="submit" variant="secondary">
            {copy.settings.signOut}
          </Button>
        </form>
      </section>

      <section
        className={`${styles.settingsSection} ${styles.dangerSection}`}
        aria-labelledby="account-danger-heading"
      >
        <h2 id="account-danger-heading" className={styles.sectionTitle}>
          {copy.settings.dangerHeading}
        </h2>
        <p className={styles.settingsText}>{copy.settings.dangerBody}</p>
        <DeleteAccountForm expectedEmail={user.email} />
      </section>
    </div>
  );
}
