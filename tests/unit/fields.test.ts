import { describe, expect, it } from 'vitest';
import { copy, interpolate } from '@/lib/copy';
import type { Field } from '@/modules/apps/document';
import {
  HONEYPOT_FIELD_NAME,
  MAX_SUBMISSION_BYTES,
  PUBLIC_FORM_HIDDEN_FIELDS,
  exceedsSubmissionLimit,
  fieldInputName,
  readFieldFormData,
  validateFieldValues,
} from '@/modules/records/fields';

function field(overrides: Partial<Field> & Pick<Field, 'key' | 'type'>): Field {
  return {
    label: overrides.key,
    required: true,
    ...overrides,
  };
}

const FIELDS: Field[] = [
  field({ key: 'nama', type: 'text', label: 'Nama', required: true }),
  field({ key: 'catatan', type: 'longText', label: 'Catatan', required: false }),
  field({ key: 'email', type: 'email', label: 'Email', required: true }),
  field({ key: 'umur', type: 'number', label: 'Umur', required: false }),
  field({
    key: 'layanan',
    type: 'select',
    label: 'Layanan',
    required: true,
    options: ['Situs web', 'Identitas visual'],
  }),
  field({ key: 'mulai', type: 'date', label: 'Mulai', required: false }),
  field({ key: 'setuju', type: 'checkbox', label: 'Setuju', required: true }),
];

