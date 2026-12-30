import NextLink from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/components/ui/cx';
import { isAllowedImageUrl, isAllowedLinkUrl } from '@/modules/apps/document';
import type { Collection, PageV2 } from '@/modules/apps/document';
import { resolveFormFields } from '@/modules/apps/form-binding';
import type { FormContainerNode } from '@/modules/apps/form-binding';
import { isContainerComponentType } from '@/modules/apps/node-schema';
import type { Breakpoint, CanvasNode } from '@/modules/apps/node-schema';
import { sampleRecordsForCollection } from '@/modules/canvas/sample-data';
import {
  nodeAppearanceToCss,
  resolveAppearanceAtBreakpoint,
  resolveColor,
  themeOverridesToCss,
} from '@/modules/canvas/style';
import { FormFieldControl } from './FormFieldControl.client';
import type { FormFieldBindingInfo } from './FormFieldControl.client';
import { FormIsland } from './FormIsland.client';
import { InlineTextEditor } from './InlineTextEditor.client';
import { PreviewLink } from './PreviewLink.client';
import { RecordsView } from './RecordsView.client';
import { TabsIsland } from './TabsIsland.client';
import { CuratedIcon } from './icons-map';
import styles from './AppRenderer.module.css';
import type {
  CountsByCollection,
  RecordsByNode,
  RendererMode,
  RendererNavigation,
  RendererFormAdapter,
} from './types';
import type { PreviewSubmission } from './types';

const MAX_WIDTH_MAP = {
  narrow: '640px',
  wide: '960px',
  xl: '1200px',
  full: '100%',
} as const;

const ASPECT_RATIO_MAP: Record<string, string | undefined> = {
  auto: undefined,
  '1:1': '1 / 1',
  '4:3': '4 / 3',
  '16:9': '16 / 9',
  '3:2': '3 / 2',
  '21:9': '21 / 9',
};

const NUMBER_FORMAT = new Intl.NumberFormat('id-ID');
const IMAGE_PRESETS = new Set(['abstract', 'workflow', 'workspace', 'shapes', 'flow']);
// Prompt contract requires native lazy-decoded img for arbitrary https URLs and local SVG presets.
const NativeImg = 'img';

interface TreeContext {
  document: import('@/modules/apps/document').AppDocumentV2;
  page: PageV2;
  mode: RendererMode;
  embedded: boolean;
  breakpoint: Breakpoint;
  isMobile: boolean;
  recordsByNode?: RecordsByNode;
  countsByCollection?: CountsByCollection;
  navigation: RendererNavigation;
  form?: RendererFormAdapter;
  onPreviewSubmit?: (submission: PreviewSubmission) => void;
  editingNodeId?: string | null;
  onInlineEditChange?: (nodeId: string, value: string) => void;
  onInlineEditCommit?: (nodeId: string, value: string) => void;
  onInlineEditCancel?: () => void;
  h1State: { used: boolean };
}

interface FormScope {
  bindings: Record<string, FormFieldBindingInfo>;
  nestedInForm: boolean;
}

function baseNodeStyle(
  ctx: TreeContext,
  node: CanvasNode,
  extra?: CSSProperties,
): CSSProperties {
  const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
  const css: CSSProperties = { ...nodeAppearanceToCss(effective, node.hoverStyle) };
  delete css.flex;
  return {
    ...css,
    ...(ctx.mode === 'edit' && effective.hidden ? { opacity: 0.38 } : {}),
    ...extra,
  };
}

function nodeClasses(
  ctx: TreeContext,
  node: CanvasNode,
  ...extra: Array<string | false | undefined>
): string {
  const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
  const hover = node.hoverStyle;
  const hasHover = Boolean(hover && Object.keys(hover).length > 0);
  return cx(
    styles.nodeRoot,
    hasHover && styles.hoverable,
    hover?.opacity !== undefined && styles.hasHoverOpacity,
    ctx.mode === 'edit' && effective.hidden && styles.nodeHiddenEdit,
    ...extra,
  );
}

function isEffectivelyHidden(ctx: TreeContext, node: CanvasNode): boolean {
  if (ctx.mode === 'edit') return false;
  const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
  if (effective.hidden) return true;
  return false;
}

function countVisibleH1(nodes: readonly CanvasNode[], breakpoint: Breakpoint): number {
  let total = 0;
  for (const node of nodes) {
    if (resolveAppearanceAtBreakpoint(node, breakpoint).hidden) continue;
    if (node.type === 'heading' && node.props.level === 1) total += 1;
    if (node.children.length > 0) total += countVisibleH1(node.children, breakpoint);
  }
  return total;
}

function hasSubmitButtonDescendant(nodes: readonly CanvasNode[]): boolean {
  for (const child of nodes) {
    if (child.type === 'form') continue;
    if (child.type === 'button' && child.props.action.kind === 'submit') return true;
    if (child.children.length > 0 && hasSubmitButtonDescendant(child.children)) return true;
  }
  return false;
}

