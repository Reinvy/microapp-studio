import type { Metadata } from 'next';
import { TemplateDemo } from '@/components/templates/TemplateDemo.client';
import { Link } from '@/components/ui/Link';
import { copy, interpolate } from '@/lib/copy';
import { publicPageMetadata } from '@/lib/seo';
import { templateCatalog } from '@/modules/templates/catalog';
import styles from './templates.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicPageMetadata({
    path: '/templates',
    title: copy.templates.metaTitle,
    description: copy.templates.metaDescription,
  });
}

interface TemplatesPageProps {
  searchParams: Promise<{ e2eError?: string | string[] }>;
}

export default async function TemplatesPage({ searchParams }: TemplatesPageProps) {
  const query = await searchParams;
  const errorFlag = Array.isArray(query.e2eError) ? query.e2eError[0] : query.e2eError;
  if (process.env.MICROAPP_E2E === '1' && errorFlag === '1') {
    throw new Error('E2E error boundary trigger');
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>{copy.templates.title}</h1>
        <p className={styles.lead}>{copy.templates.intro}</p>
        <p className={styles.meta}>
          {interpolate(copy.templates.count, { count: templateCatalog.length })}
        </p>
      </header>

      <div className={styles.catalog}>
        {templateCatalog.map((template) => {
          const fieldCount =
            template.document.collections[0]?.fields.length ??
            template.document.collections.reduce((sum, collection) => sum + collection.fields.length, 0);
          return (
            <article key={template.slug} className={styles.entry}>
              <div className={styles.entryText}>
                <div className={styles.entryMetaRow}>
                  <span className={styles.category}>{template.category}</span>
                  <span>
                    {interpolate(copy.templates.pagesCount, {
                      count: template.document.pages.length,
                    })}
                  </span>
                  <span>
                    {interpolate(copy.templates.fieldsCount, { count: fieldCount })}
                  </span>
                </div>
                <h2 className={styles.entryTitle}>{template.name}</h2>
                <p className={styles.entryDescription}>{template.description}</p>
                <div className={styles.entryActions}>
                  <Link href={`/templates/${template.slug}`} variant="ctaSecondary">
                    {copy.templates.detailLink}
                  </Link>
                </div>
              </div>
              <div className={styles.demoPanel}>
                <div className={styles.demoBar}>
                  <span className={styles.demoLabel}>{copy.templates.demoLabel}</span>
                </div>
                <TemplateDemo template={template} />
              </div>
            </article>
          );
        })}
      </div>

      <p className={styles.demoNote}>{copy.templates.demoNote}</p>
    </div>
  );
}
