import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TemplateLiveDemo } from '@/components/public/LazyTemplateLiveDemo.client';
import {
  getTemplateFieldCount,
  getTemplateRecordsByNode,
  getTemplateV2Document,
} from '@/components/public/template-document';
import { Link } from '@/components/ui/Link';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { copy, interpolate } from '@/lib/copy';
import { publicPageMetadata } from '@/lib/seo';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { getTemplate } from '@/modules/templates/catalog';
import styles from '../templates.module.css';

export const dynamic = 'force-dynamic';

interface TemplatePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TemplatePageProps): Promise<Metadata> {
  const { slug } = await params;
  const template = getTemplate(slug);
  if (!template) {
    return { title: { absolute: copy.templates.metaTitle }, robots: { index: false, follow: false } };
  }
  return publicPageMetadata({
    path: `/templates/${template.slug}`,
    title: interpolate(copy.templates.metaTitlePattern, { name: template.name }),
    description: template.description,
  });
}

export default async function TemplateDetailPage({ params }: TemplatePageProps) {
  const { slug } = await params;
  const template = getTemplate(slug);
  if (!template) {
    notFound();
  }

  const user = await getCurrentUser();
  const fieldCount = getTemplateFieldCount(template);
  const blockCount = template.document.pages.reduce((sum, page) => sum + page.blocks.length, 0);
  const recordCount = Object.values(template.demoRecords).reduce((sum, rows) => sum + rows.length, 0);
  const nextPath = `/studio/new?template=${encodeURIComponent(template.slug)}`;
  const ctaHref = user ? nextPath : `/login?next=${encodeURIComponent(nextPath)}`;
  const document = getTemplateV2Document(template);
  const recordsByNode = getTemplateRecordsByNode(template);

  return (
    <article className={styles.detail}>
      <div className={styles.detailTop}>
        <Link href="/templates" variant="subtle" className={styles.backLink}>
          <ArrowLeftIcon size={16} aria-hidden="true" />
          <span>{copy.templates.detailBack}</span>
        </Link>
      </div>

      <header className={styles.detailHeader}>
        <p className={styles.category}>{template.category}</p>
        <h1 className={styles.pageTitle}>{template.name}</h1>
        <p className={styles.lead}>{template.description}</p>
        <ul className={styles.factList}>
          <li>
            {interpolate(copy.templates.pagesCount, {
              count: template.document.pages.length,
            })}
          </li>
          <li>{interpolate(copy.templates.fieldsCount, { count: fieldCount })}</li>
          <li>{interpolate(copy.templates.blocksCount, { count: blockCount })}</li>
          {recordCount > 0 ? (
            <li>{interpolate(copy.templates.recordsCount, { count: recordCount })}</li>
          ) : null}
        </ul>
        <div className={styles.ctaRow}>
          <Link href={ctaHref} variant="cta">
            {copy.templates.useTemplate}
          </Link>
        </div>
      </header>

      <section className={styles.detailSection} aria-labelledby="template-demo-title">
        <div className={styles.sectionHeader}>
          <h2 id="template-demo-title" className={styles.sectionTitle}>
            {copy.templates.detailDemoTitle}
          </h2>
          <p className={styles.demoNote}>{copy.templates.demoNote}</p>
        </div>
        <div className={styles.demoPanel}>
          <div className={styles.demoBar}>
            <span className={styles.demoLabel}>{copy.templates.demoLabel}</span>
          </div>
          <TemplateLiveDemo document={document} recordsByNode={recordsByNode} />
        </div>
      </section>

      <section className={styles.detailSection} aria-labelledby="template-cta-title">
        <h2 id="template-cta-title" className={styles.sectionTitle}>
          {copy.templates.detailCtaTitle}
        </h2>
        <p className={styles.lead}>
          {user ? copy.newApp.templateHelp : copy.templates.detailCtaBody}
        </p>
        <div className={styles.ctaRow}>
          <Link href={ctaHref} variant="cta">
            {copy.templates.useTemplate}
          </Link>
        </div>
      </section>
    </article>
  );
}
