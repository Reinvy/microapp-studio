'use client';

import dynamic from 'next/dynamic';
import { copy } from '@/lib/copy';
import styles from '../../app/(public)/templates/templates.module.css';
import type { TemplateLiveDemoProps } from './TemplateLiveDemo.client';

const TemplateLiveDemoInner = dynamic(
  () => import('./TemplateLiveDemo.client').then((mod) => mod.TemplateLiveDemo),
  {
    ssr: false,
    loading: () => (
      <div className={styles.lazyDemoPlaceholder} role="status">
        {copy.common.loading}
      </div>
    ),
  },
);

export function TemplateLiveDemo(props: TemplateLiveDemoProps) {
  return <TemplateLiveDemoInner {...props} />;
}
