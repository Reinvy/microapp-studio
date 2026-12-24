'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';

import { Link } from '@/components/ui/Link';
import { SegmentedControl } from '@/components/ui/SegmentedControl.client';
import { Select } from '@/components/ui/Select';
import { LayoutGrid, ListIcon, SearchIcon } from '@/components/ui/icons';
import { cx } from '@/components/ui/cx';
import { copy, interpolate } from '@/lib/copy';
import { formatDateTime } from '@/lib/format';
import styles from './AppList.module.css';

export interface AppListItemData {
  id: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  theme: string;
  recordCount: number;
  createdAt: string;
  updatedAt: string;
  pageCount?: number;
  componentCount?: number;
}

type StatusFilter = 'all' | 'published' | 'draft';
type SortMode = 'updated' | 'name';
type ViewMode = 'grid' | 'list';

function themeLabel(theme: string): string {
  if (theme in copy.studio.themeLabels) {
    return copy.studio.themeLabels[theme as keyof typeof copy.studio.themeLabels];
  }
  return theme;
}

export function AppList({ apps }: { apps: readonly AppListItemData[] }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const visibleApps = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = apps.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (needle && !app.name.toLowerCase().includes(needle)) return false;
      return true;
    });
    const sorted = [...filtered];
    if (sortMode === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
    } else {
      sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return sorted;
  }, [apps, query, statusFilter, sortMode]);

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('all');
  };

  return (
    <section className={styles.root} aria-label={copy.studio.listLabel}>
      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <label htmlFor="studio-app-search" className={styles.fieldLabelText}>
            {copy.dashboard.searchLabel}
          </label>
          <div className={styles.inputWithIcon}>
            <span className={styles.searchIcon} aria-hidden="true">
              <SearchIcon size={16} />
            </span>
            <Input
              id="studio-app-search"
              type="search"
              value={query}
              placeholder={copy.dashboard.searchPlaceholder}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        <div className={styles.filterWrap}>
          <span className={styles.controlLabel}>
            {copy.dashboard.filterLabel}
          </span>
          <SegmentedControl<StatusFilter>
            label={copy.dashboard.filterLabel}
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={[
              { value: 'all', label: copy.dashboard.filterAll },
              { value: 'published', label: copy.dashboard.filterPublished },
              { value: 'draft', label: copy.dashboard.filterDraft },
            ]}
          />
        </div>

        <div className={styles.sortWrap}>
          <Field id="studio-app-sort" label={copy.dashboard.sortLabel}>
            <Select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)}>
              <option value="updated">{copy.dashboard.sortUpdated}</option>
              <option value="name">{copy.dashboard.sortName}</option>
            </Select>
          </Field>
        </div>

        <div className={styles.viewWrap}>
          <SegmentedControl<ViewMode>
            label={copy.dashboard.viewLabel}
            value={viewMode}
            onValueChange={setViewMode}
            options={[
              {
                value: 'grid',
                label: copy.dashboard.viewGrid,
                icon: <LayoutGrid size={18} />,
                hideLabel: true,
              },
              {
                value: 'list',
                label: copy.dashboard.viewList,
                icon: <ListIcon size={18} />,
                hideLabel: true,
              },
            ]}
          />
        </div>
      </div>

      {visibleApps.length === 0 ? (
        <EmptyState
          title={copy.dashboard.emptySearchTitle}
          description={copy.dashboard.emptySearchBody}
          action={
            <Button type="button" variant="secondary" onClick={resetFilters}>
              {copy.dashboard.resetFilter}
            </Button>
          }
        />
      ) : (
        <ul
          className={cx(styles.list, viewMode === 'list' ? styles.listViewList : styles.listViewGrid)}
          aria-label={copy.studio.listLabel}
        >
          {visibleApps.map((app) => {
            const editorHref = `/studio/${app.id}`;
            const isPublished = app.status === 'published' && Boolean(app.slug);
            return (
              <li key={app.id} className={styles.card}>
                <div className={styles.thumbClip} aria-hidden="true">
                  <div data-theme={app.theme} className={styles.thumbTheme}>
                    <div className={styles.thumbChrome}>
                      <span className={styles.thumbDot} />
                      <span className={styles.thumbDot} />
                      <span className={styles.thumbAccentPill} />
                    </div>
                    <div className={styles.thumbBody}>
                      <div className={styles.thumbTextCol}>
                        <span className={styles.thumbHeading} />
                        <span className={styles.thumbLine} />
                        <span className={styles.thumbLineShort} />
                        <span className={styles.thumbButton} />
                      </div>
                      <div className={styles.thumbFormCol}>
                        <span className={styles.thumbInput} />
                        <span className={styles.thumbInput} />
                        <span className={styles.thumbInput} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className={styles.cardContent}>
                  <div className={styles.cardTop}>
                    <h2 className={styles.cardTitle}>
                      <Link href={editorHref} variant="inline" className={styles.titleLink}>
                        {app.name}
                      </Link>
                    </h2>
                    <Badge tone={app.status === 'published' ? 'published' : 'draft'}>
                      {app.status === 'published' ? copy.studio.statusPublished : copy.studio.statusDraft}
                    </Badge>
                  </div>

                  <p className={styles.themeName}>{themeLabel(app.theme)}</p>

                  <div className={styles.metaRow}>
                    <span>{interpolate(copy.studio.recordsCount, { count: app.recordCount })}</span>
                    {app.pageCount !== undefined && app.componentCount !== undefined ? (
                      <span>
                        {interpolate(copy.dashboard.componentSummary, {
                          pages: app.pageCount,
                          components: app.componentCount,
                        })}
                      </span>
                    ) : null}
                    <span>{interpolate(copy.studio.updatedAt, { date: formatDateTime(new Date(app.updatedAt)) })}</span>
                  </div>

                  {isPublished && app.slug ? (
                    <div className={styles.urlRow}>
                      <span className={styles.urlLabel}>{copy.dashboard.publicUrlLabel}</span>
                      <code className={styles.urlCode}>/a/{app.slug}</code>
                    </div>
                  ) : null}

                  <div className={styles.actions}>
                    <Link href={editorHref} variant="ctaSecondary" className={styles.editorCta}>
                      {copy.studio.openEditor}
                    </Link>
                    <div className={styles.secondaryActions}>
                      <Link href={`/studio/${app.id}/data`} variant="subtle" className={styles.smallLink}>
                        {copy.studio.dataLink}
                      </Link>
                      <Link href={`/studio/${app.id}/versions`} variant="subtle" className={styles.smallLink}>
                        {copy.dashboard.versionsAction}
                      </Link>
                      <Link href={`/studio/${app.id}/settings`} variant="subtle" className={styles.smallLink}>
                        {copy.studio.settingsLink}
                      </Link>
                      {isPublished && app.slug ? (
                        <Link href={`/a/${app.slug}`} variant="subtle" className={styles.smallLink}>
                          {copy.studio.openPublic}
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
