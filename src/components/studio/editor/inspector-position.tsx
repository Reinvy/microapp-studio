import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, Lock, Eye } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { AppDocumentV2 } from '@/modules/apps/document';
import type { Breakpoint, CanvasNode, NodeFrame } from '@/modules/apps/node-schema';
import {
  moveComponentsCommand,
  reorderComponentCommand,
  toggleNodeFlagsCommand,
  updateNodeFrameCommand,
} from '@/modules/canvas/commands';
import { findNodeLocation } from '@/modules/canvas/tree';
import { resolveAppearanceAtBreakpoint } from '@/modules/canvas/style';
import { copy } from '@/lib/copy';
import {
  CheckboxField,
  CollapsibleSection,
  NumberField,
  SegmentedField,
  SelectField,
} from './InspectorControls';
import styles from './panels.module.css';

export interface PositionTabProps {
  document: AppDocumentV2;
  editPageId: string;
  node: CanvasNode;
  selectedIds: string[];
  breakpoint: Breakpoint;
  onApplyFrame: (patch: Partial<NodeFrame>, coalesceKey?: string) => void;
  onRequestPositionMode: (positioned: boolean) => void;
  onSelectParent: (parentId: string) => void;
  onApplyDocument: (nextDoc: AppDocumentV2, options?: { label?: string }) => void;
}

