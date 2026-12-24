import type { AppDocumentV2 } from '@/modules/apps/document';
import type { FieldValueMap, PublicFormState } from '@/modules/records/fields';

export interface RenderRecord {
  id: string;
  data: Readonly<Record<string, unknown>>;
  createdAt?: string;
}

export type RecordsByNode = Readonly<Record<string, readonly RenderRecord[]>>;
export type CountsByCollection = Readonly<Record<string, number>>;
export type RendererMode = 'edit' | 'preview' | 'public';

export interface PreviewSubmission {
  pageId: string;
  nodeId: string;
  blockId?: string;
  collectionKey: string;
  data: FieldValueMap;
}

export type RendererNavigation =
  | { mode: 'public'; basePath: string }
  | { mode: 'preview'; onNavigate: (pageId: string) => void }
  | { mode: 'edit' };

export type RendererFormAdapter =
  | { mode: 'preview'; onSubmit?: (submission: PreviewSubmission) => void }
  | {
      mode: 'public';
      slug: string;
      action: (state: PublicFormState, formData: FormData) => Promise<PublicFormState>;
    };

export interface AppRendererProps {
  document: AppDocumentV2;
  pageId?: string;
  mode?: RendererMode;
  embedded?: boolean;
  previewWidth?: number;
  recordsByNode?: RecordsByNode;
  countsByCollection?: CountsByCollection;
  navigation?: RendererNavigation;
  form?: RendererFormAdapter;
  onPreviewSubmit?: (submission: PreviewSubmission) => void;
  editingNodeId?: string | null;
  onInlineEditChange?: (nodeId: string, value: string) => void;
  onInlineEditCommit?: (nodeId: string, value: string) => void;
  onInlineEditCancel?: () => void;
  className?: string;
}
