'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useActionSideEffects } from '@/components/ui/use-action-side-effects.client';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { STUDIO_THEMES } from '@/modules/accounts/theme';
import type { StudioTheme } from '@/modules/accounts/theme';
import { deleteAccountAction, setPasswordAction, setStudioThemeAction, updateProfileAction } from './actions';
import styles from '../studio/studio.module.css';
import local from './settings.module.css';

export function UpdateProfileForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, null);
  const [dirty, setDirty] = useState(false);
  useActionSideEffects(state);
  const serverFieldError = state && !state.ok ? state.fieldErrors?.name : undefined;
  const fieldError = dirty ? undefined : serverFieldError;
  const message =
    state?.ok === true
      ? copy.settings.profileSaved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED' && !fieldError
        ? actionErrorMessage(state.code)
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form
      action={formAction}
      noValidate
      className={styles.form}
      onSubmitCapture={() => setDirty(false)}
    >
      <Field
        id="account-name"
        label={copy.settings.nameLabel}
        help={copy.settings.nameHelp}
        error={fieldError}
      >
        <Input
          name="name"
          defaultValue={initialName}
          maxLength={80}
          disabled={pending}
          onChange={() => setDirty(true)}
        />
      </Field>
      <p className={local.srOnly} role="status" aria-live="polite">
        {fieldError ?? ''}
      </p>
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
            <span className={local.optionLabel}>
              <span className={local.swatch} data-theme={theme} aria-hidden="true">
                <span className={local.swatchPanel}>
                  <span className={local.swatchPrimary} />
                  <span className={local.swatchLine} />
                </span>
              </span>
              <span>{copy.settings.themeOptions[theme]}</span>
            </span>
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

export function SetPasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, formAction, pending] = useActionState(setPasswordAction, null);
  useActionSideEffects(state);
  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const newPasswordError = fieldErrors.newPassword;
  const currentPasswordError = fieldErrors.currentPassword;
  const message =
    state?.ok === true
      ? copy.settings.passwordSaved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED' && !newPasswordError && !currentPasswordError
        ? (fieldErrors.form ?? actionErrorMessage(state.code))
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form action={formAction} noValidate className={styles.form}>
      {hasPassword ? (
        <Field
          id="account-current-password"
          label={copy.settings.passwordCurrentLabel}
          error={currentPasswordError}
          required
        >
          <Input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
            disabled={pending}
          />
        </Field>
      ) : null}
      <Field
        id="account-new-password"
        label={copy.settings.passwordNewLabel}
        help={hasPassword ? copy.settings.passwordChangeHelp : copy.settings.passwordSetHelp}
        error={newPasswordError}
        required
      >
        <Input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
          disabled={pending}
        />
      </Field>
      <p className={local.srOnly} role="status" aria-live="polite">
        {newPasswordError ?? currentPasswordError ?? ''}
      </p>
      <div className={styles.formActions}>
        <Button type="submit" loading={pending} disabled={pending}>
          {pending ? copy.settings.passwordSaving : copy.settings.passwordSave}
        </Button>
      </div>
      {message ? (
        <p
          className={cx(styles.feedback, isError && styles.feedbackError)}
          role={isError ? 'alert' : 'status'}
          aria-live="polite"
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function DeleteAccountForm({ expectedEmail }: { expectedEmail: string }) {
  const [state, formAction, pending] = useActionState(deleteAccountAction, null);
  const [confirmValue, setConfirmValue] = useState('');
  const [dirty, setDirty] = useState(false);
  useActionSideEffects(state);

  const matches = confirmValue.trim() === expectedEmail;
  const mismatchError = !matches && confirmValue.length > 0 ? copy.settings.emailMismatch : undefined;
  const serverFieldError =
    state && !state.ok && !dirty ? state.fieldErrors?.confirmEmail : undefined;
  const fieldError = mismatchError ?? serverFieldError;
  const message =
    state && !state.ok && state.code !== 'UNAUTHENTICATED' && !fieldError
      ? actionErrorMessage(state.code)
      : null;

  return (
    <form
      action={formAction}
      noValidate
      className={styles.form}
      onSubmitCapture={() => setDirty(false)}
    >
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
          value={confirmValue}
          onChange={(event) => {
            setConfirmValue(event.target.value);
            setDirty(true);
          }}
          disabled={pending}
          autoComplete="off"
        />
      </Field>
      <p className={local.srOnly} role="status" aria-live="polite">
        {fieldError ?? ''}
      </p>
      <div className={styles.formActions}>
        <Button
          type="submit"
          variant="destructive"
          loading={pending}
          disabled={pending || confirmValue.trim() !== expectedEmail}
        >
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
