import { copy } from '@/lib/copy';
import type { ComponentType, NodeStyle, PropsMap } from '@/modules/apps/node-schema';
import {
  CONTAINER_TYPES,
  isContainerComponentType,
  isFormFieldNodeType,
} from '@/modules/apps/node-schema';

export type ComponentCategory = 'layout' | 'content' | 'interactive' | 'form' | 'data';

export interface ComponentMeta {
  type: ComponentType;
  category: ComponentCategory;
  label: string;
  description: string;
  icon: string;
  isContainer: boolean;
}

const CATEGORY_BY_TYPE: Record<ComponentType, ComponentCategory> = {
  section: 'layout',
  container: 'layout',
  stack: 'layout',
  grid: 'layout',
  spacer: 'layout',
  divider: 'layout',
  heading: 'content',
  text: 'content',
  button: 'content',
  link: 'content',
  badge: 'content',
  callout: 'content',
  icon: 'content',
  quote: 'content',
  list: 'content',
  image: 'content',
  accordion: 'content',
  tabs: 'interactive',
  navMenu: 'interactive',
  form: 'form',
  fieldText: 'form',
  fieldEmail: 'form',
  fieldNumber: 'form',
  fieldTextarea: 'form',
  fieldSelect: 'form',
  fieldRadio: 'form',
  fieldCheckbox: 'form',
  fieldDate: 'form',
  records: 'data',
  stat: 'data',
};

const ICON_BY_TYPE: Record<ComponentType, string> = {
  section: 'LayoutGrid',
  container: 'Package',
  stack: 'Layers',
  grid: 'LayoutGrid',
  spacer: 'ArrowUpRight',
  divider: 'ChevronDown',
  heading: 'Type',
  text: 'FileText',
  button: 'SquareMousePointer',
  link: 'Link',
  badge: 'Tag',
  callout: 'Info',
  icon: 'Star',
  quote: 'Quote',
  list: 'List',
  image: 'Image',
  accordion: 'ChevronsDownUp',
  tabs: 'PanelTop',
  navMenu: 'Menu',
  form: 'ClipboardList',
  fieldText: 'TextCursorInput',
  fieldEmail: 'Mail',
  fieldNumber: 'Hash',
  fieldTextarea: 'AlignLeft',
  fieldSelect: 'ChevronDown',
  fieldRadio: 'CircleDot',
  fieldCheckbox: 'SquareCheck',
  fieldDate: 'Calendar',
  records: 'Table',
  stat: 'BarChart3',
};

export const COMPONENT_CATEGORIES: readonly { id: ComponentCategory; label: string }[] = [
  { id: 'layout', label: copy.canvas.categories.layout },
  { id: 'content', label: copy.canvas.categories.content },
  { id: 'interactive', label: copy.canvas.categories.interactive },
  { id: 'form', label: copy.canvas.categories.form },
  { id: 'data', label: copy.canvas.categories.data },
];

export const COMPONENT_META: Record<ComponentType, ComponentMeta> = Object.fromEntries(
  Object.keys(CATEGORY_BY_TYPE).map((key) => {
    const type = key as ComponentType;
    return [
      type,
      {
        type,
        category: CATEGORY_BY_TYPE[type],
        label: copy.canvas.components[type],
        description: copy.canvas.componentDescriptions[type],
        icon: ICON_BY_TYPE[type],
        isContainer: isContainerComponentType(type),
      } satisfies ComponentMeta,
    ];
  }),
) as Record<ComponentType, ComponentMeta>;

