'use client';

import { useActionState, useState } from 'react';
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
import local from './app-settings.module.css';

export function RenameAppForm({ appId, initialName }: { appId: string; initialName: string }) {
  const [state, formAction, pending] = useActionState(renameAppAction, null);
  const [dirty, setDirty] = useState(false);
  useActionSideEffects(state);
  const serverFieldError = state && !state.ok ? state.fieldErrors?.name : undefined;
  const fieldError = dirty ? undefined : serverFieldError;
  const message =
    state?.ok === true
      ? copy.appSettings.saved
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
      <input type="hidden" name="appId" value={appId} readOnly />
      <Field
        id="app-name"
        label={copy.appSettings.nameLabel}
        help={copy.appSettings.nameHelp}
        error={fieldError}
        required
      >
        <Input
          name="name"
          defaultValue={initialName}
          maxLength={80}
          required
          disabled={pending}
          onChange={() => setDirty(true)}
        />
      </Field>
      <p className={local.srOnly} role="status" aria-live="polite">
        {fieldError ?? ''}
      </p>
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
  draftRevision,
}: {
  appId: string;
  currentTheme: AppTheme;
  draftRevision: number;
}) {
  const [state, formAction, pending] = useActionState(setAppThemeAction, null);
  useActionSideEffects(state);
  const fieldError = state && !state.ok ? state.fieldErrors?.theme : undefined;
  const message =
    state?.ok === true
      ? copy.appSettings.saved
      : state && !state.ok && state.code !== 'UNAUTHENTICATED'
        ? fieldError ?? actionErrorMessage(state.code)
        : null;
  const isError = Boolean(state && !state.ok && message);

  return (
    <form action={formAction} className={styles.form}>
      <input type="hidden" name="appId" value={appId} readOnly />
      <input type="hidden" name="expectedRevision" value={draftRevision} readOnly />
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
            <span className={local.optionLabel}>
              <span className={local.swatch} data-theme={theme} aria-hidden="true">
                <span className={local.swatchPanel}>
                  <span className={local.swatchPrimary} />
                  <span className={local.swatchLine} />
                </span>
              </span>
              <span>{copy.studio.themeLabels[theme]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className={local.srOnly} role="status" aria-live="polite">
        {fieldError ?? ''}
      </p>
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

export function DeleteAppForm({ appId, expectedName }: { appId: string; expectedName: string }) {
  const [state, formAction, pending] = useActionState(deleteAppAction, null);
  const [confirmValue, setConfirmValue] = useState('');
  const [dirty, setDirty] = useState(false);
  useActionSideEffects(state);

  const matches = confirmValue.trim() === expectedName;
  const mismatchError = !matches && confirmValue.length > 0 ? copy.appSettings.deleteMismatch : undefined;
  const serverFieldError =
    state && !state.ok && !dirty ? state.fieldErrors?.confirmName : undefined;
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
      <input type="hidden" name="appId" value={appId} readOnly />
      <Field
        id="delete-app-confirm"
        label={copy.appSettings.confirmNameLabel}
        error={fieldError}
        required
      >
        <Input
          name="confirmName"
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
          disabled={pending || confirmValue.trim() !== expectedName}
        >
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
