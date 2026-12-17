import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Callout } from '@/components/ui/Callout';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { safeNext } from '@/modules/accounts/next';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { LoginForm } from './LoginForm.client';
import styles from './login.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.login.metaTitle,
  description: copy.login.metaDescription,
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string | string[];
    status?: string | string[];
    error?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const user = await getCurrentUser();
  if (user) redirect('/studio');

  const params = await searchParams;
  const rawNext = typeof params.next === 'string' ? params.next : null;
  const nextPath = safeNext(rawNext, getEnv().APP_URL);
  const invalidLink = params.status === 'invalid' || typeof params.error === 'string';

  return (
    <div className={styles.page}>
      <div className={styles.intro}>
        <h1 className={styles.title}>{copy.login.title}</h1>
        <p className={styles.lead}>{copy.login.intro}</p>
      </div>
      {invalidLink ? (
        <Callout tone="warning" title={copy.login.invalidTitle}>
          {copy.login.invalidBody}
        </Callout>
      ) : null}
      <LoginForm nextPath={nextPath} />
    </div>
  );
}
