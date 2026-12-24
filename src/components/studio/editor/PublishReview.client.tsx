'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet.client';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { validateForPublish } from '@/modules/apps/document';
import { countNodes } from '@/modules/canvas/tree';
import { slugify } from '@/modules/apps/slug';
import type { ServerIssueItem } from './types';
import styles from './panels.module.css';

export interface PublishSuccessData {
  slug: string;
  version: number;
  publicPath: string;
}

export interface PublishReviewProps {
  open: boolean;
  onClose: () => void;
  appId: string;
  document: AppDocumentV2;
  name: string;
  slug: string | null;
  publishing: boolean;
  publishError: string | null;
  publishConflict: boolean;
  slugError: string | null;
  serverIssues: ServerIssueItem[];
  publishedResult: PublishSuccessData | null;
  onPublish: (slug: string) => void;
  onReloadLatest: () => void;
  onJumpToIssue: (issue: ServerIssueItem) => void;
}

export function PublishReview(props: PublishReviewProps) {
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={copy.canvas.publish.sheetTitle}
      side="right"
    >
      {props.open ? <PublishReviewBody {...props} /> : null}
    </Sheet>
  );
}

function PublishReviewBody({
  onClose,
  appId,
  document,
  name,
  slug,
  publishing,
  publishError,
  publishConflict,
  slugError,
  serverIssues,
  publishedResult,
  onPublish,
  onReloadLatest,
  onJumpToIssue,
}: PublishReviewProps) {
  const [slugDraft, setSlugDraft] = useState(slug ?? slugify(name));
  const [copied, setCopied] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const validation = useMemo(() => validateForPublish(document), [document]);
  const clientIssues: ServerIssueItem[] = validation.ok ? [] : validation.issues;
  const issues =
    serverIssues.length > 0
      ? [
          ...serverIssues,
          ...clientIssues.filter(
            (c) =>
              !serverIssues.some(
                (s) =>
                  s.message === c.message &&
                  (s.nodeId ?? s.blockId) === (c.nodeId ?? c.blockId),
              ),
          ),
        ]
      : clientIssues;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      bodyRef.current?.querySelector<HTMLButtonElement>('[data-review-issue]')?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  const publicCollections = document.collections.filter((c) => c.publicRead);
  const totalNodes = document.pages.reduce((sum, p) => sum + countNodes(p.nodes), 0);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicUrl = publishedResult ? `${origin}${publishedResult.publicPath}` : '';

  const copyPublicUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = bodyRef.current?.querySelector<HTMLInputElement>('input[data-public-url]');
      input?.focus();
      input?.select();
    }
  };

  return (
    <div ref={bodyRef} className={styles.stack} data-testid="publish-review">
      <p className={styles.hint}>{copy.canvas.publish.sheetDescription}</p>

      {publishedResult ? (
        <div className={styles.stack}>
          <div className={styles.okBox}>
            <Check size={16} aria-hidden="true" />
            <strong>{copy.canvas.publish.successTitle}</strong>
          </div>
          <p>{interpolate(copy.canvas.publish.successBody, { version: publishedResult.version })}</p>
          <div className={styles.field}>
            <label className={styles.label}>{copy.canvas.publish.publicUrlLabel}</label>
            <input
              className={styles.input}
              readOnly
              value={publicUrl}
              data-public-url="true"
              aria-label={copy.canvas.publish.publicUrlLabel}
            />
          </div>
          <div className={styles.row}>
            <Button onClick={() => void copyPublicUrl()}>
              <span className={styles.row}>
                <Copy size={14} aria-hidden="true" />
                {copied ? copy.canvas.publish.copied : copy.canvas.publish.copyUrl}
              </span>
            </Button>
            <a
              href={publishedResult.publicPath}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.presetCard}
            >
              <span className={styles.row}>
                {copy.canvas.publish.openApp}
                <ExternalLink size={14} aria-hidden="true" />
              </span>
            </a>
          </div>
          <Link href={`/studio/${appId}/versions`} className={styles.presetCard}>
            {copy.canvas.publish.viewVersions}
          </Link>
          <Button variant="secondary" onClick={onClose}>
            {copy.common.close}
          </Button>
        </div>
      ) : (
        <>
          <div className={styles.card}>
            <span className={styles.label}>{copy.canvas.publish.nameLabel}</span>
            <strong>{name}</strong>
            <span className={styles.hint}>
              {interpolate(copy.canvas.publish.summaryLabel, {
                pages: document.pages.length,
                collections: document.collections.length,
                components: totalNodes,
              })}
            </span>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="publish-slug-input">
              {copy.canvas.publish.slugLabel}
            </label>
            <Input
              id="publish-slug-input"
              value={slugDraft}
              readOnly={slug !== null}
              invalid={Boolean(slugError)}
              onChange={(event) => setSlugDraft(event.target.value)}
              aria-describedby="publish-slug-help"
            />
            <p id="publish-slug-help" className={slugError ? styles.error : styles.hint}>
              {slugError ??
                (slug !== null ? copy.canvas.publish.slugReadonlyHelp : copy.publish.slugHelp)}
            </p>
          </div>

          <div className={styles.card}>
            <span className={styles.label}>{copy.canvas.publish.publicReadHeading}</span>
            <p className={styles.hint}>{copy.canvas.publish.publicReadNote}</p>
            {publicCollections.length > 0 ? (
              <div className={styles.row}>
                {publicCollections.map((col) => (
                  <span key={col.key} className={styles.badge}>
                    {col.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className={styles.hint}>{copy.canvas.publish.publicReadNone}</p>
            )}
          </div>

          {issues.length > 0 ? (
            <div className={styles.stackSm}>
              <strong className={styles.label}>
                {interpolate(copy.canvas.publish.validationHeading, { count: issues.length })}
              </strong>
              {serverIssues.length > 0 ? (
                <p className={styles.hint}>{copy.canvas.publish.serverIssuesNote}</p>
              ) : null}
              <div className={styles.stackSm}>
                {issues.map((issue, index) => {
                  const targetPage =
                    document.pages.find((p) => p.id === issue.pageId) ?? null;
                  const nodeTarget = issue.nodeId ?? issue.blockId;
                  return (
                    <button
                      key={`${issue.code ?? 'issue'}-${nodeTarget ?? index}`}
                      type="button"
                      className={styles.issueButton}
                      data-review-issue="true"
                      onClick={() => onJumpToIssue(issue)}
                    >
                      <span>{issue.message}</span>
                      <span className={styles.labelMuted}>
                        {targetPage
                          ? interpolate(copy.canvas.publish.issuePageLabel, {
                              title: targetPage.title,
                            })
                          : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={styles.okBox}>
              <Check size={16} aria-hidden="true" />
              <span>{copy.canvas.publish.validationReady}</span>
            </div>
          )}

          {publishError ? (
            <div className={styles.errorBox} role="alert">
              <span>{publishError}</span>
              {publishConflict ? (
                <Button variant="secondary" onClick={onReloadLatest}>
                  {copy.canvas.publish.reloadDraftButton}
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className={styles.row}>
            <Button
              onClick={() => onPublish(slugDraft)}
              loading={publishing}
              disabled={issues.length > 0}
            >
              {publishing ? copy.canvas.publish.publishing : copy.canvas.publish.submit}
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={publishing}>
              {copy.canvas.publish.cancel}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