function pageHrefFor(path: string, basePath: string): string {
  const cleanBase = basePath.replace(/\/+$/, '');
  if (path === '') return cleanBase || '/';
  return `${cleanBase}/${path}`;
}

function pageHrefForTarget(path: string, navigation: RendererNavigation): string {
  if (navigation.mode === 'public') return pageHrefFor(path, navigation.basePath);
  return path === '' ? '/' : `/${path}`;
}

function renderPageAnchor(
  ctx: TreeContext,
  options: {
    nodeId?: string;
    nodeType?: string;
    reactKey?: string;
    targetPage: PageV2;
    className: string | undefined;
    style: CSSProperties;
    ariaCurrent?: 'page';
    children: ReactNode;
  },
): ReactNode {
  const { targetPage, className, style, children, ariaCurrent, nodeId, nodeType, reactKey } = options;
  const href = pageHrefForTarget(targetPage.path, ctx.navigation);
  const key = reactKey ?? nodeId;
  if (ctx.navigation.mode === 'public') {
    return (
      <NextLink
        key={key}
        id={nodeId}
        data-node-id={nodeId}
        data-node-type={nodeType}
        href={href}
        aria-current={ariaCurrent}
        className={className}
        style={style}
      >
        {children}
      </NextLink>
    );
  }
  if (ctx.navigation.mode === 'preview') {
    return (
      <PreviewLink
        key={key}
        nodeId={nodeId}
        nodeType={nodeType}
        href={href}
        pageId={targetPage.id}
        onNavigate={ctx.navigation.onNavigate}
        ariaCurrent={ariaCurrent}
        className={className}
        style={style}
      >
        {children}
      </PreviewLink>
    );
  }
  return (
    <a
      key={key}
      id={nodeId}
      data-node-id={nodeId}
      data-node-type={nodeType}
      href={href}
      aria-current={ariaCurrent}
      className={className}
      style={style}
    >
      {children}
    </a>
  );
}

function isInlineEditing(ctx: TreeContext, node: CanvasNode): boolean {
  if (ctx.mode !== 'edit' || ctx.editingNodeId !== node.id) return false;
  return node.type === 'heading' || node.type === 'text' || node.type === 'button' || node.type === 'link';
}

function renderInlineEditor(ctx: TreeContext, node: CanvasNode, currentValue: string): ReactNode {
  return (
    <InlineTextEditor
      nodeId={node.id}
      initialValue={currentValue}
      onChange={ctx.onInlineEditChange}
      onCommit={ctx.onInlineEditCommit}
      onCancel={ctx.onInlineEditCancel}
    />
  );
}

function inlineEditingWrapper(
  ctx: TreeContext,
  node: CanvasNode,
  currentValue: string,
  className: string,
  style: CSSProperties,
): ReactNode {
  return (
    <div
      key={node.id}
      id={node.id}
      data-node-id={node.id}
      data-node-type={node.type}
      className={className}
      style={style}
    >
      {renderInlineEditor(ctx, node, currentValue)}
    </div>
  );
}

function renderChildren(
  ctx: TreeContext,
  children: readonly CanvasNode[],
  parentType: string,
  columns: number,
  formScope?: FormScope,
): ReactNode {
  return children.map((child) => {
    const effective = resolveAppearanceAtBreakpoint(child, ctx.breakpoint);
    if (isEffectivelyHidden(ctx, child)) return null;
    const extraStyle: CSSProperties | undefined =
      parentType === 'grid' && !effective.frame.positioned
        ? {
            gridColumn: `span ${Math.max(1, Math.min(columns, effective.frame.span ?? 1))} / span ${Math.max(1, Math.min(columns, effective.frame.span ?? 1))}`,
          }
        : undefined;
    return renderNode(ctx, child, extraStyle, formScope);
  });
}

const CALLOUT_ICON: Record<'note' | 'info' | 'warning' | 'success' | 'error', string> = {
  note: 'Info',
  info: 'Info',
  warning: 'AlertTriangle',
  success: 'CheckCircle2',
  error: 'AlertCircle',
};

const CALLOUT_CLASS: Record<'note' | 'info' | 'warning' | 'success' | 'error', string | undefined> = {
  note: styles.calloutNote,
  info: styles.calloutInfo,
  warning: styles.calloutWarning,
  success: styles.calloutSuccess,
  error: styles.calloutError,
};

const CALLOUT_ROLE: Record<'note' | 'info' | 'warning' | 'success' | 'error', 'note' | 'status'> = {
  note: 'note',
  info: 'note',
  warning: 'status',
  success: 'status',
  error: 'status',
};

const BADGE_CLASS: Record<'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info', string | undefined> = {
  neutral: styles.badgeNeutral,
  primary: styles.badgePrimary,
  success: styles.badgeSuccess,
  warning: styles.badgeWarning,
  error: styles.badgeError,
  info: styles.badgeInfo,
};

