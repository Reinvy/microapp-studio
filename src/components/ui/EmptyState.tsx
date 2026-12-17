import type { ReactNode } from 'react';
import { cx } from './cx';
import { LayersIcon } from './icons';
import styles from './ui.module.css';

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <section className={cx(styles.state, className)}>
      <span className={styles.stateIcon} aria-hidden="true">
        <LayersIcon />
      </span>
      <h2 className={styles.stateTitle}>{title}</h2>
      {description ? <p className={styles.stateDescription}>{description}</p> : null}
      {action ? <div className={styles.stateAction}>{action}</div> : null}
    </section>
  );
}