export function PositionTab({
  document,
  editPageId,
  node,
  selectedIds,
  breakpoint,
  onApplyFrame,
  onRequestPositionMode,
  onSelectParent,
  onApplyDocument,
}: PositionTabProps) {
  const appearance = resolveAppearanceAtBreakpoint(node, breakpoint);
  const f = appearance.frame;
  const positioned = Boolean(f.positioned);
  const loc = findNodeLocation(
    document.pages.find((p) => p.id === editPageId)?.nodes ?? [],
    node.id,
  );

  const patchFrame = (patch: Partial<NodeFrame>, coalesceKey?: string) => {
    onApplyFrame(patch, coalesceKey);
  };

  return (
    <div className={styles.stack}>
      <SegmentedField
        label={copy.canvas.inspector.positionModeLabel}
        value={positioned ? 'absolute' : 'flow'}
        onChange={(value) => onRequestPositionMode(value === 'absolute')}
        options={[
          { value: 'flow', label: copy.canvas.inspector.flowModeLabel },
          { value: 'absolute', label: copy.canvas.inspector.absoluteModeLabel },
        ]}
      />
      <p className={styles.hint}>
        {positioned ? copy.canvas.inspector.positionAbsoluteHint : copy.canvas.inspector.positionFlowHint}
      </p>

      {positioned ? (
        <CollapsibleSection title={copy.canvas.inspector.tabPosition}>
          <div className={styles.grid2}>
            <NumberField
              label={copy.canvas.inspector.xLabel}
              value={Math.round(f.x ?? 0)}
              min={-2000}
              max={8000}
              onChange={(x) => {
                if (x !== undefined) patchFrame({ x }, `frame:${node.id}:x:${breakpoint}`);
              }}
            />
            <NumberField
              label={copy.canvas.inspector.yLabel}
              value={Math.round(f.y ?? 0)}
              min={-2000}
              max={8000}
              onChange={(y) => {
                if (y !== undefined) patchFrame({ y }, `frame:${node.id}:y:${breakpoint}`);
              }}
            />
            <NumberField
              label={copy.canvas.inspector.widthLabel}
              value={f.width !== undefined ? Math.round(f.width) : undefined}
              min={24}
              max={4000}
              onChange={(width) => patchFrame({ width }, `frame:${node.id}:w:${breakpoint}`)}
            />
            <NumberField
              label={copy.canvas.inspector.heightLabel}
              value={f.height !== undefined ? Math.round(f.height) : undefined}
              min={8}
              max={4000}
              allowEmpty
              onChange={(height) => patchFrame({ height }, `frame:${node.id}:h:${breakpoint}`)}
            />
          </div>
          <div className={styles.rowBetween}>
            <span className={styles.hint}>
              {f.height !== undefined ? copy.canvas.inspector.fixedHeightHint : copy.canvas.inspector.autoHeightHint}
            </span>
            {f.height !== undefined ? (
              <button
                type="button"
                className={styles.presetCard}
                onClick={() => patchFrame({ height: undefined })}
              >
                {copy.canvas.inspector.autoHeightButton}
              </button>
            ) : null}
          </div>
          <NumberField
            label={copy.canvas.inspector.zIndexLabel}
            value={f.zIndex ?? 0}
            min={0}
            max={100}
            onChange={(zIndex) => patchFrame({ zIndex }, `frame:${node.id}:z:${breakpoint}`)}
          />
        </CollapsibleSection>
      ) : null}

      <CollapsibleSection title={copy.canvas.inspector.sectionSize}>
        <NumberField
          label={copy.canvas.inspector.widthPercentLabel}
          value={f.widthPercent}
          min={1}
          max={100}
          allowEmpty
          onChange={(widthPercent) => patchFrame({ widthPercent }, `frame:${node.id}:wp:${breakpoint}`)}
        />
        <NumberField
          label={copy.canvas.inspector.spanLabel}
          value={f.span ?? 1}
          min={1}
          max={12}
          onChange={(span) => {
            if (span !== undefined) patchFrame({ span }, `frame:${node.id}:span:${breakpoint}`);
          }}
        />
        <SelectField
          label={copy.canvas.inspector.alignSelfLabel}
          value={f.alignSelf ?? 'auto'}
          onChange={(alignSelf) => patchFrame({ alignSelf: alignSelf as NodeFrame['alignSelf'] })}
          options={[
            { value: 'auto', label: copy.canvas.inspector.alignSelfAuto },
            { value: 'start', label: copy.canvas.inspector.alignStart },
            { value: 'center', label: copy.canvas.inspector.alignCenter },
            { value: 'end', label: copy.canvas.inspector.alignEnd },
            { value: 'stretch', label: copy.canvas.inspector.alignStretch },
          ]}
        />
        {f.height !== undefined && !positioned ? (
          <button
            type="button"
            className={styles.presetCard}
            onClick={() => patchFrame({ height: undefined })}
          >
            {copy.canvas.inspector.autoHeightButton} — {copy.canvas.inspector.heightLabel}
          </button>
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection title={copy.canvas.inspector.sectionVisibility}>
        <CheckboxField
          label={copy.canvas.inspector.hiddenLabel}
          checked={Boolean(node.hidden)}
          help={copy.canvas.inspector.hiddenHelp}
          onChange={() => {
            onApplyDocument(
              toggleNodeFlagsCommand(document, editPageId, selectedIds, 'hidden'),
              { label: copy.canvas.inspector.hiddenLabel },
            );
          }}
        />
        <CheckboxField
          label={copy.canvas.inspector.lockLabel}
          checked={Boolean(node.locked)}
          help={copy.canvas.inspector.lockHelp}
          onChange={() => {
            onApplyDocument(
              toggleNodeFlagsCommand(document, editPageId, selectedIds, 'locked'),
              { label: copy.canvas.inspector.lockLabel },
            );
          }}
        />

        <div className={styles.grid2}>
          <Button
            variant="secondary"
            onClick={() => {
              let next = document;
              for (const id of selectedIds) next = reorderComponentCommand(next, editPageId, id, 'up');
              onApplyDocument(next, { label: copy.canvas.layers.moveUp });
            }}
          >
            <span className={styles.row}>
              <ChevronUp size={14} aria-hidden="true" />
              {copy.canvas.layers.moveUp}
            </span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              let next = document;
              for (const id of selectedIds) next = reorderComponentCommand(next, editPageId, id, 'down');
              onApplyDocument(next, { label: copy.canvas.layers.moveDown });
            }}
          >
            <span className={styles.row}>
              <ChevronDown size={14} aria-hidden="true" />
              {copy.canvas.layers.moveDown}
            </span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              let next = document;
              for (const id of selectedIds) next = reorderComponentCommand(next, editPageId, id, 'front');
              onApplyDocument(next, { label: copy.canvas.stage.moveForward });
            }}
          >
            <span className={styles.row}>
              <ArrowUpToLine size={14} aria-hidden="true" />
              {copy.canvas.stage.moveForward}
            </span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              let next = document;
              for (const id of selectedIds) next = reorderComponentCommand(next, editPageId, id, 'back');
              onApplyDocument(next, { label: copy.canvas.stage.moveBackward });
            }}
          >
            <span className={styles.row}>
              <ArrowDownToLine size={14} aria-hidden="true" />
              {copy.canvas.stage.moveBackward}
            </span>
          </Button>
        </div>

        <div className={styles.stackSm}>
          {loc?.parent ? (
            <Button variant="ghost" fullWidth onClick={() => onSelectParent(loc.parent!.id)}>
              <span className={styles.row}>
                <Eye size={14} aria-hidden="true" />
                {copy.canvas.layers.moveToParent}
              </span>
            </Button>
          ) : null}
          {loc && loc.parent ? (
            <Button
              variant="ghost"
              fullWidth
              onClick={() => {
                const page = document.pages.find((p) => p.id === editPageId)!;
                const result = moveComponentsCommand(
                  document,
                  editPageId,
                  selectedIds,
                  null,
                  page.nodes.length,
                );
                if (result.ok) {
                  onApplyDocument(result.document, { label: copy.canvas.layers.moveToPageRoot });
                }
              }}
            >
              {copy.canvas.layers.moveToPageRoot}
            </Button>
          ) : null}
        </div>
      </CollapsibleSection>

      <div className={styles.hint}>
        <Lock size={11} aria-hidden="true" /> {copy.canvas.inspector.lockHelp}
      </div>
    </div>
  );
}

export function applyFrameCommandForBreakpoint(
  document: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  patch: Partial<NodeFrame>,
  breakpoint: Breakpoint,
): AppDocumentV2 {
  return updateNodeFrameCommand(document, pageId, ids, patch, breakpoint);
}
