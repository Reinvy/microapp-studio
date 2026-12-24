'use client';

import { useMemo, useState } from 'react';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import type { RecordsByNode } from '@/components/app-renderer/AppRenderer';
import { validateDocument } from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';
import type { TemplateDefinition } from '@/modules/templates/catalog';

export interface TemplateDemoProps {
  template: TemplateDefinition;
}

function collectRecordsNodes(
  nodes: readonly CanvasNode[],
  out: Array<Extract<CanvasNode, { type: 'records' }>> = [],
): Array<Extract<CanvasNode, { type: 'records' }>> {
  for (const node of nodes) {
    if (node.type === 'records') out.push(node);
    if (node.children.length > 0) collectRecordsNodes(node.children, out);
  }
  return out;
}

export function TemplateDemo({ template }: TemplateDemoProps) {
  const doc = useMemo(() => {
    const result = validateDocument(template.document);
    return result.ok ? result.document : null;
  }, [template.document]);

  const homePageId = useMemo(() => {
    if (!doc) return '';
    return (doc.pages.find((page) => page.path === '') ?? doc.pages[0])?.id ?? '';
  }, [doc]);

  const [requestedPageId, setRequestedPageId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState(0);

  const recordsByNode = useMemo<RecordsByNode>(() => {
    if (!doc) return {};
    const map: Record<string, RecordsByNode[string]> = {};
    for (const page of doc.pages) {
      for (const recordsNode of collectRecordsNodes(page.nodes)) {
        const demoRows = template.demoRecords[recordsNode.props.collectionKey];
        if (demoRows) map[recordsNode.id] = demoRows;
      }
    }
    return map;
  }, [doc, template.demoRecords]);

  if (!doc) return null;

  const activePageId =
    requestedPageId && doc.pages.some((page) => page.id === requestedPageId)
      ? requestedPageId
      : homePageId;

  return (
    <div data-demo-submissions={submissions}>
      <AppRenderer
        document={doc}
        pageId={activePageId}
        mode="preview"
        embedded={true}
        recordsByNode={recordsByNode}
        navigation={{
          mode: 'preview',
          onNavigate: (nextPageId) => setRequestedPageId(nextPageId),
        }}
        form={{
          mode: 'preview',
          onSubmit: () => setSubmissions((count) => count + 1),
        }}
      />
    </div>
  );
}
