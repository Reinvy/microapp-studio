'use client';

import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AppRenderer } from '@/components/app-renderer/AppRenderer.client';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Dialog } from '@/components/ui/Dialog.client';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Link } from '@/components/ui/Link';
import { Sheet } from '@/components/ui/Sheet.client';
import { cx } from '@/components/ui/cx';
import {
  ArrowLeftIcon,
  EyeIcon,
  LayersIcon,
  MonitorIcon,
  PlusIcon,
  SettingsIcon,
  SmartphoneIcon,
} from '@/components/ui/icons';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy, interpolate } from '@/lib/copy';
import {
  BLOCK_TYPES,
  MAX_BLOCKS_PER_PAGE,
  validateForPublish,
} from '@/modules/apps/document';
import type { AppDocumentV1, BlockType } from '@/modules/apps/document';
import {
  MAX_SAVE_RETRIES,
  RETRY_DELAYS_MS,
  createEditorState,
  editorReducer,
  type EditorSelection,
  type EditorState,
} from '@/modules/apps/editor-state';
import * as ops from '@/modules/apps/editor-ops';
import { slugify, validateSlug } from '@/modules/apps/slug';
import { CollectionsPanel } from '@/components/studio/editor/CollectionsPanel.client';
import { EditorInspector } from '@/components/studio/editor/EditorInspector.client';
import { EditorStructure } from '@/components/studio/editor/EditorStructure.client';
import { blockTypeLabel } from '@/components/studio/editor/EditorControls.client';
import {
  publishAppAction,
  reloadDraftAction,
  renameHeaderAction,
  saveDraftAction,
} from './actions';
import styles from './editor.module.css';

export interface EditorClientProps {
  appId: string;
  initialName: string;
  initialDocument: AppDocumentV1;
  initialRevision: number;
  initialSlug: string | null;
  initialStatus: 'draft' | 'published';
}

type SaveOutcome =
  | { ok: true; revision: number; snapshot: AppDocumentV1 }
  | { ok: false; reason: 'conflict' | 'error' | 'unauthenticated' };

interface EditorInitArgs {
  appId: string;
  initialName: string;
  initialDocument: AppDocumentV1;
  initialRevision: number;
  initialSlug: string | null;
  initialStatus: 'draft' | 'published';
}

function initEditor(args: EditorInitArgs): EditorState {
  return createEditorState({
    appId: args.appId,
    name: args.initialName,
    document: args.initialDocument,
    serverRevision: args.initialRevision,
    slug: args.initialSlug,
    status: args.initialStatus,
  });
}

