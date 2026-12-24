import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from './cx';
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon, CloseIcon } from './icons';
import styles from './ui.module.css';

export type CalloutTone = 'note' | 'info' | 'warning' | 'success' | 'error';
export type CalloutRole = 'note' | 'status' | 'alert' | 'group';

export interface CalloutProps {
  tone?: CalloutTone;
  title?: string;
  label?: string;
  role?: CalloutRole;
  children: ReactNode;
  className?: string;
}

const TONE_LABELS: Record<CalloutTone, string> = {
  note: copy.renderer.calloutLabels.note,
  info: copy.render.calloutTones.info,
  warning: copy.renderer.calloutLabels.warning,
  success: copy.renderer.calloutLabels.success,
  error: copy.render.calloutTones.error,
};

export function Callout({
  tone = 'note',
  title,
  label,
  role = 'note',
  children,
  className,
}: CalloutProps) {
  const icon =
    tone === 'warning' ? (
      <AlertTriangleIcon />
    ) : tone === 'success' ? (
      <CheckCircleIcon />
    ) : tone === 'error' ? (
      <CloseIcon />
    ) : (
      <InfoIcon />
    );

  return (
    <aside role={role} className={cx(styles.callout, className)} data-tone={tone}>
      <div className={styles.calloutHeading}>
        <span className={styles.calloutIcon} aria-hidden="true">
          {icon}
        </span>
        <span className={styles.calloutLabel}>{label ?? TONE_LABELS[tone]}</span>
      </div>
      {title ? <p className={styles.calloutTitle}>{title}</p> : null}
      <div className={styles.calloutBody}>{children}</div>
    </aside>
  );
}
