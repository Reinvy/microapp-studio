import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  getTemplateFieldCount,
  getTemplateRecordsByNode,
  getTemplateV2Document,
} from '@/components/public/template-document';
import { Link } from '@/components/ui/Link';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { copy } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { getTemplate, isTemplateSlug, templateCatalog } from '@/modules/templates/catalog';
import { TemplatePicker } from './TemplatePicker.client';
import type { TemplatePickerOption } from './TemplatePicker.client';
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

  const options: TemplatePickerOption[] = templateCatalog.map((template) => ({
    slug: template.slug,
    name: template.name,
    category: template.category,
    description: template.description,
    theme: template.document.theme,
    pageCount: template.document.pages.length,
    fieldCount: getTemplateFieldCount(template),
    document: getTemplateV2Document(template),
    recordsByNode: getTemplateRecordsByNode(template),
  }));

  return (
    <div className={styles.page}>
      <Link href="/studio" variant="subtle" className={styles.backLink}>
        <ArrowLeftIcon size={16} aria-hidden="true" />
        <span>{copy.newApp.backToStudio}</span>
      </Link>
      <header className={styles.pageHeader}>
        <div className={styles.headerText}>
          <h1 className={styles.pageTitle}>{copy.newApp.title}</h1>
          <p className={styles.lead}>{copy.newApp.intro}</p>
        </div>
      </header>

      <TemplatePicker
        options={options}
        {...(selectedTemplate ? { initialTemplateSlug: selectedTemplate.slug } : {})}
      />
    </div>
  );
}
