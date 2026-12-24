'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { StudioHeader } from './StudioHeader';
import styles from './StudioHeader.module.css';

export type StudioChromeTheme = 'light' | 'dark' | 'system';

const EDITOR_ROUTE_PATTERN = /^\/studio\/[0-9a-fA-F-]{36}$/;

export interface StudioChromeProps {
  theme: StudioChromeTheme;
  children: ReactNode;
}

export function StudioChrome({ theme, children }: StudioChromeProps) {
  const pathname = usePathname();
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const isEditorRoute = EDITOR_ROUTE_PATTERN.test(normalizedPath);

  if (isEditorRoute) {
    return (
      <div data-theme={theme} className={styles.editorShell}>
        <a href="#studio-main" className={styles.skipLink}>
          {copy.studioNav.skipToContent}
        </a>
        <main id="studio-main" className={styles.editorMain}>
          {children}
        </main>
      </div>
    );
  }

  return (
    <div data-theme={theme} className={styles.shell}>
      <a href="#studio-main" className={styles.skipLink}>
        {copy.studioNav.skipToContent}
      </a>
      <StudioHeader />
      <main id="studio-main" className={styles.main}>
        {children}
      </main>
    </div>
  );
}