export function defaultStyleFor(type: ComponentType): NodeStyle {
  switch (type) {
    case 'section':
      return {
        direction: 'column',
        align: 'stretch',
        paddingTop: 40,
        paddingBottom: 40,
        paddingLeft: 20,
        paddingRight: 20,
        gap: 20,
      };
    case 'container':
      return {
        direction: 'column',
        align: 'stretch',
        gap: 16,
        paddingTop: 24,
        paddingBottom: 24,
        paddingLeft: 24,
        paddingRight: 24,
      };
    case 'stack':
      return { direction: 'column', gap: 16, align: 'stretch', justify: 'start' };
    case 'grid':
      return { direction: 'row', gap: 20, columns: 1, align: 'stretch' };
    case 'spacer':
      return {};
    case 'divider':
      return { marginTop: 8, marginBottom: 8 };
    case 'heading':
      return { fontFamily: 'display', fontSize: 34, fontWeight: 400, lineHeight: 1.15 };
    case 'text':
      return { fontSize: 16, lineHeight: 1.6, color: 'fg' };
    case 'button':
      return { alignSelf: 'start' };
    case 'link':
      return { fontSize: 16, fontWeight: 500, color: 'primary' };
    case 'badge':
      return { alignSelf: 'start' };
    case 'callout':
      return { paddingTop: 16, paddingBottom: 16, paddingLeft: 16, paddingRight: 16, radius: 8 };
    case 'icon':
      return { color: 'primary' };
    case 'quote':
      return { fontSize: 20, lineHeight: 1.45, fontStyle: 'italic', fontFamily: 'display' };
    case 'list':
      return { fontSize: 16, lineHeight: 1.6, gap: 8 };
    case 'image':
      return {};
    case 'accordion':
      return { direction: 'column', gap: 10 };
    case 'tabs':
      return { direction: 'column', gap: 16 };
    case 'navMenu':
      return { direction: 'row', gap: 20, align: 'center', wrap: 'wrap' };
    case 'form':
      return {
        direction: 'column',
        gap: 16,
        align: 'stretch',
        paddingTop: 24,
        paddingBottom: 24,
        paddingLeft: 24,
        paddingRight: 24,
        radius: 8,
        backgroundColor: 'surface',
        borderWidth: 1,
        borderColor: 'border',
      };
    case 'fieldText':
    case 'fieldEmail':
    case 'fieldNumber':
    case 'fieldTextarea':
    case 'fieldSelect':
    case 'fieldRadio':
    case 'fieldCheckbox':
    case 'fieldDate':
      return { direction: 'column', gap: 8 };
    case 'records':
      return { gap: 12 };
    case 'stat':
      return {
        direction: 'column',
        gap: 6,
        paddingTop: 20,
        paddingBottom: 20,
        paddingLeft: 20,
        paddingRight: 20,
        radius: 8,
        backgroundColor: 'surface',
      };
    default:
      return {};
  }
}

