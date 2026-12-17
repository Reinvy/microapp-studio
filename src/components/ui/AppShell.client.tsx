'use client';

import { useState } from 'react';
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
  className?: string;
}

export function AppShell({ sidebar, drawerTitle, topbar, children, className }: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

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
        <main className={styles.shellMain}>{children}</main>
      </div>
      <Sheet side="left" open={drawerOpen} onClose={() => setDrawerOpen(false)} title={drawerTitle}>
        {sidebar}
      </Sheet>
    </div>
  );
}
