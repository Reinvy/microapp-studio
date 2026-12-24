'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog.client';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy, interpolate } from '@/lib/copy';
import { restoreVersionAction, unpublishAppAction } from './actions';
import styles from './versions.module.css';

export interface RestoreVersionButtonProps {
  appId: string;
  versionId: string;
  versionNumber: number;
  headingId?: string;
}

export function RestoreVersionButton({
  appId,
  versionId,
  versionNumber,
  headingId,
}: RestoreVersionButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const redirectToLogin = () => {
    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(next)}`);
  };

  const handleConfirm = async () => {
    setPending(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set('appId', appId);
      formData.set('versionId', versionId);
      const result = await restoreVersionAction(formData);
      if (result.ok) {
        setOpen(false);
        setFeedback(copy.versions.restored);
        router.refresh();
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else {
        setError(actionErrorMessage(result.code));
      }
    } catch {
      setError(copy.versions.error);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={styles.actionGroup}>
      <Button
        variant="secondary"
        aria-describedby={headingId}
        onClick={() => {
          setError(null);
          setFeedback(null);
          setOpen(true);
        }}
      >
        {copy.versions.restore}
      </Button>
      {feedback ? (
        <p className={styles.feedback} role="status">
          {feedback}
        </p>
      ) : null}
      <Dialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title={interpolate(copy.versions.restoreDialogTitle, {
          version: versionNumber,
        })}
        description={copy.versions.restoreDialogBody}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {copy.versions.cancel}
            </Button>
            <Button loading={pending} disabled={pending} onClick={() => void handleConfirm()}>
              {copy.versions.restoreConfirm}
            </Button>
          </>
        }
      >
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}

export interface UnpublishControlProps {
  appId: string;
  published: boolean;
}

export function UnpublishControl({ appId, published }: UnpublishControlProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const redirectToLogin = () => {
    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(next)}`);
  };

  const handleConfirm = async () => {
    setPending(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set('appId', appId);
      const result = await unpublishAppAction(formData);
      if (result.ok) {
        setOpen(false);
        setFeedback(copy.versions.unpublished);
        router.refresh();
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else {
        setError(actionErrorMessage(result.code));
      }
    } catch {
      setError(copy.versions.error);
    } finally {
      setPending(false);
    }
  };

  if (!published) {
    return feedback ? (
      <p className={styles.feedback} role="status">
        {feedback}
      </p>
    ) : null;
  }

  return (
    <div className={styles.actionGroup}>
      <Button
        variant="destructive"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {copy.versions.unpublish}
      </Button>
      {feedback ? (
        <p className={styles.feedback} role="status">
          {feedback}
        </p>
      ) : null}
      <Dialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title={copy.versions.unpublishDialogTitle}
        description={copy.versions.unpublishDialogBody}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {copy.versions.cancel}
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              disabled={pending}
              onClick={() => void handleConfirm()}
            >
              {copy.versions.unpublishConfirm}
            </Button>
          </>
        }
      >
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}
