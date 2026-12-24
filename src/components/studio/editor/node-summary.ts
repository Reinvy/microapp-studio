import type { AppDocumentV2, PageV2 } from '@/modules/apps/document';
import { FIELD_NODE_TO_FIELD_TYPE, findAncestorForm, isFormFieldNode } from '@/modules/apps/form-binding';
import { isAllowedImageUrl, isAllowedLinkUrl } from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';
import { findNodeById } from '@/modules/canvas/tree';
import { COMPONENT_META } from '@/modules/canvas/registry';

export function layerTitleFor(node: CanvasNode): string {
  if (node.name && node.name.trim()) return node.name;
  const meta = COMPONENT_META[node.type];
  switch (node.type) {
    case 'heading':
      return node.props.text.trim().slice(0, 36) || meta.label;
    case 'text':
      return node.props.body.trim().slice(0, 36) || meta.label;
    case 'button':
    case 'link':
      return node.props.label.trim().slice(0, 36) || meta.label;
    case 'badge':
      return node.props.text.trim().slice(0, 36) || meta.label;
    default:
      return meta.label;
  }
}

export function nodeHasIssue(
  node: CanvasNode,
  page: PageV2,
  document: AppDocumentV2,
): boolean {
  const pageIds = new Set(document.pages.map((p) => p.id));
  const collectionsByKey = new Map(document.collections.map((c) => [c.key, c]));

  if (node.type === 'link') {
    if (node.props.target.type === 'page') {
      return !node.props.target.pageId || !pageIds.has(node.props.target.pageId);
    }
    return node.props.target.url !== '' && !isAllowedLinkUrl(node.props.target.url);
  }
  if (node.type === 'button') {
    const action = node.props.action;
    if (action.kind === 'page') return !pageIds.has(action.pageId);
    if (action.kind === 'url') return action.url !== '' && !isAllowedLinkUrl(action.url);
    if (action.kind === 'anchor') {
      return action.targetNodeId !== '' && !findNodeById(page.nodes, action.targetNodeId);
    }
  }
  if (node.type === 'image') {
    return node.props.source === 'url' && (node.props.url ?? '') !== '' && !isAllowedImageUrl(node.props.url ?? '');
  }
  if (node.type === 'form') {
    return Boolean(node.props.collectionKey) && !collectionsByKey.has(node.props.collectionKey);
  }
  if (node.type === 'records' || node.type === 'stat') {
    if (node.type === 'stat' && node.props.source === 'manual') return false;
    const key = node.props.collectionKey ?? '';
    if (!key) return false;
    const col = collectionsByKey.get(key);
    return !col || (col.publicRead === false && node.type === 'records');
  }
  if (isFormFieldNode(node)) {
    if (!node.props.fieldKey) return false;
    const ancestorForm = findAncestorForm(page.nodes, node.id);
    if (!ancestorForm) return false;
    const col = collectionsByKey.get(ancestorForm.props.collectionKey);
    if (!col) return false;
    const field = col.fields.find((f) => f.key === node.props.fieldKey);
    if (!field) return true;
    return FIELD_NODE_TO_FIELD_TYPE[node.type] !== field.type;
  }
  return false;
}

export function nodeSummaryMeta(node: CanvasNode): string {
  return COMPONENT_META[node.type].label;
}
