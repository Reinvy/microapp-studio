import { z } from 'zod';

export const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const KEY_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
export const PAGE_PATH_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export const uuidV4Schema = z.string().regex(UUID_V4_PATTERN);
export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const COLOR_TOKENS = [
  'fg',
  'muted',
  'primary',
  'onPrimary',
  'bg',
  'surface',
  'raised',
  'success',
  'warning',
  'error',
  'info',
  'accent',
  'border',
  'borderStrong',
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];
export const colorValueSchema = z.union([hexColorSchema, z.enum(COLOR_TOKENS)]);
export type ColorValue = string;

export const BREAKPOINTS = ['mobile', 'tablet', 'desktop'] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];
export const BREAKPOINT_MIN_WIDTH: Record<Breakpoint, number> = {
  mobile: 0,
  tablet: 768,
  desktop: 1024,
};

export function breakpointForWidth(width: number): Breakpoint {
  if (width >= BREAKPOINT_MIN_WIDTH.desktop) return 'desktop';
  if (width >= BREAKPOINT_MIN_WIDTH.tablet) return 'tablet';
  return 'mobile';
}

export const nodeStyleSchema = z
  .strictObject({
    color: colorValueSchema.optional(),
    backgroundColor: colorValueSchema.optional(),
    borderColor: colorValueSchema.optional(),
    fontFamily: z.enum(['sans', 'display', 'mono']).optional(),
    fontSize: z.number().int().min(10).max(96).optional(),
    fontWeight: z
      .union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)])
      .optional(),
    lineHeight: z.number().min(1).max(2.5).optional(),
    letterSpacing: z.number().min(-0.05).max(0.3).optional(),
    textAlign: z.enum(['left', 'center', 'right']).optional(),
    fontStyle: z.enum(['normal', 'italic']).optional(),
    textDecoration: z.enum(['none', 'underline', 'line-through']).optional(),
    textTransform: z.enum(['none', 'uppercase', 'lowercase', 'capitalize']).optional(),
    paddingTop: z.number().int().min(0).max(200).optional(),
    paddingRight: z.number().int().min(0).max(200).optional(),
    paddingBottom: z.number().int().min(0).max(200).optional(),
    paddingLeft: z.number().int().min(0).max(200).optional(),
    marginTop: z.number().int().min(-24).max(200).optional(),
    marginBottom: z.number().int().min(0).max(200).optional(),
    gap: z.number().int().min(0).max(120).optional(),
    rowGap: z.number().int().min(0).max(120).optional(),
    columnGap: z.number().int().min(0).max(120).optional(),
    direction: z.enum(['row', 'column']).optional(),
    wrap: z.enum(['nowrap', 'wrap']).optional(),
    justify: z.enum(['start', 'center', 'end', 'between', 'around']).optional(),
    align: z.enum(['start', 'center', 'end', 'stretch']).optional(),
    alignSelf: z.enum(['auto', 'start', 'center', 'end', 'stretch']).optional(),
    columns: z.number().int().min(1).max(12).optional(),
    radius: z.number().int().min(0).max(64).optional(),
    borderWidth: z.number().int().min(0).max(8).optional(),
    borderStyle: z.enum(['solid', 'dashed', 'dotted']).optional(),
    shadow: z.enum(['none', 'sm', 'md', 'lg', 'xl']).optional(),
    opacity: z.number().min(0.05).max(1).optional(),
    minHeight: z.number().int().min(0).max(1600).optional(),
    maxWidth: z.number().int().min(1).max(2400).optional(),
    overflow: z.enum(['visible', 'hidden', 'auto']).optional(),
  });
export type NodeStyle = z.infer<typeof nodeStyleSchema>;

export const hoverStyleSchema = z.strictObject({
  color: colorValueSchema.optional(),
  backgroundColor: colorValueSchema.optional(),
  borderColor: colorValueSchema.optional(),
  opacity: z.number().min(0.05).max(1).optional(),
  scale: z.number().min(0.9).max(1.1).optional(),
});
export type HoverStyle = z.infer<typeof hoverStyleSchema>;

