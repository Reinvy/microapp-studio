import type { Block as V1Block, AppDocumentV1, Field, PageV2 as V2Page } from './document';
import type { AppDocumentV2 } from './document';
import type { CanvasNode } from './node-schema';
import {
  createFieldNodeFromField,
  createNode,
  createSectionContainer,
  defaultCreateId,
  type CreateId,
} from '@/modules/canvas/factories';

function mapV1Block(
  block: V1Block,
  collections: AppDocumentV1['collections'],
  createId: CreateId,
): CanvasNode {
  switch (block.type) {
    case 'heading':
      return createNode(
        'heading',
        {
          id: block.id,
          props: { text: block.text, level: block.level },
          style: { fontSize: block.level === 2 ? 28 : 22, fontFamily: 'display' },
        },
        createId,
      );
    case 'text':
      return createNode(
        'text',
        {
          id: block.id,
          props: { body: block.body },
          style: { fontSize: 17, lineHeight: 1.6, color: 'fg' },
        },
        createId,
      );
    case 'callout':
      return createNode(
        'callout',
        {
          id: block.id,
          props: {
            tone: block.tone,
            title: block.title ?? '',
            body: block.body,
            showIcon: true,
          },
        },
        createId,
      );
    case 'divider':
      return createNode('divider', { id: block.id }, createId);
    case 'link':
      return createNode(
        'link',
        {
          id: block.id,
          props: { label: block.label, target: { ...block.target } },
        },
        createId,
      );
    case 'form': {
      const collection = collections.find((item) => item.key === block.collectionKey);
      const fieldChildren: CanvasNode[] = collection
        ? collection.fields.map((field: Field) => createFieldNodeFromField(field, createId))
        : [];
      return createNode(
        'form',
        {
          id: block.id,
          props: {
            collectionKey: block.collectionKey,
            submitLabel: block.submitLabel,
            successTitle: block.successTitle,
            successText: block.successText,
            ...(block.privacyNote !== undefined ? { privacyNote: block.privacyNote } : {}),
            submitVariant: 'primary',
            submitAlign: 'left',
          },
          style: {
            direction: 'column',
            gap: 16,
            paddingTop: 20,
            paddingBottom: 20,
            paddingLeft: 20,
            paddingRight: 20,
            radius: 6,
            backgroundColor: 'surface',
            borderWidth: 1,
            borderColor: 'border',
          },
          children: fieldChildren,
        },
        createId,
      );
    }
    case 'records':
      return createNode(
        'records',
        {
          id: block.id,
          props: {
            collectionKey: block.collectionKey,
            columns: [...block.columns],
            limit: block.limit,
            sort: 'newest',
            layout: 'table',
            showSearch: false,
            showIndex: false,
            title: '',
            emptyText: block.emptyText,
          },
        },
        createId,
      );
  }
}

export function migrateV1toV2(
  source: AppDocumentV1,
  createId: CreateId = defaultCreateId,
): AppDocumentV2 {
  const collections = source.collections.map((collection) => ({
    ...structuredClone(collection),
    fields: collection.fields.map((field) => ({ ...field })),
  }));

  const pages: V2Page[] = source.pages.map((page) => {
    const h1 = createNode(
      'heading',
      {
        props: { text: page.title, level: 1 },
        style: { fontFamily: 'display', fontSize: 36, lineHeight: 1.15 },
      },
      createId,
    );
    const mappedBlocks = page.blocks.map((block) => mapV1Block(block, source.collections, createId));
    return {
      id: page.id,
      path: page.path,
      title: page.title,
      width: page.width,
      nodes: [
        createSectionContainer(
          {
            maxWidth: page.width === 'narrow' ? 'narrow' : 'wide',
            children: [h1, ...mappedBlocks],
            style: {
              direction: 'column',
              gap: 24,
              paddingTop: 48,
              paddingBottom: 48,
              paddingLeft: 24,
              paddingRight: 24,
            },
          },
          createId,
        ),
      ],
    };
  });

  return {
    schemaVersion: 2,
    theme: source.theme,
    collections,
    pages,
  };
}
