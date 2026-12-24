'use client';

import { useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/components/ui/cx';
import styles from './AppRenderer.module.css';

export interface TabsIslandProps {
  nodeId: string;
  className: string;
  style: CSSProperties;
  tabs: Array<{ id: string; label: string }>;
  hiddenInEdit?: boolean;
  variant?: 'underline' | 'pills';
  panels: Record<string, ReactNode>;
}

export function TabsIsland({ nodeId, className, style, tabs, hiddenInEdit, variant = 'underline', panels }: TabsIslandProps) {
  const [selectedId, setSelectedId] = useState(tabs[0]?.id ?? '');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeId = tabs.some((tab) => tab.id === selectedId) ? selectedId : (tabs[0]?.id ?? '');

  const selectAt = (index: number): void => {
    const clamped = (index + tabs.length) % tabs.length;
    const target = tabs[clamped];
    if (!target) return;
    setSelectedId(target.id);
    tabRefs.current[clamped]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (tabs.length === 0) return;
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        selectAt(index + 1);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        selectAt(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        selectAt(0);
        break;
      case 'End':
        event.preventDefault();
        selectAt(tabs.length - 1);
        break;
      default:
        break;
    }
  };

  return (
    <div
      id={nodeId}
      data-node-id={nodeId}
      data-node-type="tabs"
      data-node-container="true"
      data-node-hidden={hiddenInEdit ? 'true' : undefined}
      className={className}
      style={style}
    >
      <div
        role="tablist"
        aria-label={copy.render.tabsLabel}
        className={cx(styles.tabList, variant === 'pills' && styles.tabListPills)}
      >
        {tabs.map((tab, index) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`tab-${nodeId}-${tab.id}`}
              aria-selected={active}
              aria-controls={`panel-${nodeId}-${tab.id}`}
              tabIndex={active ? 0 : -1}
              className={cx(styles.tabTrigger, active && styles.tabTriggerActive)}
              onClick={(event) => {
                event.stopPropagation();
                setSelectedId(tab.id);
              }}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {activeId ? (
        <div
          role="tabpanel"
          id={`panel-${nodeId}-${activeId}`}
          aria-labelledby={`tab-${nodeId}-${activeId}`}
          className={styles.tabPanel}
        >
          {panels[activeId]}
        </div>
      ) : null}
    </div>
  );
}