const BUTTON_VARIANT_CLASS = {
  primary: styles.btnPrimary,
  secondary: styles.btnSecondary,
  outline: styles.btnOutline,
  ghost: styles.btnGhost,
  destructive: styles.btnDestructive,
} as const;

const BUTTON_SIZE_CLASS = {
  sm: styles.btnSm,
  md: undefined,
  lg: styles.btnLg,
} as const;

function flexInnerStyle(node: CanvasNode, ctx: TreeContext, defaultGap: number): CSSProperties {
  const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
  const css = nodeAppearanceToCss(effective);
  return {
    flexDirection: css.flexDirection ?? effective.style.direction ?? 'column',
    gap: css.gap ?? `${defaultGap}px`,
    rowGap: css.rowGap,
    columnGap: css.columnGap,
    flexWrap: css.flexWrap ?? effective.style.wrap ?? 'nowrap',
    justifyContent: css.justifyContent ?? 'flex-start',
    alignItems: css.alignItems ?? 'stretch',
  };
}

function renderForm(
  ctx: TreeContext,
  node: FormContainerNode,
  style: CSSProperties,
  className: string,
  nestedInForm: boolean,
): ReactNode {
  const resolved = resolveFormFields(node, ctx.document.collections);
  const bindings: Record<string, FormFieldBindingInfo> = {};
  for (const entry of resolved.entries) {
    bindings[entry.node.id] = {
      effectiveField: entry.effectiveField,
      missing: entry.missing,
      mismatch: entry.mismatch,
    };
  }
  const formScope: FormScope = { bindings, nestedInForm };
  return (
    <FormIsland
      key={node.id}
      nodeId={node.id}
      pageId={ctx.page.id}
      className={className}
      style={style}
      mode={ctx.mode}
      collectionKey={node.props.collectionKey}
      submitLabel={node.props.submitLabel}
      submitVariant={node.props.submitVariant ?? 'primary'}
      submitAlign={node.props.submitAlign ?? 'left'}
      successTitle={node.props.successTitle}
      successText={node.props.successText}
      privacyNote={node.props.privacyNote}
      effectiveFields={resolved.effectiveFields}
      hiddenInEdit={ctx.mode === 'edit' && resolveAppearanceAtBreakpoint(node, ctx.breakpoint).hidden}
      nestedInForm={nestedInForm}
      hasSubmitButtonChild={hasSubmitButtonDescendant(node.children)}
      adapter={ctx.form}
      onPreviewSubmit={ctx.onPreviewSubmit}
    >
      {renderChildren(ctx, node.children, 'form', 1, formScope)}
    </FormIsland>
  );
}

