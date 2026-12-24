import type { Metadata } from 'next';
import { LegalText } from '@/components/legal/LegalText';
import { Link } from '@/components/ui/Link';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { publicPageMetadata } from '@/lib/seo';
import styles from '../legal.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicPageMetadata({
    path: '/privacy',
    title: copy.legal.privacy.metaTitle,
    description: copy.legal.privacy.metaDescription,
  });
}

export default function PrivacyPage() {
  const supportEmail = getEnv().SUPPORT_EMAIL ?? copy.legal.supportEmailFallback;
  const content = copy.legal.privacy;

  return (
    <article className={styles.legal}>
      <header className={styles.header}>
        <h1 className={styles.title}>{content.title}</h1>
        <p className={styles.lead}>{content.lead}</p>
      </header>

      <div className={styles.sections}>
        {content.sections.map((section) => (
          <section key={section.heading} className={styles.section}>
            <h2 className={styles.sectionTitle}>{section.heading}</h2>
            <div className={styles.prose}>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>
                  <LegalText text={paragraph} email={supportEmail} />
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className={styles.footerBlock}>
        <p className={styles.disclaimer}>{content.disclaimer}</p>
        <div className={styles.footerLinks}>
          <a className={styles.contactLink} href={`mailto:${supportEmail}`}>
            {content.contactLabel}
          </a>
          <Link href="/" variant="subtle">
            {copy.common.home}
          </Link>
        </div>
      </div>
    </article>
  );
}
