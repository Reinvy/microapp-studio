'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import type { ActionResult } from '@/lib/errors';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { loginAction, signInAction, signUpAction } from './actions';
import styles from './login.module.css';

export interface LoginFormProps {
  nextPath: string;
}

type AuthMode = 'signin' | 'signup';

function generalErrorFor(
  state: ActionResult<null> | null,
  fieldNames: readonly string[],
): string | undefined {
  if (!state || state.ok) return undefined;
  const fieldErrors = state.fieldErrors ?? {};
  if (fieldNames.some((name) => Boolean(fieldErrors[name]))) return undefined;
  return fieldErrors.form ?? actionErrorMessage(state.code);
}

function PasswordForm({
  mode,
  nextPath,
}: {
  mode: AuthMode;
  nextPath: string;
}) {
  const action = mode === 'signin' ? signInAction : signUpAction;
  const [state, formAction, pending] = useActionState(action, null);
  const [showPassword, setShowPassword] = useState(false);
  const [nameValue, setNameValue] = useState('');
  const [emailValue, setEmailValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const emailError = fieldErrors.email;
  const passwordError = fieldErrors.password;
  const nameError = mode === 'signup' ? fieldErrors.name : undefined;
  const generalError = generalErrorFor(
    state,
    mode === 'signup' ? ['email', 'password', 'name'] : ['email', 'password'],
  );

  const announcement = generalError ?? emailError ?? passwordError ?? nameError ?? '';

  useEffect(() => {
    if (!state || state.ok) return;
    const errors = state.fieldErrors ?? {};
    if (errors.name && nameRef.current) nameRef.current.focus();
    else if (errors.email && emailRef.current) emailRef.current.focus();
    else if (errors.password && passwordRef.current) passwordRef.current.focus();
  }, [state]);

  const prefix = mode === 'signin' ? 'signin' : 'signup';
  const submitLabel =
    mode === 'signin'
      ? pending
        ? copy.passwordAuth.signInSubmitting
        : copy.passwordAuth.signInSubmit
      : pending
        ? copy.passwordAuth.signUpSubmitting
        : copy.passwordAuth.signUpSubmit;

  return (
    <div className={styles.formWrap}>
      <div className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {generalError ? (
        <Callout tone="warning" label={mode === 'signin' ? copy.passwordAuth.signInTitle : copy.passwordAuth.signUpTitle}>
          {generalError}
        </Callout>
      ) : null}

      <form action={formAction} noValidate className={styles.form}>
        <input type="hidden" name="next" value={nextPath} readOnly />

        {mode === 'signup' ? (
          <Field
            id={`${prefix}-name`}
            label={copy.passwordAuth.nameLabel}
            error={nameError}
          >
            <Input
              ref={nameRef}
              name="name"
              type="text"
              autoComplete="name"
              maxLength={80}
              placeholder={copy.passwordAuth.namePlaceholder}
              value={nameValue}
              onChange={(event) => setNameValue(event.target.value)}
              disabled={pending}
            />
          </Field>
        ) : null}

        <Field
          id={`${prefix}-email`}
          label={copy.passwordAuth.emailLabel}
          help={copy.passwordAuth.emailHelp}
          error={emailError}
          required
        >
          <Input
            ref={emailRef}
            name="email"
            type="email"
            autoComplete="email"
            placeholder={copy.passwordAuth.emailPlaceholder}
            value={emailValue}
            onChange={(event) => setEmailValue(event.target.value)}
            required
            disabled={pending}
          />
        </Field>

        <div className={styles.passwordGroup}>
          <Field
            id={`${prefix}-password`}
            label={copy.passwordAuth.passwordLabel}
            help={mode === 'signup' ? copy.passwordAuth.newPasswordHelp : undefined}
            error={passwordError}
            required
          >
            <Input
              ref={passwordRef}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder={
                mode === 'signin' ? undefined : copy.passwordAuth.passwordPlaceholder
              }
              value={passwordValue}
              onChange={(event) => setPasswordValue(event.target.value)}
              minLength={mode === 'signup' ? 8 : undefined}
              maxLength={128}
              required
              disabled={pending}
            />
          </Field>
          <button
            type="button"
            className={styles.passwordToggle}
            aria-pressed={showPassword}
            aria-label={
              showPassword ? copy.passwordAuth.hidePassword : copy.passwordAuth.showPassword
            }
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? copy.passwordAuth.hidePassword : copy.passwordAuth.showPassword}
          </button>
        </div>

        <div className={styles.actions}>
          <Button type="submit" loading={pending} disabled={pending}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

function MagicLinkForm({ nextPath }: { nextPath: string }) {
  const [state, formAction, pending] = useActionState(loginAction, null);
  const emailRef = useRef<HTMLInputElement>(null);
  const success = state?.ok === true;
  const fieldError = state && !state.ok ? state.fieldErrors?.email : undefined;
  const generalError =
    state && !state.ok && !fieldError
      ? (state.fieldErrors?.form ?? actionErrorMessage(state.code))
      : undefined;

  const announcement = success
    ? copy.passwordAuth.magicLinkSuccessBody
    : fieldError
      ? fieldError
      : (generalError ?? '');

  useEffect(() => {
    if (state && !state.ok) {
      emailRef.current?.focus();
    }
  }, [state]);

  return (
    <div className={styles.formWrap}>
      <div className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {success ? (
        <Callout tone="success" title={copy.passwordAuth.magicLinkSuccessTitle}>
          {copy.passwordAuth.magicLinkSuccessBody}
        </Callout>
      ) : null}
      {generalError ? (
        <Callout tone="warning" label={copy.passwordAuth.magicLinkAlertTitle}>
          {generalError}
        </Callout>
      ) : null}

      <form action={formAction} noValidate className={styles.magicForm}>
        <input type="hidden" name="next" value={nextPath} readOnly />
        <Field
          id="login-email"
          label={copy.passwordAuth.emailLabel}
          help={copy.passwordAuth.magicLinkHelp}
          error={fieldError}
          required
        >
          <Input
            ref={emailRef}
            name="email"
            type="email"
            autoComplete="email"
            placeholder={copy.passwordAuth.emailPlaceholder}
            required
            disabled={pending}
          />
        </Field>
        <div className={styles.actions}>
          <Button
            type="submit"
            variant={success ? 'secondary' : 'primary'}
            loading={pending}
            disabled={pending}
          >
            {pending
              ? copy.passwordAuth.magicLinkSubmitting
              : success
                ? copy.passwordAuth.magicLinkResend
                : copy.passwordAuth.magicLinkSubmit}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [showMagicLink, setShowMagicLink] = useState(false);

  return (
    <div className={styles.formWrap}>
      <div className={styles.tabs} role="group" aria-label={copy.passwordAuth.tabsLabel}>
        <button
          type="button"
          className={`${styles.tab} ${mode === 'signin' ? styles.tabActive : ''}`}
          aria-pressed={mode === 'signin'}
          onClick={() => setMode('signin')}
        >
          {copy.passwordAuth.signInTab}
        </button>
        <button
          type="button"
          className={`${styles.tab} ${mode === 'signup' ? styles.tabActive : ''}`}
          aria-pressed={mode === 'signup'}
          onClick={() => setMode('signup')}
        >
          {copy.passwordAuth.signUpTab}
        </button>
      </div>

      <PasswordForm key={mode} mode={mode} nextPath={nextPath} />

      <div className={styles.dividerRow}>
        <span className={styles.dividerLine} aria-hidden="true" />
        <span className={styles.dividerText}>{copy.passwordAuth.magicLinkDivider}</span>
        <span className={styles.dividerLine} aria-hidden="true" />
      </div>

      <div className={styles.magicPanel}>
        <button
          type="button"
          className={styles.magicSummary}
          aria-expanded={showMagicLink}
          onClick={() => setShowMagicLink((value) => !value)}
        >
          {copy.passwordAuth.magicLinkTitle}
        </button>
        {showMagicLink ? <MagicLinkForm nextPath={nextPath} /> : null}
      </div>
    </div>
  );
}
