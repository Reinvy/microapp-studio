import { RotateCcw } from 'lucide-react';
import type { AppDocumentV2, DocumentTheme, ThemeOverrides } from '@/modules/apps/document';
import { THEMES } from '@/modules/apps/document';
import {
  clearThemeOverrideKeysCommand,
  updateDocumentThemeCommand,
  updateThemeOverridesCommand,
} from '@/modules/canvas/commands';
import { contrastRatio } from '@/modules/canvas/contrast';
import { copy, interpolate } from '@/lib/copy';
import { BufferedTextField } from './InspectorControls';
import { THEME_PALETTE_HEX } from './theme-palettes';
import styles from './panels.module.css';

interface ThemeBuilderPanelProps {
  document: AppDocumentV2;
  onApply: (doc: AppDocumentV2, options?: { label?: string; coalesceKey?: string }) => void;
}

const THEME_LABELS: Record<DocumentTheme, string> = {
  light: copy.canvas.theme.light,
  paper: copy.canvas.theme.paper,
  moss: copy.canvas.theme.moss,
  lacquer: copy.canvas.theme.lacquer,
};

export function ThemeBuilderPanel({ document, onApply }: ThemeBuilderPanelProps) {
  const overrides = document.themeOverrides;
  const base = THEME_PALETTE_HEX[document.theme] ?? THEME_PALETTE_HEX.light;
  const effective = {
    primary: overrides?.primary ?? base.primary,
    onPrimary: overrides?.onPrimary ?? base.onPrimary,
    bg: overrides?.bg ?? base.bg,
    surface: overrides?.surface ?? base.surface,
    text: overrides?.text ?? base.fg,
    muted: overrides?.muted ?? base.muted,
    accent: overrides?.accent ?? base.accent,
  };

  const patchOverrides = (patch: Partial<ThemeOverrides>, coalesceKey?: string) => {
    const next: ThemeOverrides = { ...(overrides ?? {}), ...patch };
    onApply(updateThemeOverridesCommand(document, next), {
      label: copy.canvas.theme.customHeading,
      ...(coalesceKey ? { coalesceKey } : {}),
    });
  };

  const setHexOverride = (key: keyof Pick<ThemeOverrides, 'primary' | 'onPrimary' | 'bg' | 'surface' | 'text' | 'muted' | 'accent'>, value: string | undefined) => {
    const next: ThemeOverrides = { ...(overrides ?? {}) };
    if (value) next[key] = value;
    else delete next[key];
    onApply(updateThemeOverridesCommand(document, next), {
      label: copy.canvas.theme.customHeading,
      coalesceKey: `theme:${key}`,
    });
  };

  const pairs = [
    {
      label: copy.canvas.theme.contrastPairPrimary,
      ratio: contrastRatio(effective.text, effective.bg),
    },
    {
      label: copy.canvas.theme.contrastPairSurface,
      ratio: contrastRatio(effective.text, effective.surface),
    },
    {
      label: copy.canvas.theme.contrastPairButton,
      ratio: contrastRatio(effective.onPrimary, effective.primary),
    },
  ];
  const anyLow = pairs.some((pair) => pair.ratio < 4.5);

  return (
    <div className={styles.stack}>
      <div className={styles.field}>
        <span className={styles.label}>{copy.canvas.theme.basePresetLabel}</span>
        <div className={styles.themePresetGrid} role="group" aria-label={copy.canvas.theme.basePresetLabel}>
          {THEMES.map((theme) => {
            const p = THEME_PALETTE_HEX[theme];
            const active = document.theme === theme;
            return (
              <button
                key={theme}
                type="button"
                className={`${styles.themePresetCard} ${active ? styles.themePresetActive : ''}`}
                aria-pressed={active}
                onClick={() => {
                  const nextDoc = updateDocumentThemeCommand(
                    clearThemeOverrideKeysCommand(document),
                    theme,
                  );
                  onApply(nextDoc, { label: copy.canvas.theme.label });
                }}
              >
                <span className={styles.themeSwatchStrip} aria-hidden="true">
                  <span style={{ backgroundColor: p.bg }} />
                  <span style={{ backgroundColor: p.surface }} />
                  <span style={{ backgroundColor: p.primary }} />
                  <span style={{ backgroundColor: p.fg }} />
                </span>
                <span>{THEME_LABELS[theme]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className={styles.hint}>{copy.canvas.theme.customHint}</p>

      <ThemeHexField
        label={copy.canvas.theme.primaryColor}
        value={effective.primary}
        onChange={(hex) => setHexOverride('primary', hex)}
      />
      <ThemeHexField
        label={copy.canvas.theme.onPrimaryLabel}
        value={effective.onPrimary}
        onChange={(hex) => setHexOverride('onPrimary', hex)}
      />
      <ThemeHexField
        label={copy.canvas.theme.bgColor}
        value={effective.bg}
        onChange={(hex) => setHexOverride('bg', hex)}
      />
      <ThemeHexField
        label={copy.canvas.theme.surfaceColor}
        value={effective.surface}
        onChange={(hex) => setHexOverride('surface', hex)}
      />
      <ThemeHexField
        label={copy.canvas.theme.textColor}
        value={effective.text}
        onChange={(hex) => setHexOverride('text', hex)}
      />
      <ThemeHexField
        label={copy.canvas.theme.mutedColor}
        value={effective.muted}
        onChange={(hex) => setHexOverride('muted', hex)}
      />
      <ThemeHexField
        label={copy.canvas.theme.accentColor}
        value={effective.accent}
        onChange={(hex) => setHexOverride('accent', hex)}
      />

      <div className={styles.field}>
        <span className={styles.label}>{copy.canvas.theme.radiusScaleLabel}</span>
        <div className={styles.segmented} role="group" aria-label={copy.canvas.theme.radiusScaleLabel}>
          {(
            [
              ['sharp', copy.canvas.theme.radiusSharp],
              ['soft', copy.canvas.theme.radiusSoft],
              ['rounded', copy.canvas.theme.radiusRounded],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`${styles.segmentBtn} ${(overrides?.radiusScale ?? 'soft') === val ? styles.segmentBtnActive : ''}`}
              aria-pressed={(overrides?.radiusScale ?? 'soft') === val}
              onClick={() => patchOverrides({ radiusScale: val })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>{copy.canvas.theme.fontPairingLabel}</span>
        <div className={styles.stackSm} role="group" aria-label={copy.canvas.theme.fontPairingLabel}>
          {(
            [
              ['geist', copy.canvas.theme.fontGeist],
              ['editorial', copy.canvas.theme.fontEditorial],
              ['mono', copy.canvas.theme.fontTechnical],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`${styles.presetCard} ${(overrides?.fontPairing ?? 'editorial') === val ? styles.cardActive : ''}`}
              aria-pressed={(overrides?.fontPairing ?? 'editorial') === val}
              onClick={() => patchOverrides({ fontPairing: val })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.field}>
        <span className={styles.label}>{copy.canvas.theme.contrastMatrixHeading}</span>
        <div className={styles.stackSm}>
          {pairs.map((pair) => (
            <p key={pair.label} className={pair.ratio >= 4.5 ? styles.okBox : styles.warningBox}>
              <span>{pair.label}</span>
              <strong>{interpolate(copy.canvas.theme.contrastRatioLabel, { ratio: pair.ratio.toFixed(2) })}</strong>
            </p>
          ))}
        </div>
        {anyLow ? <p className={styles.warningBox}>{copy.canvas.theme.contrastWarning}</p> : null}
      </div>

      {overrides && Object.keys(overrides).length > 0 ? (
        <button
          type="button"
          className={styles.presetCard}
          onClick={() => {
            onApply(clearThemeOverrideKeysCommand(document), { label: copy.canvas.theme.resetCustom });
          }}
        >
          <span className={styles.row}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>{copy.canvas.theme.resetCustom}</span>
          </span>
          <span className={styles.hint}>{copy.canvas.theme.clearAllOverridesHint}</span>
        </button>
      ) : null}
    </div>
  );
}

function ThemeHexField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className={styles.field}>
      <div className={styles.colorRow}>
        <input
          type="color"
          className={styles.colorPicker}
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#B4330F'}
          aria-label={`${label} ${copy.canvas.theme.hexLabelSuffix}`}
          onChange={(event) => onChange(event.target.value)}
        />
        <BufferedTextField
          label={label}
          value={value}
          validate={(v) => /^#[0-9a-fA-F]{6}$/.test(v)}
          invalidMessage={copy.canvas.inspector.colorInvalidHint}
          mono
          onCommit={onChange}
        />
        <span className={styles.labelMuted} />
      </div>
    </div>
  );
}
