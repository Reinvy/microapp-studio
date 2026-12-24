import type { JSX } from 'react';
import { breakpointForWidth } from '@/modules/apps/node-schema';
import { MeasuredRenderer } from './MeasuredRenderer.client';
import { RendererTree } from './RendererTree';
import type { AppRendererProps } from './types';

export type {
  RenderRecord,
  RecordsByNode,
  CountsByCollection,
  RendererMode,
  PreviewSubmission,
  RendererNavigation,
  RendererFormAdapter,
  AppRendererProps,
} from './types';

const NOOP_NAVIGATE = (): void => undefined;

export function AppRenderer(props: AppRendererProps): JSX.Element {
  const mode = props.mode ?? 'preview';
  const navigation =
    props.navigation ?? (mode === 'edit' ? { mode: 'edit' as const } : { mode: 'preview' as const, onNavigate: NOOP_NAVIGATE });

  if (props.previewWidth !== undefined) {
    return (
      <RendererTree
        document={props.document}
        pageId={props.pageId}
        mode={mode}
        embedded={props.embedded ?? false}
        breakpoint={breakpointForWidth(props.previewWidth)}
        recordsByNode={props.recordsByNode}
        countsByCollection={props.countsByCollection}
        navigation={navigation}
        form={props.form}
        onPreviewSubmit={props.onPreviewSubmit}
        editingNodeId={props.editingNodeId}
        onInlineEditChange={props.onInlineEditChange}
        onInlineEditCommit={props.onInlineEditCommit}
        onInlineEditCancel={props.onInlineEditCancel}
        className={props.className}
      />
    );
  }

  return (
    <MeasuredRenderer
      document={props.document}
      pageId={props.pageId}
      mode={mode}
      embedded={props.embedded ?? false}
      recordsByNode={props.recordsByNode}
      countsByCollection={props.countsByCollection}
      navigation={navigation}
      form={props.form}
      onPreviewSubmit={props.onPreviewSubmit}
      editingNodeId={props.editingNodeId}
      onInlineEditChange={props.onInlineEditChange}
      onInlineEditCommit={props.onInlineEditCommit}
      onInlineEditCancel={props.onInlineEditCancel}
      className={props.className}
    />
  );
}
