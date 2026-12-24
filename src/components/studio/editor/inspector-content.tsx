import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { isAllowedImageUrl, isAllowedLinkUrl } from '@/modules/apps/document';
import { FIELD_NODE_TO_FIELD_TYPE, findAncestorForm, isFormFieldNode } from '@/modules/apps/form-binding';
import type { CanvasNode, FormFieldNodeType } from '@/modules/apps/node-schema';
import {
  addCollectionCommand,
  addFieldToCollectionCommand,
  addPublicSampleCollectionCommand,
  ensureCollectionBoundFieldsCommand,
  updateCollectionCommand,
  updateNodePropsCommand,
} from '@/modules/canvas/commands';
import { insertNodesAt, mapNodeById, moveNodes, updateNodeProps } from '@/modules/canvas/tree';
import { createNode } from '@/modules/canvas/factories';
import { findNodeLocation } from '@/modules/canvas/tree';
import { collectPageNodes } from './inspector-utils';
import { layerTitleFor } from './node-summary';
import {
  CheckboxField,
  CollapsibleSection,
  IconPicker,
  NumberField,
  SegmentedField,
  SelectField,
  TextField,
} from './InspectorControls';
import styles from './panels.module.css';

export interface ContentTabProps {
  document: AppDocumentV2;
  editPageId: string;
  node: CanvasNode;
  onApplyProps: (patch: Record<string, unknown>, coalesceKey?: string) => void;
  onApplyDocument: (
    nextDoc: AppDocumentV2,
    options?: { label?: string; coalesceKey?: string },
  ) => void;
}

