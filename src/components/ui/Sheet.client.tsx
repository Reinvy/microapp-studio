'use client';

import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from './cx';
import { CloseIcon } from './icons';
import { IconButton } from './Button';
import { useNativeDialog } from './useNativeDialog';
import styles from './ui.module.css';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: 'left' | 'right' | 'bottom';
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  side = 'right',
  children,
  footer,
  className,
}: SheetProps) {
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
      className={cx(styles.sheet, className)}
      data-side={side}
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
      <div className={styles.sheetSurface}>
        <header className={styles.sheetHeader}>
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
          <IconButton label={copy.primitives.sheetClose} onClick={() => onCloseRef.current()}>
            <CloseIcon />
          </IconButton>
        </header>
        <div className={styles.sheetBody}>{children}</div>
        {footer ? <footer className={styles.dialogFooter}>{footer}</footer> : null}
      </div>
    </dialog>
  );
}
