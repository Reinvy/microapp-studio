'use client';

import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import type { RecordsByNode } from '@/components/app-renderer/AppRenderer';
import type { AppDocumentV2 } from '@/modules/apps/document';
import styles from '../../app/(public)/templates/templates.module.css';

export interface TemplateCardPreviewProps {
  document: AppDocumentV2;
  recordsByNode?: RecordsByNode;
}

export function TemplateCardPreview({ document, recordsByNode }: TemplateCardPreviewProps) {
  return (
    <div className={styles.scaledPreviewHost} inert aria-hidden="true">
      <div className={styles.scaledPreview}>
        <AppRenderer
          document={document}
          mode="preview"
          embedded={true}
          previewWidth={640}
          {...(recordsByNode ? { recordsByNode } : {})}
          form={{ mode: 'preview' }}
        />
      </div>
    </div>
  );
}
