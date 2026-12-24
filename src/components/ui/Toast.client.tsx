'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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

const AUTO_DISMISS_MS = 4500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const remainingRef = useRef(AUTO_DISMISS_MS);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(
    (duration: number) => {
      clearTimer();
      remainingRef.current = duration;
      startedAtRef.current = Date.now();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setToast(null);
      }, duration);
    },
    [clearTimer],
  );

  const pauseTimer = useCallback(() => {
    if (timerRef.current === null) return;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    clearTimer();
  }, [clearTimer]);

  const resumeTimer = useCallback(() => {
    if (timerRef.current !== null) return;
    if (remainingRef.current <= 0) {
      setToast(null);
      return;
    }
    startTimer(remainingRef.current);
  }, [startTimer]);

  useEffect(() => {
    if (!toast) {
      clearTimer();
      return;
    }
    startTimer(AUTO_DISMISS_MS);
    return clearTimer;
  }, [toast, startTimer, clearTimer]);

  const showToast = (message: string, tone: ToastTone = 'info') => {
    setToast({ id: Date.now(), message, tone });
  };

  const isAlert = toast?.tone === 'error';

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className={styles.toastRegion}
        role={isAlert ? 'alert' : 'status'}
        aria-live={isAlert ? 'assertive' : 'polite'}
        aria-atomic="true"
        aria-label={copy.primitives.toastRegionLabel}
      >
        {toast ? (
          <div
            className={cx(styles.toast)}
            data-tone={toast.tone}
            onMouseEnter={pauseTimer}
            onMouseLeave={resumeTimer}
            onFocus={pauseTimer}
            onBlur={resumeTimer}
          >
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
