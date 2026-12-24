'use client';

import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Database,
  History,
  Keyboard,
  Monitor,
  PanelLeft,
  PanelRight,
  Redo2,
  Settings,
  Smartphone,
  Tablet,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { THEMES, type DocumentTheme } from '@/modules/apps/document';
import { copy } from '@/lib/copy';
import type { EditorDevice, EditorMode, EditorSaveStatus } from '@/modules/apps/editor-state';
import styles from '../../../app/(studio)/studio/[appId]/editor.module.css';

export interface EditorTopbarProps {
  appId: string;
  name: string;
  onNameChange: (name: string) => void;
  onNameBlur?: () => void;
  onNameKeyDown?: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  saveStatus: EditorSaveStatus;
  saveErrorMessage: string | null;
  onRetrySave: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  device: EditorDevice;
  onDeviceChange: (device: EditorDevice) => void;
  mode: EditorMode;
  onTogglePreview: () => void;
  theme: DocumentTheme;
  onThemeChange: (theme: DocumentTheme) => void;
  onPublishClick: () => void;
  onOpenShortcuts: () => void;
  onBackClick: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
  showTabletPanels: boolean;
  onOpenMobilePanel: (kind: 'insert' | 'layers' | 'design' | 'data') => void;
}

const THEME_LABELS: Record<DocumentTheme, string> = {
  light: copy.canvas.theme.light,
  paper: copy.canvas.theme.paper,
  moss: copy.canvas.theme.moss,
  lacquer: copy.canvas.theme.lacquer,
};

