'use client';

import { Dialog } from '@/components/ui/Dialog.client';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import styles from './panels.module.css';

export function ShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const rows = [
    { label: copy.canvas.topbar.shortcutUndo, keys: ['Ctrl/Cmd', 'Z'] },
    { label: copy.canvas.topbar.shortcutRedo, keys: ['Ctrl/Cmd', 'Shift', 'Z'] },
    { label: copy.canvas.topbar.shortcutSave, keys: ['Ctrl/Cmd', 'S'] },
    { label: copy.canvas.topbar.shortcutDuplicate, keys: ['Ctrl/Cmd', 'D'] },
    { label: copy.canvas.topbar.shortcutCopy, keys: ['Ctrl/Cmd', 'C'] },
    { label: copy.canvas.topbar.shortcutPaste, keys: ['Ctrl/Cmd', 'V'] },
    { label: copy.canvas.topbar.shortcutDelete, keys: ['Delete'] },
    { label: copy.canvas.topbar.shortcutSelectAll, keys: ['Ctrl/Cmd', 'A'] },
    { label: copy.canvas.topbar.shortcutEscape, keys: ['Esc'] },
    { label: copy.canvas.topbar.shortcutNudge, keys: ['← ↑ ↓ →', 'Shift'] },
    { label: copy.canvas.topbar.shortcutInlineEdit, keys: ['Enter'] },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copy.canvas.topbar.shortcutsTitle}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {copy.canvas.topbar.shortcutsClose}
        </Button>
      }
    >
      <ul className={styles.stackSm} style={{ listStyle: 'none', padding: 0 }}>
        {rows.map((row) => (
          <li key={row.label} className={styles.rowBetween}>
            <span>{row.label}</span>
            <span className={styles.rowNowrap}>
              {row.keys.map((key, i) => (
                <kbd key={`${row.label}-${i}`} className={styles.kbd}>
                  {key}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.hint}>{copy.canvas.stage.groupSelectHint}</p>
    </Dialog>
  );
}