export function ContentTab({
  document,
  editPageId,
  node,
  onApplyProps,
  onApplyDocument,
}: ContentTabProps) {
  const page = document.pages.find((p) => p.id === editPageId) ?? document.pages[0]!;
  const pagesOptions = document.pages.map((p) => ({
    value: p.id,
    label: p.title.trim() || p.path || copy.canvas.layers.pagesLabel,
  }));
  const otherPage = document.pages.find((p) => p.id !== editPageId) ?? document.pages[0];
  const allNodesOnPage = collectPageNodes(page.nodes);
  const collections = document.collections;

  const patchNode = (updater: (n: CanvasNode) => CanvasNode, label?: string) => {
    const nextNodes = mapNodeById(page.nodes, node.id, updater);
    const nextDoc: AppDocumentV2 = {
      ...document,
      pages: document.pages.map((p) => (p.id === editPageId ? { ...p, nodes: nextNodes } : p)),
    };
    onApplyDocument(nextDoc, label ? { label } : undefined);
  };

  switch (node.type) {
    case 'section':
      return (
        <div className={styles.stack}>
          <SelectField
            label={copy.canvas.inspector.sectionMaxWidthLabel}
            value={node.props.maxWidth ?? 'wide'}
            onChange={(maxWidth) => onApplyProps({ maxWidth })}
            options={[
              { value: 'narrow', label: copy.canvas.layers.widthNarrow },
              { value: 'wide', label: copy.canvas.layers.widthWide },
              { value: 'xl', label: copy.canvas.layers.widthXl },
              { value: 'full', label: copy.canvas.layers.widthFull },
            ]}
          />
          <CheckboxField
            label={copy.canvas.inspector.innerPaddingLabel}
            checked={node.props.innerPadding !== false}
            onChange={(innerPadding) => onApplyProps({ innerPadding })}
          />
        </div>
      );
    case 'container':
      return (
        <SelectField
          label={copy.canvas.inspector.pageWidthLabel}
          value={node.props.maxWidth ?? 'wide'}
          onChange={(maxWidth) => onApplyProps({ maxWidth })}
          options={[
            { value: 'narrow', label: copy.canvas.layers.widthNarrow },
            { value: 'wide', label: copy.canvas.layers.widthWide },
            { value: 'xl', label: copy.canvas.layers.widthXl },
            { value: 'full', label: copy.canvas.layers.widthFull },
          ]}
        />
      );
    case 'spacer':
      return (
        <NumberField
          label={copy.canvas.inspector.spacerHeightLabel}
          value={node.props.height ?? 32}
          min={4}
          max={400}
          onChange={(height) => {
            if (height !== undefined) onApplyProps({ height }, `props:${node.id}:spacerH`);
          }}
        />
      );
    case 'divider':
      return (
        <div className={styles.stack}>
          <NumberField
            label={copy.canvas.inspector.thicknessLabel}
            value={node.props.thickness ?? 1}
            min={1}
            max={12}
            onChange={(thickness) => {
              if (thickness !== undefined) onApplyProps({ thickness }, `props:${node.id}:thick`);
            }}
          />
          <SelectField
            label={copy.canvas.inspector.lineStyleLabel}
            value={node.props.lineStyle ?? 'solid'}
            onChange={(lineStyle) => onApplyProps({ lineStyle })}
            options={[
              { value: 'solid', label: copy.canvas.inspector.borderSolid },
              { value: 'dashed', label: copy.canvas.inspector.borderDashed },
              { value: 'dotted', label: copy.canvas.inspector.borderDotted },
            ]}
          />
          <NumberField
            label={copy.canvas.inspector.dividerWidthLabel}
            value={node.props.widthPercent ?? 100}
            min={10}
            max={100}
            onChange={(widthPercent) => {
              if (widthPercent !== undefined) onApplyProps({ widthPercent }, `props:${node.id}:dw`);
            }}
          />
          <TextField
            label={copy.canvas.inspector.dividerLabelText}
            value={node.props.label ?? ''}
            maxLength={80}
            onChange={(label) => onApplyProps({ label }, `props:${node.id}:dlabel`)}
          />
        </div>
      );
    case 'stack':
      return <p className={styles.infoBox}>{copy.canvas.componentDescriptions.stack}</p>;
    case 'grid':
      return (
        <div className={styles.stack}>
          <CheckboxField
            label={copy.canvas.inspector.autoFitLabel}
            checked={node.props.autoFit ?? false}
            onChange={(autoFit) => onApplyProps({ autoFit })}
          />
          {node.props.autoFit ? (
            <NumberField
              label={copy.canvas.inspector.widthLabel}
              value={node.props.minColumnWidth ?? 240}
              min={120}
              max={600}
              onChange={(minColumnWidth) => {
                if (minColumnWidth !== undefined) onApplyProps({ minColumnWidth }, `props:${node.id}:mcw`);
              }}
            />
          ) : null}
        </div>
      );
    case 'heading':
      return (
        <div className={styles.stack}>
          <TextField
            label={copy.canvas.inspector.textLabel}
            value={node.props.text}
            maxLength={220}
            multiline
            rows={3}
            onChange={(text) => onApplyProps({ text }, `props:${node.id}:text`)}
          />
          <SelectField
            label={copy.canvas.inspector.levelLabel}
            value={String(node.props.level)}
            onChange={(level) => onApplyProps({ level: Number(level) })}
            options={[
              { value: '1', label: copy.canvas.inspector.headingH1 },
              { value: '2', label: copy.canvas.inspector.headingH2 },
              { value: '3', label: copy.canvas.inspector.headingH3 },
              { value: '4', label: copy.canvas.inspector.headingH4 },
            ]}
          />
        </div>
      );
    case 'text':
      return (
        <TextField
          label={copy.canvas.inspector.bodyLabel}
          value={node.props.body}
          maxLength={6000}
          multiline
          rows={5}
          onChange={(body) => onApplyProps({ body }, `props:${node.id}:body`)}
        />
      );
    case 'button': {
      const action = node.props.action;
      return (
        <div className={styles.stack}>
          <TextField
            label={copy.canvas.inspector.buttonLabelText}
            value={node.props.label}
            maxLength={80}
            onChange={(label) => onApplyProps({ label }, `props:${node.id}:label`)}
          />
          <SelectField
            label={copy.canvas.inspector.buttonVariantLabel}
            value={node.props.variant ?? 'primary'}
            onChange={(variant) => onApplyProps({ variant })}
            options={[
              { value: 'primary', label: copy.canvas.inspector.variantPrimary },
              { value: 'secondary', label: copy.canvas.inspector.variantSecondary },
              { value: 'outline', label: copy.canvas.inspector.variantOutline },
              { value: 'ghost', label: copy.canvas.inspector.variantGhost },
              { value: 'destructive', label: copy.canvas.inspector.variantDestructive },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.buttonSizeLabel}
            value={node.props.size ?? 'md'}
            onChange={(size) => onApplyProps({ size })}
            options={[
              { value: 'sm', label: copy.canvas.inspector.sizeSm },
              { value: 'md', label: copy.canvas.inspector.sizeMd },
              { value: 'lg', label: copy.canvas.inspector.sizeLg },
            ]}
          />
          <IconPicker
            label={copy.canvas.inspector.iconFieldLabel}
            value={node.props.icon}
            allowNone
            onChange={(icon) => onApplyProps({ icon })}
          />
          {node.props.icon ? (
            <SelectField
              label={copy.canvas.inspector.iconPositionLabel}
              value={node.props.iconPosition ?? 'left'}
              onChange={(iconPosition) => onApplyProps({ iconPosition })}
              options={[
                { value: 'left', label: copy.canvas.inspector.iconLeft },
                { value: 'right', label: copy.canvas.inspector.iconRight },
              ]}
            />
          ) : null}
          <CheckboxField
            label={copy.canvas.inspector.fullWidthLabel}
            checked={node.props.fullWidth ?? false}
            onChange={(fullWidth) => onApplyProps({ fullWidth })}
          />
          <hr className={styles.divider} />
          <SelectField
            label={copy.canvas.inspector.actionLabel}
            value={action.kind}
            onChange={(kind) => {
              if (kind === 'page') {
                onApplyProps({
                  action: { kind: 'page', pageId: otherPage?.id ?? '' },
                });
              } else if (kind === 'url') {
                onApplyProps({ action: { kind: 'url', url: action.kind === 'url' ? action.url : '' } });
              } else if (kind === 'anchor') {
                onApplyProps({
                  action: {
                    kind: 'anchor',
                    targetNodeId: action.kind === 'anchor' ? action.targetNodeId : '',
                  },
                });
              } else if (kind === 'submit') {
                onApplyProps({ action: { kind: 'submit' } });
              } else {
                onApplyProps({ action: { kind: 'none' } });
              }
            }}
            options={[
              { value: 'none', label: copy.canvas.inspector.actionNone },
              { value: 'page', label: copy.canvas.inspector.actionPage },
              { value: 'url', label: copy.canvas.inspector.actionUrl },
              { value: 'anchor', label: copy.canvas.inspector.actionAnchor },
              { value: 'submit', label: copy.canvas.inspector.actionSubmit },
            ]}
          />
          {action.kind === 'page' ? (
            <SelectField
              label={copy.canvas.inspector.actionTargetPage}
              value={action.pageId}
              onChange={(pageId) => onApplyProps({ action: { kind: 'page', pageId } })}
              options={pagesOptions}
            />
          ) : null}
          {action.kind === 'url' ? (
            <UrlField
              label={copy.canvas.inspector.actionTargetUrl}
              value={action.url}
              onChange={(url) => onApplyProps({ action: { kind: 'url', url } }, `props:${node.id}:url`)}
            />
          ) : null}
          {action.kind === 'anchor' ? (
            <SelectField
              label={copy.canvas.inspector.actionTargetAnchor}
              value={action.targetNodeId}
              onChange={(targetNodeId) => onApplyProps({ action: { kind: 'anchor', targetNodeId } })}
              options={[
                { value: '', label: copy.canvas.inspector.noCollection },
                ...allNodesOnPage
                  .filter((n) => n.id !== node.id)
                  .map((n) => ({
                    value: n.id,
                    label: `${layerTitleFor(n)} (${n.id.slice(0, 4)})`,
                  })),
              ]}
            />
          ) : null}
          {action.kind === 'submit' ? <p className={styles.infoBox}>{copy.canvas.inspector.actionSubmit}</p> : null}
        </div>
      );
    }
    case 'link': {
      const linkPageId: string = node.props.target.type === 'page' ? node.props.target.pageId : '';
      return (
        <div className={styles.stack}>
          <TextField
            label={copy.canvas.inspector.linkTextLabel}
            value={node.props.label}
            maxLength={160}
            onChange={(label) => onApplyProps({ label }, `props:${node.id}:llabel`)}
          />
          <SelectField
            label={copy.canvas.inspector.actionLabel}
            value={node.props.target.type}
            onChange={(type) => {
              if (type === 'page') {
                onApplyProps({ target: { type: 'page', pageId: otherPage?.id ?? '' } });
              } else {
                onApplyProps({ target: { type: 'url', url: '' } });
              }
            }}
            options={[
              { value: 'page', label: copy.editor.inspector.linkTargetPage },
              { value: 'url', label: copy.editor.inspector.linkTargetUrl },
            ]}
          />
          {node.props.target.type === 'page' ? (
            <div className={styles.stackSm}>
              <SelectField
                label={copy.canvas.inspector.actionTargetPage}
                value={linkPageId}
                invalid={
                  linkPageId !== '' &&
                  (!pagesOptions.some((p) => p.value === linkPageId) ||
                    linkPageId === editPageId)
                }
                onChange={(pageId) => onApplyProps({ target: { type: 'page', pageId } })}
                options={pagesOptions}
              />
              {linkPageId === editPageId ? (
                <p className={styles.error}>{copy.render.validation.selfLink}</p>
              ) : linkPageId &&
                !pagesOptions.some((p) => p.value === linkPageId) ? (
                <p className={styles.error}>{copy.render.validation.missingLinkTarget}</p>
              ) : null}
            </div>
          ) : (
            <UrlField
              label={copy.canvas.inspector.actionTargetUrl}
              value={node.props.target.url}
              onChange={(url) =>
                onApplyProps({ target: { type: 'url', url } }, `props:${node.id}:lurl`)
              }
            />
          )}
        </div>
      )
    };
    case 'badge':
      return (
        <div className={styles.stack}>
          <TextField
            label={copy.canvas.inspector.textLabel}
            value={node.props.text}
            maxLength={60}
            onChange={(text) => onApplyProps({ text }, `props:${node.id}:btext`)}
          />
          <SelectField
            label={copy.canvas.inspector.toneLabel}
            value={node.props.tone ?? 'neutral'}
            onChange={(tone) => onApplyProps({ tone })}
            options={[
              { value: 'neutral', label: copy.canvas.inspector.toneNeutral },
              { value: 'primary', label: copy.canvas.inspector.tonePrimary },
              { value: 'success', label: copy.canvas.inspector.toneSuccess },
              { value: 'warning', label: copy.canvas.inspector.toneWarning },
              { value: 'error', label: copy.canvas.inspector.toneError },
              { value: 'info', label: copy.canvas.inspector.toneInfo },
            ]}
          />
          <CheckboxField
            label={copy.canvas.inspector.showDotLabel}
            checked={node.props.showDot ?? false}
            onChange={(showDot) => onApplyProps({ showDot })}
          />
        </div>
      );
    case 'callout':
      return (
        <div className={styles.stack}>
          <SelectField
            label={copy.canvas.inspector.toneLabel}
            value={node.props.tone ?? 'note'}
            onChange={(tone) => onApplyProps({ tone })}
            options={[
              { value: 'note', label: copy.canvas.inspector.toneNote },
              { value: 'info', label: copy.canvas.inspector.toneInfo },
              { value: 'warning', label: copy.canvas.inspector.toneWarning },
              { value: 'success', label: copy.canvas.inspector.toneSuccess },
              { value: 'error', label: copy.canvas.inspector.toneError },
            ]}
          />
          <TextField
            label={copy.editor.inspector.calloutTitle}
            value={node.props.title ?? ''}
            maxLength={120}
            onChange={(title) => onApplyProps({ title }, `props:${node.id}:ctitle`)}
          />
          <TextField
            label={copy.canvas.inspector.bodyLabel}
            value={node.props.body}
            maxLength={1200}
            multiline
            rows={4}
            onChange={(body) => onApplyProps({ body }, `props:${node.id}:cbody`)}
          />
          <CheckboxField
            label={copy.canvas.inspector.showIconLabel}
            checked={node.props.showIcon ?? true}
            onChange={(showIcon) => onApplyProps({ showIcon })}
          />
        </div>
      );
    case 'icon':
      return (
        <div className={styles.stack}>
          <IconPicker
            label={copy.canvas.inspector.iconFieldLabel}
            value={node.props.icon}
            onChange={(icon) => {
              if (icon) onApplyProps({ icon });
            }}
          />
          <NumberField
            label={copy.canvas.inspector.iconSizeLabel}
            value={node.props.size ?? 32}
            min={12}
            max={120}
            onChange={(size) => {
              if (size !== undefined) onApplyProps({ size }, `props:${node.id}:isize`);
            }}
          />
          <CheckboxField
            label={copy.canvas.inspector.decorativeLabel}
            checked={node.props.decorative ?? false}
            onChange={(decorative) => onApplyProps({ decorative })}
          />
          {!node.props.decorative ? (
            <TextField
              label={copy.canvas.inspector.iconAriaLabel}
              value={node.props.label ?? ''}
              maxLength={100}
              help={copy.render.validation.iconLabelRequired}
              onChange={(label) => onApplyProps({ label }, `props:${node.id}:ilabel`)}
            />
          ) : null}
        </div>
      );
    case 'quote':
      return (
        <div className={styles.stack}>
          <TextField
            label={copy.canvas.inspector.quoteLabel}
            value={node.props.quote}
            maxLength={1200}
            multiline
            rows={4}
            onChange={(quote) => onApplyProps({ quote }, `props:${node.id}:quote`)}
          />
          <TextField
            label={copy.canvas.inspector.authorLabel}
            value={node.props.author ?? ''}
            maxLength={120}
            onChange={(author) => onApplyProps({ author }, `props:${node.id}:author`)}
          />
          <TextField
            label={copy.canvas.inspector.roleLabel}
            value={node.props.role ?? ''}
            maxLength={120}
            onChange={(role) => onApplyProps({ role }, `props:${node.id}:role`)}
          />
        </div>
      );
    case 'list':
      return (
        <div className={styles.stack}>
          <TextField
            label={copy.canvas.inspector.itemsLabel}
            value={node.props.items.join('\n')}
            multiline
            rows={5}
            placeholder={copy.canvas.inspector.itemPlaceholder}
            onChange={(raw) => {
              const lines = raw
                .split('\n')
                .slice(0, 40)
                .map((line) => line.slice(0, 240));
              onApplyProps({ items: lines.length > 0 ? lines : [''] }, `props:${node.id}:items`);
            }}
          />
          <CheckboxField
            label={copy.canvas.inspector.orderedLabel}
            checked={node.props.ordered ?? false}
            onChange={(ordered) => onApplyProps({ ordered })}
          />
          <SelectField
            label={copy.canvas.inspector.markerLabel}
            value={node.props.marker ?? 'default'}
            onChange={(marker) => onApplyProps({ marker })}
            options={[
              { value: 'default', label: copy.canvas.inspector.markerDefault },
              { value: 'check', label: copy.canvas.inspector.markerCheck },
              { value: 'arrow', label: copy.canvas.inspector.markerArrow },
              { value: 'bullet', label: copy.canvas.inspector.markerBullet },
            ]}
          />
        </div>
      );
    case 'image':
      return (
        <div className={styles.stack}>
          <SegmentedField
            label={copy.canvas.inspector.imageSourceLabel}
            value={node.props.source ?? 'preset'}
            onChange={(source) => onApplyProps({ source })}
            options={[
              { value: 'preset', label: copy.canvas.inspector.imageSourcePreset },
              { value: 'url', label: copy.canvas.inspector.imageSourceUrl },
            ]}
          />
          {node.props.source !== 'url' ? (
            <SelectField
              label={copy.canvas.inspector.imagePresetLabel}
              value={node.props.preset ?? 'abstract'}
              onChange={(preset) => onApplyProps({ preset })}
              options={[
                { value: 'abstract', label: copy.canvas.inspector.presetAbstract },
                { value: 'workflow', label: copy.canvas.inspector.presetWorkflow },
                { value: 'workspace', label: copy.canvas.inspector.presetWorkspace },
                { value: 'shapes', label: copy.canvas.inspector.presetShapes },
                { value: 'flow', label: copy.canvas.inspector.presetFlow },
              ]}
            />
          ) : (
            <div className={styles.stackSm}>
              <TextField
                label={copy.canvas.inspector.imageUrlLabel}
                value={node.props.url ?? ''}
                onChange={(url) => onApplyProps({ url }, `props:${node.id}:iurl`)}
              />
              {(node.props.url ?? '') !== '' && !isAllowedImageUrl(node.props.url ?? '') ? (
                <p className={styles.error}>{copy.render.validation.invalidImageUrl}</p>
              ) : null}
            </div>
          )}
          <CheckboxField
            label={copy.canvas.inspector.decorativeLabel}
            checked={node.props.decorative ?? false}
            onChange={(decorative) => onApplyProps({ decorative })}
          />
          {!node.props.decorative ? (
            <TextField
              label={copy.canvas.inspector.altLabel}
              value={node.props.alt ?? ''}
              maxLength={220}
              help={copy.render.validation.altRequired}
              onChange={(alt) => onApplyProps({ alt }, `props:${node.id}:alt`)}
            />
          ) : null}
          <SelectField
            label={copy.canvas.inspector.aspectRatioLabel}
            value={node.props.aspectRatio ?? 'auto'}
            onChange={(aspectRatio) => onApplyProps({ aspectRatio })}
            options={[
              { value: 'auto', label: copy.canvas.inspector.aspectAuto },
              { value: '1:1', label: '1:1' },
              { value: '4:3', label: '4:3' },
              { value: '16:9', label: '16:9' },
              { value: '3:2', label: '3:2' },
              { value: '21:9', label: '21:9' },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.fitLabel}
            value={node.props.fit ?? 'cover'}
            onChange={(fit) => onApplyProps({ fit })}
            options={[
              { value: 'cover', label: copy.canvas.inspector.fitCover },
              { value: 'contain', label: copy.canvas.inspector.fitContain },
            ]}
          />
          <TextField
            label={copy.canvas.inspector.captionLabel}
            value={node.props.caption ?? ''}
            maxLength={220}
            onChange={(caption) => onApplyProps({ caption }, `props:${node.id}:cap`)}
          />
        </div>
      );
    case 'accordion': {
      const items = node.props.items;
      const updateItem = (index: number, patch: Partial<(typeof items)[number]>) => {
        onApplyProps(
          { items: items.map((item, i) => (i === index ? { ...item, ...patch } : item)) },
          `props:${node.id}:acc${index}`,
        );
      };
      return (
        <div className={styles.stack}>
          <span className={styles.label}>{copy.canvas.inspector.accordionItemsLabel}</span>
          {items.map((item, index) => (
            <div key={item.id} className={styles.card}>
              <div className={styles.rowBetween}>
                <span className={styles.labelMuted}>#{index + 1}</span>
                <div className={styles.rowNowrap}>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={`${copy.canvas.layers.moveUp} ${index + 1}`}
                    disabled={index === 0}
                    onClick={() => {
                      const next = [...items];
                      const [moved] = next.splice(index, 1);
                      next.splice(index - 1, 0, moved!);
                      onApplyProps({ items: next });
                    }}
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={`${copy.canvas.layers.moveDown} ${index + 1}`}
                    disabled={index === items.length - 1}
                    onClick={() => {
                      const next = [...items];
                      const [moved] = next.splice(index, 1);
                      next.splice(index + 1, 0, moved!);
                      onApplyProps({ items: next });
                    }}
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={interpolate(copy.canvas.inspector.removeAccordionItem, {
                      index: index + 1,
                    })}
                    disabled={items.length <= 1}
                    onClick={() =>
                      onApplyProps({ items: items.filter((_, i) => i !== index) })
                    }
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
              <TextField
                label={interpolate(copy.canvas.inspector.accordionTitleLabel, { index: index + 1 })}
                value={item.title}
                maxLength={180}
                onChange={(title) => updateItem(index, { title })}
              />
              <TextField
                label={interpolate(copy.canvas.inspector.accordionBodyLabel, { index: index + 1 })}
                value={item.body}
                maxLength={2500}
                multiline
                rows={3}
                onChange={(body) => updateItem(index, { body })}
              />
            </div>
          ))}
          <Button
            variant="secondary"
            fullWidth
            disabled={items.length >= 20}
            onClick={() => {
              const id = `acc-${globalThis.crypto.randomUUID().slice(0, 12)}`;
              onApplyProps({
                items: [...items, { id, title: '', body: '' }],
              });
            }}
          >
            <span className={styles.row}>
              <Plus size={14} aria-hidden="true" />
              {copy.canvas.inspector.addAccordionItem}
            </span>
          </Button>
          <SelectField
            label={copy.canvas.inspector.accordionVariantLabel}
            value={node.props.variant ?? 'divider'}
            onChange={(variant) => onApplyProps({ variant })}
            options={[
              { value: 'divider', label: copy.canvas.inspector.accordionDivider },
              { value: 'cards', label: copy.canvas.inspector.accordionCards },
            ]}
          />
          <CheckboxField
            label={copy.canvas.inspector.defaultOpenFirstLabel}
            checked={node.props.defaultOpenFirst ?? false}
            onChange={(defaultOpenFirst) => onApplyProps({ defaultOpenFirst })}
          />
        </div>
      );
    }
    case 'tabs': {
      const tabs = node.props.tabs;
      return (
        <div className={styles.stack}>
          <span className={styles.label}>{copy.canvas.inspector.tabsListLabel}</span>
          {tabs.map((tab, index) => (
            <div key={tab.id} className={styles.card}>
              <div className={styles.rowBetween}>
                <span className={styles.labelMuted}>#{index + 1}</span>
                <button
                  type="button"
                  className={styles.iconBtnSm}
                  aria-label={interpolate(copy.canvas.inspector.removeTabLabel, { label: tab.label })}
                  disabled={tabs.length <= 1}
                  onClick={() => {
                    const remaining = tabs.filter((t) => t.id !== tab.id);
                    const fallbackId = remaining[0]?.id ?? '';
                    patchNode((n) => {
                      if (n.type !== 'tabs') return n;
                      return {
                        ...n,
                        props: { ...n.props, tabs: remaining },
                        children: n.children.map((child) =>
                          child.slot === tab.id
                            ? ({ ...child, slot: fallbackId } as CanvasNode)
                            : child,
                        ),
                      };
                    });
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <TextField
                label={interpolate(copy.canvas.inspector.tabLabelInput, { index: index + 1 })}
                value={tab.label}
                maxLength={60}
                onChange={(label) =>
                  onApplyProps(
                    { tabs: tabs.map((t) => (t.id === tab.id ? { ...t, label } : t)) },
                    `props:${node.id}:tab:${tab.id}`,
                  )
                }
              />
            </div>
          ))}
          <Button
            variant="secondary"
            fullWidth
            disabled={tabs.length >= 10}
            onClick={() => {
              const id = `tab-${globalThis.crypto.randomUUID().slice(0, 12)}`;
              onApplyProps({ tabs: [...tabs, { id, label: `${copy.canvas.components.tabs} ${tabs.length + 1}` }] });
            }}
          >
            <span className={styles.row}>
              <Plus size={14} aria-hidden="true" />
              {copy.canvas.inspector.addTabLabel}
            </span>
          </Button>
          <SelectField
            label={copy.canvas.inspector.tabsVariantLabel}
            value={node.props.variant ?? 'underline'}
            onChange={(variant) => onApplyProps({ variant })}
            options={[
              { value: 'underline', label: copy.canvas.inspector.tabsUnderline },
              { value: 'pills', label: copy.canvas.inspector.tabsPills },
            ]}
          />
          <p className={styles.hint}>{copy.canvas.inspector.addTabChildHint}</p>
        </div>
      );
    }
    case 'navMenu': {
      const links = node.props.links ?? [];
      return (
        <div className={styles.stack}>
          <SelectField
            label={copy.canvas.inspector.navSourceLabel}
            value={node.props.source ?? 'auto'}
            onChange={(source) =>
              onApplyProps(
                source === 'custom' ? { source, links: links.length ? links : [] } : { source },
              )
            }
            options={[
              { value: 'auto', label: copy.canvas.inspector.navAuto },
              { value: 'custom', label: copy.canvas.inspector.navCustom },
            ]}
          />
          {node.props.source === 'custom' ? (
            <>
              <span className={styles.label}>{copy.canvas.inspector.navLinksLabel}</span>
              {links.map((link, index) => (
                <div key={index} className={styles.card}>
                  <div className={styles.rowBetween}>
                    <span className={styles.labelMuted}>#{index + 1}</span>
                    <button
                      type="button"
                      className={styles.iconBtnSm}
                      aria-label={`${copy.common.delete} ${index + 1}`}
                      onClick={() => onApplyProps({ links: links.filter((_, i) => i !== index) })}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <TextField
                    label={copy.canvas.inspector.linkTextLabel}
                    value={link.label}
                    maxLength={50}
                    onChange={(label) =>
                      onApplyProps(
                        { links: links.map((l, i) => (i === index ? { ...l, label } : l)) },
                        `props:${node.id}:navl${index}`,
                      )
                    }
                  />
                  <SelectField
                    label={copy.canvas.inspector.actionTargetPage}
                    value={link.target.type === 'page' ? link.target.pageId : ''}
                    onChange={(pageId) =>
                      onApplyProps({
                        links: links.map((l, i) =>
                          i === index ? { ...l, target: { type: 'page', pageId } } : l,
                        ),
                      })
                    }
                    options={pagesOptions}
                  />
                </div>
              ))}
              <Button
                variant="secondary"
                fullWidth
                disabled={links.length >= 12}
                onClick={() =>
                  onApplyProps({
                    links: [
                      ...links,
                      { label: '', target: { type: 'page', pageId: otherPage?.id ?? '' } },
                    ],
                  })
                }
              >
                {copy.canvas.inspector.addNavLink}
              </Button>
            </>
          ) : null}
        </div>
      );
    }
    case 'form': {
      const formNode = node;
      const col = collections.find((c) => c.key === formNode.props.collectionKey);
      const boundCount = collectBoundFieldKeys(formNode.children).length;
      const unplacedCount = col
        ? col.fields.filter((f) => !collectBoundFieldKeys(formNode.children).includes(f.key)).length
        : 0;
      return (
        <div className={styles.stack}>
          <SelectField
            label={copy.canvas.inspector.collectionLabel}
            value={formNode.props.collectionKey}
            invalid={Boolean(formNode.props.collectionKey && !col)}
            onChange={(collectionKey) => onApplyProps({ collectionKey })}
            options={[
              { value: '', label: copy.canvas.inspector.noCollection },
              ...collections.map((c) => ({ value: c.key, label: c.name })),
              ...(formNode.props.collectionKey && !col
                ? [{ value: formNode.props.collectionKey, label: formNode.props.collectionKey }]
                : []),
            ]}
          />
          {formNode.props.collectionKey && !col ? (
            <p className={styles.error}>{copy.render.validation.missingCollection}</p>
          ) : null}
          <p className={styles.hint}>
            {interpolate(copy.canvas.inspector.formBoundSummary, { count: boundCount })}
          </p>
          {col && unplacedCount > 0 ? (
            <p className={styles.hint}>
              {interpolate(copy.canvas.inspector.formUnplacedSummary, { count: unplacedCount })}
            </p>
          ) : null}
          <div className={styles.field}>
            <Button
              variant="secondary"
              fullWidth
              disabled={!col}
              onClick={() => {
                const nextDoc = ensureCollectionBoundFieldsCommand(
                  document,
                  editPageId,
                  formNode.id,
                );
                onApplyDocument(nextDoc, { label: copy.canvas.inspector.generateFieldsButton });
              }}
            >
              {copy.canvas.inspector.generateFieldsButton}
            </Button>
            <p className={styles.hint}>{copy.canvas.inspector.generateFieldsHelp}</p>
          </div>
          <TextField
            label={copy.canvas.inspector.submitLabelText}
            value={formNode.props.submitLabel}
            maxLength={60}
            onChange={(submitLabel) => onApplyProps({ submitLabel }, `props:${node.id}:sl`)}
          />
          <SelectField
            label={copy.canvas.inspector.submitVariantLabel}
            value={formNode.props.submitVariant ?? 'primary'}
            onChange={(submitVariant) => onApplyProps({ submitVariant })}
            options={[
              { value: 'primary', label: copy.canvas.inspector.variantPrimary },
              { value: 'secondary', label: copy.canvas.inspector.variantSecondary },
              { value: 'outline', label: copy.canvas.inspector.variantOutline },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.submitAlignLabel}
            value={formNode.props.submitAlign ?? 'left'}
            onChange={(submitAlign) => onApplyProps({ submitAlign })}
            options={[
              { value: 'left', label: copy.canvas.inspector.alignLeft },
              { value: 'center', label: copy.canvas.inspector.alignCenter },
              { value: 'right', label: copy.canvas.inspector.alignRight },
              { value: 'stretch', label: copy.canvas.inspector.alignStretch },
            ]}
          />
          <TextField
            label={copy.canvas.inspector.successTitleLabel}
            value={formNode.props.successTitle}
            maxLength={120}
            onChange={(successTitle) => onApplyProps({ successTitle }, `props:${node.id}:st`)}
          />
          <TextField
            label={copy.canvas.inspector.successTextLabel}
            value={formNode.props.successText}
            maxLength={500}
            multiline
            rows={3}
            onChange={(successText) => onApplyProps({ successText }, `props:${node.id}:sx`)}
          />
          <TextField
            label={copy.canvas.inspector.privacyNoteLabel}
            value={formNode.props.privacyNote ?? ''}
            maxLength={320}
            onChange={(privacyNote) => onApplyProps({ privacyNote }, `props:${node.id}:pn`)}
          />
        </div>
      );
    }
    case 'records': {
      const col = collections.find((c) => c.key === node.props.collectionKey);
      const columns = node.props.columns;
      const toggleColumn = (fieldKey: string, checked: boolean) => {
        const next = checked
          ? columns.includes(fieldKey)
            ? columns
            : [...columns, fieldKey].slice(0, 10)
          : columns.filter((c) => c !== fieldKey);
        onApplyProps({ columns: next });
      };
      const moveColumn = (fieldKey: string, dir: 'up' | 'down') => {
        const idx = columns.indexOf(fieldKey);
        const target = dir === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || target < 0 || target >= columns.length) return;
        const next = [...columns];
        const [moved] = next.splice(idx, 1);
        next.splice(target, 0, moved!);
        onApplyProps({ columns: next });
      };
      return (
        <div className={styles.stack}>
          <RecordsCollectionPicker
            document={document}
            collectionKey={node.props.collectionKey}
            onSelect={(key) => {
              const nextCol = collections.find((c) => c.key === key);
              onApplyProps({
                collectionKey: key,
                columns: nextCol ? nextCol.fields.slice(0, 4).map((f) => f.key) : [],
              });
            }}
            onMakePublic={(key) =>
              onApplyDocument(updateCollectionCommand(document, key, { publicRead: true }))
            }
            onCreateSample={() => {
              const res = addPublicSampleCollectionCommand(document);
              const cols = res.collection.fields.slice(0, 4).map((f) => f.key);
              onApplyDocument(
                updateNodePropsCommand(res.document, editPageId, [node.id], {
                  collectionKey: res.collection.key,
                  columns: cols,
                }),
                { label: copy.canvas.dataPanel.addPublicSample },
              );
            }}
          />
          {col ? (
            <CollapsibleSection
              title={copy.canvas.inspector.recordsColumnsLabel}
              defaultOpen
            >
              {col.fields.map((field) => (
                <CheckboxField
                  key={field.key}
                  label={field.label}
                  checked={columns.includes(field.key)}
                  onChange={(checked) => toggleColumn(field.key, checked)}
                />
              ))}
              <div className={styles.stackSm}>
                {columns.map((fieldKey, idx) => {
                  const fieldLabel =
                    col.fields.find((f) => f.key === fieldKey)?.label ?? fieldKey;
                  return (
                    <div key={`${fieldKey}-${idx}`} className={styles.columnRow}>
                      <span className={styles.grow}>{fieldLabel}</span>
                      <button
                        type="button"
                        className={styles.iconBtnSm}
                        aria-label={interpolate(copy.canvas.inspector.moveColumnUp, {
                          name: fieldLabel,
                        })}
                        disabled={idx === 0}
                        onClick={() => moveColumn(fieldKey, 'up')}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtnSm}
                        aria-label={interpolate(copy.canvas.inspector.moveColumnDown, {
                          name: fieldLabel,
                        })}
                        disabled={idx === columns.length - 1}
                        onClick={() => moveColumn(fieldKey, 'down')}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </CollapsibleSection>
          ) : null}
          <NumberField
            label={copy.canvas.inspector.recordsLimitLabel}
            value={node.props.limit}
            min={1}
            max={50}
            onChange={(limit) => {
              if (limit !== undefined) onApplyProps({ limit }, `props:${node.id}:lim`);
            }}
          />
          <SelectField
            label={copy.canvas.inspector.recordsSortLabel}
            value={node.props.sort ?? 'newest'}
            onChange={(sort) => onApplyProps({ sort })}
            options={[
              { value: 'newest', label: copy.canvas.inspector.sortNewest },
              { value: 'oldest', label: copy.canvas.inspector.sortOldest },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.recordsLayoutLabel}
            value={node.props.layout ?? 'table'}
            onChange={(layout) => onApplyProps({ layout })}
            options={[
              { value: 'table', label: copy.canvas.inspector.recordsTable },
              { value: 'cards', label: copy.canvas.inspector.recordsCards },
              { value: 'grid', label: copy.canvas.inspector.recordsGrid },
            ]}
          />
          <CheckboxField
            label={copy.canvas.inspector.showSearchLabel}
            checked={node.props.showSearch ?? true}
            onChange={(showSearch) => onApplyProps({ showSearch })}
          />
          <CheckboxField
            label={copy.canvas.inspector.showIndexLabel}
            checked={node.props.showIndex ?? false}
            onChange={(showIndex) => onApplyProps({ showIndex })}
          />
          <TextField
            label={copy.canvas.inspector.recordsTitleLabel}
            value={node.props.title ?? ''}
            maxLength={100}
            onChange={(title) => onApplyProps({ title }, `props:${node.id}:rtitle`)}
          />
          <TextField
            label={copy.canvas.inspector.emptyTextLabel}
            value={node.props.emptyText}
            maxLength={200}
            onChange={(emptyText) => onApplyProps({ emptyText }, `props:${node.id}:et`)}
          />
        </div>
      );

    }
    case 'stat': {
      const col = collections.find((c) => c.key === (node.props.collectionKey ?? ''));
      return (
        <div className={styles.stack}>
          <SelectField
            label={copy.canvas.inspector.statSourceLabel}
            value={node.props.source ?? 'collectionCount'}
            onChange={(source) => onApplyProps({ source })}
            options={[
              { value: 'collectionCount', label: copy.canvas.inspector.statCountSource },
              { value: 'manual', label: copy.canvas.inspector.statManualSource },
            ]}
          />
          {node.props.source === 'manual' ? (
            <TextField
              label={copy.canvas.inspector.statManualValueLabel}
              value={node.props.manualValue ?? ''}
              maxLength={50}
              onChange={(manualValue) => onApplyProps({ manualValue }, `props:${node.id}:mv`)}
            />
          ) : (
            <StatCollectionPicker
              document={document}
              collectionKey={node.props.collectionKey ?? ''}
              onSelect={(key) => onApplyProps({ collectionKey: key })}
              onMakePublic={(key) =>
                onApplyDocument(updateCollectionCommand(document, key, { publicRead: true }))
              }
              onCreateSample={() => {
                const res = addPublicSampleCollectionCommand(document);
                onApplyDocument(
                  updateNodePropsCommand(res.document, editPageId, [node.id], {
                    collectionKey: res.collection.key,
                  }),
                  { label: copy.canvas.dataPanel.addPublicSample },
                );
              }}
            />
          )}
          {node.props.source !== 'manual' && col && !col.publicRead ? (
            <p className={styles.warningBox}>{copy.canvas.inspector.publicReadBlocked}</p>
          ) : null}
          <TextField
            label={copy.canvas.inspector.statLabelText}
            value={node.props.label}
            maxLength={80}
            onChange={(label) => onApplyProps({ label }, `props:${node.id}:slb`)}
          />
          <TextField
            label={copy.canvas.inspector.statSuffixLabel}
            value={node.props.suffix ?? ''}
            maxLength={20}
            onChange={(suffix) => onApplyProps({ suffix }, `props:${node.id}:suf`)}
          />
          <TextField
            label={copy.canvas.inspector.statCaptionLabel}
            value={node.props.caption ?? ''}
            maxLength={120}
            onChange={(caption) => onApplyProps({ caption }, `props:${node.id}:cap2`)}
          />
        </div>
      );
    }
    default: {
      if (isFormFieldNode(node)) {
        return (
          <FieldNodeContent
            document={document}
            editPageId={editPageId}
            node={node}
            onApplyProps={onApplyProps}
            onApplyDocument={onApplyDocument}
          />
        );
      }
      return null;
    }
  }
}

function UrlField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const invalid = value !== '' && !isAllowedLinkUrl(value);
  return (
    <div className={styles.stackSm}>
      <TextField label={label} value={value} onChange={onChange} help={copy.editor.inspector.linkUrlHelp} />
      {invalid ? <p className={styles.error}>{copy.render.validation.invalidLinkUrl}</p> : null}
    </div>
  );
}

function collectBoundFieldKeys(nodes: readonly CanvasNode[]): string[] {
  const keys: string[] = [];
  for (const child of nodes) {
    if (isFormFieldNode(child) && child.props.fieldKey) keys.push(child.props.fieldKey);
    if (child.children.length) keys.push(...collectBoundFieldKeys(child.children));
  }
  return keys;
}

function RecordsCollectionPicker({
  document,
  collectionKey,
  onSelect,
  onMakePublic,
  onCreateSample,
}: {
  document: AppDocumentV2;
  collectionKey: string;
  onSelect: (key: string) => void;
  onMakePublic: (key: string) => void;
  onCreateSample: () => void;
}) {
  const publicCols = document.collections.filter((c) => c.publicRead);
  const currentCol = document.collections.find((c) => c.key === collectionKey);
  const hasPublic = publicCols.length > 0;
  return (
    <div className={styles.stackSm}>
      <SelectField
        label={copy.canvas.inspector.collectionLabel}
        value={collectionKey}
        onChange={onSelect}
        options={[
          { value: '', label: copy.canvas.inspector.noCollection },
          ...publicCols.map((c) => ({ value: c.key, label: c.name })),
          ...(currentCol && !currentCol.publicRead
            ? [
                {
                  value: currentCol.key,
                  label: `${currentCol.name} (${copy.canvas.dataPanel.privateBadge})`,
                },
              ]
            : []),
          ...(collectionKey && !currentCol
            ? [{ value: collectionKey, label: collectionKey }]
            : []),
        ]}
      />
      {currentCol && !currentCol.publicRead ? (
        <>
          <p className={styles.warningBox}>{copy.canvas.inspector.publicReadBlocked}</p>
          <Button variant="secondary" onClick={() => onMakePublic(currentCol.key)}>
            {copy.canvas.inspector.makePublicButton}
          </Button>
        </>
      ) : null}
      {!hasPublic ? (
        <>
          <p className={styles.hint}>{copy.canvas.inspector.publicReadBlocked}</p>
          <Button
            variant="secondary"
            onClick={() => {
              onCreateSample();
            }}
          >
            {copy.canvas.inspector.createPublicSampleButton}
          </Button>
        </>
      ) : null}
    </div>
  );
}

function StatCollectionPicker({
  document,
  collectionKey,
  onSelect,
  onMakePublic,
  onCreateSample,
}: {
  document: AppDocumentV2;
  collectionKey: string;
  onSelect: (key: string) => void;
  onMakePublic: (key: string) => void;
  onCreateSample: () => void;
}) {
  const publicCols = document.collections.filter((c) => c.publicRead);
  const currentCol = document.collections.find((c) => c.key === collectionKey);
  return (
    <div className={styles.stackSm}>
      <SelectField
        label={copy.canvas.inspector.collectionLabel}
        value={collectionKey}
        onChange={onSelect}
        options={[
          { value: '', label: copy.canvas.inspector.noCollection },
          ...publicCols.map((c) => ({ value: c.key, label: c.name })),
          ...(currentCol && !currentCol.publicRead
            ? [
                {
                  value: currentCol.key,
                  label: `${currentCol.name} (${copy.canvas.dataPanel.privateBadge})`,
                },
              ]
            : []),
        ]}
      />
      {currentCol && !currentCol.publicRead ? (
        <>
          <p className={styles.warningBox}>{copy.canvas.inspector.publicReadBlocked}</p>
          <Button variant="secondary" onClick={() => onMakePublic(currentCol.key)}>
            {copy.canvas.inspector.makePublicButton}
          </Button>
        </>
      ) : null}
      {publicCols.length === 0 ? (
        <Button variant="secondary" onClick={onCreateSample}>
          {copy.canvas.inspector.createPublicSampleButton}
        </Button>
      ) : null}
    </div>
  );
}

function FieldNodeContent({
  document,
  editPageId,
  node,
  onApplyProps,
  onApplyDocument,
}: {
  document: AppDocumentV2;
  editPageId: string;
  node: Extract<CanvasNode, { type: FormFieldNodeType }>;
  onApplyProps: (patch: Record<string, unknown>, coalesceKey?: string) => void;
  onApplyDocument: (doc: AppDocumentV2, opts?: { label?: string; coalesceKey?: string }) => void;
}) {
  const page = document.pages.find((p) => p.id === editPageId) ?? document.pages[0]!;
  const form = findAncestorForm(page.nodes, node.id);
  const col = form ? document.collections.find((c) => c.key === form.props.collectionKey) : undefined;
  const field = col?.fields.find((f) => f.key === node.props.fieldKey);
  const expectedType = FIELD_NODE_TO_FIELD_TYPE[node.type];
  const mismatch = Boolean(field && field.type !== expectedType);
  const missing = Boolean(col && node.props.fieldKey && !field);

  return (
    <div className={styles.stack}>
      {!form ? (
        <div className={styles.warningBox}>
          <span>{copy.render.validation.standaloneField}</span>
          <Button
            variant="secondary"
            onClick={() => {
              // Wrap in a fresh empty form and bind to a compatible collection field.
              const targetCol = col ?? document.collections[0];
              let formNode = createNode(
                'form',
                {
                  props: { collectionKey: targetCol?.key ?? '' },
                  children: [],
                },
              );
              let nextDoc = document;
              if (!targetCol) {
                nextDoc = addCollectionCommand(nextDoc, undefined, false).document;
                const newCol = nextDoc.collections[nextDoc.collections.length - 1]!;
                formNode = { ...formNode, props: { ...formNode.props, collectionKey: newCol.key } };
                const f = newCol.fields.find((item) => item.type === expectedType) ?? newCol.fields[0];
                if (f) {
                  nextDoc = {
                    ...nextDoc,
                    pages: nextDoc.pages.map((p) =>
                      p.id === editPageId
                        ? { ...p, nodes: updateNodeProps(p.nodes, node.id, { fieldKey: f.key }) }
                        : p,
                    ),
                  };
                }
              } else {
                const matchField = targetCol.fields.find((item) => item.type === expectedType);
                if (matchField) {
                  nextDoc = {
                    ...nextDoc,
                    pages: nextDoc.pages.map((p) =>
                      p.id === editPageId
                        ? { ...p, nodes: updateNodeProps(p.nodes, node.id, { fieldKey: matchField.key }) }
                        : p,
                    ),
                  };
                }
              }
              const currentNodes = nextDoc.pages.find((p) => p.id === editPageId)!.nodes;
              const loc = findNodeLocation(currentNodes, node.id);
              const parentId = loc && !form ? (loc.parent?.id ?? null) : null;
              const insertRes = insertNodesAt(
                currentNodes,
                parentId,
                [formNode],
                loc ? loc.index : undefined,
              );
              if (!insertRes.ok) return;
              const moved = moveNodes(insertRes.nodes, [node.id], formNode.id, 0);
              if (!moved.ok) return;
              nextDoc = {
                ...nextDoc,
                pages: nextDoc.pages.map((p) => (p.id === editPageId ? { ...p, nodes: moved.nodes } : p)),
              };
              onApplyDocument(nextDoc, { label: copy.canvas.inspector.wrapToFormButton });
            }}
          >
            {copy.canvas.inspector.wrapToFormButton}
          </Button>
        </div>
      ) : null}

      {form ? (
        <>
          <p className={styles.hint}>
            {copy.canvas.inspector.collectionLabel}:{' '}
            {col?.name ?? form.props.collectionKey}
          </p>
          <SelectField
            label={copy.canvas.inspector.fieldBindingLabel}
            value={node.props.fieldKey}
            invalid={missing || mismatch}
            onChange={(fieldKey) => onApplyProps({ fieldKey })}
            options={[
              { value: '', label: copy.canvas.inspector.noCollection },
              ...(col
                ? col.fields.map((f) => ({
                    value: f.key,
                    label: `${f.label} — ${copy.editor.collections.fieldTypes[f.type]}`,
                  }))
                : []),
              ...(node.props.fieldKey && !field
                ? [{ value: node.props.fieldKey, label: node.props.fieldKey }]
                : []),
            ]}
          />
          {mismatch ? <p className={styles.warningBox}>{copy.canvas.inspector.fieldTypeMismatch}</p> : null}
          {missing ? <p className={styles.warningBox}>{copy.canvas.inspector.missingFieldBinding}</p> : null}
          {col ? (
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                const baseLabel = copy.editor.collections.fieldTypes[expectedType];
                const addRes = addFieldToCollectionCommand(
                  document,
                  col.key,
                  expectedType,
                  `${baseLabel} ${col.fields.length + 1}`,
                );
                if (!addRes.fieldKey) return;
                const keyToBind = addRes.fieldKey;
                onApplyDocument(
                  updateNodePropsCommand(addRes.document, editPageId, [node.id], {
                    fieldKey: keyToBind,
                  }),
                  { label: copy.canvas.inspector.addMatchingFieldButton },
                );
              }}
            >
              {copy.canvas.inspector.addMatchingFieldButton}
            </Button>
          ) : null}
        </>
      ) : null}

      <TextField
        label={copy.canvas.inspector.labelOverrideLabel}
        value={node.props.labelOverride ?? ''}
        maxLength={100}
        placeholder={field?.label}
        onChange={(labelOverride) => onApplyProps({ labelOverride }, `props:${node.id}:lo`)}
      />
      <TextField
        label={copy.canvas.inspector.placeholderLabel}
        value={node.props.placeholder ?? ''}
        maxLength={140}
        onChange={(placeholder) => onApplyProps({ placeholder }, `props:${node.id}:ph`)}
      />
      <SelectField
        label={copy.canvas.inspector.requiredModeLabel}
        value={node.props.requiredMode ?? 'inherit'}
        onChange={(requiredMode) => onApplyProps({ requiredMode })}
        options={[
          { value: 'inherit', label: copy.canvas.inspector.requiredInherit },
          { value: 'required', label: copy.canvas.inspector.requiredForce },
          { value: 'optional', label: copy.canvas.inspector.requiredOptional },
        ]}
      />
      <CheckboxField
        label={copy.canvas.inspector.hideLabelLabel}
        checked={node.props.hideLabel ?? false}
        onChange={(hideLabel) => onApplyProps({ hideLabel })}
      />
    </div>
  );
}
