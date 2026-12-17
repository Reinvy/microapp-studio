'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useActionSideEffects } from '@/components/ui/use-action-side-effects.client';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { APP_THEMES } from '@/modules/accounts/theme';
import type { AppTheme } from '@/modules/accounts/theme';
import { deleteAppAction, renameAppAction, setAppThemeAction } from './actions';
import styles from '../../studio.module.css';

export function RenameAppForm({ appId, initialName }: { appId: string; initialName: string }) {
  const [state, formAction, pending] = useActionState(renameAppAction, null);
  useActionSideEffects(state);
  const fieldError = state && !state.ok ? state.fieldErrors?.name : undefined;
  const message =
    state?.ok === true
      ? copy.appSettings.saved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED' && !fieldError
        ? actionErrorMessage(state.code)
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form action={formAction} noValidate className={styles.form}>
      <input type="hidden" name="appId" value={appId} readOnly />
      <Field
        id="app-name"
        label={copy.appSettings.nameLabel}
        help={copy.appSettings.nameHelp}
        error={fieldError}
        required
      >
        <Input name="name" defaultValue={initialName} maxLength={80} required disabled={pending} />
      </Field>
      <div className={styles.formActions}>
        <Button type="submit" loading={pending} disabled={pending}>
          {copy.appSettings.saveName}
        </Button>
      </div>
      {message ? (
        <p
          className={cx(styles.feedback, isError && styles.feedbackError)}
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function AppThemeForm({
  appId,
  currentTheme,
}: {
  appId: string;
  currentTheme: AppTheme;
}) {
  const [state, formAction, pending] = useActionState(setAppThemeAction, null);
  useActionSideEffects(state);
  const message =
    state?.ok === true
      ? copy.appSettings.saved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED'
        ? actionErrorMessage(state.code)
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form action={formAction} className={styles.form}>
      <input type="hidden" name="appId" value={appId} readOnly />
      <fieldset className={styles.radioGroup} disabled={pending}>
        <legend className={styles.srOnly}>{copy.appSettings.themeHeading}</legend>
        {APP_THEMES.map((theme) => (
          <label key={theme} className={styles.radioOption}>
            <input
              type="radio"
              name="theme"
              value={theme}
              defaultChecked={currentTheme === theme}
              disabled={pending}
            />
            <span>{copy.studio.themeLabels[theme]}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.formActions}>
        <Button type="submit" loading={pending} disabled={pending}>
          {copy.appSettings.saveTheme}
        </Button>
      </div>
      {message ? (
        <p
          className={cx(styles.feedback, isError && styles.feedbackError)}
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function DeleteAppForm({ appId }: { appId: string }) {
  const [state, formAction, pending] = useActionState(deleteAppAction, null);
  const fieldError = state && !state.ok ? state.fieldErrors?.confirmName : undefined;
  const message =
    state && !state.ok && state.code !== 'UNAUTHENTICATED' && !fieldError
      ? actionErrorMessage(state.code)
      : null;

  return (
    <form action={formAction} noValidate className={styles.form}>
      <input type="hidden" name="appId" value={appId} readOnly />
      <Field
        id="delete-app-confirm"
        label={copy.appSettings.confirmNameLabel}
        error={fieldError}
        required
      >
        <Input name="confirmName" required disabled={pending} autoComplete="off" />
      </Field>
      <div className={styles.formActions}>
        <Button type="submit" variant="destructive" loading={pending} disabled={pending}>
          {copy.appSettings.deleteAction}
        </Button>
      </div>
      {message ? (
        <p className={cx(styles.feedback, styles.feedbackError)} role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
    </form>
  );
}