export function EditorClient(props: EditorClientProps) {
  const { appId } = props;
  const router = useRouter();
  const [state, dispatch] = useReducer(editorReducer, props, initEditor);
  const stateRef = useRef(state);
  const nameId = useId();
  const nameErrorId = `${nameId}-error`;
  const slugId = useId();

  const serverRevisionRef = useRef(props.initialRevision);
  const savedSnapshotRef = useRef<AppDocumentV1>(props.initialDocument);
  const retryAttemptRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const inFlightPromiseRef = useRef<Promise<SaveOutcome> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const nameBusyRef = useRef(false);
  const runSaveRef = useRef<() => Promise<SaveOutcome>>(async () => ({
    ok: false,
    reason: 'error',
  }));

  const [nameError, setNameError] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [preparingPublish, setPreparingPublish] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [conflictDialogOpen, setConflictDialogOpen] = useState(false);
  const [reloadingDraft, setReloadingDraft] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [leftSheetOpen, setLeftSheetOpen] = useState(false);
  const [rightSheetOpen, setRightSheetOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [previewSubmissions, setPreviewSubmissions] = useState(0);
  const [publishSlug, setPublishSlug] = useState('');
  const [slugError, setSlugError] = useState<string | null>(null);
  const [publishPending, setPublishPending] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishResult, setPublishResult] = useState<{
    slug: string;
    version: number;
    publicPath: string;
    url: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const firstIssueRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current);
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const redirectToLogin = useCallback(() => {
    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [router]);

  const runSave = useCallback(async (): Promise<SaveOutcome> => {
    if (saveInFlightRef.current && inFlightPromiseRef.current) {
      const existing = await inFlightPromiseRef.current;
      if (existing.ok && stateRef.current.document !== savedSnapshotRef.current) {
        return runSaveRef.current();
      }
      return existing;
    }
    if (stateRef.current.conflict) return { ok: false, reason: 'conflict' };

    const snapshot = stateRef.current.document;
    if (snapshot === savedSnapshotRef.current) {
      return { ok: true, revision: serverRevisionRef.current, snapshot };
    }

    const scheduleNetworkFailure = (): SaveOutcome => {
      const nextAttempt = retryAttemptRef.current + 1;
      if (nextAttempt <= MAX_SAVE_RETRIES) {
        retryAttemptRef.current = nextAttempt;
        const delay = RETRY_DELAYS_MS[nextAttempt - 1] ?? 8000;
        if (mountedRef.current) {
          dispatch({ type: 'save-retry', attempt: nextAttempt });
          if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            void runSaveRef.current();
          }, delay);
        }
      } else if (mountedRef.current) {
        dispatch({ type: 'save-final-error' });
      }
      return { ok: false, reason: 'error' };
    };

    saveInFlightRef.current = true;
    if (mountedRef.current) dispatch({ type: 'save-start' });

    const task = (async (): Promise<SaveOutcome> => {
      try {
        const formData = new FormData();
        formData.set('appId', appId);
        formData.set('document', JSON.stringify(snapshot));
        formData.set('expectedRevision', String(serverRevisionRef.current));
        const result = await saveDraftAction(formData);
        if (result.ok) {
          serverRevisionRef.current = result.data.draftRevision;
          savedSnapshotRef.current = snapshot;
          retryAttemptRef.current = 0;
          saveInFlightRef.current = false;
          if (mountedRef.current) {
            dispatch({
              type: 'save-success',
              revision: result.data.draftRevision,
              snapshot,
            });
          }
          return { ok: true, revision: result.data.draftRevision, snapshot };
        }
        if (result.code === 'UNAUTHENTICATED') {
          if (mountedRef.current) redirectToLogin();
          return { ok: false, reason: 'unauthenticated' };
        }
        if (result.code === 'CONFLICT') {
          if (mountedRef.current) dispatch({ type: 'save-conflict' });
          return { ok: false, reason: 'conflict' };
        }
        if (result.code === 'INTERNAL') {
          return scheduleNetworkFailure();
        }
        if (mountedRef.current) dispatch({ type: 'save-final-error' });
        return { ok: false, reason: 'error' };
      } catch {
        return scheduleNetworkFailure();
      } finally {
        saveInFlightRef.current = false;
      }
    })();

    inFlightPromiseRef.current = task;
    const outcome = await task;
    if (inFlightPromiseRef.current === task) inFlightPromiseRef.current = null;
    return outcome;
  }, [appId, redirectToLogin]);

  useEffect(() => {
    runSaveRef.current = runSave;
  }, [runSave]);

  const flushSave = useCallback(async (): Promise<SaveOutcome> => {
    clearTimers();
    while (true) {
      if (stateRef.current.conflict) return { ok: false, reason: 'conflict' };
      const inFlight = inFlightPromiseRef.current;
      if (inFlight) {
        const outcome = await inFlight;
        if (!outcome.ok) return outcome;
        if (stateRef.current.document === savedSnapshotRef.current) {
          return {
            ok: true,
            revision: serverRevisionRef.current,
            snapshot: savedSnapshotRef.current,
          };
        }
        continue;
      }
      if (stateRef.current.document === savedSnapshotRef.current) {
        return {
          ok: true,
          revision: serverRevisionRef.current,
          snapshot: savedSnapshotRef.current,
        };
      }
      const outcome = await runSaveRef.current();
      if (!outcome.ok) return outcome;
      if (stateRef.current.document === savedSnapshotRef.current) return outcome;
    }
  }, [clearTimers]);

  useEffect(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retryAttemptRef.current = 0;
  }, [state.document]);

  useEffect(() => {
    if (state.conflict) return;
    if (state.saveStatus === 'conflict' || state.saveStatus === 'error') return;
    if (state.document === state.savedSnapshot) return;
    if (saveInFlightRef.current) return;
    if (retryTimerRef.current !== null) return;
    const timer = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void runSaveRef.current();
    }, 800);
    debounceTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (debounceTimerRef.current === timer) debounceTimerRef.current = null;
    };
  }, [state.document, state.savedSnapshot, state.saveStatus, state.conflict]);

  const handleManualRetry = useCallback(() => {
    if (stateRef.current.conflict) return;
    clearTimers();
    retryAttemptRef.current = 0;
    dispatch({ type: 'save-manual-retry' });
    void flushSave();
  }, [clearTimers, flushSave]);

  const handlePublishClick = useCallback(async () => {
    setPublishNotice(null);
    const current = stateRef.current;
    if (current.conflict || current.saveStatus === 'conflict' || current.saveStatus === 'error') {
      setPublishNotice(copy.editor.save.publishBlocked);
      return;
    }
    setPreparingPublish(true);
    try {
      const outcome = await flushSave();
      if (!outcome.ok) {
        setPublishNotice(copy.editor.save.publishBlocked);
        return;
      }
      const latest = stateRef.current;
      const suggested = latest.slug ?? slugify(latest.name);
      setPublishSlug(suggested);
      setPublishResult(null);
      setPublishError(null);
      setCopied(false);
      if (latest.slug === null) {
        const validation = validateSlug(suggested);
        setSlugError(
          validation.ok
            ? null
            : validation.reason === 'reserved'
              ? copy.publish.slugReserved
              : copy.publish.slugInvalid,
        );
      } else {
        setSlugError(null);
      }
      setReviewOpen(true);
    } finally {
      setPreparingPublish(false);
    }
  }, [flushSave]);

  const flushSaveRef = useRef(flushSave);
  useEffect(() => {
    flushSaveRef.current = flushSave;
  }, [flushSave]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        if (stateRef.current.conflict) return;
        clearTimers();
        retryAttemptRef.current = 0;
        void flushSaveRef.current();
        return;
      }
      if (key !== 'z') return;
      const target = event.target;
      const editable =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (editable) return;
      event.preventDefault();
      dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clearTimers]);

  const handleApply = (nextDocument: AppDocumentV1, selection?: Partial<EditorSelection>) => {
    if (nextDocument === state.document && !selection) return;
    dispatch({ type: 'apply-document', document: nextDocument, selection });
  };

  const handleAddBlock = (pageId: string, type: BlockType, afterBlockId: string | null) => {
    const added = ops.addBlock(state.document, pageId, type, afterBlockId);
    if (!added) return;
    dispatch({
      type: 'apply-document',
      document: added.document,
      selection: { pageId, blockId: added.blockId },
    });
  };

  const handleOpenCollections = () => {
    setLeftSheetOpen(false);
    setRightSheetOpen(false);
    setAddSheetOpen(false);
    setCollectionsOpen(true);
  };

  const handleSelectPage = (pageId: string) => {
    dispatch({ type: 'select-page', pageId });
  };

  const handleSelectBlock = (pageId: string, blockId: string) => {
    dispatch({ type: 'select-block', pageId, blockId });
  };

  const handleConfirmReload = async () => {
    setReloadingDraft(true);
    setConflictError(null);
    try {
      const formData = new FormData();
      formData.set('appId', appId);
      const result = await reloadDraftAction(formData);
      if (result.ok) {
        clearTimers();
        retryAttemptRef.current = 0;
        serverRevisionRef.current = result.data.draftRevision;
        savedSnapshotRef.current = result.data.document;
        dispatch({
          type: 'load-document',
          document: result.data.document,
          name: result.data.name,
          serverRevision: result.data.draftRevision,
          slug: result.data.slug,
          status: result.data.status,
        });
        setConflictDialogOpen(false);
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else {
        setConflictError(copy.editor.save.reloadFailed);
      }
    } catch {
      setConflictError(copy.editor.save.reloadFailed);
    } finally {
      setReloadingDraft(false);
    }
  };

  const handleNameKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      dispatch({ type: 'set-name', name: state.savedName });
      setNameError(null);
      event.currentTarget.blur();
    }
  };

  const handleNameBlur = async (rawValue: string) => {
    if (nameBusyRef.current) return;
    const trimmed = rawValue.trim();
    if (trimmed.length === 0 || trimmed.length > 80) {
      setNameError(copy.editor.nameInvalid);
      dispatch({ type: 'set-name', name: state.savedName });
      return;
    }
    if (trimmed === stateRef.current.savedName) {
      dispatch({ type: 'set-name', name: trimmed });
      setNameError(null);
      return;
    }
    nameBusyRef.current = true;
    setNameError(null);
    try {
      const formData = new FormData();
      formData.set('appId', appId);
      formData.set('name', trimmed);
      const result = await renameHeaderAction(formData);
      if (result.ok) {
        dispatch({ type: 'rename-succeeded', name: result.data.name });
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else {
        setNameError(
          result.code === 'VALIDATION'
            ? copy.editor.nameInvalid
            : actionErrorMessage(result.code),
        );
        dispatch({ type: 'set-name', name: stateRef.current.savedName });
      }
    } catch {
      setNameError(actionErrorMessage('INTERNAL'));
      dispatch({ type: 'set-name', name: stateRef.current.savedName });
    } finally {
      nameBusyRef.current = false;
    }
  };

  const handleSlugChange = (value: string) => {
    setPublishSlug(value);
    setPublishError(null);
    const validation = validateSlug(value);
    setSlugError(
      validation.ok
        ? null
        : validation.reason === 'reserved'
          ? copy.publish.slugReserved
          : copy.publish.slugInvalid,
    );
  };

  const handleCopyPublicUrl = async () => {
    if (!publishResult) return;
    try {
      await navigator.clipboard.writeText(publishResult.url);
      setCopied(true);
    } catch {
      // Clipboard can be unavailable in restricted browser contexts.
    }
  };

  const handlePublishSubmit = async () => {
    if (publishPending) return;
    const readOnlySlug = stateRef.current.slug;
    let slugToSend = publishSlug;
    if (readOnlySlug !== null) {
      slugToSend = readOnlySlug;
    } else {
      const validation = validateSlug(publishSlug);
      if (!validation.ok) {
        setSlugError(
          validation.reason === 'reserved' ? copy.publish.slugReserved : copy.publish.slugInvalid,
        );
        return;
      }
    }
    setPublishPending(true);
    setPublishError(null);
    try {
      const formData = new FormData();
      formData.set('appId', appId);
      formData.set('slug', slugToSend);
      const result = await publishAppAction(formData);
      if (result.ok) {
        dispatch({ type: 'publish-succeeded', slug: result.data.slug });
        setPublishSlug(result.data.slug);
        setSlugError(null);
        setPublishError(null);
        setCopied(false);
        setPublishResult({
          slug: result.data.slug,
          version: result.data.version,
          publicPath: result.data.publicPath,
          url: `${window.location.origin}${result.data.publicPath}`,
        });
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else if (result.code === 'SLUG_TAKEN') {
        setPublishError(null);
        setSlugError(result.fieldErrors?.slug ?? copy.publish.slugTaken);
      } else if (result.code === 'VALIDATION') {
        if (result.fieldErrors?.slug) {
          setPublishError(null);
          setSlugError(result.fieldErrors.slug);
        } else {
          setPublishError(result.fieldErrors?.document ?? copy.publish.validationError);
        }
      } else {
        setPublishError(actionErrorMessage(result.code));
      }
    } catch {
      setPublishError(copy.publish.generalError);
    } finally {
      setPublishPending(false);
    }
  };

  const reviewValidation = useMemo(
    () => (reviewOpen ? validateForPublish(state.document) : null),
    [reviewOpen, state.document],
  );

  useEffect(() => {
    if (!reviewOpen || !reviewValidation || reviewValidation.ok) return;
    const timer = window.setTimeout(() => {
      firstIssueRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [reviewOpen, reviewValidation]);

  const selectedPage =
    state.document.pages.find((page) => page.id === state.selection.pageId) ??
    state.document.pages[0];

  if (!selectedPage) return null;

  const statusLabel =
    state.saveStatus === 'saved'
      ? copy.editor.saved
      : state.saveStatus === 'error'
        ? copy.editor.saveError
        : state.saveStatus === 'conflict'
          ? copy.editor.conflict
          : copy.editor.saving;

  const blocksAtMax = selectedPage.blocks.length >= MAX_BLOCKS_PER_PAGE;
  const totalBlocks = state.document.pages.reduce(
    (total, page) => total + page.blocks.length,
    0,
  );
  const publicCollections = state.document.collections.filter((collection) => collection.publicRead);
  const reviewIssues =
    reviewValidation && !reviewValidation.ok ? reviewValidation.issues : [];

  return (
    <div className={styles.editor}>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Link href="/studio" variant="subtle" className={styles.backLink}>
            <ArrowLeftIcon />
            <span>{copy.editor.backToStudio}</span>
          </Link>
          <div className={styles.nameField}>
            <label htmlFor={nameId} className={styles.srOnly}>
              {copy.editor.nameLabel}
            </label>
            <input
              id={nameId}
              className={styles.nameInput}
              type="text"
              value={state.name}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameErrorId : undefined}
              onChange={(event) => {
                setNameError(null);
                dispatch({ type: 'set-name', name: event.target.value });
              }}
              onBlur={(event) => {
                void handleNameBlur(event.currentTarget.value);
              }}
              onKeyDown={handleNameKeyDown}
            />
            {nameError ? (
              <p id={nameErrorId} className={styles.nameError} role="alert">
                {nameError}
              </p>
            ) : null}
          </div>
        </div>

        <div className={styles.topbarCenter}>
          <span
            className={styles.saveStatus}
            role="status"
            aria-live="polite"
            data-status={state.saveStatus}
          >
            {statusLabel}
          </span>
          {state.saveStatus === 'error' ? (
            <Button variant="secondary" className={styles.retryButton} onClick={handleManualRetry}>
              {copy.editor.retry}
            </Button>
          ) : null}
          <div className={styles.deviceToggle} role="group" aria-label={copy.editor.deviceLabel}>
            <Button
              variant={state.device === 'phone' ? 'secondary' : 'ghost'}
              className={styles.deviceButton}
              aria-pressed={state.device === 'phone'}
              onClick={() => dispatch({ type: 'set-device', device: 'phone' })}
            >
              <SmartphoneIcon />
              <span>{copy.editor.phone}</span>
            </Button>
            <Button
              variant={state.device === 'desktop' ? 'secondary' : 'ghost'}
              className={styles.deviceButton}
              aria-pressed={state.device === 'desktop'}
              onClick={() => dispatch({ type: 'set-device', device: 'desktop' })}
            >
              <MonitorIcon />
              <span>{copy.editor.desktop}</span>
            </Button>
          </div>
        </div>

        <div className={styles.topbarRight}>
          {state.mode === 'preview' ? (
            <Button
              variant="secondary"
              onClick={() => dispatch({ type: 'set-mode', mode: 'edit' })}
            >
              {copy.editor.exitPreview}
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => dispatch({ type: 'set-mode', mode: 'preview' })}
            >
              <EyeIcon />
              <span>{copy.editor.preview}</span>
            </Button>
          )}
          <Button onClick={() => void handlePublishClick()} loading={preparingPublish}>
            {copy.editor.publish}
          </Button>
        </div>
      </header>

      {publishNotice ? (
        <div className={styles.noticeBar} role="alert">
          {publishNotice}
        </div>
      ) : null}

      {state.conflict ? (
        <div className={styles.conflictBanner} role="alert">
          <p className={styles.bannerText}>{copy.editor.save.conflictBanner}</p>
          <Button variant="secondary" onClick={() => setConflictDialogOpen(true)}>
            {copy.editor.save.reloadLatest}
          </Button>
        </div>
      ) : null}

      {state.mode === 'preview' ? (
        <div className={styles.previewBanner}>{copy.editor.previewBanner}</div>
      ) : null}

      <div className={styles.tabletBar}>
        <Button variant="secondary" onClick={() => setLeftSheetOpen(true)}>
          <LayersIcon />
          <span>{copy.editor.panels.structure}</span>
        </Button>
        <Button variant="secondary" onClick={() => setRightSheetOpen(true)}>
          <SettingsIcon />
          <span>{copy.editor.panels.inspector}</span>
        </Button>
      </div>

      <div className={styles.workspace}>
        <aside
          className={cx(styles.sidePanel, styles.leftPanel)}
          aria-label={copy.editor.panels.structure}
        >
          <EditorStructure
            document={state.document}
            selection={state.selection}
            onSelectPage={handleSelectPage}
            onSelectBlock={handleSelectBlock}
            onApply={handleApply}
            onOpenCollections={handleOpenCollections}
            onAddBlock={handleAddBlock}
          />
        </aside>

        <section className={styles.stageArea}>
          <div className={styles.stageScroll}>
            <div
              className={styles.stageViewport}
              data-device={state.device}
              data-preview-submissions={previewSubmissions}
            >
              <div
                className={styles.stageContent}
                inert={state.mode === 'edit' ? true : undefined}
              >
                <AppRenderer
                  document={state.document}
                  pageId={state.selection.pageId}
                  navigation={{
                    mode: 'preview',
                    onNavigate: (pageId) => dispatch({ type: 'navigate-preview', pageId }),
                  }}
                  form={{
                    mode: 'preview',
                    onSubmit: () => setPreviewSubmissions((count) => count + 1),
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        <aside
          className={cx(styles.sidePanel, styles.rightPanel)}
          aria-label={copy.editor.panels.inspector}
        >
          <EditorInspector
            document={state.document}
            selection={state.selection}
            onApply={handleApply}
            onOpenCollections={handleOpenCollections}
          />
        </aside>
      </div>

      <nav className={styles.mobileTabs} aria-label={copy.editor.panels.mobileLabel}>
        <button
          type="button"
          className={styles.mobileTab}
          onClick={() => {
            setRightSheetOpen(false);
            setLeftSheetOpen(true);
          }}
        >
          <LayersIcon />
          <span>{copy.editor.panels.structure}</span>
        </button>
        <button
          type="button"
          className={styles.mobileTab}
          onClick={() => {
            setLeftSheetOpen(false);
            setRightSheetOpen(false);
            setAddSheetOpen(true);
          }}
        >
          <PlusIcon />
          <span>{copy.editor.panels.add}</span>
        </button>
        <button
          type="button"
          className={styles.mobileTab}
          onClick={() => {
            setLeftSheetOpen(false);
            setRightSheetOpen(true);
          }}
        >
          <SettingsIcon />
          <span>{copy.editor.panels.inspector}</span>
        </button>
      </nav>

      <Sheet
        open={leftSheetOpen}
        onClose={() => setLeftSheetOpen(false)}
        title={copy.editor.panels.structure}
        side="left"
      >
        {leftSheetOpen ? (
          <EditorStructure
            document={state.document}
            selection={state.selection}
            onSelectPage={handleSelectPage}
            onSelectBlock={handleSelectBlock}
            onApply={handleApply}
            onOpenCollections={handleOpenCollections}
            onAddBlock={handleAddBlock}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={rightSheetOpen}
        onClose={() => setRightSheetOpen(false)}
        title={copy.editor.panels.inspector}
        side="right"
      >
        {rightSheetOpen ? (
          <EditorInspector
            document={state.document}
            selection={state.selection}
            onApply={handleApply}
            onOpenCollections={handleOpenCollections}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title={copy.editor.blocks.add}
        side="bottom"
      >
        {addSheetOpen ? (
          blocksAtMax ? (
            <p className={styles.boundNotice}>{copy.editor.blocks.limitReached}</p>
          ) : (
            <div className={styles.typeGrid}>
              {BLOCK_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={styles.typeButton}
                  onClick={() => {
                    handleAddBlock(selectedPage.id, type, state.selection.blockId);
                    setAddSheetOpen(false);
                  }}
                >
                  {blockTypeLabel(type)}
                </button>
              ))}
            </div>
          )
        ) : null}
      </Sheet>

      <Sheet
        open={collectionsOpen}
        onClose={() => setCollectionsOpen(false)}
        title={copy.editor.collections.title}
        side="right"
      >
        {collectionsOpen ? (
          <CollectionsPanel
            document={state.document}
            onApply={(nextDocument) =>
              dispatch({ type: 'apply-document', document: nextDocument })
            }
          />
        ) : null}
      </Sheet>

      <Dialog
        open={conflictDialogOpen}
        onClose={() => setConflictDialogOpen(false)}
        title={copy.editor.save.conflictDialogTitle}
        description={copy.editor.save.conflictDialogBody}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConflictDialogOpen(false)}>
              {copy.editor.save.cancel}
            </Button>
            <Button loading={reloadingDraft} onClick={() => void handleConfirmReload()}>
              {copy.editor.save.confirmReload}
            </Button>
          </>
        }
      >
        {conflictError ? (
          <p className={styles.dialogError} role="alert">
            {conflictError}
          </p>
        ) : null}
      </Dialog>

      <Sheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title={copy.editor.review.title}
        side="right"
        footer={
          reviewOpen ? (
            publishResult ? (
              <Button variant="secondary" onClick={() => setReviewOpen(false)}>
                {copy.editor.review.close}
              </Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setReviewOpen(false)}>
                  {copy.editor.review.close}
                </Button>
                {reviewValidation?.ok ? (
                  <Button
                    loading={publishPending}
                    onClick={() => void handlePublishSubmit()}
                  >
                    {publishPending ? copy.publish.publishing : copy.publish.confirm}
                  </Button>
                ) : null}
              </>
            )
          ) : null
        }
      >
        <div className={styles.review} hidden={!reviewOpen}>
          <p className={styles.reviewName}>{state.name}</p>
          <p className={styles.reviewDescription}>{copy.editor.review.description}</p>

          {!publishResult ? (
            <Field
              id={slugId}
              label={copy.publish.slugLabel}
              help={state.slug !== null ? copy.publish.slugReadOnly : copy.publish.slugHelp}
              error={slugError ?? undefined}
              required
            >
              <Input
                id={slugId}
                type="text"
                value={publishSlug}
                readOnly={state.slug !== null}
                autoComplete="off"
                onChange={(event) => handleSlugChange(event.target.value)}
              />
            </Field>
          ) : null}

          <dl className={styles.reviewCounts}>
            <div className={styles.reviewCount}>
              <dt>{copy.editor.review.pagesLabel}</dt>
              <dd>{interpolate(copy.editor.review.pagesCount, { count: state.document.pages.length })}</dd>
            </div>
            <div className={styles.reviewCount}>
              <dt>{copy.editor.review.collectionsLabel}</dt>
              <dd>
                {interpolate(copy.editor.review.collectionsCount, {
                  count: state.document.collections.length,
                })}
              </dd>
            </div>
            <div className={styles.reviewCount}>
              <dt>{copy.editor.review.blocksLabel}</dt>
              <dd>{interpolate(copy.editor.review.blocksCount, { count: totalBlocks })}</dd>
            </div>
          </dl>

          {publicCollections.length > 0 ? (
            <p className={styles.warningBox}>
              {interpolate(copy.editor.review.publicReadWarning, {
                names: publicCollections.map((collection) => collection.name).join(', '),
              })}
            </p>
          ) : null}

          {publishError ? (
            <p className={styles.dialogError} role="alert">
              {publishError}
            </p>
          ) : null}

          {publishResult ? (
            <div className={styles.publishSuccess}>
              <Callout tone="success" title={copy.publish.publishedHeading}>
                {interpolate(copy.publish.versionLabel, { version: publishResult.version })}
              </Callout>
              <div className={styles.publicUrlBlock}>
                <p className={styles.publicUrlLabel}>{copy.publish.publicUrlLabel}</p>
                <code className={styles.publicUrl}>{publishResult.url}</code>
                <div className={styles.publicUrlActions}>
                  <Button variant="secondary" onClick={() => void handleCopyPublicUrl()}>
                    {copied ? copy.publish.copied : copy.publish.copyUrl}
                  </Button>
                  <Link
                    href={publishResult.publicPath}
                    variant="ctaSecondary"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {copy.publish.openApp}
                  </Link>
                  <Link href={`/studio/${appId}/versions`} variant="inline">
                    {copy.publish.viewVersions}
                  </Link>
                </div>
              </div>
            </div>
          ) : reviewIssues.length > 0 ? (
            <div className={styles.issueSection}>
              <h3 className={styles.issueHeading}>{copy.editor.review.issuesHeading}</h3>
              <ol className={styles.issueList}>
                {reviewIssues.map((issue, index) => {
                  const issuePage = state.document.pages.find((page) => page.id === issue.pageId);
                  const issueBlock = issuePage?.blocks.find((block) => block.id === issue.blockId);
                  const location = issuePage
                    ? interpolate(copy.editor.review.issueLabel, {
                        page: issuePage.title,
                        block: issueBlock ? blockTypeLabel(issueBlock.type) : '',
                      })
                    : null;
                  return (
                    <li key={`${issue.path}-${index}`}>
                      <button
                        ref={index === 0 ? firstIssueRef : undefined}
                        type="button"
                        className={styles.issueButton}
                        onClick={() => {
                          if (issue.pageId) {
                            dispatch({
                              type: 'select-block',
                              pageId: issue.pageId,
                              blockId: issue.blockId ?? null,
                            });
                          }
                          setReviewOpen(false);
                        }}
                      >
                        {location ? <span className={styles.issueLocation}>{location}</span> : null}
                        <span className={styles.issueMessage}>{issue.message}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : reviewValidation?.ok ? (
            <Callout tone="success" title={copy.editor.review.readyHeading}>
              {copy.editor.review.noIssues}
            </Callout>
          ) : null}
        </div>
      </Sheet>
    </div>
  );
}
