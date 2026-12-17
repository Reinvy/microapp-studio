import { AppRenderer } from '@/components/app-renderer/AppRenderer.client';
import { Link } from '@/components/ui/Link';
import { copy } from '@/lib/copy';
import type { AppDocumentV1, Page } from '@/modules/apps/document';
import type { PublicFormState } from '@/modules/records/fields';
import type { RecordsByCollection } from '@/modules/records/types';
import styles from './PublicAppView.module.css';

export interface PublicAppViewProps {
  slug: string;
  document: AppDocumentV1;
  page: Page;
  recordsByCollection: RecordsByCollection;
  submitAction: (state: PublicFormState, formData: FormData) => Promise<PublicFormState>;
}

export function PublicAppView({
  slug,
  document,
  page,
  recordsByCollection,
  submitAction,
}: PublicAppViewProps) {
  return (
    <div className={styles.shell} data-theme={document.theme}>
      <main className={styles.main}>
        <AppRenderer
          document={document}
          pageId={page.id}
          recordsByCollection={recordsByCollection}
          navigation={{ mode: 'public', basePath: `/a/${slug}` }}
          form={{ mode: 'public', slug, action: submitAction }}
        />
      </main>
      <footer className={styles.footer}>
        <Link href="/" variant="subtle" className={styles.attribution}>
          {copy.publicApp.attribution}
        </Link>
      </footer>
    </div>
  );
}
