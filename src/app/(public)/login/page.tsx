import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Callout } from '@/components/ui/Callout';
import { CheckCircleIcon } from '@/components/ui/icons';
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
  robots: { index: false, follow: true },
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string | string[];
    status?: string | string[];
    error?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawNext = typeof params.next === 'string' ? params.next : null;
  const nextPath = safeNext(rawNext, getEnv().APP_URL);

  const user = await getCurrentUser();
  if (user) redirect(nextPath);

  const invalidLink = params.status === 'invalid' || typeof params.error === 'string';
  const benefits = [
    copy.loginExtra.benefit1,
    copy.loginExtra.benefit2,
    copy.loginExtra.benefit3,
  ];

  return (
    <div className={styles.page}>
      <div className={styles.layout}>
        <section className={styles.card} aria-labelledby="login-title">
          <div className={styles.intro}>
            <h1 id="login-title" className={styles.title}>
              {copy.login.title}
            </h1>
            <p className={styles.lead}>{copy.login.intro}</p>
          </div>

          {invalidLink ? (
            <Callout tone="warning" title={copy.login.invalidTitle}>
              {copy.login.invalidBody}
            </Callout>
          ) : null}

          <LoginForm nextPath={nextPath} />
        </section>

        <aside className={styles.benefitPanel}>
          <div className={styles.brandDot} aria-hidden="true">
            {copy.brand.name.charAt(0)}
          </div>
          <h2 className={styles.benefitTitle}>{copy.loginExtra.sideTitle}</h2>
          <ul className={styles.benefitList}>
            {benefits.map((benefit) => (
              <li key={benefit} className={styles.benefitItem}>
                <span className={styles.benefitIcon} aria-hidden="true">
                  <CheckCircleIcon size={18} />
                </span>
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
