'use client';

import { useEffect, useId, useRef } from 'react';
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
  role?: 'dialog' | 'alertdialog';
  closeDisabled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  role = 'dialog',
  closeDisabled = false,
  children,
  footer,
  className,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const openRef = useRef(open);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    openRef.current = open;
    onCloseRef.current = onClose;
  });

  useNativeDialog(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleNativeClose = () => {
      if (openRef.current) {
        openRef.current = false;
        onCloseRef.current();
      }
    };
    dialog.addEventListener('close', handleNativeClose);
    return () => dialog.removeEventListener('close', handleNativeClose);
  }, []);

  return (
    <dialog
      ref={dialogRef}
      role={role}
      className={cx(styles.dialog, className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onCloseRef.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div className={styles.dialogSurface}>
        <header className={styles.dialogHeader}>
          <div className={styles.dialogHeadingText}>
            <h2 id={titleId} className={styles.dialogTitle}>
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className={styles.dialogDescription}>
                {description}
              </p>
            ) : null}
          </div>
          <IconButton
            label={copy.primitives.dialogClose}
            onClick={() => onCloseRef.current()}
            disabled={closeDisabled}
            className={styles.dialogCloseButton}
          >
            <CloseIcon />
          </IconButton>
        </header>
        <div className={styles.dialogBody}>{children}</div>
        {footer ? <footer className={styles.dialogFooter}>{footer}</footer> : null}
      </div>
    </dialog>
  );
}
