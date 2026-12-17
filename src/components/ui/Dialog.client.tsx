'use client';

import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from './cx';
import { CloseIcon } from './icons';
import { IconButton } from './Button';
import { useNativeDialog } from './useNativeDialog';
import styles from './ui.module.css';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Dialog({ open, onClose, title, description, children, footer, className }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useNativeDialog(dialogRef, open);

  return (
    <dialog
      ref={dialogRef}
      className={cx(styles.dialog, className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.dialogSurface}>
        <header className={styles.dialogHeader}>
          <h2 id={titleId} className={styles.dialogTitle}>
            {title}
          </h2>
          <IconButton label={copy.primitives.dialogClose} onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </header>
        {description ? (
          <p id={descriptionId} className={styles.dialogDescription}>
            {description}
          </p>
        ) : null}
        <div className={styles.dialogBody}>{children}</div>
        {footer ? <footer className={styles.dialogFooter}>{footer}</footer> : null}
      </div>
    </dialog>
  );
}
