import type { ReactNode } from 'react';
import { cx } from './cx';
import { LayersIcon } from './icons';
import styles from './ui.module.css';

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  headingLevel?: 1 | 2;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  headingLevel = 2,
  className,
}: EmptyStateProps) {
  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <section className={cx(styles.state, className)}>
      <span className={styles.stateIcon} aria-hidden="true">
        {icon ?? <LayersIcon size={24} />}
      </span>
      <HeadingTag className={styles.stateTitle}>{title}</HeadingTag>
      {description ? <p className={styles.stateDescription}>{description}</p> : null}
      {action ? <div className={styles.stateAction}>{action}</div> : null}
    </section>
  );
}
