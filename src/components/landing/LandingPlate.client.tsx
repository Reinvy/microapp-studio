'use client';

import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import type { RecordsByNode } from '@/components/app-renderer/AppRenderer';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { copy } from '@/lib/copy';
import { cx } from '@/components/ui/cx';
import styles from '../../app/(public)/landing.module.css';

export interface LandingPlateTemplate {
  slug: string;
  name: string;
  document: AppDocumentV2;
  recordsByNode?: RecordsByNode;
}

export interface LandingPlateProps {
  templates: readonly LandingPlateTemplate[];
}

export function LandingPlate({ templates }: LandingPlateProps) {
  const baseId = useId();
  const firstSlug = templates[0]?.slug ?? '';
  const [activeSlug, setActiveSlug] = useState(firstSlug);
  const [pageState, setPageState] = useState<{ slug: string; pageId: string } | null>(null);
  const [submissionsBySlug, setSubmissionsBySlug] = useState<Record<string, number>>({});
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeItem =
    templates.find((item) => item.slug === activeSlug) ?? templates[0];

  const selectTab = (slug: string, focusTab: boolean) => {
    setActiveSlug(slug);
    if (focusTab) tabRefs.current[slug]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (templates.length === 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const next = templates[(index + 1) % templates.length];
      if (next) selectTab(next.slug, true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = templates[(index - 1 + templates.length) % templates.length];
      if (next) selectTab(next.slug, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      const first = templates[0];
      if (first) selectTab(first.slug, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      const last = templates[templates.length - 1];
      if (last) selectTab(last.slug, true);
    }
  };

  return (
    <div className={styles.plateRoot}>
      <div role="tablist" aria-label={copy.landing.plateTabsLabel} className={styles.plateTabList}>
        {templates.map((item, index) => {
          const selected = item.slug === activeItem?.slug;
          return (
            <button
              key={item.slug}
              ref={(element) => {
                tabRefs.current[item.slug] = element;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.slug}`}
              aria-controls={selected ? `${baseId}-panel` : undefined}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={cx(styles.plateTab, selected && styles.plateTabSelected)}
              onClick={() => selectTab(item.slug, false)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {item.name}
            </button>
          );
        })}
      </div>

      <div className={styles.plateSweepTrack} aria-hidden="true">
        <span key={activeItem?.slug ?? 'empty'} className={styles.plateSweepBar} />
      </div>

      {activeItem ? (
        <div
          role="tabpanel"
          id={`${baseId}-panel`}
          aria-labelledby={`${baseId}-tab-${activeItem.slug}`}
          tabIndex={0}
          className={styles.platePanel}
        >
          <div key={activeItem.slug} className={styles.plateCrossfade}>
            <div data-demo-submissions={submissionsBySlug[activeItem.slug] ?? 0}>
              <AppRenderer
                document={activeItem.document}
                pageId={
                  pageState?.slug === activeItem.slug
                    ? pageState.pageId
                    : (activeItem.document.pages.find((page) => page.path === '')?.id ??
                      activeItem.document.pages[0]?.id)
                }
                mode="preview"
                embedded={true}
                {...(activeItem.recordsByNode
                  ? { recordsByNode: activeItem.recordsByNode }
                  : {})}
                navigation={{
                  mode: 'preview',
                  onNavigate: (nextPageId) => {
                    setPageState({ slug: activeItem.slug, pageId: nextPageId });
                  },
                }}
                form={{
                  mode: 'preview',
                  onSubmit: () => {
                    setSubmissionsBySlug((prev) => ({
                      ...prev,
                      [activeItem.slug]: (prev[activeItem.slug] ?? 0) + 1,
                    }));
                  },
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