export const nodeFrameSchema = z.strictObject({
  positioned: z.boolean().optional(),
  x: z.number().min(-2000).max(8000).optional(),
  y: z.number().min(-2000).max(8000).optional(),
  width: z.number().min(24).max(4000).optional(),
  height: z.number().min(8).max(4000).optional(),
  widthPercent: z.number().min(1).max(100).optional(),
  span: z.number().int().min(1).max(12).optional(),
  zIndex: z.number().int().min(0).max(100).optional(),
  alignSelf: z.enum(['auto', 'start', 'center', 'end', 'stretch']).optional(),
});
export type NodeFrame = z.infer<typeof nodeFrameSchema>;

export const breakpointOverrideSchema = z.strictObject({
  style: nodeStyleSchema.optional(),
  frame: nodeFrameSchema.optional(),
  hidden: z.boolean().optional(),
});
export type BreakpointOverride = z.infer<typeof breakpointOverrideSchema>;

export const responsiveSchema = z.strictObject({
  tablet: breakpointOverrideSchema.optional(),
  desktop: breakpointOverrideSchema.optional(),
});
export type ResponsiveOverrides = z.infer<typeof responsiveSchema>;

export const linkTargetSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('page'), pageId: z.string().max(40) }),
  z.strictObject({ type: z.literal('url'), url: z.string().max(2048) }),
]);
export type LinkTarget = z.infer<typeof linkTargetSchema>;

export const buttonActionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('page'), pageId: z.string().max(40) }),
  z.strictObject({ kind: z.literal('url'), url: z.string().max(2048) }),
  z.strictObject({ kind: z.literal('anchor'), targetNodeId: z.string().max(40) }),
  z.strictObject({ kind: z.literal('submit') }),
]);
export type ButtonAction = z.infer<typeof buttonActionSchema>;

export const fieldRequiredModeSchema = z.enum(['inherit', 'required', 'optional']);
export type FieldRequiredMode = z.infer<typeof fieldRequiredModeSchema>;

export const fieldNodePropsSchema = z.strictObject({
  fieldKey: z.string().max(40),
  labelOverride: z.string().max(100).optional(),
  placeholder: z.string().max(140).optional(),
  requiredMode: fieldRequiredModeSchema.optional(),
  hideLabel: z.boolean().optional(),
});
export type FieldNodeProps = z.infer<typeof fieldNodePropsSchema>;

const iconNameSchema = z.string().max(48);

