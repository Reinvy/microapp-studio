import type { Metadata } from 'next';
import { LandingPlate } from '@/components/landing/LazyLandingPlate.client';
import {
  getTemplateFieldCount,
  getTemplateRecordsByNode,
  getTemplateV2Document,
} from '@/components/public/template-document';
import { Badge } from '@/components/ui/Badge';
import { Link } from '@/components/ui/Link';
import { CheckCircleIcon, DatabaseIcon, GlobeIcon, LockIcon, Palette } from '@/components/ui/icons';
import { copy, interpolate } from '@/lib/copy';
import { publicPageMetadata } from '@/lib/seo';
import { templateCatalog } from '@/modules/templates/catalog';
import styles from './landing.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicPageMetadata({
    path: '/',
    title: copy.landing.metaTitle,
    description: copy.landing.metaDescription,
  });
}

export default function LandingPage() {
  const plateTemplates = templateCatalog.slice(0, 3).map((template) => ({
    slug: template.slug,
    name: template.name,
    document: getTemplateV2Document(template),
    recordsByNode: getTemplateRecordsByNode(template),
  }));

  const calmIcons = [
    <Palette key="palette" size={20} />,
    <CheckCircleIcon key="check" size={20} />,
    <DatabaseIcon key="data" size={20} />,
    <LockIcon key="lock" size={20} />,
  ];

  return (
    <article className={styles.landing}>
      <section className={styles.hero} aria-labelledby="landing-hero-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>{copy.brand.name}</p>
          <h1 id="landing-hero-title" className={styles.heroTitle}>
            {copy.landing.heroTitle}
          </h1>
          <p className={styles.heroSubtitle}>{copy.landing.heroSubtitle}</p>
          <div className={styles.heroActions}>
            <Link href="/studio/new" variant="cta">
              {copy.landing.heroPrimary}
            </Link>
            <Link href="/templates" variant="ctaSecondary">
              {copy.landing.heroSecondary}
            </Link>
          </div>
        </div>

        <div className={styles.heroPlate}>
          <div className={styles.plateBar}>
            <span className={styles.plateLabel}>{copy.landing.plateLabel}</span>
            <span className={styles.plateNote}>{copy.landing.plateNote}</span>
          </div>
          <LandingPlate templates={plateTemplates} />
        </div>
      </section>

      <section className={styles.problem} aria-labelledby="landing-problem-title">
        <h2 id="landing-problem-title" className={styles.sectionTitle}>
          {copy.landing.problemTitle}
        </h2>
        <div className={styles.problemColumns}>
          <p>{copy.landing.problemLeft}</p>
          <p>{copy.landing.problemRight}</p>
        </div>
      </section>

      <section className={styles.process} aria-labelledby="landing-process-title">
        <div className={styles.sectionIntro}>
          <h2 id="landing-process-title" className={styles.sectionTitle}>
            {copy.landing.processTitle}
          </h2>
          <p className={styles.sectionLead}>{copy.landing.processIntro}</p>
        </div>
        <ol className={styles.processList}>
          {copy.landing.steps.map((step, index) => (
            <li key={step.number} className={styles.processStep}>
              <span className={styles.stepNumber}>{step.number}</span>
              <div className={styles.stepBody}>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.body}</p>
              </div>
              <div className={styles.stepEvidence}>
                <p className={styles.evidenceLabel}>{step.evidenceLabel}</p>
                {index === 0 ? (
                  <div className={styles.evidenceStack}>
                    <div className={styles.chipRow}>
                      <Badge tone="draft">{copy.templates.title}</Badge>
                      <span className={styles.evidenceChip}>
                        {copy.canvas.presets.hero.label}
                      </span>
                      <span className={styles.evidenceChip}>
                        {copy.canvas.presets.contactForm.label}
                      </span>
                    </div>
                    <Link href="/templates" variant="inline" className={styles.evidenceLink}>
                      {copy.landing.templateIndexAll}
                    </Link>
                  </div>
                ) : index === 1 ? (
                  <div className={styles.evidenceCanvasMock}>
                    <div className={styles.mockPalette} aria-hidden="true">
                      <span>{copy.canvas.components.heading}</span>
                      <span>{copy.canvas.components.text}</span>
                      <span>{copy.canvas.components.button}</span>
                    </div>
                    <div className={styles.mockArtboard}>
                      <span className={styles.mockHeadingSample}>
                        {copy.landing.processHeadingSample}
                      </span>
                      <div className={styles.mockSwatches} aria-hidden="true">
                        <span className={styles.swatchPrimary} />
                        <span className={styles.swatchAccent} />
                        <span className={styles.swatchSuccess} />
                        <span className={styles.swatchInfo} />
                      </div>
                    </div>
                    <p className={styles.evidenceCaption}>
                      {copy.landing.steps[1]?.evidenceLabel}
                    </p>
                  </div>
                ) : (
                  <div className={styles.evidencePublishCard}>
                    <div className={styles.evidenceRow}>
                      <Badge tone="published">{copy.versions.publishedStatus}</Badge>
                      <span className={styles.evidenceSaved}>
                        {copy.landing.processSavedSample}
                      </span>
                    </div>
                    <div className={styles.evidenceUrl}>
                      <GlobeIcon size={16} aria-hidden="true" />
                      <span>{copy.publish.publicUrlLabel}</span>
                    </div>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.templateIndex} aria-labelledby="landing-index-title">
        <div className={styles.indexHeader}>
          <div className={styles.sectionIntro}>
            <h2 id="landing-index-title" className={styles.sectionTitle}>
              {copy.landing.templateIndexTitle}
            </h2>
            <p className={styles.sectionLead}>{copy.landing.templateIndexIntro}</p>
          </div>
          <Link href="/templates" variant="ctaSecondary">
            {copy.landing.templateIndexAll}
          </Link>
        </div>
        <ol className={styles.indexGrid}>
          {templateCatalog.map((template) => {
            const fieldCount = getTemplateFieldCount(template);
            return (
              <li key={template.slug} className={styles.indexCard}>
                <div
                  data-theme={template.document.theme}
                  className={styles.indexThumb}
                  aria-hidden="true"
                >
                  <div className={styles.indexThumbCanvas}>
                    <span className={styles.thumbBarWide} />
                    <span className={styles.thumbBarNarrow} />
                    <span className={styles.thumbAccentBar} />
                  </div>
                </div>
                <div className={styles.indexCardBody}>
                  <div className={styles.indexMetaRow}>
                    <span className={styles.indexCategory}>{template.category}</span>
                    <span>
                      {interpolate(copy.templates.pagesCount, {
                        count: template.document.pages.length,
                      })}
                    </span>
                    <span>
                      {interpolate(copy.templates.fieldsCount, { count: fieldCount })}
                    </span>
                  </div>
                  <h3 className={styles.indexTitle}>
                    <Link href={`/templates/${template.slug}`} variant="inline" className={styles.cardLink}>
                      {template.name}
                    </Link>
                  </h3>
                  <p className={styles.indexDescription}>{template.description}</p>
                  <Link
                    href={`/templates/${template.slug}`}
                    variant="subtle"
                    className={styles.indexLink}
                  >
                    {copy.templates.detailLink}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className={styles.calm} aria-labelledby="landing-calm-title">
        <div className={styles.calmHeading}>
          <h2 id="landing-calm-title" className={styles.sectionTitle}>
            {copy.landing.calmTitle}
          </h2>
          <p className={styles.sectionLead}>{copy.landing.calmIntro}</p>
        </div>
        <div className={styles.calmPoints}>
          {copy.landing.calmPoints.map((point, index) => (
            <div key={point.title} className={styles.calmPoint}>
              <span className={styles.calmIcon} aria-hidden="true">
                {calmIcons[index] ?? <Palette size={20} />}
              </span>
              <h3 className={styles.calmPointTitle}>{point.title}</h3>
              <p className={styles.calmPointBody}>{point.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.closing} aria-labelledby="landing-closing-title">
        <h2 id="landing-closing-title" className={styles.closingTitle}>
          {copy.landing.closingTitle}
        </h2>
        <p className={styles.closingBody}>{copy.landing.closingBody}</p>
        <div className={styles.closingActions}>
          <Link href="/studio/new" variant="cta">
            {copy.landing.closingPrimary}
          </Link>
          <Link href="/templates" variant="ctaSecondary">
            {copy.landing.closingSecondary}
          </Link>
        </div>
      </section>
    </article>
  );
}
