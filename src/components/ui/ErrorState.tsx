import type { ReactNode } from 'react';
import { cx } from './cx';
import { AlertTriangleIcon } from './icons';
import styles from './ui.module.css';

export interface ErrorStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  errorId?: string;
  className?: string;
}

export function ErrorState({ title, description, action, errorId, className }: ErrorStateProps) {
  return (
    <section className={cx(styles.state, styles.errorState, className)} role="alert">
      <span className={styles.stateIcon} aria-hidden="true">
        <AlertTriangleIcon />
      </span>
      <h2 className={styles.stateTitle}>{title}</h2>
      {description ? <p className={styles.stateDescription}>{description}</p> : null}
      {errorId ? <p className={styles.errorId}>{errorId}</p> : null}
      {action ? <div className={styles.stateAction}>{action}</div> : null}
    </section>
  );
}
