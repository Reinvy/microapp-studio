'use client';

import { useActionState, useId, useState } from 'react';
import type { AppDocumentV2 } from '@/modules/apps/document';
import type { RecordsByNode } from '@/components/app-renderer/AppRenderer';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { useActionSideEffects } from '@/components/ui/use-action-side-effects.client';
import { actionErrorMessage } from '@/lib/action-copy';
import type { ActionResult } from '@/lib/errors';
import { copy, interpolate } from '@/lib/copy';
import { createAppAction } from '../actions';
import styles from './TemplatePicker.module.css';

export interface TemplatePickerOption {
  slug: string;
  name: string;
  category: string;
  description: string;
  theme: string;
  pageCount: number;
  fieldCount: number;
  document: AppDocumentV2;
  recordsByNode: RecordsByNode;
}

export interface TemplatePickerProps {
  options: readonly TemplatePickerOption[];
  initialTemplateSlug?: string;
}

const BLANK_CHOICE = 'blank';

function extractTemplateError(state: ActionResult<{ id: string }> | null): string | null {
  if (!state || state.ok) return null;
  return state.fieldErrors?.template ?? actionErrorMessage(state.code);
}

export function TemplatePicker({ options, initialTemplateSlug }: TemplatePickerProps) {
  const formId = useId();
  const previewTitleId = useId();
  const defaultSlug = initialTemplateSlug ?? options[0]?.slug ?? BLANK_CHOICE;
  const [choice, setChoice] = useState<string>(defaultSlug);
  const [activePages, setActivePages] = useState<Record<string, string>>({});

  const [selectionState, selectionFormAction, selectionPending] = useActionState(
    createAppAction,
    null,
  );
  const [blankState, blankFormAction, blankPending] = useActionState(createAppAction, null);

  useActionSideEffects(selectionState);
  useActionSideEffects(blankState);

  const selectedOption = options.find((option) => option.slug === choice);
  const isBlank = !selectedOption;
  const selectionError = extractTemplateError(selectionState);
  const blankError = extractTemplateError(blankState);
  const activeError = selectionError ?? blankError;
  const componentCount = Object.keys(copy.canvas.components).length;

  const homePageId = selectedOption
    ? (selectedOption.document.pages.find((page) => page.path === '')?.id ??
      selectedOption.document.pages[0]?.id)
    : undefined;
  const currentPageId = selectedOption
    ? (activePages[selectedOption.slug] ?? homePageId)
    : undefined;

  const sampleChipLabels = [
    copy.canvas.components.heading,
    copy.canvas.components.text,
    copy.canvas.components.fieldText,
    copy.canvas.components.button,
  ];

  return (
    <div className={styles.layout}>
      <form id={formId} action={selectionFormAction} className={styles.galleryForm}>
        <input
          type="hidden"
          name="template"
          value={isBlank ? '' : choice}
          readOnly
        />
        <div role="radiogroup" aria-label={copy.newAppV2.choiceGroupLabel} className={styles.radiogroup}>
          <p className={styles.groupHeading}>{copy.newAppV2.choiceGroupLabel}</p>

          {options.map((option) => {
            const selected = choice === option.slug;
            return (
              <label
                key={option.slug}
                className={cx(styles.optionCard, selected && styles.optionCardSelected)}
                data-selected={selected ? 'true' : undefined}
              >
                <input
                  type="radio"
                  name="templateChoice"
                  value={option.slug}
                  checked={selected}
                  onChange={() => setChoice(option.slug)}
                  className={styles.radio}
                />
                <span className={styles.cardBadges}>
                  <span className={styles.categoryChip}>{option.category}</span>
                  {selected ? <Badge tone="info">{copy.newAppV2.selectedBadge}</Badge> : null}
                </span>

                <div data-theme={option.theme} className={styles.miniThumb} aria-hidden="true">
                  <div className={styles.miniArtboard}>
                    <span className={styles.miniHeading} />
                    <span className={styles.miniLine} />
                    <div className={styles.miniRow}>
                      <span className={styles.miniButton} />
                      <span className={styles.miniField} />
                    </div>
                  </div>
                </div>

                <span className={styles.optionName}>{option.name}</span>
                <span className={styles.optionDesc}>{option.description}</span>
                <span className={styles.optionFacts}>
                  {interpolate(copy.templates.pagesCount, { count: option.pageCount })} ·{' '}
                  {interpolate(copy.templates.fieldsCount, { count: option.fieldCount })}
                </span>
              </label>
            );
          })}

          <label
            className={cx(styles.optionCard, isBlank && styles.optionCardSelected)}
            data-selected={isBlank ? 'true' : undefined}
          >
            <input
              type="radio"
              name="templateChoice"
              value={BLANK_CHOICE}
              checked={isBlank}
              onChange={() => setChoice(BLANK_CHOICE)}
              className={styles.radio}
            />
            <span className={styles.cardBadges}>
              <span className={styles.categoryChip}>{copy.newAppV2.blankCardBadge}</span>
              {isBlank ? <Badge tone="info">{copy.newAppV2.selectedBadge}</Badge> : null}
            </span>

            <div data-theme="light" className={styles.miniThumb} aria-hidden="true">
              <div className={styles.miniArtboard}>
                <span className={styles.miniHeading} />
                <span className={styles.miniLine} />
                <div className={styles.miniRow}>
                  <span className={styles.miniButton} />
                  <span className={styles.miniField} />
                </div>
              </div>
            </div>

            <span className={styles.optionName}>{copy.newAppV2.blankCardLabel}</span>
            <span className={styles.optionDesc}>{copy.newApp.blankDescription}</span>
            <span className={styles.optionFacts}>
              {copy.newAppV2.blankPageFact} ·{' '}
              {interpolate(copy.newAppV2.blankComponentsFact, { count: componentCount })}
            </span>
          </label>
        </div>
      </form>

      <section className={styles.previewPane} aria-labelledby={previewTitleId}>
        <div className={styles.previewHeader}>
          <h2 id={previewTitleId} className={styles.previewTitle}>
            {selectedOption ? selectedOption.name : copy.newAppV2.blankPreviewTitle}
          </h2>
          <Badge tone={isBlank ? 'published' : 'neutral'}>
            {isBlank ? copy.newAppV2.blankCardBadge : copy.newAppV2.previewBadge}
          </Badge>
        </div>

        {selectedOption ? (
          <>
            <p className={styles.previewDesc}>{selectedOption.description}</p>
            <div className={styles.liveDemoFrame}>
              <AppRenderer
                key={selectedOption.slug}
                document={selectedOption.document}
                pageId={currentPageId}
                mode="preview"
                embedded={true}
                recordsByNode={selectedOption.recordsByNode}
                navigation={{
                  mode: 'preview',
                  onNavigate: (nextPageId) => {
                    const slug = selectedOption.slug;
                    setActivePages((prev) => ({ ...prev, [slug]: nextPageId }));
                  },
                }}
                form={{ mode: 'preview' }}
              />
            </div>
            <p className={styles.previewNote}>{copy.newAppV2.previewNote}</p>
          </>
        ) : (
          <>
            <p className={styles.previewDesc}>{copy.newApp.blankDescription}</p>
            <div className={styles.blankCanvas}>
              <div data-theme="light" className={styles.blankArtboard}>
                <span className={styles.blankSampleHeading}>
                  {copy.landing.processHeadingSample}
                </span>
                <span className={styles.blankSampleButton}>
                  {copy.canvas.components.button}
                </span>
              </div>
            </div>
            <div className={styles.paletteChips}>
              {sampleChipLabels.map((chipLabel) => (
                <span key={chipLabel} className={styles.paletteChip}>
                  {chipLabel}
                </span>
              ))}
            </div>
          </>
        )}
      </section>

      <div className={styles.actionBar}>
        <div className={styles.actionInfo}>
          <p className={styles.actionTitle}>
            {isBlank ? copy.newAppV2.blankCardLabel : selectedOption?.name}
          </p>
          <p className={styles.actionHelp}>{copy.newApp.templateHelp}</p>
          {activeError ? (
            <p role="alert" className={styles.errorText}>
              {activeError}
            </p>
          ) : null}
        </div>

        <div className={styles.actionButtons}>
          {!isBlank ? (
            <form action={blankFormAction} className={styles.blankForm}>
              <input type="hidden" name="template" value="" readOnly />
              <Button
                type="submit"
                variant="secondary"
                loading={blankPending}
                disabled={blankPending}
              >
                {copy.newAppV2.createBlank}
              </Button>
            </form>
          ) : null}

          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={selectionPending}
            disabled={selectionPending}
          >
            {isBlank ? copy.newAppV2.createBlank : copy.newAppV2.createFromTemplate}
          </Button>
        </div>
      </div>
    </div>
  );
}
