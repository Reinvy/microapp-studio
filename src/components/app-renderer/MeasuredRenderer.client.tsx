'use client';

import { useEffect, useRef, useState } from 'react';
import { breakpointForWidth } from '@/modules/apps/node-schema';
import { RendererTree } from './RendererTree';
import type { AppRendererProps } from './types';
import styles from './AppRenderer.module.css';

export function MeasuredRenderer(props: Omit<AppRendererProps, 'previewWidth'>) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(1024);

  useEffect(() => {
    const element = hostRef.current;
    if (!element) return;
    const measure = (): void => {
      const measured = element.getBoundingClientRect().width;
      if (measured > 0) setWidth(measured);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={hostRef} className={styles.measureHost}>
      <RendererTree
        document={props.document}
        pageId={props.pageId}
        mode={props.mode ?? 'preview'}
        embedded={props.embedded ?? false}
        breakpoint={breakpointForWidth(width)}
        recordsByNode={props.recordsByNode}
        countsByCollection={props.countsByCollection}
        navigation={props.navigation}
        form={props.form}
        onPreviewSubmit={props.onPreviewSubmit}
        editingNodeId={props.editingNodeId}
        onInlineEditChange={props.onInlineEditChange}
        onInlineEditCommit={props.onInlineEditCommit}
        onInlineEditCancel={props.onInlineEditCancel}
        className={props.className}
      />
    </div>
  );
}
