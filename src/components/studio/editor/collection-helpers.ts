import type { AppDocumentV2, Collection } from '@/modules/apps/document';
import { isFormFieldNode } from '@/modules/apps/form-binding';
import { walkNodes } from '@/modules/canvas/tree';

export function reorderFieldInCollection(
  document: AppDocumentV2,
  collectionKey: string,
  fieldKey: string,
  direction: 'up' | 'down',
): AppDocumentV2 {
  return {
    ...document,
    collections: document.collections.map((collection) => {
      if (collection.key !== collectionKey) return collection;
      const index = collection.fields.findIndex((f) => f.key === fieldKey);
      const target = direction === 'up' ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= collection.fields.length) return collection;
      const fields = [...collection.fields];
      const [item] = fields.splice(index, 1);
      fields.splice(target, 0, item!);
      return { ...collection, fields };
    }),
  };
}

export function countCollectionReferences(
  document: AppDocumentV2,
  collectionKey: string,
): number {
  let count = 0;
  for (const page of document.pages) {
    walkNodes(page.nodes, (node) => {
      if (node.type === 'form' && node.props.collectionKey === collectionKey) count += 1;
      else if (node.type === 'records' && node.props.collectionKey === collectionKey) count += 1;
      else if (
        node.type === 'stat' &&
        node.props.source !== 'manual' &&
        node.props.collectionKey === collectionKey
      ) {
        count += 1;
      }
    });
  }
  return count;
}

export function countFieldReferences(
  document: AppDocumentV2,
  collection: Collection,
  fieldKey: string,
): number {
  let count = 0;
  for (const page of document.pages) {
    const visit = (nodes: readonly (typeof page.nodes)[number][], insideFormKey: string | null) => {
      for (const node of nodes) {
        const nextFormKey =
          node.type === 'form'
            ? node.props.collectionKey
            : insideFormKey;
        if (node.type === 'records' && node.props.collectionKey === collection.key) {
          if (node.props.columns.includes(fieldKey)) count += 1;
        }
        if (isFormFieldNode(node) && nextFormKey === collection.key && node.props.fieldKey === fieldKey) {
          count += 1;
        }
        if (node.children.length) visit(node.children, nextFormKey);
      }
    };
    visit(page.nodes, null);
  }
  return count;
}
