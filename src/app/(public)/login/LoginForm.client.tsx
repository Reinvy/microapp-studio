'use client';

import { useActionState } from 'react';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { loginAction } from './actions';
import styles from './login.module.css';

export interface LoginFormProps {
  nextPath: string;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const [state, formAction, pending] = useActionState(loginAction, null);
  const success = state?.ok === true;
  const fieldError = state && !state.ok ? state.fieldErrors?.email : undefined;
  const generalError =
    state && !state.ok && !fieldError ? actionErrorMessage(state.code) : undefined;

  return (
    <div className={styles.formWrap}>
      <div aria-live="polite" className={styles.statusRegion}>
        {success ? (
          <Callout tone="success" title={copy.login.successTitle}>
            {copy.login.successBody}
          </Callout>
        ) : null}
        {generalError ? <Callout tone="warning">{generalError}</Callout> : null}
      </div>
      <form action={formAction} noValidate className={styles.form}>
        <input type="hidden" name="next" value={nextPath} readOnly />
        <Field id="login-email" label={copy.login.emailLabel} error={fieldError} required>
          <Input
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={pending}
          />
        </Field>
        <div className={styles.actions}>
          <Button type="submit" loading={pending} disabled={pending}>
            {pending ? copy.login.submitting : copy.login.submit}
          </Button>
        </div>
      </form>
    </div>
  );
}
