'use client';

import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { copy, interpolate } from '@/lib/copy';
import { cx } from '@/components/ui/cx';
import type { RenderRecord } from './types';
import styles from './AppRenderer.module.css';

export interface RecordsViewColumn {
  key: string;
  label: string;
}

export interface RecordsViewProps {
  nodeId: string;
  className: string;
  style: CSSProperties;
  collectionName: string;
  title?: string;
  columns: RecordsViewColumn[];
  rows: readonly RenderRecord[];
  limit: number;
  layout: 'table' | 'cards' | 'grid';
  showSearch: boolean;
  showIndex: boolean;
  emptyText: string;
  isMobile: boolean;
  hiddenInEdit?: boolean;
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return copy.common.emptyValue;
  if (typeof value === 'boolean') return value ? copy.common.yes : copy.common.no;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return copy.common.emptyValue;
}

export function RecordsView(props: RecordsViewProps) {
  const {
    nodeId,
    className,
    style,
    collectionName,
    title,
    columns,
    rows,
    limit,
    layout,
    showSearch,
    showIndex,
    emptyText,
    isMobile,
  } = props;
  const [query, setQuery] = useState('');

  const boundedRows = useMemo(() => {
    const max = Math.max(1, Math.min(limit, 50));
    return rows.slice(0, max);
  }, [rows, limit]);

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return boundedRows;
    return boundedRows.filter((row) =>
      columns.some((column) =>
        formatCellValue(row.data[column.key]).toLowerCase().includes(needle),
      ),
    );
  }, [boundedRows, columns, query]);

  const captionName = title?.trim() || collectionName;
  const isGrid = layout === 'grid';
  const isTable = layout === 'table' && !isMobile;

  return (
    <div
      id={nodeId}
      data-node-id={nodeId}
      data-node-type="records"
      data-node-hidden={props.hiddenInEdit ? 'true' : undefined}
      className={className}
      style={style}
    >
      {title || showSearch ? (
        <div className={styles.recordsHeader}>
          {title ? <h2 className={styles.recordsTitle}>{title}</h2> : null}
          {showSearch ? (
            <div className={styles.searchWrap}>
              <label className={styles.srOnly} htmlFor={`search-${nodeId}`}>
                {copy.render.recordsSearchLabel}
              </label>
              <input
                id={`search-${nodeId}`}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder={copy.render.recordsSearchPlaceholder}
                className={styles.searchInput}
              />
              {query ? (
                <button
                  type="button"
                  className={styles.searchClear}
                  onClick={() => setQuery('')}
                  aria-label={copy.render.clearSearch}
                >
                  {copy.render.clearSearch}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {boundedRows.length === 0 ? (
        <p className={styles.emptyState}>
          {emptyText || copy.renderer.recordsEmptyFallback}
        </p>
      ) : filteredRows.length === 0 ? (
        <p className={styles.emptyState}>{copy.render.noResults}</p>
      ) : isTable ? (
        <div
          className={styles.tableScroll}
          tabIndex={0}
          role="region"
          aria-label={captionName}
        >
          <table className={styles.recordsTable}>
            <caption className={styles.srOnly}>
              {interpolate(copy.render.tableCaption, { name: captionName })}
            </caption>
            <thead>
              <tr>
                {showIndex ? <th scope="col">{copy.render.rowNumber}</th> : null}
                {columns.map((column) => (
                  <th key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, index) => (
                <tr key={row.id}>
                  {showIndex ? <td>{index + 1}</td> : null}
                  {columns.map((column) => (
                    <td key={column.key}>{formatCellValue(row.data[column.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={cx(isGrid ? styles.cardsGrid : styles.cardsList)}>
          {filteredRows.map((row, index) => (
            <article key={row.id} className={styles.recordCard}>
              {showIndex ? <span className={styles.recordCardLabel}>{index + 1}</span> : null}
              {columns.map((column) => (
                <div key={column.key} className={styles.recordCardRow}>
                  <span className={styles.recordCardLabel}>{column.label}</span>
                  <span className={styles.recordCardValue}>
                    {formatCellValue(row.data[column.key])}
                  </span>
                </div>
              ))}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
