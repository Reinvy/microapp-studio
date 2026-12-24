import type { ReactNode } from 'react';
import { cx } from './cx';
import { AlertTriangleIcon } from './icons';
import styles from './ui.module.css';

export interface ErrorStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  errorId?: string;
  icon?: ReactNode;
  headingLevel?: 1 | 2;
  className?: string;
}

export function ErrorState({
  title,
  description,
  action,
  errorId,
  icon,
  headingLevel = 2,
  className,
}: ErrorStateProps) {
  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <section className={cx(styles.state, styles.errorState, className)} role="alert">
      <span className={styles.stateIcon} aria-hidden="true">
        {icon ?? <AlertTriangleIcon size={24} />}
      </span>
      <HeadingTag className={styles.stateTitle}>{title}</HeadingTag>
      {description ? <p className={styles.stateDescription}>{description}</p> : null}
      {errorId ? <p className={styles.errorId}>{errorId}</p> : null}
      {action ? <div className={styles.stateAction}>{action}</div> : null}
    </section>
  );
}
