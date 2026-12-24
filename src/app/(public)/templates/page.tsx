import type { Metadata } from 'next';
import { TemplateCardPreview } from '@/components/public/LazyTemplateCardPreview.client';
import {
  getTemplateFieldCount,
  getTemplateRecordsByNode,
  getTemplateV2Document,
} from '@/components/public/template-document';
import { Link } from '@/components/ui/Link';
import { copy, interpolate } from '@/lib/copy';
import { publicPageMetadata } from '@/lib/seo';
import { getCurrentUser } from '@/modules/accounts/server/session';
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

function buildTemplateHref(templateSlug: string, authenticated: boolean): string {
  const target = `/studio/new?template=${encodeURIComponent(templateSlug)}`;
  return authenticated ? target : `/login?next=${encodeURIComponent(target)}`;
}

export default async function TemplatesPage({ searchParams }: TemplatesPageProps) {
  const query = await searchParams;
  const errorFlag = Array.isArray(query.e2eError) ? query.e2eError[0] : query.e2eError;
  if (process.env.MICROAPP_E2E === '1' && errorFlag === '1') {
    throw new Error('E2E error boundary trigger');
  }

  const user = await getCurrentUser();
  const authenticated = Boolean(user);

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.countBadge}>
          {interpolate(copy.templates.count, { count: templateCatalog.length })}
        </p>
        <h1 className={styles.pageTitle}>{copy.templates.title}</h1>
        <p className={styles.lead}>{copy.templates.intro}</p>
      </header>

      <div className={styles.catalogGrid}>
        {templateCatalog.map((template) => {
          const fieldCount = getTemplateFieldCount(template);
          const document = getTemplateV2Document(template);
          const recordsByNode = getTemplateRecordsByNode(template);
          const ctaHref = buildTemplateHref(template.slug, authenticated);

          return (
            <article key={template.slug} className={styles.entry}>
              <div className={styles.previewFrame}>
                <div className={styles.previewBadgeRow}>
                  <span className={styles.previewLabel}>{copy.editor.previewLabel}</span>
                  <span className={styles.previewTheme}>{copy.studio.themeLabels[template.document.theme] ?? template.document.theme}</span>
                </div>
                <TemplateCardPreview document={document} recordsByNode={recordsByNode} />
              </div>

              <div className={styles.entryText}>
                <div className={styles.entryMetaRow}>
                  <span className={styles.category}>{template.category}</span>
                  <span>
                    {interpolate(copy.templates.pagesCount, {
                      count: template.document.pages.length,
                    })}
                  </span>
                  <span>{interpolate(copy.templates.fieldsCount, { count: fieldCount })}</span>
                </div>
                <h2 className={styles.entryTitle}>
                  <Link href={`/templates/${template.slug}`} variant="inline" className={styles.titleLink}>
                    {template.name}
                  </Link>
                </h2>
                <p className={styles.entryDescription}>{template.description}</p>
                <div className={styles.entryActions}>
                  <Link href={`/templates/${template.slug}`} variant="ctaSecondary">
                    {copy.templates.detailLink}
                  </Link>
                  <Link href={ctaHref} variant="cta">
                    {copy.templates.useTemplate}
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <p className={styles.demoNote}>{copy.templates.demoNote}</p>
    </div>
  );
}
