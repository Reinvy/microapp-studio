import { copy, interpolate } from '@/lib/copy';
import type { Field } from '@/modules/apps/document';

export const HONEYPOT_FIELD_NAME = 'website_url';
export const FORM_FIELD_PREFIX = 'field__';
export const MAX_SUBMISSION_BYTES = 32 * 1024;

export const PUBLIC_FORM_HIDDEN_FIELDS = {
  slug: '__app_slug',
  pageId: '__page_id',
  blockId: '__block_id',
} as const;

export function fieldInputName(fieldKey: string): string {
  return `${FORM_FIELD_PREFIX}${fieldKey}`;
}

export type NormalizedFieldValue = string | number | boolean | null;
export type FieldValueMap = Record<string, NormalizedFieldValue>;

export type FieldValidationResult =
  | { ok: true; data: FieldValueMap }
  | { ok: false; fieldErrors: Record<string, string> };

export interface PublicFormState {
  status: 'idle' | 'success' | 'error';
  fieldErrors?: Record<string, string>;
  formError?: string;
}

export const INITIAL_PUBLIC_FORM_STATE: PublicFormState = { status: 'idle' };

const PHONE_PATTERN = /^\+?[0-9\s().-]{6,24}$/;
const MULTIPART_OVERHEAD_BYTES = 200;

function isRealCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const maxDay = monthLengths[month - 1];
  return maxDay !== undefined && day <= maxDay;
}

function toStringValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function checkboxValue(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value !== 'string') return false;
  const normalized = value.toLowerCase();
  return normalized === 'on' || normalized === 'true' || normalized === '1' || normalized === 'yes';
}

export function validateFieldValues(
  fields: readonly Field[],
  raw: Readonly<Record<string, unknown>>,
): FieldValidationResult {
  const data: FieldValueMap = {};
  const fieldErrors: Record<string, string> = {};

  for (const field of fields) {
    const value = raw[field.key];

    switch (field.type) {
      case 'checkbox': {
        const checked = checkboxValue(value);
        if (field.required && !checked) {
          fieldErrors[field.key] = copy.validation.field.checkboxRequired;
        } else {
          data[field.key] = checked;
        }
        break;
      }
      case 'text':
      case 'longText': {
        const isEmpty = textTrimEmpty(value);
        if (isEmpty) {
          if (field.required) {
            fieldErrors[field.key] = copy.validation.field.required;
          } else {
            data[field.key] = null;
          }
          break;
        }
        const text = toStringValue(value);
        const globalMax = field.type === 'text' ? 500 : 5000;
        const max = field.maxLength !== undefined ? Math.min(globalMax, field.maxLength) : globalMax;
        const min = field.minLength !== undefined ? Math.min(max, Math.max(0, field.minLength)) : 0;
        if (text.length > max) {
          fieldErrors[field.key] = interpolate(copy.validation.field.tooLong, { max });
        } else if (text.length < min) {
          fieldErrors[field.key] = interpolate(copy.render.tooShort, { min });
        } else if (field.type === 'text' && field.format === 'phone' && !PHONE_PATTERN.test(text.trim())) {
          fieldErrors[field.key] = copy.render.invalidPhone;
        } else {
          data[field.key] = text;
        }
        break;
      }
      case 'email': {
        const trimmed = toStringValue(value).trim();
        if (trimmed.length === 0) {
          if (field.required) {
            fieldErrors[field.key] = copy.validation.field.required;
          } else {
            data[field.key] = null;
          }
          break;
        }
        if (trimmed.length > 254) {
          fieldErrors[field.key] = interpolate(copy.validation.field.tooLong, { max: 254 });
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          fieldErrors[field.key] = copy.validation.field.invalidEmail;
        } else {
          data[field.key] = trimmed;
        }
        break;
      }
      case 'number': {
        const trimmed = toStringValue(value).trim();
        if (trimmed.length === 0) {
          if (field.required) {
            fieldErrors[field.key] = copy.validation.field.required;
          } else {
            data[field.key] = null;
          }
          break;
        }
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) {
          fieldErrors[field.key] = copy.validation.field.invalidNumber;
        } else if (
          Math.abs(parsed) > 1e12 ||
          (field.min !== undefined && parsed < field.min) ||
          (field.max !== undefined && parsed > field.max)
        ) {
          fieldErrors[field.key] = copy.validation.field.numberRange;
        } else {
          data[field.key] = parsed;
        }
        break;
      }
      case 'select': {
        const text = toStringValue(value);
        if (text.length === 0) {
          if (field.required) {
            fieldErrors[field.key] = copy.validation.field.required;
          } else {
            data[field.key] = null;
          }
          break;
        }
        if (!field.options || field.options.length === 0 || !field.options.includes(text)) {
          fieldErrors[field.key] = copy.validation.field.invalidSelect;
        } else {
          data[field.key] = text;
        }
        break;
      }
      case 'date': {
        const trimmed = toStringValue(value).trim();
        if (trimmed.length === 0) {
          if (field.required) {
            fieldErrors[field.key] = copy.validation.field.required;
          } else {
            data[field.key] = null;
          }
          break;
        }
        if (!isRealCalendarDate(trimmed)) {
          fieldErrors[field.key] = copy.validation.field.invalidDate;
        } else {
          data[field.key] = trimmed;
        }
        break;
      }
      default: {
        const _exhaustive: never = field.type;
        void _exhaustive;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  return { ok: true, data };
}

function textTrimEmpty(value: unknown): boolean {
  return toStringValue(value).trim().length === 0;
}

export function readFieldFormData(
  fields: readonly Field[],
  formData: FormData,
): Record<string, string | undefined> {
  const raw: Record<string, string | undefined> = {};
  for (const field of fields) {
    const value = formData.get(fieldInputName(field.key));
    raw[field.key] = typeof value === 'string' ? value : undefined;
  }
  return raw;
}

export function exceedsSubmissionLimit(formData: FormData): boolean {
  const encoder = new TextEncoder();
  let bytes = 0;
  for (const [name, value] of formData.entries()) {
    bytes += encoder.encode(name).length + MULTIPART_OVERHEAD_BYTES;
    if (typeof value === 'string') {
      bytes += encoder.encode(value).length;
    } else {
      bytes += value.size;
    }
    if (bytes > MAX_SUBMISSION_BYTES) return true;
  }
  return false;
}
