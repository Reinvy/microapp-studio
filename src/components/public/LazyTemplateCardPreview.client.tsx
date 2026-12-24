'use client';

import dynamic from 'next/dynamic';
import { copy } from '@/lib/copy';
import styles from '../../app/(public)/templates/templates.module.css';
import type { TemplateCardPreviewProps } from './TemplateCardPreview.client';

const TemplateCardPreviewInner = dynamic(
  () => import('./TemplateCardPreview.client').then((mod) => mod.TemplateCardPreview),
  {
    ssr: false,
    loading: () => (
      <div className={styles.scaledPreviewHost} aria-hidden="true">
        <div className={styles.lazyDemoPlaceholder}>{copy.common.loading}</div>
      </div>
    ),
  },
);

export function TemplateCardPreview(props: TemplateCardPreviewProps) {
  return <TemplateCardPreviewInner {...props} />;
}
