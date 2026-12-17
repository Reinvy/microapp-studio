'use client';

import { useId, useRef } from 'react';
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
  side?: 'left' | 'right' | 'bottom';
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Sheet({
  open,
  onClose,
  title,
  side = 'right',
  children,
  footer,
  className,
}: SheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useNativeDialog(dialogRef, open);

  return (
    <dialog
      ref={dialogRef}
      className={cx(styles.sheet, className)}
      data-side={side}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.sheetSurface}>
        <header className={styles.sheetHeader}>
          <h2 id={titleId} className={styles.dialogTitle}>
            {title}
          </h2>
          <IconButton label={copy.primitives.sheetClose} onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </header>
        <div className={styles.sheetBody}>{children}</div>
        {footer ? <footer className={styles.dialogFooter}>{footer}</footer> : null}
      </div>
    </dialog>
  );
}
