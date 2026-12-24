'use client';

import { useMemo, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { GripVertical, Search, X } from 'lucide-react';
import { copy, interpolate } from '@/lib/copy';
import { COMPONENT_CATEGORIES, COMPONENT_META } from '@/modules/canvas/registry';
import type { ComponentType } from '@/modules/apps/node-schema';
import { PaletteIcon } from './palette-icons';
import type { CanvasDragData } from './types';
import styles from './panels.module.css';

type PresetKey = 'hero' | 'features3' | 'ctaBanner' | 'contactForm' | 'statsStrip' | 'faq' | 'footer';

const PRESET_KEYS: readonly PresetKey[] = [
  'hero',
  'features3',
  'ctaBanner',
  'contactForm',
  'statsStrip',
  'faq',
  'footer',
];

export interface ComponentPaletteProps {
  onInsert: (type: ComponentType) => void;
  onInsertPreset: (preset: PresetKey) => void;
}

export function ComponentPalette({ onInsert, onInsertPreset }: ComponentPaletteProps) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();

  const filteredTypes = useMemo(() => {
    const types = Object.keys(COMPONENT_META) as ComponentType[];
    if (!normalizedQuery) return types;
    return types.filter((type) => {
      const meta = COMPONENT_META[type];
      return (
        meta.label.toLowerCase().includes(normalizedQuery) ||
        meta.description.toLowerCase().includes(normalizedQuery) ||
        meta.category.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [normalizedQuery]);

  const filteredPresets = useMemo(() => {
    if (!normalizedQuery) return PRESET_KEYS;
    return PRESET_KEYS.filter((key) => {
      const p = copy.canvas.presets[key];
      return (
        p.label.toLowerCase().includes(normalizedQuery) ||
        p.description.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [normalizedQuery]);

  return (
    <div className={styles.panelRoot} data-testid="palette-panel">
      <div className={styles.searchRow}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          placeholder={copy.canvas.palette.searchPlaceholder}
          aria-label={copy.canvas.palette.searchLabel}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button
            type="button"
            className={styles.iconBtnSm}
            aria-label={copy.canvas.palette.clearSearch}
            onClick={() => setQuery('')}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>
      <div className={styles.panelScroll}>
        <p className={styles.hint}>{copy.canvas.palette.clickOrDrag}</p>

        {filteredTypes.length === 0 && filteredPresets.length === 0 ? (
          <div className={styles.infoBox}>
            <strong>{copy.canvas.palette.emptyTitle}</strong>
            <span>{copy.canvas.palette.emptyBody}</span>
          </div>
        ) : null}

        {filteredPresets.length > 0 ? (
          <details open className={styles.details}>
            <summary className={styles.detailsSummary}>
              {copy.canvas.presets.heading}
            </summary>
            <div className={styles.detailsBody}>
              <div className={styles.presetGrid}>
                {filteredPresets.map((key) => {
                  const preset = copy.canvas.presets[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      className={styles.presetCard}
                      onClick={() => onInsertPreset(key)}
                    >
                      <PresetDiagram preset={key} />
                      <span className={styles.compLabel}>{preset.label}</span>
                      <span className={styles.compDesc} title={preset.description}>
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </details>
        ) : null}

        {COMPONENT_CATEGORIES.map((category) => {
          const items = filteredTypes.filter((type) => COMPONENT_META[type].category === category.id);
          if (items.length === 0) return null;
          return (
            <details key={category.id} open className={styles.details}>
              <summary className={styles.detailsSummary}>
                <span>{category.label}</span>
                <span className={`${styles.badge} ${styles.badgeNeutral}`}>{items.length}</span>
              </summary>
              <div className={styles.detailsBody}>
                <div className={styles.stackSm}>
                  {items.map((type) => (
                    <ComponentCard key={type} type={type} onInsert={() => onInsert(type)} />
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function ComponentCard({ type, onInsert }: { type: ComponentType; onInsert: () => void }) {
  const meta = COMPONENT_META[type];
  const dragData: CanvasDragData = { source: 'palette', componentType: type, label: meta.label };
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: `palette:${type}`,
    data: dragData,
  });

  return (
    <div
      ref={setNodeRef}
      className={styles.compCard}
      style={isDragging ? { opacity: 0.45 } : undefined}
    >
      <button
        type="button"
        className={styles.compInsertBtn}
        onClick={onInsert}
      >
        <span className={styles.compIconBox}>
          <PaletteIcon name={meta.icon} size={16} />
        </span>
        <span className={styles.compLabelWrap}>
          <span className={styles.compLabel}>{meta.label}</span>
          <span className={styles.compDesc} title={meta.description}>
            {meta.description}
          </span>
        </span>
      </button>
      <button
        ref={setActivatorNodeRef}
        type="button"
        className={styles.dragHandle}
        aria-label={interpolate(copy.canvas.palette.dragLabel, { name: meta.label })}
        title={interpolate(copy.canvas.palette.dragLabel, { name: meta.label })}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function PresetDiagram({ preset }: { preset: PresetKey }) {
  switch (preset) {
    case 'hero':
      return (
        <span className={styles.presetPreview} aria-hidden="true">
          <span className={`${styles.miniBar} ${styles.miniAccent}`} style={{ width: '32%' }} />
          <span className={styles.miniBar} style={{ width: '88%', height: 6 }} />
          <span className={styles.miniRow}>
            <span className={`${styles.miniCell} ${styles.miniAccent}`} style={{ maxWidth: 22, height: 8 }} />
            <span className={styles.miniCell} style={{ maxWidth: 22, height: 8 }} />
          </span>
        </span>
      );
    case 'features3':
      return (
        <span className={styles.presetPreview} aria-hidden="true">
          <span className={styles.miniBar} style={{ width: '60%' }} />
          <span className={styles.miniRow}>
            <span className={styles.miniCell} />
            <span className={styles.miniCell} />
            <span className={styles.miniCell} />
          </span>
        </span>
      );
    case 'ctaBanner':
      return (
        <span className={styles.presetPreview} aria-hidden="true" style={{ background: 'var(--color-primary)' }}>
          <span className={styles.miniBar} style={{ background: 'var(--color-on-primary)', width: '70%' }} />
          <span className={styles.miniBar} style={{ background: 'var(--color-on-primary)', width: '40%', height: 7 }} />
        </span>
      );
    case 'contactForm':
      return (
        <span className={styles.presetPreview} aria-hidden="true">
          <span className={styles.miniRow}>
            <span className={styles.miniCell} />
            <span className={styles.miniCell} />
          </span>
          <span className={`${styles.miniBar} ${styles.miniAccent}`} style={{ width: '45%' }} />
        </span>
      );
    case 'statsStrip':
      return (
        <span className={styles.presetPreview} aria-hidden="true">
          <span className={styles.miniRow}>
            <span className={`${styles.miniBar} ${styles.miniAccent}`} />
            <span className={`${styles.miniBar} ${styles.miniAccent}`} />
            <span className={`${styles.miniBar} ${styles.miniAccent}`} />
          </span>
        </span>
      );
    case 'faq':
      return (
        <span className={styles.presetPreview} aria-hidden="true">
          <span className={styles.miniBar} style={{ width: '50%' }} />
          <span className={styles.miniBar} style={{ width: '90%' }} />
          <span className={styles.miniBar} style={{ width: '80%' }} />
        </span>
      );
    case 'footer':
      return (
        <span className={styles.presetPreview} aria-hidden="true">
          <span className={styles.miniRow}>
            <span className={styles.miniCell} />
            <span className={styles.miniCell} />
            <span className={styles.miniCell} />
            <span className={styles.miniCell} />
          </span>
          <span className={styles.miniBar} style={{ width: '40%' }} />
        </span>
      );
  }
}
