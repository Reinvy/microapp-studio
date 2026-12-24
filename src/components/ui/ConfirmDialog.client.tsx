'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { Button } from './Button';
import { Dialog } from './Dialog.client';
import styles from './ui.module.css';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = copy.common.confirm,
  cancelLabel = copy.common.cancel,
  destructive = false,
  loading = false,
  children,
}: ConfirmDialogProps) {
  const cancelWrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (open && destructive) {
      cancelWrapRef.current?.querySelector('button')?.focus();
    }
  }, [open, destructive]);

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={title}
      description={description}
      role={destructive ? 'alertdialog' : 'dialog'}
      closeDisabled={loading}
      footer={
        <>
          <span ref={cancelWrapRef} className={styles.inlineContents}>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={loading}
            >
              {cancelLabel}
            </Button>
          </span>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children ?? null}
    </Dialog>
  );
}
