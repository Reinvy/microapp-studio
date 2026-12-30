'use client';

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import { copy } from '@/lib/copy';
import type { Field } from '@/modules/apps/document';
import {
  HONEYPOT_FIELD_NAME,
  INITIAL_PUBLIC_FORM_STATE,
  PUBLIC_FORM_HIDDEN_FIELDS,
  readFieldFormData,
  validateFieldValues,
} from '@/modules/records/fields';
import type { PublicFormState } from '@/modules/records/fields';
import { cx } from '@/components/ui/cx';
import { FormFieldsContext } from './form-context';
import { CuratedIcon } from './icons-map';
import type { PreviewSubmission, RendererFormAdapter, RendererMode } from './types';
import styles from './AppRenderer.module.css';

export interface FormIslandProps {
  nodeId: string;
  pageId: string;
  className: string;
  style: CSSProperties;
  mode: RendererMode;
  collectionKey: string;
  submitLabel: string;
  submitVariant: 'primary' | 'secondary' | 'outline';
  submitAlign: 'left' | 'center' | 'right' | 'stretch';
  successTitle: string;
  successText: string;
  privacyNote?: string;
  effectiveFields: Field[];
  hiddenInEdit?: boolean;
  nestedInForm?: boolean;
  hasSubmitButtonChild: boolean;
  adapter?: RendererFormAdapter;
  onPreviewSubmit?: (submission: PreviewSubmission) => void;
  children?: ReactNode;
}

const VARIANT_CLASS: Record<'primary' | 'secondary' | 'outline', string | undefined> = {
  primary: styles.formSubmitPrimary,
  secondary: styles.formSubmitSecondary,
  outline: styles.formSubmitOutline,
};

const ALIGN_CLASS: Record<'left' | 'center' | 'right' | 'stretch', string | undefined> = {
  left: styles.formActionsLeft,
  center: styles.formActionsCenter,
  right: styles.formActionsRight,
  stretch: styles.formActionsStretch,
};