export const propsSchemas = {
  section: z.strictObject({
    maxWidth: z.enum(['narrow', 'wide', 'xl', 'full']).optional(),
    innerPadding: z.boolean().optional(),
  }),
  container: z.strictObject({
    maxWidth: z.enum(['narrow', 'wide', 'xl', 'full']).optional(),
  }),
  stack: z.strictObject({}),
  grid: z.strictObject({
    autoFit: z.boolean().optional(),
    minColumnWidth: z.number().int().min(120).max(600).optional(),
  }),
  spacer: z.strictObject({
    height: z.number().int().min(4).max(400).optional(),
  }),
  divider: z.strictObject({
    thickness: z.number().int().min(1).max(12).optional(),
    lineStyle: z.enum(['solid', 'dashed', 'dotted']).optional(),
    widthPercent: z.number().int().min(10).max(100).optional(),
    label: z.string().max(80).optional(),
  }),
  heading: z.strictObject({
    text: z.string().max(220),
    level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  }),
  text: z.strictObject({
    body: z.string().max(6000),
  }),
  button: z.strictObject({
    label: z.string().max(80),
    variant: z.enum(['primary', 'secondary', 'outline', 'ghost', 'destructive']).optional(),
    size: z.enum(['sm', 'md', 'lg']).optional(),
    icon: iconNameSchema.optional(),
    iconPosition: z.enum(['left', 'right']).optional(),
    action: buttonActionSchema,
    fullWidth: z.boolean().optional(),
  }),
  link: z.strictObject({
    label: z.string().max(160),
    target: linkTargetSchema,
  }),
  badge: z.strictObject({
    text: z.string().max(60),
    tone: z.enum(['neutral', 'primary', 'success', 'warning', 'error', 'info']).optional(),
    showDot: z.boolean().optional(),
  }),
  callout: z.strictObject({
    tone: z.enum(['note', 'info', 'warning', 'success', 'error']).optional(),
    title: z.string().max(120).optional(),
    body: z.string().max(1200),
    showIcon: z.boolean().optional(),
  }),
  icon: z.strictObject({
    icon: iconNameSchema,
    size: z.number().int().min(12).max(120).optional(),
    decorative: z.boolean().optional(),
    label: z.string().max(100).optional(),
  }),
  quote: z.strictObject({
    quote: z.string().max(1200),
    author: z.string().max(120).optional(),
    role: z.string().max(120).optional(),
  }),
  list: z.strictObject({
    items: z.array(z.string().max(240)).min(1).max(40),
    ordered: z.boolean().optional(),
    marker: z.enum(['default', 'check', 'arrow', 'bullet']).optional(),
  }),
  image: z.strictObject({
    source: z.enum(['preset', 'url']).optional(),
    preset: z.enum(['abstract', 'workflow', 'workspace', 'shapes', 'flow']).optional(),
    url: z.string().max(2048).optional(),
    alt: z.string().max(220).optional(),
    decorative: z.boolean().optional(),
    aspectRatio: z.enum(['auto', '1:1', '4:3', '16:9', '3:2', '21:9']).optional(),
    fit: z.enum(['cover', 'contain']).optional(),
    caption: z.string().max(220).optional(),
  }),
  accordion: z.strictObject({
    items: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(40),
          title: z.string().max(180),
          body: z.string().max(2500),
        }),
      )
      .min(1)
      .max(20),
    variant: z.enum(['divider', 'cards']).optional(),
    defaultOpenFirst: z.boolean().optional(),
  }),
  tabs: z.strictObject({
    tabs: z
      .array(z.strictObject({ id: z.string().min(1).max(40), label: z.string().max(60) }))
      .min(1)
      .max(10),
    variant: z.enum(['underline', 'pills']).optional(),
  }),
  navMenu: z.strictObject({
    source: z.enum(['auto', 'custom']).optional(),
    links: z
      .array(z.strictObject({ label: z.string().max(50), target: linkTargetSchema }))
      .max(12)
      .optional(),
  }),
  form: z.strictObject({
    collectionKey: z.string().max(40),
    submitLabel: z.string().max(60),
    submitVariant: z.enum(['primary', 'secondary', 'outline']).optional(),
    submitAlign: z.enum(['left', 'center', 'right', 'stretch']).optional(),
    successTitle: z.string().max(120),
    successText: z.string().max(500),
    privacyNote: z.string().max(320).optional(),
  }),
  fieldText: fieldNodePropsSchema,
  fieldEmail: fieldNodePropsSchema,
  fieldNumber: fieldNodePropsSchema,
  fieldTextarea: fieldNodePropsSchema,
  fieldSelect: fieldNodePropsSchema,
  fieldRadio: fieldNodePropsSchema,
  fieldCheckbox: fieldNodePropsSchema,
  fieldDate: fieldNodePropsSchema,
  records: z.strictObject({
    collectionKey: z.string().max(40),
    columns: z.array(z.string().max(40)).max(10),
    limit: z.number().int().min(1).max(50),
    sort: z.enum(['newest', 'oldest']).optional(),
    layout: z.enum(['table', 'cards', 'grid']).optional(),
    showSearch: z.boolean().optional(),
    showIndex: z.boolean().optional(),
    title: z.string().max(100).optional(),
    emptyText: z.string().max(200),
  }),
  stat: z.strictObject({
    source: z.enum(['collectionCount', 'manual']).optional(),
    collectionKey: z.string().max(40).optional(),
    label: z.string().max(80),
    manualValue: z.string().max(50).optional(),
    suffix: z.string().max(20).optional(),
    caption: z.string().max(120).optional(),
  }),
} as const;

export type PropsMap = { [K in keyof typeof propsSchemas]: z.infer<(typeof propsSchemas)[K]> };
export type ComponentType = keyof PropsMap;

export const COMPONENT_TYPES = Object.keys(propsSchemas) as ComponentType[];

export type BreakpointOverrideFields = BreakpointOverride;

interface NodeBaseFields {
  id: string;
  name?: string | undefined;
  hidden?: boolean | undefined;
  locked?: boolean | undefined;
  slot?: string | undefined;
  style?: NodeStyle | undefined;
  hoverStyle?: HoverStyle | undefined;
  frame?: NodeFrame | undefined;
  responsive?: ResponsiveOverrides | undefined;
}

export type CanvasNode = {
  [K in ComponentType]: NodeBaseFields & {
    type: K;
    props: PropsMap[K];
    children: CanvasNode[];
  };
}[ComponentType];

