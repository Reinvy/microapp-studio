'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useActionSideEffects } from '@/components/ui/use-action-side-effects.client';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { STUDIO_THEMES } from '@/modules/accounts/theme';
import type { StudioTheme } from '@/modules/accounts/theme';
import { deleteAccountAction, setStudioThemeAction, updateProfileAction } from './actions';
import styles from '../studio/studio.module.css';

export function UpdateProfileForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, null);
  useActionSideEffects(state);
  const fieldError = state && !state.ok ? state.fieldErrors?.name : undefined;
  const message =
    state?.ok === true
      ? copy.settings.profileSaved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED' && !fieldError
        ? actionErrorMessage(state.code)
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form action={formAction} noValidate className={styles.form}>
      <Field
        id="account-name"
        label={copy.settings.nameLabel}
        help={copy.settings.nameHelp}
        error={fieldError}
      >
        <Input name="name" defaultValue={initialName} maxLength={80} disabled={pending} />
      </Field>
      <div className={styles.formActions}>
        <Button type="submit" loading={pending} disabled={pending}>
          {copy.settings.saveProfile}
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

export function StudioThemeForm({ currentTheme }: { currentTheme: StudioTheme }) {
  const [state, formAction, pending] = useActionState(setStudioThemeAction, null);
  useActionSideEffects(state);
  const message =
    state?.ok === true
      ? copy.settings.themeSaved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED'
        ? actionErrorMessage(state.code)
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form action={formAction} className={styles.form}>
      <fieldset className={styles.radioGroup} disabled={pending}>
        <legend className={styles.srOnly}>{copy.settings.themeHeading}</legend>
        {STUDIO_THEMES.map((theme) => (
          <label key={theme} className={styles.radioOption}>
            <input
              type="radio"
              name="theme"
              value={theme}
              defaultChecked={currentTheme === theme}
              disabled={pending}
            />
            <span>{copy.settings.themeOptions[theme]}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.formActions}>
        <Button type="submit" loading={pending} disabled={pending}>
          {copy.settings.saveTheme}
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

export function DeleteAccountForm() {
  const [state, formAction, pending] = useActionState(deleteAccountAction, null);
  const fieldError = state && !state.ok ? state.fieldErrors?.confirmEmail : undefined;
  const message =
    state && !state.ok && state.code !== 'UNAUTHENTICATED' && !fieldError
      ? actionErrorMessage(state.code)
      : null;

  return (
    <form action={formAction} noValidate className={styles.form}>
      <Field
        id="delete-account-confirm"
        label={copy.settings.confirmEmailLabel}
        error={fieldError}
        required
      >
        <Input
          name="confirmEmail"
          type="email"
          required
          disabled={pending}
          autoComplete="off"
        />
      </Field>
      <div className={styles.formActions}>
        <Button type="submit" variant="destructive" loading={pending} disabled={pending}>
          {copy.settings.deleteAccount}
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
