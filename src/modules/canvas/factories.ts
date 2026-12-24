import { defaultPropsFor, defaultStyleFor } from './registry';
import {
  FIELD_TYPE_TO_FIELD_NODE,
  type FormFieldCanvasNode,
} from '@/modules/apps/form-binding';
import { slugify } from '@/modules/apps/slug';
import type {
  CanvasNode,
  ComponentType,
  FieldNodeProps,
  NodeFrame,
  NodeStyle,
  PropsMap,
} from '@/modules/apps/node-schema';
import type { AppDocumentV2, Collection, Field, PageV2 as Page } from '@/modules/apps/document';

export type CreateId = () => string;

export const defaultCreateId: CreateId = () => globalThis.crypto.randomUUID();

export function createNode<K extends ComponentType>(
  type: K,
  options: {
    id?: string;
    props?: Partial<PropsMap[K]>;
    style?: NodeStyle;
    frame?: NodeFrame;
    children?: CanvasNode[];
    hidden?: boolean;
    locked?: boolean;
    slot?: string;
    name?: string;
  } = {},
  createId: CreateId = defaultCreateId,
): Extract<CanvasNode, { type: K }> {
  const baseProps = structuredClone(defaultPropsFor(type)) as PropsMap[K];
  const mergedProps = { ...baseProps, ...(options.props ?? {}) } as PropsMap[K];
  const defaultStyle = defaultStyleFor(type);
  const style =
    options.style !== undefined ? { ...defaultStyle, ...options.style } : defaultStyle;

  return {
    id: options.id ?? createId(),
    type,
    props: mergedProps,
    ...(Object.keys(style).length > 0 ? { style } : {}),
    ...(options.frame !== undefined ? { frame: options.frame } : {}),
    ...(options.hidden !== undefined ? { hidden: options.hidden } : {}),
    ...(options.locked !== undefined ? { locked: options.locked } : {}),
    ...(options.slot !== undefined ? { slot: options.slot } : {}),
    ...(options.name !== undefined ? { name: options.name } : {}),
    children: options.children ? [...options.children] : [],
  } as Extract<CanvasNode, { type: K }>;
}

export function createFieldNodeFromField(
  field: Field,
  createId: CreateId = defaultCreateId,
  overrides: Partial<FieldNodeProps> = {},
): FormFieldCanvasNode {
  const type = FIELD_TYPE_TO_FIELD_NODE[field.type];
  const props: FieldNodeProps = {
    fieldKey: field.key,
    labelOverride: '',
    placeholder: field.placeholder ?? '',
    requiredMode: 'inherit',
    hideLabel: false,
    ...overrides,
  };
  return createNode(
    type,
    { props: props as never },
    createId,
  ) as FormFieldCanvasNode;
}

export function createFieldNodeOfType(
  nodeType: Extract<
    ComponentType,
    | 'fieldText'
    | 'fieldEmail'
    | 'fieldNumber'
    | 'fieldTextarea'
    | 'fieldSelect'
    | 'fieldRadio'
    | 'fieldCheckbox'
    | 'fieldDate'
  >,
  fieldKey: string,
  createId: CreateId = defaultCreateId,
): FormFieldCanvasNode {
  const base = createNode(nodeType, { props: { fieldKey } }, createId);
  return base as FormFieldCanvasNode;
}

export function createSectionContainer(
  options: {
    maxWidth?: 'narrow' | 'wide' | 'xl' | 'full';
    children?: CanvasNode[];
    style?: NodeStyle;
    props?: Partial<PropsMap['section']>;
  } = {},
  createId: CreateId = defaultCreateId,
): CanvasNode {
  return createNode(
    'section',
    {
      props: { maxWidth: options.maxWidth ?? 'wide', innerPadding: true, ...options.props },
      style: options.style,
      children: options.children,
    },
    createId,
  );
}

export function createPage(
  options: {
    title?: string;
    path?: string;
    width?: 'narrow' | 'wide' | 'xl' | 'full';
    withStarterContent?: boolean;
  } = {},
  createId: CreateId = defaultCreateId,
): Page {
  const title = options.title ?? 'Halaman baru';
  const path = options.path !== undefined ? options.path : slugify(title) || 'halaman';
  const width = options.width ?? 'wide';

  const children: CanvasNode[] = [
    createNode(
      'heading',
      {
        props: { text: title, level: 1 },
        style: { fontFamily: 'display', fontSize: 40, lineHeight: 1.15 },
      },
      createId,
    ),
  ];

  if (options.withStarterContent !== false) {
    children.push(
      createNode(
        'text',
        {
          props: { body: 'Sambut pengunjung Anda dengan informasi utama dan ajakan yang jelas.' },
          style: { fontSize: 18, color: 'muted' },
        },
        createId,
      ),
    );
  }

  return {
    id: createId(),
    path,
    title,
    width,
    nodes: [createSectionContainer({ maxWidth: width, children }, createId)],
  };
}

export function createEmptyDocumentV2(createId: CreateId = defaultCreateId): AppDocumentV2 {
  return {
    schemaVersion: 2,
    theme: 'light',
    collections: [],
    pages: [createPage({ title: 'Halaman 1', path: '', withStarterContent: true }, createId)],
  };
}

export function uniqueCollectionKey(base: string, existing: readonly Collection[]): string {
  const clean = base.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+/, '') || 'koleksi';
  const start = /^[a-z]/.test(clean) ? clean : `k_${clean}`;
  const trimmed = start.slice(0, 32).replace(/_+$/, '') || 'koleksi';
  if (!existing.some((item) => item.key === trimmed)) return trimmed;
  for (let i = 2; i < 1000; i += 1) {
    const suffix = `_${i}`;
    const candidate = `${trimmed.slice(0, 32 - suffix.length)}${suffix}`;
    if (!existing.some((item) => item.key === candidate)) return candidate;
  }
  return `${trimmed.slice(0, 24)}_${createShortRandom()}`;
}

export function uniqueFieldKey(base: string, fields: readonly Field[]): string {
  const clean = base.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+/, '') || 'bidang';
  const start = (/^[a-z]/.test(clean) ? clean : `f_${clean}`).slice(0, 32).replace(/_+$/, '') || 'bidang';
  if (!fields.some((item) => item.key === start)) return start;
  for (let i = 2; i < 1000; i += 1) {
    const suffix = `_${i}`;
    const candidate = `${start.slice(0, 32 - suffix.length)}${suffix}`;
    if (!fields.some((item) => item.key === candidate)) return candidate;
  }
  return `${start.slice(0, 24)}_${createShortRandom()}`;
}

function createShortRandom(): string {
  return Math.floor(Math.random() * 46656).toString(36);
}
