'use client';

import { useActionState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import type { ButtonVariant } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { actionErrorMessage } from '@/lib/action-copy';
import { createAppAction } from './actions';
import styles from './studio.module.css';

export interface CreateAppFormProps {
  templateSlug?: string | null;
  variant?: ButtonVariant;
  children: ReactNode;
  className?: string;
}

export function CreateAppForm({
  templateSlug = null,
  variant = 'primary',
  children,
  className,
}: CreateAppFormProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(createAppAction, null);

  useEffect(() => {
    if (state && !state.ok && state.code === 'UNAUTHENTICATED') {
      router.replace(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
    }
  }, [state, router]);

  const error =
    state && !state.ok && state.code !== 'UNAUTHENTICATED'
      ? (state.fieldErrors?.template ?? actionErrorMessage(state.code))
      : null;

  return (
    <form action={formAction} className={cx(styles.actionForm, className)}>
      <input type="hidden" name="template" value={templateSlug ?? ''} readOnly />
      <Button type="submit" variant={variant} loading={pending} disabled={pending}>
        {children}
      </Button>
      {error ? (
        <p className={styles.formError} role="status" aria-live="polite">
          {error}
        </p>
      ) : null}
    </form>
  );
}