function renderNode(
  ctx: TreeContext,
  node: CanvasNode,
  extraStyle?: CSSProperties,
  formScope?: FormScope,
): ReactNode {
  if (isEffectivelyHidden(ctx, node)) return null;

  const hiddenInEdit =
    ctx.mode === 'edit' && resolveAppearanceAtBreakpoint(node, ctx.breakpoint).hidden;
  const commonRoot = {
    id: node.id,
    'data-node-id': node.id,
    'data-node-type': node.type,
    ...(hiddenInEdit ? { 'data-node-hidden': 'true' } : {}),
  } as const;

  const containerAttrs = isContainerComponentType(node.type)
    ? ({ 'data-node-container': 'true' } as const)
    : {};

  switch (node.type) {
    case 'section': {
      return (
        <section
          key={node.id}
          {...commonRoot}
          {...containerAttrs}
          className={nodeClasses(ctx, node, styles.section)}
          style={baseNodeStyle(ctx, node, extraStyle)}
        >
          <div
            className={styles.sectionInner}
            style={{
              maxWidth: MAX_WIDTH_MAP[node.props.maxWidth ?? 'wide'],
              ...flexInnerStyle(node, ctx, 20),
            }}
          >
            {renderChildren(ctx, node.children, node.type, 1, formScope)}
          </div>
        </section>
      );
    }
    case 'container': {
      const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
      const rootCss = baseNodeStyle(ctx, node, extraStyle);
      const positioned = Boolean(effective.frame.positioned);
      return (
        <div
          key={node.id}
          {...commonRoot}
          {...containerAttrs}
          className={nodeClasses(ctx, node, styles.container)}
          style={{
            ...rootCss,
            marginLeft: positioned ? rootCss.marginLeft : 'auto',
            marginRight: positioned ? rootCss.marginRight : 'auto',
            maxWidth: rootCss.maxWidth ?? MAX_WIDTH_MAP[node.props.maxWidth ?? 'wide'],
          }}
        >
          <div className={styles.containerInner} style={flexInnerStyle(node, ctx, 16)}>
            {renderChildren(ctx, node.children, node.type, 1, formScope)}
          </div>
        </div>
      );
    }
    case 'stack': {
      return (
        <div
          key={node.id}
          {...commonRoot}
          {...containerAttrs}
          className={nodeClasses(ctx, node, styles.stack)}
          style={{
            ...baseNodeStyle(ctx, node, extraStyle),
            flexDirection:
              nodeAppearanceToCss(resolveAppearanceAtBreakpoint(node, ctx.breakpoint)).flexDirection ??
              'column',
          }}
        >
          {renderChildren(ctx, node.children, node.type, 1, formScope)}
        </div>
      );
    }
    case 'grid': {
      const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
      const columns = Math.max(1, Math.min(12, effective.style.columns ?? 2));
      const template = node.props.autoFit
        ? `repeat(auto-fit, minmax(${node.props.minColumnWidth ?? 240}px, 1fr))`
        : `repeat(${columns}, minmax(0, 1fr))`;
      return (
        <div
          key={node.id}
          {...commonRoot}
          {...containerAttrs}
          className={nodeClasses(ctx, node, styles.grid)}
          style={{
            ...baseNodeStyle(ctx, node, extraStyle),
            gridTemplateColumns: template,
            ...(effective.style.gap === undefined
              ? { gap: '16px' }
              : {}),
          }}
        >
          {renderChildren(ctx, node.children, node.type, columns, formScope)}
        </div>
      );
    }
    case 'spacer': {
      const effective = resolveAppearanceAtBreakpoint(node, ctx.breakpoint);
      const height = effective.frame.height ?? node.props.height ?? 32;
      return (
        <div
          key={node.id}
          {...commonRoot}
          aria-hidden="true"
          className={nodeClasses(ctx, node, styles.spacer)}
          style={{ ...baseNodeStyle(ctx, node, extraStyle), height: `${height}px` }}
        />
      );
    }
    case 'divider': {
      const thickness = node.props.thickness ?? 1;
      const lineStyle = node.props.lineStyle ?? 'solid';
      const widthPercent = node.props.widthPercent ?? 100;
      const label = node.props.label?.trim() ?? '';
      if (!label) {
        return (
          <hr
            key={node.id}
            {...commonRoot}
            className={cx(nodeClasses(ctx, node), styles.dividerHr)}
            style={{
              ...baseNodeStyle(ctx, node, extraStyle),
              borderTopWidth: `${thickness}px`,
              borderTopStyle: lineStyle,
              width: `${widthPercent}%`,
            }}
          />
        );
      }
      const lineCss: CSSProperties = {
        borderTopWidth: `${thickness}px`,
        borderTopStyle: lineStyle,
      };
      return (
        <div
          key={node.id}
          {...commonRoot}
          role="separator"
          className={nodeClasses(ctx, node, styles.divider)}
          style={{
            ...baseNodeStyle(ctx, node, extraStyle),
            width: `${widthPercent}%`,
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        >
          <span className={styles.dividerLine} style={lineCss} aria-hidden="true" />
          <span className={styles.dividerLabel}>{label}</span>
          <span className={styles.dividerLine} style={lineCss} aria-hidden="true" />
        </div>
      );
    }
    case 'heading': {
      if (isInlineEditing(ctx, node)) {
        return inlineEditingWrapper(
          ctx,
          node,
          node.props.text,
          nodeClasses(ctx, node, styles.heading),
          { ...baseNodeStyle(ctx, node, extraStyle), fontFamily: 'var(--app-heading-font, var(--font-sans))' },
        );
      }
      const effectiveLevel = node.props.level;
      let TagName: 'h1' | 'h2' | 'h3' | 'h4';
      if (effectiveLevel === 1) {
        if (ctx.embedded) {
          TagName = 'h2';
        } else if (!ctx.h1State.used) {
          TagName = 'h1';
          ctx.h1State.used = true;
        } else {
          TagName = 'h2';
        }
      } else {
        TagName = `h${effectiveLevel}` as 'h2' | 'h3' | 'h4';
      }
      const headingClass = [
        styles.heading,
        node.props.level === 1 ? styles.headingLevel1 : undefined,
        node.props.level === 2 ? styles.headingLevel2 : undefined,
        node.props.level === 3 ? styles.headingLevel3 : undefined,
        node.props.level === 4 ? styles.headingLevel4 : undefined,
      ];
      const style: CSSProperties = {
        ...baseNodeStyle(ctx, node, extraStyle),
        fontFamily:
          nodeAppearanceToCss(resolveAppearanceAtBreakpoint(node, ctx.breakpoint)).fontFamily ??
          'var(--app-heading-font, var(--font-sans))',
      };
      return (
        <TagName key={node.id} {...commonRoot} className={nodeClasses(ctx, node, ...headingClass)} style={style}>
          {node.props.text}
        </TagName>
      );
    }
    case 'text': {
      if (isInlineEditing(ctx, node)) {
        return inlineEditingWrapper(ctx, node, node.props.body, nodeClasses(ctx, node, styles.text), baseNodeStyle(ctx, node, extraStyle));
      }
      return (
        <p key={node.id} {...commonRoot} className={nodeClasses(ctx, node, styles.text)} style={baseNodeStyle(ctx, node, extraStyle)}>
          {node.props.body}
        </p>
      );
    }
    case 'button': {
      const variant = node.props.variant ?? 'primary';
      const size = node.props.size ?? 'md';
      const className = nodeClasses(
        ctx,
        node,
        styles.btn,
        BUTTON_VARIANT_CLASS[variant],
        BUTTON_SIZE_CLASS[size],
        node.props.fullWidth && styles.btnFull,
      );
      const style = baseNodeStyle(ctx, node, extraStyle);
      if (isInlineEditing(ctx, node)) {
        return inlineEditingWrapper(ctx, node, node.props.label, className, style);
      }
      const iconEl = node.props.icon ? (
        <span className={styles.btnIcon} aria-hidden="true">
          <CuratedIcon name={node.props.icon} size={size === 'sm' ? 14 : 16} decorative />
        </span>
      ) : null;
      const inner = (
        <>
          {node.props.iconPosition === 'right' ? null : iconEl}
          <span>{node.props.label}</span>
          {node.props.iconPosition === 'right' ? iconEl : null}
        </>
      );
      const action = node.props.action;

      if (action.kind === 'page') {
        const target = ctx.document.pages.find((p) => p.id === action.pageId);
        if (target) {
          return renderPageAnchor(ctx, {
            nodeId: node.id,
            nodeType: node.type,
            targetPage: target,
            className,
            style,
            children: inner,
          });
        }
        return (
          <button key={node.id} {...commonRoot} type="button" className={className} style={style}>
            {inner}
          </button>
        );
      }

      if (action.kind === 'url') {
        if (isAllowedLinkUrl(action.url)) {
          const isHttps = action.url.startsWith('https://');
          return (
            <a
              key={node.id}
              {...commonRoot}
              href={action.url}
              target={isHttps ? '_blank' : undefined}
              rel={isHttps ? 'noopener noreferrer nofollow' : undefined}
              className={className}
              style={style}
            >
              {inner}
            </a>
          );
        }
        return (
          <button key={node.id} {...commonRoot} type="button" className={className} style={style}>
            {inner}
          </button>
        );
      }

      if (action.kind === 'anchor') {
        return (
          <a key={node.id} {...commonRoot} href={`#${action.targetNodeId}`} className={className} style={style}>
            {inner}
          </a>
        );
      }

      if (action.kind === 'submit') {
        const inForm = Boolean(formScope) && !formScope?.nestedInForm;
        return (
          <button
            key={node.id}
            {...commonRoot}
            type={ctx.mode === 'edit' || !inForm ? 'button' : 'submit'}
            className={className}
            style={style}
          >
            {inner}
          </button>
        );
      }

      return (
        <button key={node.id} {...commonRoot} type="button" className={className} style={style}>
          {inner}
        </button>
      );
    }
    case 'link': {
      const className = nodeClasses(ctx, node, styles.link);
      const style = baseNodeStyle(ctx, node, extraStyle);
      if (isInlineEditing(ctx, node)) {
        return inlineEditingWrapper(ctx, node, node.props.label, className, style);
      }
      const target = node.props.target;
      if (target.type === 'page') {
        const targetPage = ctx.document.pages.find((p) => p.id === target.pageId);
        if (targetPage) {
          return renderPageAnchor(ctx, {
            nodeId: node.id,
            nodeType: node.type,
            targetPage,
            className,
            style,
            children: node.props.label,
          });
        }
        return (
          <span key={node.id} {...commonRoot} className={className} style={style}>
            {node.props.label}
          </span>
        );
      }
      if (isAllowedLinkUrl(target.url)) {
        const isHttps = target.url.startsWith('https://');
        return (
          <a
            key={node.id}
            {...commonRoot}
            href={target.url}
            target={isHttps ? '_blank' : undefined}
            rel={isHttps ? 'noopener noreferrer nofollow' : undefined}
            className={className}
            style={style}
          >
            {node.props.label}
          </a>
        );
      }
      return (
        <span key={node.id} {...commonRoot} className={className} style={style}>
          {node.props.label}
        </span>
      );
    }
    case 'badge': {
      const tone = node.props.tone ?? 'neutral';
      return (
        <span key={node.id} {...commonRoot} className={nodeClasses(ctx, node, styles.badge, BADGE_CLASS[tone])} style={baseNodeStyle(ctx, node, extraStyle)}>
          {node.props.showDot ? <span className={styles.badgeDot} aria-hidden="true" /> : null}
          <span>{node.props.text}</span>
        </span>
      );
    }
    case 'callout': {
      const tone = node.props.tone ?? 'note';
      const showIcon = node.props.showIcon ?? true;
      return (
        <div
          key={node.id}
          {...commonRoot}
          role={CALLOUT_ROLE[tone]}
          className={nodeClasses(ctx, node, styles.callout, CALLOUT_CLASS[tone])}
          style={baseNodeStyle(ctx, node, extraStyle)}
        >
          {showIcon ? (
            <span className={styles.calloutIcon} aria-hidden="true">
              <CuratedIcon name={CALLOUT_ICON[tone]} size={20} decorative />
            </span>
          ) : null}
          <div className={styles.calloutContent}>
            {node.props.title ? <p className={styles.calloutTitle}>{node.props.title}</p> : null}
            <p className={styles.calloutBody}>{node.props.body}</p>
          </div>
        </div>
      );
    }
    case 'icon': {
      const decorative = node.props.decorative ?? true;
      const size = node.props.size ?? 24;
      return (
        <span
          key={node.id}
          {...commonRoot}
          role={decorative ? undefined : 'img'}
          aria-label={decorative ? undefined : node.props.label}
          aria-hidden={decorative ? true : undefined}
          className={nodeClasses(ctx, node, styles.iconWrap)}
          style={baseNodeStyle(ctx, node, extraStyle)}
        >
          <CuratedIcon name={node.props.icon} size={size} decorative />
        </span>
      );
    }
    case 'quote': {
      const captionParts = [node.props.author, node.props.role].filter(
        (part): part is string => Boolean(part && part.trim()),
      );
      return (
        <figure key={node.id} {...commonRoot} className={nodeClasses(ctx, node, styles.quote)} style={baseNodeStyle(ctx, node, extraStyle)}>
          <blockquote className={styles.quoteText}>{node.props.quote}</blockquote>
          {captionParts.length > 0 ? <figcaption className={styles.quoteCaption}>{captionParts.join(' — ')}</figcaption> : null}
        </figure>
      );
    }
    case 'list': {
      const items = node.props.items.filter((item) => item.trim().length > 0);
      const finalItems = items.length > 0 ? items : ctx.mode === 'edit' ? [copy.render.listItemFallback] : [];
      const marker = node.props.marker ?? 'default';
      const ordered = Boolean(node.props.ordered);
      const TagName = ordered ? 'ol' : 'ul';
      const hasIconMarker = marker === 'check' || marker === 'arrow';
      const listClass = nodeClasses(
        ctx,
        node,
        styles.list,
        ordered ? styles.listOrdered : undefined,
        !hasIconMarker ? styles.listDefault : undefined,
      );
      return (
        <TagName key={node.id} {...commonRoot} className={listClass} style={baseNodeStyle(ctx, node, extraStyle)}>
          {finalItems.map((item, index) => (
            <li key={`${node.id}-${index}`} className={styles.listItem}>
              {hasIconMarker ? (
                <span className={styles.listMarkerIcon} aria-hidden="true">
                  <CuratedIcon name={marker === 'check' ? 'Check' : 'ArrowRight'} size={16} decorative />
                </span>
              ) : null}
              <span>{item}</span>
            </li>
          ))}
        </TagName>
      );
    }
    case 'image': {
      const source = node.props.source ?? 'preset';
      const decorative = node.props.decorative ?? false;
      const alt = decorative ? '' : (node.props.alt ?? '');
      const aspectRatio = ASPECT_RATIO_MAP[node.props.aspectRatio ?? 'auto'];
      const css = nodeAppearanceToCss(resolveAppearanceAtBreakpoint(node, ctx.breakpoint));
      const frameStyle: CSSProperties = {
        aspectRatio,
        borderRadius: css.borderRadius,
        borderWidth: css.borderWidth,
        borderStyle: css.borderStyle,
        minHeight: aspectRatio === undefined ? '180px' : undefined,
      };
      const imgStyle: CSSProperties = {
        objectFit: node.props.fit ?? 'cover',
        height: aspectRatio === undefined ? 'auto' : '100%',
      };

      let body: ReactNode;
      if (source === 'url') {
        const url = node.props.url ?? '';
        if (isAllowedImageUrl(url)) {
          body = <NativeImg src={url} alt={alt} loading="lazy" decoding="async" className={styles.imageEl} style={imgStyle} />;
        } else {
          if (ctx.mode === 'public') return null;
          body = (
            <div className={styles.imagePlaceholder}>
              <CuratedIcon name="Image" size={32} decorative />
              <span>{copy.render.imagePlaceholder}</span>
            </div>
          );
        }
      } else {
        const rawPreset = node.props.preset ?? 'abstract';
        const preset = IMAGE_PRESETS.has(rawPreset) ? rawPreset : 'abstract';
        body = (
          <NativeImg
            src={`/illustrations/${preset}.svg`}
            alt={alt}
            loading="lazy"
            decoding="async"
            className={styles.imageEl}
            style={imgStyle}
          />
        );
      }

      return (
        <figure key={node.id} {...commonRoot} className={nodeClasses(ctx, node, styles.imageFigure)} style={baseNodeStyle(ctx, node, extraStyle)}>
          <div className={styles.imageFrame} style={frameStyle}>
            {body}
          </div>
          {node.props.caption ? <figcaption className={styles.imageCaption}>{node.props.caption}</figcaption> : null}
        </figure>
      );
    }
    case 'accordion': {
      const variant = node.props.variant ?? 'divider';
      return (
        <div
          key={node.id}
          {...commonRoot}
          className={nodeClasses(ctx, node, styles.accordion, variant === 'cards' ? styles.accordionCards : styles.accordionDivider)}
          style={baseNodeStyle(ctx, node, extraStyle)}
        >
          {node.props.items.map((item, index) => (
            <details
              key={item.id}
              className={styles.accordionItem}
              open={node.props.defaultOpenFirst && index === 0 ? true : undefined}
            >
              <summary className={styles.accordionSummary}>
                <span>{item.title}</span>
                <CuratedIcon name="ChevronDown" size={18} className={styles.accordionChevron} decorative />
              </summary>
              <p className={styles.accordionBody}>{item.body}</p>
            </details>
          ))}
        </div>
      );
    }
    case 'tabs': {
      const tabs = node.props.tabs;
      const firstTab = tabs[0];
      const panels: Record<string, ReactNode> = {};
      const tabIds = new Set(tabs.map((tab) => tab.id));
      for (const tab of tabs) {
        const slotChildren = node.children.filter((child) => {
          if (child.slot && tabIds.has(child.slot)) return child.slot === tab.id;
          return tab.id === firstTab?.id;
        });
        panels[tab.id] = renderChildren(ctx, slotChildren, 'tabpanel', 1, formScope);
      }
      return (
        <TabsIsland
          key={node.id}
          nodeId={node.id}
          className={nodeClasses(ctx, node, styles.tabsRoot)}
          style={baseNodeStyle(ctx, node, extraStyle)}
          tabs={tabs.map((tab) => ({ id: tab.id, label: tab.label }))}
          hiddenInEdit={ctx.mode === 'edit' && resolveAppearanceAtBreakpoint(node, ctx.breakpoint).hidden}
          variant={node.props.variant ?? 'underline'}
          panels={panels}
        />
      );
    }
    case 'navMenu': {
      const navClass = nodeClasses(ctx, node, styles.navMenu);
      const navStyle = baseNodeStyle(ctx, node, extraStyle);
      const navChildren: ReactNode[] = [];
      if (node.props.source === 'custom' && node.props.links && node.props.links.length > 0) {
        node.props.links.forEach((linkItem, index) => {
          if (linkItem.target.type === 'page') {
            const targetPage = ctx.document.pages.find((p) => p.id === (linkItem.target.type === 'page' ? linkItem.target.pageId : ''));
            if (!targetPage) return;
            const active = targetPage.id === ctx.page.id;
            const anchor = renderPageAnchor(ctx, {
              reactKey: `${node.id}-custom-${index}`,
              targetPage,
              className: styles.navLink,
              style: {},
              ariaCurrent: active ? 'page' : undefined,
              children: linkItem.label || targetPage.title || copy.render.untitledPage,
            });
            navChildren.push(anchor);
          } else if (isAllowedLinkUrl(linkItem.target.url)) {
            const isHttps = linkItem.target.url.startsWith('https://');
            navChildren.push(
              <a
                key={`${node.id}-custom-${index}`}
                href={linkItem.target.url}
                target={isHttps ? '_blank' : undefined}
                rel={isHttps ? 'noopener noreferrer nofollow' : undefined}
                className={styles.navLink}
              >
                {linkItem.label}
              </a>,
            );
          }
        });
      } else {
        for (const docPage of ctx.document.pages) {
          const active = docPage.id === ctx.page.id;
          const anchor = renderPageAnchor(ctx, {
            reactKey: docPage.id,
            targetPage: docPage,
            className: styles.navLink,
            style: {},
            ariaCurrent: active ? 'page' : undefined,
            children: docPage.title || copy.render.untitledPage,
          });
          navChildren.push(anchor);
        }
      }
      return (
        <nav key={node.id} {...commonRoot} aria-label={copy.render.navLabel} className={navClass} style={navStyle}>
          {navChildren}
        </nav>
      );
    }
    case 'form': {
      return renderForm(
        ctx,
        node,
        baseNodeStyle(ctx, node, extraStyle),
        nodeClasses(ctx, node, styles.formRoot),
        Boolean(formScope),
      );
    }
    case 'fieldText':
    case 'fieldEmail':
    case 'fieldNumber':
    case 'fieldTextarea':
    case 'fieldSelect':
    case 'fieldRadio':
    case 'fieldCheckbox':
    case 'fieldDate': {
      const entry = formScope?.bindings[node.id];
      return (
        <FormFieldControl
          key={node.id}
          node={node}
          mode={ctx.mode}
          breakpoint={ctx.breakpoint}
          entry={entry}
        />
      );
    }
    case 'records': {
      const collection: Collection | undefined = ctx.document.collections.find(
        (c) => c.key === node.props.collectionKey,
      );
      if (ctx.mode === 'public' && (!collection || collection.publicRead !== true)) return null;

      const columns = (node.props.columns ?? [])
        .map((key) => collection?.fields.find((field) => field.key === key))
        .filter((field): field is NonNullable<typeof field> => Boolean(field))
        .map((field) => ({ key: field.key, label: field.label }));

      const rootClass = nodeClasses(ctx, node, styles.recordsRoot);
      const rootStyle = baseNodeStyle(ctx, node, extraStyle);

      if (!collection) {
        return (
          <div key={node.id} {...commonRoot} className={rootClass} style={rootStyle}>
            <div className={styles.placeholderCard}>
              <p className={styles.placeholderBody}>{copy.render.missingCollection}</p>
            </div>
          </div>
        );
      }

      let rows = ctx.recordsByNode?.[node.id];
      if (rows === undefined && ctx.mode !== 'public') {
        rows = sampleRecordsForCollection(collection, node.props.limit);
      }
      const effectiveRows = rows ?? [];

      return (
        <RecordsView
          key={node.id}
          nodeId={node.id}
          className={rootClass}
          style={rootStyle}
          collectionName={collection.name}
          title={node.props.title}
          columns={columns}
          rows={effectiveRows}
          limit={node.props.limit}
          layout={node.props.layout ?? 'table'}
          showSearch={node.props.showSearch ?? false}
          showIndex={node.props.showIndex ?? false}
          emptyText={node.props.emptyText}
          hiddenInEdit={ctx.mode === 'edit' && resolveAppearanceAtBreakpoint(node, ctx.breakpoint).hidden}
          isMobile={ctx.isMobile}
        />
      );
    }
    case 'stat': {
      const source = node.props.source ?? 'collectionCount';
      const collection =
        source !== 'manual'
          ? ctx.document.collections.find((c) => c.key === node.props.collectionKey)
          : undefined;
      if (source !== 'manual' && ctx.mode === 'public' && collection?.publicRead !== true) {
        return null;
      }
      let valueText = node.props.manualValue ?? '';
      if (source !== 'manual') {
        const fallback = ctx.mode === 'public' ? 0 : 6;
        const count = collection ? (ctx.countsByCollection?.[collection.key] ?? fallback) : 0;
        valueText = NUMBER_FORMAT.format(count);
      }
      return (
        <div key={node.id} {...commonRoot} className={nodeClasses(ctx, node, styles.statRoot)} style={baseNodeStyle(ctx, node, extraStyle)}>
          <span className={styles.statLabel}>{node.props.label}</span>
          <span className={styles.statValue}>
            {valueText}
            {node.props.suffix ?? ''}
          </span>
          {node.props.caption ? <span className={styles.statCaption}>{node.props.caption}</span> : null}
        </div>
      );
    }
    default: {
      const _exhaustive: never = node;
      void _exhaustive;
      return null;
    }
  }
}

export interface RendererTreeProps {
  document: import('@/modules/apps/document').AppDocumentV2;
  pageId?: string;
  mode: RendererMode;
  embedded: boolean;
  breakpoint: Breakpoint;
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

export function RendererTree(props: RendererTreeProps) {
  const { document } = props;
  const mode = props.mode;
  const homePage =
    document.pages.find((p) => p.path === '') ?? document.pages[0];
  const page =
    (props.pageId ? document.pages.find((p) => p.id === props.pageId) : undefined) ?? homePage;
  if (!page) return <></>;

  const visibleH1Count = countVisibleH1(page.nodes, props.breakpoint);
  const navigation: RendererNavigation =
    props.navigation ?? (mode === 'edit' ? { mode: 'edit' } : { mode: 'preview', onNavigate: () => undefined });

  const ctx: TreeContext = {
    document,
    page,
    mode,
    embedded: props.embedded,
    breakpoint: props.breakpoint,
    isMobile: props.breakpoint === 'mobile',
    recordsByNode: props.recordsByNode,
    countsByCollection: props.countsByCollection,
    navigation,
    form: props.form,
    onPreviewSubmit: props.onPreviewSubmit,
    editingNodeId: props.editingNodeId,
    onInlineEditChange: props.onInlineEditChange,
    onInlineEditCommit: props.onInlineEditCommit,
    onInlineEditCancel: props.onInlineEditCancel,
    h1State: { used: false },
  };

  const bgColor = page.backgroundColor ? resolveColor(page.backgroundColor) : undefined;

  return (
    <div
      data-theme={document.theme}
      className={cx(styles.document, mode === 'edit' && styles.editMode, props.className)}
      style={themeOverridesToCss(document.themeOverrides, document.theme)}
    >
      <div className={styles.pageRoot} style={bgColor ? { backgroundColor: bgColor } : undefined}>
        {!props.embedded && visibleH1Count === 0 ? (
          <h1 className={styles.srOnly}>{page.title || copy.render.untitledPage}</h1>
        ) : null}
        <div className={styles.pageNodes}>
          {renderChildren(ctx, page.nodes, 'page', 1)}
        </div>
      </div>
    </div>
  );
}
