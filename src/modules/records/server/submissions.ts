import { and, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { appVersions, apps } from '@/db/schema';
import { copy } from '@/lib/copy';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { validateDocument } from '@/modules/apps/document';
import { resolveFormFields } from '@/modules/apps/form-binding';
import { findNodeById } from '@/modules/canvas/tree';
import { consumePublicSubmitRateLimits, getClientIp } from '@/modules/security/rate-limit';
import {
  HONEYPOT_FIELD_NAME,
  PUBLIC_FORM_HIDDEN_FIELDS,
  exceedsSubmissionLimit,
  readFieldFormData,
  validateFieldValues,
} from '../fields';
import type { PublicFormState } from '../fields';
import { createRecordWithQuota } from './records';

export interface SubmitPublicFormInput {
  headers: Headers;
  formData: FormData;
  now?: Date;
}

function genericError(): PublicFormState {
  return { status: 'error', formError: copy.renderer.formError };
}

export async function submitPublicForm(input: SubmitPublicFormInput): Promise<PublicFormState> {
  try {
    const honeypot = input.formData.get(HONEYPOT_FIELD_NAME);
    if (typeof honeypot === 'string' && honeypot.length > 0) {
      return { status: 'success' };
    }

    if (exceedsSubmissionLimit(input.formData)) {
      return { status: 'error', formError: copy.publicForm.payloadTooLarge };
    }

    const rawSlug = input.formData.get(PUBLIC_FORM_HIDDEN_FIELDS.slug);
    const rawPageId = input.formData.get(PUBLIC_FORM_HIDDEN_FIELDS.pageId);
    const rawBlockId = input.formData.get(PUBLIC_FORM_HIDDEN_FIELDS.blockId);
    if (
      typeof rawSlug !== 'string' ||
      rawSlug.length === 0 ||
      typeof rawPageId !== 'string' ||
      rawPageId.length === 0 ||
      typeof rawBlockId !== 'string' ||
      rawBlockId.length === 0
    ) {
      return genericError();
    }

    const rows = await db
      .select({
        appId: apps.id,
        ownerId: apps.ownerId,
        versionId: appVersions.id,
        document: appVersions.document,
      })
      .from(apps)
      .innerJoin(appVersions, eq(appVersions.id, apps.publishedVersionId))
      .where(and(eq(apps.slug, rawSlug), eq(apps.status, 'published')))
      .limit(1);
    const row = rows[0];
    if (!row) return genericError();

    const parsed = validateDocument(row.document);
    if (!parsed.ok) return genericError();

    const page = parsed.document.pages.find((candidate) => candidate.id === rawPageId);
    if (!page) return genericError();
    const target = findNodeById(page.nodes, rawBlockId);
    if (!target || target.type !== 'form') return genericError();

    const collection = parsed.document.collections.find(
      (candidate) => candidate.key === target.props.collectionKey,
    );
    if (!collection) return genericError();

    const resolved = resolveFormFields(target, parsed.document.collections);
    if (resolved.errors.length > 0 || resolved.effectiveFields.length === 0) {
      return genericError();
    }

    const limits = await consumePublicSubmitRateLimits({
      ip: getClientIp(input.headers),
      appId: row.appId,
      now: input.now,
    });
    if (!limits.allowed) {
      return { status: 'error', formError: copy.publicForm.rateLimited };
    }

    const validation = validateFieldValues(
      resolved.effectiveFields,
      readFieldFormData(resolved.effectiveFields, input.formData),
    );
    if (!validation.ok) {
      return { status: 'error', fieldErrors: validation.fieldErrors };
    }

    const created = await createRecordWithQuota({
      ownerId: row.ownerId,
      appId: row.appId,
      versionId: row.versionId,
      collectionKey: collection.key,
      data: validation.data,
      now: input.now,
      requirePublishedVersion: true,
    });
    if (!created.ok) {
      if (created.code === 'APP_QUOTA' || created.code === 'ACCOUNT_QUOTA') {
        return { status: 'error', formError: copy.publicForm.closed };
      }
      return genericError();
    }
    return { status: 'success' };
  } catch (error) {
    getLogger().error({ err: sanitizeError(error), action: 'submit-public-form' }, 'public submission failed');
    return genericError();
  }
}
