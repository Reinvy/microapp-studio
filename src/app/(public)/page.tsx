import type { Metadata } from 'next';
import { LandingPlate } from '@/components/landing/LandingPlate.client';
import { Badge } from '@/components/ui/Badge';
import { Link } from '@/components/ui/Link';
import { copy } from '@/lib/copy';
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
  const plateTemplates = templateCatalog.slice(0, 3);
  const firstTemplate = templateCatalog[0];

  return (
    <article className={styles.landing}>
      <section className={styles.hero} aria-labelledby="landing-hero-title">
        <div className={styles.heroCopy}>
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
          <div className={styles.plateBody}>
            <LandingPlate templates={plateTemplates} />
          </div>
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
                  <div className={styles.evidenceRow}>
                    <Badge tone="draft">{firstTemplate?.category}</Badge>
                    <span className={styles.evidenceName}>{firstTemplate?.name}</span>
                    <Link href={`/templates/${firstTemplate?.slug ?? ''}`} variant="inline">
                      {copy.templates.detailLink}
                    </Link>
                  </div>
                ) : index === 1 ? (
                  <div className={styles.evidenceInspector}>
                    <p className={styles.evidenceInspectorTitle}>
                      {copy.editor.inspector.blockHeading}
                    </p>
                    <div className={styles.evidenceField}>
                      <span>{copy.editor.inspector.headingText}</span>
                      <strong>{copy.landing.processHeadingSample}</strong>
                    </div>
                    <div className={styles.evidenceField}>
                      <span>{copy.editor.inspector.headingLevel}</span>
                      <strong>{copy.editor.inspector.level2}</strong>
                    </div>
                  </div>
                ) : (
                  <div className={styles.evidenceRow}>
                    <Badge tone="published">{copy.versions.publishedStatus}</Badge>
                    <span className={styles.evidenceSaved}>
                      {copy.landing.processSavedSample}
                    </span>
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
          <Link href="/templates" variant="inline">
            {copy.landing.templateIndexAll}
          </Link>
        </div>
        <ol className={styles.indexList}>
          {templateCatalog.map((template, index) => (
            <li key={template.slug} className={styles.indexItem}>
              <span className={styles.indexNumber} aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className={styles.indexText}>
                <p className={styles.indexCategory}>{template.category}</p>
                <h3 className={styles.indexTitle}>
                  <Link href={`/templates/${template.slug}`} variant="inline">
                    {template.name}
                  </Link>
                </h3>
                <p className={styles.indexDescription}>{template.description}</p>
              </div>
              <Link
                href={`/templates/${template.slug}`}
                variant="subtle"
                className={styles.indexLink}
              >
                {copy.templates.detailLink}
              </Link>
            </li>
          ))}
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
          {copy.landing.calmPoints.map((point) => (
            <div key={point.title} className={styles.calmPoint}>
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