describe('field validation and form payload helpers', () => {
  it('validates all seven field types and normalizes valid values', () => {
    const result = validateFieldValues(FIELDS, {
      nama: 'Budi',
      catatan: '',
      email: '  budi@example.test  ',
      umur: '42',
      layanan: 'Situs web',
      mulai: '2024-02-29',
      setuju: 'on',
      asing: 'harus dibuang',
    });
    expect(result).toEqual({
      ok: true,
      data: {
        nama: 'Budi',
        catatan: null,
        email: 'budi@example.test',
        umur: 42,
        layanan: 'Situs web',
        mulai: '2024-02-29',
        setuju: true,
      },
    });
    if (result.ok) expect('asing' in result.data).toBe(false);
  });

  it('rejects required empty values with Indonesian per-field errors', () => {
    const result = validateFieldValues(FIELDS, {
      nama: '   ',
      email: '',
      layanan: '',
      setuju: '',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors).toMatchObject({
      nama: copy.validation.field.required,
      email: copy.validation.field.required,
      layanan: copy.validation.field.required,
      setuju: copy.validation.field.checkboxRequired,
    });
    expect(result.fieldErrors.catatan).toBeUndefined();
    expect(result.fieldErrors.umur).toBeUndefined();
    expect(result.fieldErrors.mulai).toBeUndefined();
  });

  it('enforces text and longText maximum lengths', () => {
    const text = validateFieldValues(FIELDS, {
      nama: 'a'.repeat(501),
      email: 'a@b.co',
      layanan: 'Situs web',
      setuju: true,
    });
    expect(text.ok).toBe(false);
    if (!text.ok) {
      expect(text.fieldErrors.nama).toBe(interpolate(copy.validation.field.tooLong, { max: 500 }));
    }

    const long = validateFieldValues(FIELDS, {
      nama: 'A',
      catatan: 'b'.repeat(5001),
      email: 'a@b.co',
      layanan: 'Situs web',
      setuju: true,
    });
    expect(long.ok).toBe(false);
    if (!long.ok) {
      expect(long.fieldErrors.catatan).toBe(
        interpolate(copy.validation.field.tooLong, { max: 5000 }),
      );
    }
  });

  it('validates email format and length', () => {
    const invalid = validateFieldValues(FIELDS, {
      nama: 'A',
      email: 'bukan-email',
      layanan: 'Situs web',
      setuju: true,
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.fieldErrors.email).toBe(copy.validation.field.invalidEmail);

    const tooLong = validateFieldValues(FIELDS, {
      nama: 'A',
      email: `${'a'.repeat(250)}@b.co`,
      layanan: 'Situs web',
      setuju: true,
    });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.fieldErrors.email).toBe(
        interpolate(copy.validation.field.tooLong, { max: 254 }),
      );
    }
  });

  it('validates finite numbers within plus or minus one trillion', () => {
    const invalid = validateFieldValues(FIELDS, {
      nama: 'A',
      email: 'a@b.co',
      layanan: 'Situs web',
      umur: '12abc',
      setuju: true,
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.fieldErrors.umur).toBe(copy.validation.field.invalidNumber);

    const outOfRange = validateFieldValues(FIELDS, {
      nama: 'A',
      email: 'a@b.co',
      layanan: 'Situs web',
      umur: '1000000000001',
      setuju: true,
    });
    expect(outOfRange.ok).toBe(false);
    if (!outOfRange.ok) expect(outOfRange.fieldErrors.umur).toBe(copy.validation.field.numberRange);

    const atBoundary = validateFieldValues(FIELDS, {
      nama: 'A',
      email: 'a@b.co',
      layanan: 'Situs web',
      umur: '-1000000000000',
      setuju: true,
    });
    expect(atBoundary.ok).toBe(true);
  });

  it('validates select options and real calendar dates', () => {
    const invalidSelect = validateFieldValues(FIELDS, {
      nama: 'A',
      email: 'a@b.co',
      layanan: 'Tidak ada',
      setuju: true,
    });
    expect(invalidSelect.ok).toBe(false);
    if (!invalidSelect.ok) {
      expect(invalidSelect.fieldErrors.layanan).toBe(copy.validation.field.invalidSelect);
    }

    for (const date of ['2025-02-29', '2024-13-01', '2024-04-31', '01-02-2024']) {
      const result = validateFieldValues(FIELDS, {
        nama: 'A',
        email: 'a@b.co',
        layanan: 'Situs web',
        mulai: date,
        setuju: true,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fieldErrors.mulai).toBe(copy.validation.field.invalidDate);
    }

    const leap = validateFieldValues(FIELDS, {
      nama: 'A',
      email: 'a@b.co',
      layanan: 'Situs web',
      mulai: '2024-02-29',
      setuju: true,
    });
    expect(leap.ok).toBe(true);
  });

  it('normalizes checkbox values and required checkbox state', () => {
    for (const accepted of ['on', 'true', '1', 'yes', true, 1]) {
      const result = validateFieldValues(FIELDS, {
        nama: 'A',
        email: 'a@b.co',
        layanan: 'Situs web',
        setuju: accepted,
      });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data.setuju).toBe(true);
    }
    for (const rejected of ['', 'off', false, 0, 'random']) {
      const result = validateFieldValues(FIELDS, {
        nama: 'A',
        email: 'a@b.co',
        layanan: 'Situs web',
        setuju: rejected,
      });
      expect(result.ok).toBe(false);
    }
  });

  it('builds field names, reads only schema keys, and rejects >32KB payloads', () => {
    expect(fieldInputName('nama')).toBe('field__nama');
    expect(HONEYPOT_FIELD_NAME).toBe('website_url');
    expect(PUBLIC_FORM_HIDDEN_FIELDS).toEqual({
      slug: '__app_slug',
      pageId: '__page_id',
      blockId: '__block_id',
    });

    const formData = new FormData();
    formData.set('field__nama', 'Budi');
    formData.set('field__email', 'budi@example.test');
    formData.set('field__asing', 'abaikan');
    expect(readFieldFormData(FIELDS, formData)).toEqual({
      nama: 'Budi',
      catatan: undefined,
      email: 'budi@example.test',
      umur: undefined,
      layanan: undefined,
      mulai: undefined,
      setuju: undefined,
    });

    const small = new FormData();
    small.set('field__nama', 'a'.repeat(MAX_SUBMISSION_BYTES - 200));
    expect(exceedsSubmissionLimit(small)).toBe(false);

    const large = new FormData();
    large.set('field__nama', 'a'.repeat(MAX_SUBMISSION_BYTES + 1));
    expect(exceedsSubmissionLimit(large)).toBe(true);
  });
});
