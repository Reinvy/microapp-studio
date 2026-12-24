'use client';

import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface TabsProps {
  label: string;
  tabs: readonly TabItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

export function Tabs({
  label,
  tabs,
  defaultValue,
  value,
  onValueChange,
  className,
}: TabsProps) {
  const baseId = useId();
  const resolveId = (candidate: string | undefined): string => {
    if (candidate && tabs.some((tab) => tab.id === candidate)) return candidate;
    return tabs[0]?.id ?? '';
  };

  const [internalId, setInternalId] = useState(() => resolveId(defaultValue));
  const activeId = resolveId(value !== undefined ? value : internalId);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const select = (nextId: string, moveFocus: boolean) => {
    if (value === undefined) setInternalId(nextId);
    onValueChange?.(nextId);
    if (moveFocus) buttonRefs.current[nextId]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (tabs.length === 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const next = tabs[(index + 1) % tabs.length];
      if (next) select(next.id, true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = tabs[(index - 1 + tabs.length) % tabs.length];
      if (next) select(next.id, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      const first = tabs[0];
      if (first) select(first.id, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      const last = tabs[tabs.length - 1];
      if (last) select(last.id, true);
    }
  };

  return (
    <div className={cx(styles.tabs, className)}>
      <div role="tablist" aria-label={label} className={styles.tabList}>
        {tabs.map((tab, index) => {
          const selected = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                buttonRefs.current[tab.id] = element;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-controls={`${baseId}-panel-${tab.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={cx(styles.tab, selected && styles.tabSelected)}
              onClick={() => select(tab.id, false)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <div
            key={tab.id}
            role="tabpanel"
            id={`${baseId}-panel-${tab.id}`}
            aria-labelledby={`${baseId}-tab-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            hidden={!selected}
            className={styles.tabPanel}
          >
            {tab.content}
          </div>
        );
      })}
    </div>
  );
}