export function EditorTopbar({
  appId,
  name,
  onNameChange,
  onNameBlur,
  onNameKeyDown,
  saveStatus,
  saveErrorMessage,
  onRetrySave,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  device,
  onDeviceChange,
  mode,
  onTogglePreview,
  theme,
  onThemeChange,
  onPublishClick,
  onOpenShortcuts,
  onBackClick,
  showTabletPanels,
  onOpenMobilePanel,
}: EditorTopbarProps) {
  const nameInvalid = name.trim().length === 0 || name.length > 80;
  const statusText =
    saveStatus === 'saved'
      ? copy.canvas.topbar.saved
      : saveStatus === 'saving'
        ? copy.canvas.topbar.saving
        : saveStatus === 'dirty'
          ? copy.canvas.topbar.dirty
          : saveStatus === 'conflict'
            ? copy.canvas.topbar.conflict
            : copy.canvas.topbar.saveError;

  return (
    <header className={styles.topbar} data-testid="editor-topbar">
      <div className={styles.topbarLeft}>
        <Link
          href="/studio"
          className={styles.backLink}
          aria-label={copy.canvas.topbar.backToStudio}
          title={copy.canvas.topbar.editorHomeLabel}
          onClick={onBackClick}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span className={styles.backLinkText}>{copy.canvas.topbar.backToStudio}</span>
        </Link>
        <div className={styles.nameWrap}>
          <input
            type="text"
            className={styles.nameInput}
            value={name}
            maxLength={80}
            aria-label={copy.canvas.topbar.nameLabel}
            aria-invalid={nameInvalid || undefined}
            title={nameInvalid ? copy.canvas.topbar.nameInvalid : copy.canvas.topbar.nameLabel}
            onChange={(event) => onNameChange(event.target.value)}
            onBlur={onNameBlur}
            onKeyDown={onNameKeyDown}
          />
        </div>
        <div className={styles.saveStatusWrap}>
          <span
            className={styles.savePill}
            data-status={saveStatus}
            role="status"
            aria-live="polite"
          >
            <span className={styles.saveDot} aria-hidden="true" />
            <span>{statusText}</span>
          </span>
          {saveStatus === 'error' ? (
            <Button variant="secondary" onClick={onRetrySave} title={saveErrorMessage ?? undefined}>
              {copy.canvas.topbar.retry}
            </Button>
          ) : null}
        </div>
      </div>

      <div className={styles.topbarCenter}>
        <div className={styles.toolGroup} role="group" aria-label={copy.canvas.topbar.undo}>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label={copy.canvas.topbar.undo}
            title={copy.canvas.topbar.undo}
            disabled={!canUndo || mode === 'preview'}
            onClick={onUndo}
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label={copy.canvas.topbar.redo}
            title={copy.canvas.topbar.redo}
            disabled={!canRedo || mode === 'preview'}
            onClick={onRedo}
          >
            <Redo2 size={16} />
          </button>
        </div>

        <div className={styles.deviceGroup} role="group" aria-label={copy.canvas.stage.deviceGroupLabel}>
          {(
            [
              ['phone', Smartphone, copy.canvas.topbar.phoneShort, copy.canvas.topbar.deviceMobile],
              ['tablet', Tablet, copy.canvas.topbar.tabletShort, copy.canvas.topbar.deviceTablet],
              ['desktop', Monitor, copy.canvas.topbar.desktopShort, copy.canvas.topbar.deviceDesktop],
            ] as const
          ).map(([id, Icon, shortLabel, fullLabel]) => (
            <button
              key={id}
              type="button"
              className={`${styles.deviceBtn} ${device === id ? styles.deviceBtnActive : ''}`}
              aria-label={fullLabel}
              aria-pressed={device === id}
              title={fullLabel}
              onClick={() => onDeviceChange(id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span className={styles.deviceLabelText}>{shortLabel}</span>
            </button>
          ))}
        </div>

        <select
          className={styles.themeSelect}
          aria-label={copy.canvas.topbar.themeQuickLabel}
          title={copy.canvas.topbar.themeQuickLabel}
          value={theme}
          onChange={(event) => onThemeChange(event.target.value as DocumentTheme)}
        >
          {THEMES.map((item) => (
            <option key={item} value={item}>
              {THEME_LABELS[item]}
            </option>
          ))}
        </select>

        <Button
          variant={mode === 'preview' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'preview'}
          onClick={onTogglePreview}
          data-testid="preview-toggle"
        >
          {mode === 'preview' ? copy.canvas.topbar.exitPreview : copy.canvas.topbar.preview}
        </Button>
        <Button variant="primary" onClick={onPublishClick} data-testid="publish-open">
          {copy.canvas.topbar.publish}
        </Button>
      </div>

      <div className={styles.topbarRight}>
        {showTabletPanels ? (
          <>
            <button
              type="button"
              className={styles.navActionBtn}
              onClick={() => onOpenMobilePanel('insert')}
            >
              <PanelLeft size={15} aria-hidden="true" />
              <span>{copy.canvas.topbar.mobileInsert}</span>
            </button>
            <button
              type="button"
              className={styles.navActionBtn}
              onClick={() => onOpenMobilePanel('design')}
            >
              <PanelRight size={15} aria-hidden="true" />
              <span>{copy.canvas.topbar.mobileDesign}</span>
            </button>
          </>
        ) : null}
        <Link href={`/studio/${appId}/data`} className={styles.navLink} title={copy.canvas.topbar.dataNav}>
          <Database size={15} aria-hidden="true" />
          <span className={styles.navLinkText}>{copy.canvas.topbar.dataNav}</span>
        </Link>
        <Link
          href={`/studio/${appId}/versions`}
          className={styles.navLink}
          title={copy.canvas.topbar.versionsNav}
        >
          <History size={15} aria-hidden="true" />
          <span className={styles.navLinkText}>{copy.canvas.topbar.versionsNav}</span>
        </Link>
        <Link
          href={`/studio/${appId}/settings`}
          className={styles.navLink}
          title={copy.canvas.topbar.settingsNav}
        >
          <Settings size={15} aria-hidden="true" />
          <span className={styles.navLinkText}>{copy.canvas.topbar.settingsNav}</span>
        </Link>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label={copy.canvas.topbar.shortcutsButton}
          title={`${copy.canvas.topbar.shortcutsButton} (?)`}
          onClick={onOpenShortcuts}
        >
          <Keyboard size={16} />
        </button>
      </div>
    </header>
  );
}
