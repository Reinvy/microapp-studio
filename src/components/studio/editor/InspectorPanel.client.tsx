'use client';

import { useState } from 'react';
import { Copy, Lock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog.client';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { PAGE_PATH_PATTERN } from '@/modules/apps/document';
import type { Breakpoint, CanvasNode, NodeFrame, NodeStyle } from '@/modules/apps/node-schema';
import {
  alignComponentsCommand,
  removeComponentsCommand,
  updateNodePropsCommand,
  updateNodeStyleCommand,
  updatePageSettingsCommand,
} from '@/modules/canvas/commands';
import { updateNodeMetadata } from '@/modules/canvas/tree';
import { findNodeById } from '@/modules/canvas/tree';
import { isContainerComponentType } from '@/modules/apps/node-schema';
import { COMPONENT_META } from '@/modules/canvas/registry';
import { resolveColorToHex } from './theme-palettes';
import { PaletteIcon } from './palette-icons';
import { ThemeBuilderPanel } from './ThemeBuilderPanel';
import { ContentTab } from './inspector-content';
import { DesignTab } from './inspector-design';
import { PositionTab, applyFrameCommandForBreakpoint } from './inspector-position';
import {
  ColorControl,
  CollapsibleSection,
  SelectField,
  TextField,
  BufferedTextField,
} from './InspectorControls';
import type { EditorDevice } from '@/modules/apps/editor-state';
import { breakpointForDevice } from './types';
import styles from './panels.module.css';

export type InspectorTab = 'content' | 'design' | 'position';

export interface InspectorPanelProps {
  document: AppDocumentV2;
  editPageId: string;
  selectedNodeIds: string[];
  primarySelectedId: string | null;
  device: EditorDevice;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onApplyDocument: (
    nextDoc: AppDocumentV2,
    options?: { label?: string; coalesceKey?: string; skipHistory?: boolean },
  ) => void;
  onSelectNodes: (ids: string[]) => void;
  onRequestPositionMode: (ids: string[], positioned: boolean) => void;
  onDuplicate: (ids: string[]) => void;
  onAnnounce: (message: string) => void;
}

export function InspectorPanel({
  document,
  editPageId,
  selectedNodeIds,
  primarySelectedId,
  device,
  activeTab,
  onTabChange,
  onApplyDocument,
  onSelectNodes,
  onRequestPositionMode,
  onDuplicate,
  onAnnounce,
}: InspectorPanelProps) {
  const page = document.pages.find((p) => p.id === editPageId) ?? document.pages[0];
  const [bpOverride, setBpOverride] = useState<{
    device: InspectorPanelProps['device'];
    bp: Breakpoint | null;
  } | null>(null);
  const [deleteTargetKey, setDeleteTargetKey] = useState<string | null>(null);

  if (!page) return null;

  const primaryId = primarySelectedId ?? selectedNodeIds[selectedNodeIds.length - 1] ?? null;
  const primaryNode = primaryId ? findNodeById(page.nodes, primaryId) ?? null : null;
  const targetIds =
    selectedNodeIds.length > 0 ? selectedNodeIds.filter((id) => findNodeById(page.nodes, id)) : [];
  const overrideBp = bpOverride && bpOverride.device === device ? bpOverride.bp : null;
  const deleteOpen =
    deleteTargetKey !== null && deleteTargetKey === targetIds.join('|') && targetIds.length > 0;

  const styleBreakpoint = overrideBp ?? breakpointForDevice(device);
  const themeHex = Object.fromEntries(
    (['fg', 'muted', 'primary', 'onPrimary', 'bg', 'surface', 'raised', 'success', 'warning', 'error', 'info', 'accent', 'border', 'borderStrong'] as const).map(
      (token) => [token, resolveColorToHex(token, document.theme, document.themeOverrides)],
    ),
  ) as Record<string, string>;

  const applyProps = (patch: Record<string, unknown>, coalesceKey?: string) => {
    if (!primaryNode) return;
    const compatibleIds = targetIds.filter(
      (id) => findNodeById(page.nodes, id)?.type === primaryNode.type,
    );
    const nextDoc = updateNodePropsCommand(document, editPageId, compatibleIds, patch);
    onApplyDocument(nextDoc, coalesceKey ? { coalesceKey } : undefined);
  };

  const applyStyle = (patch: Partial<NodeStyle>, coalesceKey?: string) => {
    if (targetIds.length === 0) return;
    const nextDoc = updateNodeStyleCommand(document, editPageId, targetIds, patch, styleBreakpoint);
    onApplyDocument(nextDoc, coalesceKey ? { coalesceKey } : undefined);
  };

  const applyFrame = (patch: Partial<NodeFrame>, coalesceKey?: string) => {
    if (targetIds.length === 0) return;
    const nextDoc = applyFrameCommandForBreakpoint(
      document,
      editPageId,
      targetIds,
      patch,
      styleBreakpoint,
    );
    onApplyDocument(nextDoc, coalesceKey ? { coalesceKey } : undefined);
  };

  if (selectedNodeIds.length === 0 || !primaryNode) {
    const otherPages = document.pages.filter((p) => p.id !== page.id);
    const duplicatePath = otherPages.some((p) => p.path === page.path);
    return (
      <div className={styles.panelRoot} data-testid="inspector-panel">
        <div className={styles.panelScroll}>
          <div className={styles.stackSm}>
            <strong className={styles.cardTitle}>{copy.canvas.inspector.emptyTitle}</strong>
            <p className={styles.hint}>{copy.canvas.inspector.emptyBody}</p>
          </div>

          <CollapsibleSection title={copy.canvas.inspector.sectionPage}>
            <TextField
              label={copy.canvas.inspector.titleLabel}
              value={page.title}
              maxLength={80}
              onChange={(title) =>
                onApplyDocument(updatePageSettingsCommand(document, page.id, { title }), {
                  coalesceKey: `page:${page.id}:title`,
                })
              }
            />
            {page.path === '' ? (
              <div className={styles.field}>
                <label className={styles.label}>{copy.canvas.inspector.pathLabel}</label>
                <input
                  className={styles.input}
                  value="/"
                  readOnly
                  aria-readonly="true"
                  aria-label={copy.canvas.inspector.pathLabel}
                />
                <p className={styles.hint}>{copy.canvas.inspector.pathHomeLockedHelp}</p>
              </div>
            ) : (
              <BufferedTextField
                label={copy.canvas.inspector.pathLabel}
                value={page.path}
                maxLength={40}
                help={copy.canvas.inspector.pathFormatHint}
                validate={(v) => PAGE_PATH_PATTERN.test(v) && !otherPages.some((p) => p.path === v)}
                invalidMessage={
                  duplicatePath && PAGE_PATH_PATTERN.test(page.path)
                    ? copy.canvas.inspector.pathDuplicateHint
                    : copy.canvas.inspector.pathFormatHint
                }
                mono
                onCommit={(path) =>
                  onApplyDocument(updatePageSettingsCommand(document, page.id, { path }), {
                    coalesceKey: `page:${page.id}:path`,
                  })
                }
              />
            )}
            <SelectField
              label={copy.canvas.layers.pageWidthLabel}
              value={page.width}
              onChange={(width) =>
                onApplyDocument(
                  updatePageSettingsCommand(document, page.id, {
                    width: width as typeof page.width,
                  }),
                )
              }
              options={[
                { value: 'narrow', label: copy.canvas.layers.widthNarrow },
                { value: 'wide', label: copy.canvas.layers.widthWide },
                { value: 'xl', label: copy.canvas.layers.widthXl },
                { value: 'full', label: copy.canvas.layers.widthFull },
              ]}
            />
            <ColorControl
              label={copy.canvas.inspector.pageBgLabel}
              value={page.backgroundColor}
              themePalette={themeHex}
              onChange={(backgroundColor) =>
                onApplyDocument(updatePageSettingsCommand(document, page.id, { backgroundColor }))
              }
            />
            <TextField
              label={copy.canvas.inspector.seoDescriptionLabel}
              value={page.seoDescription ?? ''}
              maxLength={160}
              multiline
              rows={3}
              onChange={(seoDescription) =>
                onApplyDocument(
                  updatePageSettingsCommand(document, page.id, { seoDescription }),
                  { coalesceKey: `page:${page.id}:seo` },
                )
              }
            />
          </CollapsibleSection>

          <CollapsibleSection title={copy.canvas.inspector.sectionTheme} defaultOpen={false}>
            <ThemeBuilderPanel document={document} onApply={onApplyDocument} />
          </CollapsibleSection>
        </div>
      </div>
    );
  }

  const meta = COMPONENT_META[primaryNode.type];
  const mixedTypes = selectedNodeIds.some(
    (id) => findNodeById(page.nodes, id)?.type !== primaryNode.type,
  );

  return (
    <div className={styles.panelRoot} data-testid="inspector-panel">
      <div className={styles.tabsBar}>
        {(
          [
            ['content', copy.canvas.inspector.tabContent],
            ['design', copy.canvas.inspector.tabDesign],
            ['position', copy.canvas.inspector.tabPosition],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`${styles.tabBtn} ${activeTab === id ? styles.tabBtnActive : ''}`}
            aria-pressed={activeTab === id}
            onClick={() => onTabChange(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.panelScroll}>
        <div className={styles.card}>
          <div className={styles.rowBetween}>
            <div className={styles.row}>
              <span className={styles.compIconBox}>
                <PaletteIcon name={meta.icon} size={16} />
              </span>
              <div className={styles.stackSm}>
                <strong className={styles.cardTitle}>{meta.label}</strong>
                <span className={styles.labelMuted}>
                  {isContainerComponentType(primaryNode.type)
                    ? copy.canvas.categories.layout
                    : meta.description}
                </span>
              </div>
            </div>
          </div>
          <TextField
            label={copy.canvas.inspector.layerNameLabel}
            value={primaryNode.name ?? ''}
            maxLength={60}
            onChange={(name) => {
              const nodes = updateNodeMetadata(page.nodes, primaryNode.id, {
                name: name || undefined,
              });
              onApplyDocument(
                {
                  ...document,
                  pages: document.pages.map((p) =>
                    p.id === editPageId ? { ...p, nodes } : p,
                  ),
                },
                { coalesceKey: `node:${primaryNode.id}:name` },
              );
            }}
          />
          <div className={styles.row}>
            <button
              type="button"
              className={styles.iconBtnSm}
              aria-label={copy.canvas.layers.duplicate}
              title={copy.canvas.layers.duplicate}
              onClick={() => onDuplicate(targetIds)}
            >
              <Copy size={15} />
            </button>
            <button
              type="button"
              className={`${styles.iconBtnSm} ${primaryNode.locked ? styles.iconBtnSmActive : ''}`}
              aria-label={primaryNode.locked ? copy.canvas.layers.unlock : copy.canvas.layers.lock}
              title={primaryNode.locked ? copy.canvas.layers.unlock : copy.canvas.layers.lock}
              aria-pressed={Boolean(primaryNode.locked)}
              onClick={() => {
                // handled via document map preserving toggling semantics
                const next = toggleLockedFlag(document, editPageId, targetIds);
                onApplyDocument(next);
              }}
            >
              <Lock size={15} />
            </button>
            <button
              type="button"
              className={styles.iconBtnSm}
              aria-label={copy.canvas.layers.delete}
              title={copy.canvas.layers.delete}
              onClick={() => setDeleteTargetKey(targetIds.join('|'))}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        {selectedNodeIds.length > 1 ? (
          <div className={styles.infoBox}>
            <strong>{interpolate(copy.canvas.stage.multiSelected, { count: selectedNodeIds.length })}</strong>
            <span>{interpolate(copy.canvas.inspector.selectedBanner, { count: selectedNodeIds.length })}</span>
            <div className={styles.row}>
              {(
                [
                  ['left', copy.canvas.stage.alignLeft],
                  ['centerX', copy.canvas.stage.alignCenterX],
                  ['right', copy.canvas.stage.alignRight],
                  ['top', copy.canvas.stage.alignTop],
                  ['middleY', copy.canvas.stage.alignMiddleY],
                  ['bottom', copy.canvas.stage.alignBottom],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={styles.presetCard}
                  onClick={() =>
                    onApplyDocument(
                      alignComponentsCommand(document, editPageId, targetIds, mode),
                      { label: copy.canvas.stage.alignGroup },
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {activeTab === 'content' ? (
          <>
            {mixedTypes ? <p className={styles.hint}>{copy.canvas.inspector.mixedContentNotice}</p> : null}
            <ContentTab
              document={document}
              editPageId={editPageId}
              node={primaryNode}
              onApplyProps={applyProps}
              onApplyDocument={onApplyDocument}
            />
          </>
        ) : null}

        {activeTab === 'design' ? (
          <>
            <BreakpointPicker
              value={styleBreakpoint}
              onChange={(bp) => setBpOverride({ device, bp })}
            />
            <DesignTab
              document={document}
              editPageId={editPageId}
              nodeId={primaryNode.id}
              node={primaryNode}
              selectedIds={targetIds}
              breakpoint={styleBreakpoint}
              themeHex={themeHex}
              onApplyStyle={applyStyle}
              onApplyDocument={onApplyDocument}
            />
          </>
        ) : null}

        {activeTab === 'position' ? (
          <>
            <BreakpointPicker
              value={styleBreakpoint}
              onChange={(bp) => setBpOverride({ device, bp })}
            />
            <PositionTab
              document={document}
              editPageId={editPageId}
              node={primaryNode}
              selectedIds={targetIds}
              breakpoint={styleBreakpoint}
              onApplyFrame={applyFrame}
              onRequestPositionMode={(positioned) => onRequestPositionMode(targetIds, positioned)}
              onSelectParent={(parentId) => onSelectNodes([parentId])}
              onApplyDocument={onApplyDocument}
            />
          </>
        ) : null}
      </div>

      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteTargetKey(null)}
        title={interpolate(copy.canvas.inspector.deleteConfirmTitle, { count: targetIds.length })}
        description={copy.canvas.inspector.deleteConfirmBody}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTargetKey(null)}>
              {copy.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const res = removeComponentsCommand(document, editPageId, targetIds);
                onApplyDocument(res.document, {
                  label: copy.canvas.layers.delete,
                });
                onSelectNodes([]);
                onAnnounce(copy.canvas.messages.deleted);
                setDeleteTargetKey(null);
              }}
            >
              {copy.canvas.inspector.confirmDeleteNodes}
            </Button>
          </>
        }
      >
        {primaryNode.locked ? (
          <p className={styles.warningBox}>{copy.canvas.inspector.lockHelp}</p>
        ) : null}
      </Dialog>
    </div>
  );
}

function toggleLockedFlag(doc: AppDocumentV2, pageId: string, ids: string[]): AppDocumentV2 {
  return {
    ...doc,
    pages: doc.pages.map((p) => {
      if (p.id !== pageId) return p;
      const set = new Set(ids);
      return {
        ...p,
        nodes: mapNodesFlag(p.nodes, set),
      };
    }),
  };
}

function mapNodesFlag(nodes: readonly CanvasNode[], set: Set<string>): CanvasNode[] {
  return nodes.map((n) => {
    const next = set.has(n.id) ? ({ ...n, locked: !n.locked } as CanvasNode) : n;
    if (n.children.length) return { ...next, children: mapNodesFlag(n.children, set) } as CanvasNode;
    return next;
  });
}

function BreakpointPicker({
  value,
  onChange,
}: {
  value: Breakpoint;
  onChange: (bp: Breakpoint) => void;
}) {
  return (
    <SelectField
      label={copy.canvas.inspector.sectionResponsive}
      value={value}
      onChange={(bp) => onChange(bp as Breakpoint)}
      options={[
        { value: 'mobile', label: copy.canvas.inspector.breakpointBase },
        { value: 'tablet', label: copy.canvas.inspector.breakpointTablet },
        { value: 'desktop', label: copy.canvas.inspector.breakpointDesktop },
      ]}
      help={copy.canvas.inspector.breakpointSwitchHint}
    />
  );
}
