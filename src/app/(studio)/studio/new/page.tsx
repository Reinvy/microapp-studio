import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { Link } from '@/components/ui/Link';
import { copy, interpolate } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { getTemplate, isTemplateSlug, templateCatalog } from '@/modules/templates/catalog';
import { CreateAppForm } from '../CreateAppForm.client';
import styles from '../studio.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.newApp.metaTitle,
  description: copy.newApp.metaDescription,
};

interface NewAppPageProps {
  searchParams: Promise<{ template?: string | string[] }>;
}

export default async function NewAppPage({ searchParams }: NewAppPageProps) {
  await requireUserForPage('/studio/new');
  const params = await searchParams;
  const rawTemplate = params.template;
  if (Array.isArray(rawTemplate)) notFound();
  if (rawTemplate !== undefined && !isTemplateSlug(rawTemplate)) notFound();
  const selectedTemplate = rawTemplate ? getTemplate(rawTemplate) : undefined;

  return (
    <div className={styles.page}>
      <Link href="/studio" variant="subtle" className={styles.backLink}>
        <ArrowLeftIcon />
        <span>{copy.newApp.backToStudio}</span>
      </Link>
      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.newApp.title}</h1>
          <p className={styles.lead}>{copy.newApp.intro}</p>
        </div>
      </header>

      {selectedTemplate ? (
        <section className={styles.selectedPanel} aria-labelledby="selected-template-title">
          <p className={styles.templateMeta}>{copy.newApp.selectedTemplate}</p>
          <h2 id="selected-template-title" className={styles.sectionTitle}>
            {selectedTemplate.name}
          </h2>
          <p className={styles.sectionText}>{selectedTemplate.description}</p>
          <p className={styles.mutedText}>{copy.newApp.templateHelp}</p>
          <CreateAppForm templateSlug={selectedTemplate.slug}>
            {copy.newApp.useTemplate}
          </CreateAppForm>
        </section>
      ) : null}

      <section className={styles.section} aria-labelledby="template-choice-title">
        <h2 id="template-choice-title" className={styles.sectionTitle}>
          {copy.newApp.templateHeading}
        </h2>
        <ul className={styles.templateGrid}>
          {templateCatalog.map((template) => {
            const fieldCount = template.document.collections.reduce(
              (sum, collection) => sum + collection.fields.length,
              0,
            );
            return (
              <li key={template.slug} className={styles.templateCard}>
                <p className={styles.templateMeta}>
                  {template.category} ·{' '}
                  {interpolate(copy.templates.pagesCount, {
                    count: template.document.pages.length,
                  })}{' '}
                  · {interpolate(copy.templates.fieldsCount, { count: fieldCount })}
                </p>
                <h3 className={styles.templateName}>{template.name}</h3>
                <p className={styles.templateDescription}>{template.description}</p>
                <CreateAppForm
                  templateSlug={template.slug}
                  variant={selectedTemplate?.slug === template.slug ? 'primary' : 'secondary'}
                >
                  {copy.templates.useTemplate}
                </CreateAppForm>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="blank-choice-title">
        <h2 id="blank-choice-title" className={styles.sectionTitle}>
          {copy.newApp.blankHeading}
        </h2>
        <p className={styles.sectionText}>{copy.newApp.blankDescription}</p>
        <CreateAppForm variant={selectedTemplate ? 'secondary' : 'primary'}>
          {copy.newApp.blankAction}
        </CreateAppForm>
      </section>
    </div>
  );
}
