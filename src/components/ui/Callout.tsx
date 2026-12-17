import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from './cx';
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon } from './icons';
import styles from './ui.module.css';

export type CalloutTone = 'note' | 'warning' | 'success';

export interface CalloutProps {
  tone?: CalloutTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Callout({ tone = 'note', title, children, className }: CalloutProps) {
  const icon =
    tone === 'warning' ? (
      <AlertTriangleIcon />
    ) : tone === 'success' ? (
      <CheckCircleIcon />
    ) : (
      <InfoIcon />
    );

  return (
    <aside role="note" className={cx(styles.callout, className)} data-tone={tone}>
      <div className={styles.calloutHeading}>
        <span className={styles.calloutIcon} aria-hidden="true">
          {icon}
        </span>
        <span className={styles.calloutLabel}>{copy.renderer.calloutLabels[tone]}</span>
      </div>
      {title ? <p className={styles.calloutTitle}>{title}</p> : null}
      <div className={styles.calloutBody}>{children}</div>
    </aside>
  );
}