export const MAX_NODE_CHILDREN = 120;
export const MAX_NODE_DEPTH = 10;
export const MAX_COMPONENTS_PER_PAGE = 200;
export const MAX_TOTAL_NODES = 600;
export const MAX_PAGES_V2 = 30;
export const MAX_COLLECTIONS_V2 = 30;
export const MAX_FIELDS_PER_COLLECTION_V2 = 24;
export const MAX_DOCUMENT_BYTES_V2 = 512 * 1024;

const CONTAINER_TYPE_LIST = [
  'section',
  'container',
  'stack',
  'grid',
  'tabs',
  'form',
] as const satisfies readonly ComponentType[];
export const CONTAINER_TYPES: readonly ComponentType[] = CONTAINER_TYPE_LIST;

const FORM_FIELD_TYPE_LIST = [
  'fieldText',
  'fieldEmail',
  'fieldNumber',
  'fieldTextarea',
  'fieldSelect',
  'fieldRadio',
  'fieldCheckbox',
  'fieldDate',
] as const satisfies readonly ComponentType[];
export type FormFieldNodeType = (typeof FORM_FIELD_TYPE_LIST)[number];
export const FORM_FIELD_NODE_TYPES: readonly ComponentType[] = FORM_FIELD_TYPE_LIST;

export function isContainerComponentType(type: string): type is (typeof CONTAINER_TYPE_LIST)[number] {
  return (CONTAINER_TYPES as readonly string[]).includes(type);
}

export function isFormFieldNodeType(type: string): type is FormFieldNodeType {
  return (FORM_FIELD_TYPE_LIST as readonly string[]).includes(type);
}

function nodeSchemaFor<K extends ComponentType>(type: K, props: (typeof propsSchemas)[K]) {
  return z.strictObject({
    id: uuidV4Schema,
    name: z.string().max(60).optional(),
    hidden: z.boolean().optional(),
    locked: z.boolean().optional(),
    slot: z.string().max(40).optional(),
    style: nodeStyleSchema.optional(),
    hoverStyle: hoverStyleSchema.optional(),
    frame: nodeFrameSchema.optional(),
    responsive: responsiveSchema.optional(),
    type: z.literal(type),
    props,
    children: z.array(z.lazy(() => canvasNodeSchema)).max(MAX_NODE_CHILDREN),
  });
}

export const canvasNodeSchema = z.lazy(() =>
  z.discriminatedUnion('type', [
    nodeSchemaFor('section', propsSchemas.section),
    nodeSchemaFor('container', propsSchemas.container),
    nodeSchemaFor('stack', propsSchemas.stack),
    nodeSchemaFor('grid', propsSchemas.grid),
    nodeSchemaFor('spacer', propsSchemas.spacer),
    nodeSchemaFor('divider', propsSchemas.divider),
    nodeSchemaFor('heading', propsSchemas.heading),
    nodeSchemaFor('text', propsSchemas.text),
    nodeSchemaFor('button', propsSchemas.button),
    nodeSchemaFor('link', propsSchemas.link),
    nodeSchemaFor('badge', propsSchemas.badge),
    nodeSchemaFor('callout', propsSchemas.callout),
    nodeSchemaFor('icon', propsSchemas.icon),
    nodeSchemaFor('quote', propsSchemas.quote),
    nodeSchemaFor('list', propsSchemas.list),
    nodeSchemaFor('image', propsSchemas.image),
    nodeSchemaFor('accordion', propsSchemas.accordion),
    nodeSchemaFor('tabs', propsSchemas.tabs),
    nodeSchemaFor('navMenu', propsSchemas.navMenu),
    nodeSchemaFor('form', propsSchemas.form),
    nodeSchemaFor('fieldText', propsSchemas.fieldText),
    nodeSchemaFor('fieldEmail', propsSchemas.fieldEmail),
    nodeSchemaFor('fieldNumber', propsSchemas.fieldNumber),
    nodeSchemaFor('fieldTextarea', propsSchemas.fieldTextarea),
    nodeSchemaFor('fieldSelect', propsSchemas.fieldSelect),
    nodeSchemaFor('fieldRadio', propsSchemas.fieldRadio),
    nodeSchemaFor('fieldCheckbox', propsSchemas.fieldCheckbox),
    nodeSchemaFor('fieldDate', propsSchemas.fieldDate),
    nodeSchemaFor('records', propsSchemas.records),
    nodeSchemaFor('stat', propsSchemas.stat),
  ]),
) as z.ZodType<CanvasNode, unknown>;
