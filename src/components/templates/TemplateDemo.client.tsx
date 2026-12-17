'use client';

import { useState } from 'react';
import { AppRenderer } from '@/components/app-renderer/AppRenderer.client';
import type { TemplateDefinition } from '@/modules/templates/catalog';

export interface TemplateDemoProps {
  template: TemplateDefinition;
}

export function TemplateDemo({ template }: TemplateDemoProps) {
  const firstPageId = template.document.pages[0]?.id ?? '';
  const [pageId, setPageId] = useState(firstPageId);
  const [submissions, setSubmissions] = useState(0);

  return (
    <div data-demo-submissions={submissions}>
      <AppRenderer
        document={template.document}
        pageId={pageId}
        recordsByCollection={template.demoRecords}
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
