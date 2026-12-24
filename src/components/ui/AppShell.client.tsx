'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { IconButton } from './Button';
import { cx } from './cx';
import { MenuIcon } from './icons';
import { Sheet } from './Sheet.client';
import styles from './ui.module.css';

export interface AppShellProps {
  sidebar: ReactNode;
  drawerTitle: string;
  topbar?: ReactNode;
  children: ReactNode;
  mainElement?: boolean;
  className?: string;
}

export function AppShell({
  sidebar,
  drawerTitle,
  topbar,
  children,
  mainElement = false,
  className,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 1024px)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false);
    };
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  const MainTag = mainElement ? 'main' : 'div';

  return (
    <div className={cx(styles.appShell, className)}>
      <aside className={styles.shellSidebar}>{sidebar}</aside>
      <div className={styles.shellBody}>
        <header className={styles.shellTopbar}>
          <div className={styles.shellTopbarStart}>{topbar}</div>
          <IconButton
            label={copy.primitives.menuOpen}
            className={styles.shellMenuButton}
            onClick={() => setDrawerOpen(true)}
          >
            <MenuIcon />
          </IconButton>
        </header>
        <MainTag className={styles.shellMain}>{children}</MainTag>
      </div>
      {drawerOpen ? (
        <Sheet side="left" open onClose={() => setDrawerOpen(false)} title={drawerTitle}>
          {sidebar}
        </Sheet>
      ) : null}
    </div>
  );
}