// `border` is a semantic CSS token name; extend color token resolution for border references.
export function defaultPropsFor<K extends ComponentType>(type: K): PropsMap[K] {
  switch (type) {
    case 'section':
      return { maxWidth: 'wide', innerPadding: true } as PropsMap[K];
    case 'container':
      return { maxWidth: 'wide' } as PropsMap[K];
    case 'stack':
    case 'spacer':
    case 'divider':
      return {} as PropsMap[K];
    case 'grid':
      return { autoFit: false, minColumnWidth: 240 } as PropsMap[K];
    case 'heading':
      return { text: 'Judul bagian baru', level: 2 } as PropsMap[K];
    case 'text':
      return { body: 'Tulis pesan Anda di sini. Klik dua kali untuk mengedit langsung di kanvas.' } as PropsMap[K];
    case 'button':
      return {
        label: 'Mulai sekarang',
        variant: 'primary',
        size: 'md',
        action: { kind: 'none' },
        fullWidth: false,
      } as PropsMap[K];
    case 'link':
      return { label: 'Pelajari lebih lanjut', target: { type: 'page', pageId: '' } } as PropsMap[K];
    case 'badge':
      return { text: 'Baru', tone: 'primary', showDot: true } as PropsMap[K];
    case 'callout':
      return { tone: 'note', title: 'Informasi', body: 'Tambahkan pesan penting di sini.', showIcon: true } as PropsMap[K];
    case 'icon':
      return { icon: 'Sparkles', size: 32, decorative: true } as PropsMap[K];
    case 'quote':
      return {
        quote: 'Pelayanan yang cepat dan jelas membuat kami terus kembali.',
        author: 'Pelanggan setia',
        role: 'Klien',
      } as PropsMap[K];
    case 'list':
      return {
        items: ['Poin utama pertama', 'Manfaat kedua yang mudah dipindai', 'Langkah berikutnya yang jelas'],
        ordered: false,
        marker: 'check',
      } as PropsMap[K];
    case 'image':
      return {
        source: 'preset',
        preset: 'abstract',
        url: '',
        alt: 'Ilustrasi abstrak',
        decorative: false,
        aspectRatio: '16:9',
        fit: 'cover',
        caption: '',
      } as PropsMap[K];
    case 'accordion':
      return {
        items: [
          { id: 'faq-1', title: 'Bagaimana cara memulai?', body: 'Klik tombol mulai dan isi formulir singkat.' },
          { id: 'faq-2', title: 'Berapa lama prosesnya?', body: 'Tim kami merespons dalam 1–2 hari kerja.' },
        ],
        variant: 'divider',
        defaultOpenFirst: true,
      } as PropsMap[K];
    case 'tabs':
      return {
        tabs: [
          { id: 'tab-1', label: 'Ringkasan' },
          { id: 'tab-2', label: 'Detail' },
        ],
        variant: 'underline',
      } as PropsMap[K];
    case 'navMenu':
      return { source: 'auto', links: [] } as PropsMap[K];
    case 'form':
      return {
        collectionKey: '',
        submitLabel: 'Kirim permintaan',
        submitVariant: 'primary',
        submitAlign: 'left',
        successTitle: 'Terima kasih!',
        successText: 'Kiriman Anda sudah kami terima dan akan segera ditindaklanjuti.',
        privacyNote: 'Data yang Anda kirim hanya digunakan untuk menindaklanjuti permintaan ini.',
      } as PropsMap[K];
    case 'fieldText':
    case 'fieldEmail':
    case 'fieldNumber':
    case 'fieldTextarea':
    case 'fieldSelect':
    case 'fieldRadio':
    case 'fieldCheckbox':
    case 'fieldDate':
      return { fieldKey: '', labelOverride: '', placeholder: '', requiredMode: 'inherit', hideLabel: false } as PropsMap[K];
    case 'records':
      return {
        collectionKey: '',
        columns: [],
        limit: 12,
        sort: 'newest',
        layout: 'table',
        showSearch: true,
        showIndex: false,
        title: '',
        emptyText: 'Belum ada data untuk ditampilkan.',
      } as PropsMap[K];
    case 'stat':
      return {
        source: 'collectionCount',
        collectionKey: '',
        label: 'Total data',
        manualValue: '120+',
        suffix: '',
        caption: '',
      } as PropsMap[K];
  }
}

export const MAX_NESTED_FORM_CHILD = 'Formulir tidak dapat diletakkan di dalam Formulir lain.';

export function isAllowedDirectChild(parentType: ComponentType | null, childType: ComponentType): boolean {
  if (parentType === null) return true;
  if (!isContainerComponentType(parentType)) return false;
  if (parentType === 'form') {
    if (childType === 'form') return false;
    if (isFormFieldNodeType(childType)) return true;
    // Allow helper layout/content wrappers inside forms, excluding data display & standalone nav.
    return (
      childType === 'stack' ||
      childType === 'grid' ||
      childType === 'heading' ||
      childType === 'text' ||
      childType === 'divider' ||
      childType === 'spacer' ||
      childType === 'callout'
    );
  }
  if (parentType === 'tabs' || parentType === 'section' || parentType === 'container' || parentType === 'stack' || parentType === 'grid') {
    return true;
  }
  return CONTAINER_TYPES.includes(parentType);
}
