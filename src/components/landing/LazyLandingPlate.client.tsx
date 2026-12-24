'use client';

import dynamic from 'next/dynamic';
import { copy } from '@/lib/copy';
import styles from '../../app/(public)/landing.module.css';
import type { LandingPlateProps } from './LandingPlate.client';

const LandingPlateInner = dynamic(
  () => import('./LandingPlate.client').then((mod) => mod.LandingPlate),
  {
    ssr: false,
    loading: () => (
      <div className={styles.plateRoot}>
        <div className={styles.lazyDemoPlaceholder} role="status">
          {copy.common.loading}
        </div>
      </div>
    ),
  },
);

export function LandingPlate(props: LandingPlateProps) {
  return <LandingPlateInner {...props} />;
}
