'use client';

import { useState } from 'react';
import { AppRenderer } from '@/components/app-renderer/AppRenderer.client';
import type { AppDocumentV1 } from '@/modules/apps/document';

export interface EditorPreviewProps {
  document: AppDocumentV1;
}

export function EditorPreview({ document }: EditorPreviewProps) {
  const firstPageId = document.pages[0]?.id ?? '';
  const [pageId, setPageId] = useState(firstPageId);
  const [submissions, setSubmissions] = useState(0);

  return (
    <div data-preview-submissions={submissions}>
      <AppRenderer
        document={document}
        pageId={pageId}
        navigation={{ mode: 'preview', onNavigate: setPageId }}
        form={{
          mode: 'preview',
          onSubmit: () => setSubmissions((count) => count + 1),
        }}
      />
    </div>
  );
}