export function FormIsland(props: FormIslandProps) {
  const {
    nodeId,
    pageId,
    className,
    style,
    mode,
    collectionKey,
    submitLabel,
    submitVariant,
    submitAlign,
    successTitle,
    successText,
    privacyNote,
    effectiveFields,
    hiddenInEdit,
    nestedInForm = false,
    hasSubmitButtonChild,
    adapter,
    onPreviewSubmit,
    children,
  } = props;

  const formRef = useRef<HTMLFormElement | null>(null);
  const successRef = useRef<HTMLDivElement | null>(null);
  const submitLockRef = useRef(false);

  const publicAction = adapter?.mode === 'public' ? adapter.action : undefined;
  const runPublicAction = useCallback(
    async (previous: PublicFormState, formData: FormData): Promise<PublicFormState> => {
      if (!publicAction) return previous;
      try {
        const result = await publicAction(previous, formData);
        if (result.status === 'error') {
          setErrors(result.fieldErrors ?? {});
          setBanner(undefined);
          setSubmitAttempt((count) => count + 1);
        } else if (result.status === 'success') {
          setErrors({});
          setBanner(undefined);
        }
        return result;
      } finally {
        submitLockRef.current = false;
      }
    },
    [publicAction],
  );

  const [serverState, dispatchPublic, isPending] = useActionState(
    runPublicAction,
    INITIAL_PUBLIC_FORM_STATE,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | undefined>();
  const [submitAttempt, setSubmitAttempt] = useState(0);
  const [previewSucceeded, setPreviewSucceeded] = useState(false);

  const isPublicMode = mode === 'public';
  const isSuccess = isPublicMode ? serverState.status === 'success' : previewSucceeded;
  const effectiveBanner = isPublicMode
    ? (serverState.formError ?? banner)
    : banner;
  // Success panel has role="status" (implicit polite live region); keep this region
  // persistent for form-level server errors without duplicating visible strings.
  const announcement = !isSuccess && serverState.formError ? serverState.formError : '';

  useEffect(() => {
    if (submitAttempt === 0) return;
    const form = formRef.current;
    if (!form) return;
    const firstInvalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    firstInvalid?.focus();
  }, [submitAttempt]);

  useEffect(() => {
    if (isSuccess) successRef.current?.focus();
  }, [isSuccess]);

  const hasRequired = useMemo(
    () => effectiveFields.some((field) => field.required),
    [effectiveFields],
  );

  const contextValue = {
    mode,
    pageId,
    errors,
    onFieldChange: (field: Field, value: unknown) => {
      if (!errors[field.key]) return;
      const result = validateFieldValues([field], { [field.key]: value });
      setErrors((previous) => {
        const next = { ...previous };
        if (result.ok) delete next[field.key];
        else {
          const message = result.fieldErrors[field.key];
          if (message) next[field.key] = message;
        }
        return next;
      });
    },
    onFieldBlur: (field: Field, value: unknown) => {
      const result = validateFieldValues([field], { [field.key]: value });
      setErrors((previous) => {
        const next = { ...previous };
        if (result.ok) delete next[field.key];
        else {
          const message = result.fieldErrors[field.key];
          if (message) next[field.key] = message;
        }
        return next;
      });
    },
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (mode === 'edit') return;
    if (submitLockRef.current || isPending) return;

    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const validation = validateFieldValues(effectiveFields, readFieldFormData(effectiveFields, formData));
    if (!validation.ok) {
      setErrors(validation.fieldErrors);
      setBanner(copy.render.validationSummary);
      setSubmitAttempt((count) => count + 1);
      return;
    }

    setErrors({});
    setBanner(undefined);

    if (mode === 'public' && publicAction) {
      submitLockRef.current = true;
      startTransition(() => {
        dispatchPublic(formData);
      });
      return;
    }

    const submission: PreviewSubmission = {
      pageId,
      nodeId,
      blockId: nodeId,
      collectionKey,
      data: validation.data,
    };
    if (adapter?.mode === 'preview') adapter.onSubmit?.(submission);
    onPreviewSubmit?.(submission);
    setPreviewSucceeded(true);
  };

  const resetForm = (): void => {
    formRef.current?.reset();
    setErrors({});
    setBanner(undefined);
    setPreviewSucceeded(false);
  };

  const requiredNoteNode = hasRequired ? (
    <p className={styles.formRequiredNote}>{copy.render.requiredNote}</p>
  ) : null;

  const content = (
    <>
      {isSuccess ? (
        <div
          ref={successRef}
          className={styles.successPanel}
          role="status"
          tabIndex={-1}
        >
          <CuratedIcon name="CheckCircle2" size={28} decorative />
          <p className={styles.successTitle}>
            {successTitle || copy.publicForm.successFallbackTitle}
          </p>
          <p className={styles.successText}>
            {successText || copy.publicForm.successFallbackText}
          </p>
          {!isPublicMode ? (
            <button type="button" className={styles.resetBtn} onClick={resetForm}>
              {copy.render.resetFormLabel}
            </button>
          ) : null}
        </div>
      ) : (
        <FormFieldsContext.Provider value={contextValue}>
          {mode === 'public' && publicAction && !nestedInForm ? (
            <>
              <input type="hidden" name={PUBLIC_FORM_HIDDEN_FIELDS.slug} value={adapter?.mode === 'public' ? adapter.slug : ''} />
              <input type="hidden" name={PUBLIC_FORM_HIDDEN_FIELDS.pageId} value={pageId} />
              <input type="hidden" name={PUBLIC_FORM_HIDDEN_FIELDS.blockId} value={nodeId} />
              <div className={styles.honeypot} aria-hidden="true">
                <input
                  type="text"
                  name={HONEYPOT_FIELD_NAME}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
            </>
          ) : null}
          {requiredNoteNode}
          {children}
          {effectiveBanner ? (
            <div className={styles.formBanner} role="alert">
              {effectiveBanner}
            </div>
          ) : null}
          {!hasSubmitButtonChild ? (
            <div className={cx(styles.formActions, ALIGN_CLASS[submitAlign])}>
              <button
                type={mode === 'edit' || nestedInForm ? 'button' : 'submit'}
                className={cx(styles.formSubmitBtn, VARIANT_CLASS[submitVariant])}
                disabled={isPending || mode === 'edit' || nestedInForm}
                aria-busy={isPending || undefined}
              >
                {isPending ? copy.render.submitting : submitLabel || copy.render.submitLabel}
              </button>
            </div>
          ) : null}
          {privacyNote ? <p className={styles.privacyNote}>{privacyNote}</p> : null}
        </FormFieldsContext.Provider>
      )}
      <div className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  );

  if (nestedInForm) {
    return (
      <div
        id={nodeId}
        data-node-id={nodeId}
        data-node-type="form"
        data-node-container="true"
        data-node-hidden={hiddenInEdit ? 'true' : undefined}
        className={className}
        style={style}
      >
        {content}
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      id={nodeId}
      data-node-id={nodeId}
      data-node-type="form"
      data-node-container="true"
      data-node-hidden={hiddenInEdit ? 'true' : undefined}
      className={className}
      style={style}
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isPending || undefined}
    >
      {content}
    </form>
  );
}
