import { useState } from 'react';
import type { AppDocumentV2 } from '@/modules/apps/document';
import type { Breakpoint, HoverStyle, NodeStyle } from '@/modules/apps/node-schema';
import { isContainerComponentType } from '@/modules/apps/node-schema';
import {
  resetBreakpointOverrideCommand,
  updateNodeHoverCommand,
} from '@/modules/canvas/commands';
import { mapNodeById } from '@/modules/canvas/tree';
import { resolveAppearanceAtBreakpoint } from '@/modules/canvas/style';
import { copy, interpolate } from '@/lib/copy';
import {
  CheckboxField,
  CollapsibleSection,
  ColorControl,
  NumberField,
  SegmentedField,
  SelectField,
} from './InspectorControls';
import styles from './panels.module.css';

export interface DesignTabProps {
  document: AppDocumentV2;
  editPageId: string;
  nodeId: string;
  node: import('@/modules/apps/node-schema').CanvasNode;
  selectedIds: string[];
  breakpoint: Breakpoint;
  themeHex: Record<string, string>;
  onApplyStyle: (patch: Partial<NodeStyle>, coalesceKey?: string) => void;
  onApplyDocument: (nextDoc: AppDocumentV2, options?: { label?: string; coalesceKey?: string }) => void;
}

export function DesignTab({
  document,
  editPageId,
  nodeId,
  node,
  selectedIds,
  breakpoint,
  themeHex,
  onApplyStyle,
  onApplyDocument,
}: DesignTabProps) {
  const appearance = resolveAppearanceAtBreakpoint(node, breakpoint);
  const s = appearance.style;
  const hover = node.hoverStyle ?? {};

  const patchHover = (patch: Partial<HoverStyle>, coalesceKey?: string) => {
    const next: HoverStyle = { ...hover, ...patch };
    onApplyDocument(updateNodeHoverCommand(document, editPageId, selectedIds, next), {
      ...(coalesceKey ? { coalesceKey } : { label: copy.canvas.inspector.sectionHover }),
    });
  };

  const isLayoutLike =
    isContainerComponentType(node.type) ||
    node.type === 'list' ||
    node.type === 'accordion' ||
    node.type === 'navMenu';

  const activeBpHasOverride =
    breakpoint !== 'mobile' && Boolean(node.responsive?.[breakpoint]);

  return (
    <div className={styles.stack}>
      {breakpoint !== 'mobile' ? (
        <div className={styles.infoBox}>
          <strong>
            {interpolate(copy.canvas.inspector.breakpointContextLabel, {
              name:
                breakpoint === 'tablet'
                  ? copy.canvas.inspector.breakpointTablet
                  : copy.canvas.inspector.breakpointDesktop,
            })}
          </strong>
          <span>{copy.canvas.inspector.breakpointSwitchHint}</span>
          {activeBpHasOverride ? (
            <>
              <span>{copy.canvas.inspector.overrideActive}</span>
              <button
                type="button"
                className={styles.presetCard}
                onClick={() =>
                  onApplyDocument(
                    resetBreakpointOverrideCommand(
                      document,
                      editPageId,
                      selectedIds,
                      breakpoint as 'tablet' | 'desktop',
                    ),
                    { label: copy.canvas.inspector.resetBreakpoint },
                  )
                }
              >
                {copy.canvas.inspector.resetBreakpoint}
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <CollapsibleSection title={copy.canvas.inspector.sectionTypography}>
        <SelectField
          label={copy.canvas.inspector.fontFamilyLabel}
          value={s.fontFamily ?? ''}
          onChange={(fontFamily) =>
            onApplyStyle({ fontFamily: fontFamily ? (fontFamily as NodeStyle['fontFamily']) : undefined })
          }
          options={[
            { value: '', label: copy.canvas.inspector.colorFollowThemeOption },
            { value: 'sans', label: copy.canvas.inspector.fontSans },
            { value: 'display', label: copy.canvas.inspector.fontDisplay },
            { value: 'mono', label: copy.canvas.inspector.fontMono },
          ]}
        />
        <div className={styles.grid2}>
          <NumberField
            label={copy.canvas.inspector.fontSizeLabel}
            value={s.fontSize}
            min={10}
            max={96}
            onChange={(fontSize) => onApplyStyle({ fontSize }, `style:${nodeId}:fontSize:${breakpoint}`)}
          />
          <SelectField
            label={copy.canvas.inspector.fontWeightLabel}
            value={s.fontWeight !== undefined ? String(s.fontWeight) : ''}
            onChange={(weight) =>
              onApplyStyle({
                fontWeight: weight ? (Number(weight) as 400 | 500 | 600 | 700) : undefined,
              })
            }
            options={[
              { value: '', label: copy.canvas.inspector.colorFollowThemeOption },
              { value: '400', label: copy.canvas.inspector.weightRegular },
              { value: '500', label: copy.canvas.inspector.weightMedium },
              { value: '600', label: copy.canvas.inspector.weightSemibold },
              { value: '700', label: copy.canvas.inspector.weightBold },
            ]}
          />
        </div>
        <div className={styles.grid2}>
          <NumberField
            label={copy.canvas.inspector.lineHeightLabel}
            value={s.lineHeight}
            min={1}
            max={2.5}
            step={0.05}
            onChange={(lineHeight) =>
              onApplyStyle({ lineHeight }, `style:${nodeId}:lineHeight:${breakpoint}`)
            }
          />
          <NumberField
            label={copy.canvas.inspector.letterSpacingLabel}
            value={s.letterSpacing}
            min={-0.05}
            max={0.3}
            step={0.01}
            onChange={(letterSpacing) =>
              onApplyStyle({ letterSpacing }, `style:${nodeId}:letterSpacing:${breakpoint}`)
            }
          />
        </div>
        <SegmentedField
          label={copy.canvas.inspector.textAlignLabel}
          value={s.textAlign ?? 'left'}
          onChange={(textAlign) => onApplyStyle({ textAlign })}
          options={[
            { value: 'left', label: copy.canvas.inspector.alignLeft },
            { value: 'center', label: copy.canvas.inspector.alignCenter },
            { value: 'right', label: copy.canvas.inspector.alignRight },
          ]}
        />
        <CheckboxField
          label={copy.canvas.inspector.italicLabel}
          checked={s.fontStyle === 'italic'}
          onChange={(checked) => onApplyStyle({ fontStyle: checked ? 'italic' : 'normal' })}
        />
        <CheckboxField
          label={copy.canvas.inspector.underlineLabel}
          checked={s.textDecoration === 'underline'}
          onChange={(checked) =>
            onApplyStyle({ textDecoration: checked ? 'underline' : 'none' })
          }
        />
        <CheckboxField
          label={copy.canvas.inspector.uppercaseLabel}
          checked={s.textTransform === 'uppercase'}
          onChange={(checked) =>
            onApplyStyle({ textTransform: checked ? 'uppercase' : 'none' })
          }
        />
      </CollapsibleSection>

      <CollapsibleSection title={copy.canvas.inspector.sectionColor}>
        <ColorControl
          label={copy.canvas.inspector.colorLabel}
          value={s.color}
          themePalette={themeHex}
          contrastWith={
            s.backgroundColor
              ? (themeHex[s.backgroundColor] ?? (s.backgroundColor.startsWith('#') ? s.backgroundColor : undefined))
              : themeHex.bg
          }
          onChange={(color) => onApplyStyle({ color })}
        />
        <ColorControl
          label={copy.canvas.inspector.bgColorLabel}
          value={s.backgroundColor}
          themePalette={themeHex}
          onChange={(backgroundColor) => onApplyStyle({ backgroundColor })}
        />
      </CollapsibleSection>

      {isLayoutLike ? (
        <CollapsibleSection title={copy.canvas.inspector.sectionLayout} defaultOpen={false}>
          <SegmentedField
            label={copy.canvas.inspector.directionLabel}
            value={s.direction ?? 'column'}
            onChange={(direction) => onApplyStyle({ direction })}
            options={[
              { value: 'column', label: copy.canvas.inspector.directionColumn },
              { value: 'row', label: copy.canvas.inspector.directionRow },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.wrapLabel}
            value={s.wrap ?? 'nowrap'}
            onChange={(wrap) => onApplyStyle({ wrap })}
            options={[
              { value: 'nowrap', label: copy.canvas.inspector.wrapNowrap },
              { value: 'wrap', label: copy.canvas.inspector.wrapWrap },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.justifyLabel}
            value={s.justify ?? 'start'}
            onChange={(justify) => onApplyStyle({ justify })}
            options={[
              { value: 'start', label: copy.canvas.inspector.justifyStart },
              { value: 'center', label: copy.canvas.inspector.justifyCenter },
              { value: 'end', label: copy.canvas.inspector.justifyEnd },
              { value: 'between', label: copy.canvas.inspector.justifyBetween },
              { value: 'around', label: copy.canvas.inspector.justifyAround },
            ]}
          />
          <SelectField
            label={copy.canvas.inspector.alignLabel}
            value={s.align ?? 'stretch'}
            onChange={(align) => onApplyStyle({ align })}
            options={[
              { value: 'start', label: copy.canvas.inspector.alignStart },
              { value: 'center', label: copy.canvas.inspector.alignCenter },
              { value: 'end', label: copy.canvas.inspector.alignEnd },
              { value: 'stretch', label: copy.canvas.inspector.alignStretch },
            ]}
          />
          {node.type === 'grid' && !node.props.autoFit ? (
            <NumberField
              label={copy.canvas.inspector.columnsLabel}
              value={s.columns ?? 1}
              min={1}
              max={12}
              onChange={(columns) => onApplyStyle({ columns }, `style:${nodeId}:columns:${breakpoint}`)}
            />
          ) : null}
        </CollapsibleSection>
      ) : null}

      <CollapsibleSection title={copy.canvas.inspector.sectionSpacing}>
        <ApplyAllPadding
          onApply={(value) =>
            onApplyStyle({
              paddingTop: value,
              paddingRight: value,
              paddingBottom: value,
              paddingLeft: value,
            })
          }
        />
        <span className={styles.label}>{copy.canvas.inspector.paddingLabel}</span>
        <div className={styles.grid2}>
          <NumberField
            label={copy.canvas.inspector.topLabel}
            value={s.paddingTop}
            min={0}
            max={200}
            onChange={(paddingTop) =>
              onApplyStyle({ paddingTop }, `style:${nodeId}:paddingTop:${breakpoint}`)
            }
          />
          <NumberField
            label={copy.canvas.inspector.rightLabel}
            value={s.paddingRight}
            min={0}
            max={200}
            onChange={(paddingRight) =>
              onApplyStyle({ paddingRight }, `style:${nodeId}:paddingRight:${breakpoint}`)
            }
          />
          <NumberField
            label={copy.canvas.inspector.bottomLabel}
            value={s.paddingBottom}
            min={0}
            max={200}
            onChange={(paddingBottom) =>
              onApplyStyle({ paddingBottom }, `style:${nodeId}:paddingBottom:${breakpoint}`)
            }
          />
          <NumberField
            label={copy.canvas.inspector.leftLabel}
            value={s.paddingLeft}
            min={0}
            max={200}
            onChange={(paddingLeft) =>
              onApplyStyle({ paddingLeft }, `style:${nodeId}:paddingLeft:${breakpoint}`)
            }
          />
        </div>
        <div className={styles.grid2}>
          <NumberField
            label={copy.canvas.inspector.marginLabel}
            value={s.marginTop}
            min={-24}
            max={200}
            onChange={(marginTop) =>
              onApplyStyle({ marginTop }, `style:${nodeId}:marginTop:${breakpoint}`)
            }
          />
          <NumberField
            label={copy.canvas.inspector.marginBottomLabel}
            value={s.marginBottom}
            min={0}
            max={200}
            onChange={(marginBottom) =>
              onApplyStyle({ marginBottom }, `style:${nodeId}:marginBottom:${breakpoint}`)
            }
          />
        </div>
        {isLayoutLike ? (
          <NumberField
            label={copy.canvas.inspector.gapLabel}
            value={s.gap}
            min={0}
            max={120}
            onChange={(gap) => onApplyStyle({ gap }, `style:${nodeId}:gap:${breakpoint}`)}
          />
        ) : null}
        <CollapsibleSection title={`${copy.canvas.inspector.rowGapLabel} / ${copy.canvas.inspector.columnGapLabel}`} defaultOpen={false}>
          <div className={styles.grid2}>
            <NumberField
              label={copy.canvas.inspector.rowGapLabel}
              value={s.rowGap}
              min={0}
              max={120}
              onChange={(rowGap) =>
                onApplyStyle({ rowGap }, `style:${nodeId}:rowGap:${breakpoint}`)
              }
            />
            <NumberField
              label={copy.canvas.inspector.columnGapLabel}
              value={s.columnGap}
              min={0}
              max={120}
              onChange={(columnGap) =>
                onApplyStyle({ columnGap }, `style:${nodeId}:columnGap:${breakpoint}`)
              }
            />
          </div>
        </CollapsibleSection>
      </CollapsibleSection>

      <CollapsibleSection title={copy.canvas.inspector.sectionSize} defaultOpen={false}>
        <NumberField
          label={copy.canvas.inspector.minHeightLabel}
          value={s.minHeight}
          min={0}
          max={1600}
          allowEmpty
          onChange={(minHeight) =>
            onApplyStyle({ minHeight }, `style:${nodeId}:minHeight:${breakpoint}`)
          }
        />
        <NumberField
          label={copy.canvas.inspector.maxWidthLabel}
          value={s.maxWidth}
          min={1}
          max={2400}
          allowEmpty
          onChange={(maxWidth) =>
            onApplyStyle({ maxWidth }, `style:${nodeId}:maxWidth:${breakpoint}`)
          }
        />
      </CollapsibleSection>

      <CollapsibleSection title={copy.canvas.inspector.sectionBorder} defaultOpen={false}>
        <SliderWithNumber
          label={copy.canvas.inspector.radiusLabel}
          value={s.radius ?? 0}
          min={0}
          max={64}
          step={1}
          onChange={(radius) => onApplyStyle({ radius }, `style:${nodeId}:radius:${breakpoint}`)}
        />
        <div className={styles.grid2}>
          <NumberField
            label={copy.canvas.inspector.borderWidthLabel}
            value={s.borderWidth}
            min={0}
            max={8}
            onChange={(borderWidth) =>
              onApplyStyle({ borderWidth }, `style:${nodeId}:borderWidth:${breakpoint}`)
            }
          />
          <SelectField
            label={copy.canvas.inspector.borderStyleLabel}
            value={s.borderStyle ?? 'solid'}
            onChange={(borderStyle) => onApplyStyle({ borderStyle })}
            options={[
              { value: 'solid', label: copy.canvas.inspector.borderSolid },
              { value: 'dashed', label: copy.canvas.inspector.borderDashed },
              { value: 'dotted', label: copy.canvas.inspector.borderDotted },
            ]}
          />
        </div>
        <ColorControl
          label={copy.canvas.inspector.borderColorLabel}
          value={s.borderColor}
          themePalette={themeHex}
          onChange={(borderColor) => onApplyStyle({ borderColor })}
        />
        <SelectField
          label={copy.canvas.inspector.shadowLabel}
          value={s.shadow ?? 'none'}
          onChange={(shadow) => onApplyStyle({ shadow })}
          options={[
            { value: 'none', label: copy.canvas.inspector.shadowNone },
            { value: 'sm', label: copy.canvas.inspector.shadowSm },
            { value: 'md', label: copy.canvas.inspector.shadowMd },
            { value: 'lg', label: copy.canvas.inspector.shadowLg },
            { value: 'xl', label: copy.canvas.inspector.shadowXl },
          ]}
        />
        <SliderWithNumber
          label={copy.canvas.inspector.opacityLabel}
          value={Math.round((s.opacity ?? 1) * 100)}
          min={5}
          max={100}
          step={1}
          onChange={(pct) => onApplyStyle({ opacity: pct / 100 }, `style:${nodeId}:opacity:${breakpoint}`)}
        />
        <SelectField
          label={copy.canvas.inspector.overflowLabel}
          value={s.overflow ?? 'visible'}
          onChange={(overflow) => onApplyStyle({ overflow })}
          options={[
            { value: 'visible', label: copy.canvas.inspector.overflowVisible },
            { value: 'hidden', label: copy.canvas.inspector.overflowHidden },
            { value: 'auto', label: copy.canvas.inspector.overflowAuto },
          ]}
        />
      </CollapsibleSection>

      <CollapsibleSection title={copy.canvas.inspector.sectionHover} defaultOpen={false}>
        <ColorControl
          label={copy.canvas.inspector.hoverBgLabel}
          value={hover.backgroundColor}
          themePalette={themeHex}
          onChange={(backgroundColor) => patchHover({ backgroundColor })}
        />
        <ColorControl
          label={copy.canvas.inspector.hoverTextLabel}
          value={hover.color}
          themePalette={themeHex}
          onChange={(color) => patchHover({ color })}
        />
        <ColorControl
          label={copy.canvas.inspector.hoverBorderLabel}
          value={hover.borderColor}
          themePalette={themeHex}
          onChange={(borderColor) => patchHover({ borderColor })}
        />
        <NumberField
          label={copy.canvas.inspector.hoverScaleLabel}
          value={hover.scale}
          min={0.9}
          max={1.1}
          step={0.01}
          onChange={(scale) => patchHover({ scale }, `hover:${nodeId}:scale`)}
        />
        <NumberField
          label={copy.canvas.inspector.opacityLabel}
          value={hover.opacity}
          min={0.05}
          max={1}
          step={0.05}
          onChange={(opacity) => patchHover({ opacity }, `hover:${nodeId}:opacity`)}
        />
        {node.hoverStyle ? (
          <button
            type="button"
            className={styles.presetCard}
            onClick={() =>
              onApplyDocument(updateNodeHoverCommand(document, editPageId, selectedIds, undefined), {
                label: copy.canvas.inspector.clearHoverLabel,
              })
            }
          >
            {copy.canvas.inspector.clearHoverLabel}
          </button>
        ) : null}
      </CollapsibleSection>

      {breakpoint !== 'mobile' ? (
        <CollapsibleSection title={copy.canvas.inspector.sectionResponsive}>
          <CheckboxField
            label={copy.canvas.inspector.hiddenOnBreakpoint}
            checked={appearance.hidden}
            onChange={(hidden) => {
              const nodes = mapNodeById(
                document.pages.find((p) => p.id === editPageId)!.nodes,
                nodeId,
                (n) => {
                  const prev = n.responsive?.[breakpoint] ?? {};
                  return {
                    ...n,
                    responsive: {
                      ...(n.responsive ?? {}),
                      [breakpoint]: { ...prev, hidden },
                    },
                  } as typeof n;
                },
              );
              const pageId = editPageId;
              onApplyDocument(
                {
                  ...document,
                  pages: document.pages.map((p) => (p.id === pageId ? { ...p, nodes } : p)),
                },
                { label: copy.canvas.inspector.sectionResponsive },
              );
            }}
          />
        </CollapsibleSection>
      ) : null}
    </div>
  );
}

function ApplyAllPadding({ onApply }: { onApply: (value: number) => void }) {
  const [raw, setRaw] = useState('16');
  return (
    <div className={styles.field}>
      <label className={styles.labelMuted}>{copy.canvas.inspector.allPaddingLabel}</label>
      <div className={styles.rowNowrap}>
        <input
          type="number"
          className={styles.input}
          min={0}
          max={200}
          value={raw}
          aria-label={copy.canvas.inspector.allPaddingLabel}
          onChange={(event) => setRaw(event.target.value)}
        />
        <button
          type="button"
          className={styles.presetCard}
          onClick={() => {
            const n = Number(raw);
            if (Number.isInteger(n) && n >= 0 && n <= 200) onApply(n);
          }}
        >
          {copy.canvas.inspector.applyAllPadding}
        </button>
      </div>
    </div>
  );
}

function SliderWithNumber({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const committed = String(value);
  const [draftState, setDraftState] = useState<{ base: string; value: string }>({
    base: committed,
    value: committed,
  });
  const draft = draftState.base === committed ? draftState.value : committed;

  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <div className={styles.sliderRow}>
        <input
          type="range"
          className={styles.rangeInput}
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <input
          type="number"
          className={styles.input}
          aria-label={`${label} px`}
          min={min}
          max={max}
          step={step}
          value={draft}
          onBlur={() => setDraftState({ base: committed, value: committed })}
          onChange={(event) => {
            setDraftState({ base: committed, value: event.target.value });
            const n = Number(event.target.value);
            if (event.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) {
              onChange(n);
            }
          }}
        />
      </div>
    </div>
  );
}
