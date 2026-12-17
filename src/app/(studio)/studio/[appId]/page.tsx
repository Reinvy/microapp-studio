import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EditorPreview } from '@/components/studio/EditorPreview.client';
import { Badge } from '@/components/ui/Badge';
import { ErrorState } from '@/components/ui/ErrorState';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { Link } from '@/components/ui/Link';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { requireUserForPage } from '@/modules/accounts/server/session';
import { loadDraft } from '@/modules/apps/server/apps';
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
    <div className={styles.editorPage}>
      <header className={styles.editorHeader}>
        <div className={styles.editorHeaderTop}>
          <Link href="/studio" variant="subtle" className={styles.backLink}>
            <ArrowLeftIcon />
            <span>{copy.editor.backToStudio}</span>
          </Link>
          <Link href={`/studio/${draft.id}/settings`} variant="ctaSecondary">
            {copy.studio.settingsLink}
          </Link>
        </div>
        <div className={styles.editorTitleRow}>
          <h1 className={styles.editorTitle}>{draft.name}</h1>
          <Badge tone={draft.status === 'published' ? 'published' : 'draft'}>
            {draft.status === 'published' ? copy.studio.statusPublished : copy.studio.statusDraft}
          </Badge>
        </div>
      </header>
      <div className={styles.previewFrame}>
        <div className={styles.previewBar}>
          <span className={styles.previewLabel}>{copy.editor.previewLabel}</span>
        </div>
        <EditorPreview document={draft.document} />
      </div>
    </div>
  );
}
