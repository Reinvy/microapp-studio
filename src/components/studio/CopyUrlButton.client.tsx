'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast.client';
import { copy } from '@/lib/copy';
import styles from './StudioHeader.module.css';

export function CopyUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    try {
      if (!navigator.clipboard) throw new Error('clipboard-unavailable');
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setFailed(false);
      showToast(copy.appSettings.copied, 'success');
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      setCopied(false);
      setFailed(true);
      showToast(copy.studioNavExtra.copyFailed, 'error');
    }
  };

  return (
    <div className={styles.copyWrapper}>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          void handleCopy();
        }}
      >
        {copied ? copy.appSettings.copied : copy.appSettings.copyUrl}
      </Button>
      {failed ? (
        <p role="alert" className={styles.copyError}>
          {copy.studioNavExtra.copyFailed}
        </p>
      ) : null}
    </div>
  );
}
