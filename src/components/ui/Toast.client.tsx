'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from './cx';
import { CloseIcon } from './icons';
import { IconButton } from './Button';
import styles from './ui.module.css';

export type ToastTone = 'info' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, tone: ToastTone = 'info') => {
    setToast({ id: Date.now(), message, tone });
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className={styles.toastRegion}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label={copy.primitives.toastRegionLabel}
      >
        {toast ? (
          <div className={cx(styles.toast)} data-tone={toast.tone}>
            <span className={styles.toastMessage}>{toast.message}</span>
            <IconButton label={copy.primitives.closeNotification} onClick={() => setToast(null)}>
              <CloseIcon />
            </IconButton>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return value;
}
