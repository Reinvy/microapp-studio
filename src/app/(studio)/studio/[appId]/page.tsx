import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorState } from '@/components/ui/ErrorState';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { loadDraft } from '@/modules/apps/server/apps';
import { EditorClient } from './editor-client';
import styles from '../studio.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: copy.studio.metaTitle,
  description: copy.studio.metaDescription,
};

interface EditorPageProps {
  params: Promise<{ appId: string }>;
}

export default async function EditorPage({ params }: EditorPageProps) {
  const { appId } = await params;
  const user = await requireUserForPage(`/studio/${appId}`);
  const result = await loadDraft(user.id, appId);

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') notFound();
    return (
      <div className={styles.editorPage}>
        <ErrorState title={actionErrorMessage(result.code)} />
      </div>
    );
  }

  const draft = result.data;

  return (
    <EditorClient
      appId={draft.id}
      initialName={draft.name}
      initialDocument={draft.document}
      initialRevision={draft.draftRevision}
      initialSlug={draft.slug}
      initialStatus={draft.status}
    />
  );
}
