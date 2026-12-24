'use client';

import { useState } from 'react';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import type { RecordsByNode } from '@/components/app-renderer/AppRenderer';
import { SegmentedControl } from '@/components/ui/SegmentedControl.client';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { copy } from '@/lib/copy';
import styles from '../../app/(public)/templates/templates.module.css';

export interface TemplateLiveDemoProps {
  document: AppDocumentV2;
  recordsByNode?: RecordsByNode;
}

export function TemplateLiveDemo({ document, recordsByNode }: TemplateLiveDemoProps) {
  const homePageId =
    document.pages.find((page) => page.path === '')?.id ?? document.pages[0]?.id ?? '';
  const [pageId, setPageId] = useState(homePageId);
  const [submissions, setSubmissions] = useState(0);

  const effectivePageId = document.pages.some((page) => page.id === pageId)
    ? pageId
    : homePageId;

  return (
    <div className={styles.liveDemo} data-demo-submissions={submissions}>
      {document.pages.length > 1 ? (
        <div className={styles.pageSwitcher}>
          <SegmentedControl
            label={copy.editor.panels.pagesHeading}
            value={effectivePageId}
            onValueChange={setPageId}
            options={document.pages.map((page) => ({ value: page.id, label: page.title }))}
            size="sm"
          />
        </div>
      ) : null}
      <AppRenderer
        document={document}
        pageId={effectivePageId}
        mode="preview"
        embedded={true}
        {...(recordsByNode ? { recordsByNode } : {})}
        navigation={{
          mode: 'preview',
          onNavigate: (nextPageId) => setPageId(nextPageId),
        }}
        form={{
          mode: 'preview',
          onSubmit: () => setSubmissions((count) => count + 1),
        }}
      />
    </div>
  );
}
