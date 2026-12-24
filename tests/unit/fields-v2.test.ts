import { describe, expect, it } from 'vitest';
import { copy } from '@/lib/copy';
import { resolveFormFields } from '@/modules/apps/form-binding';
import { createFieldNodeFromField, createNode } from '@/modules/canvas/factories';
import type { Collection, Field } from '@/modules/apps/document';
import {
  HONEYPOT_FIELD_NAME,
  MAX_SUBMISSION_BYTES,
  PUBLIC_FORM_HIDDEN_FIELDS,
  exceedsSubmissionLimit,
  fieldInputName,
  readFieldFormData,
  validateFieldValues,
} from '@/modules/records/fields';
import { submitPublicForm } from '@/modules/records/server/submissions';

function makeField(partial: Partial<Field> & Pick<Field, 'key' | 'type' | 'label'>): Field {
  return { required: false, ...partial };
}

describe('fields V2 validation', () => {
  it('rejects File / non-string FormData values in readFieldFormData and never coerces to [object File]', () => {
    const fields = [makeField({ key: 'nama', type: 'text', label: 'Nama', required: true })];
    const fd = new FormData();
    fd.set(fieldInputName('nama'), new Blob(['abc'], { type: 'text/plain' }), 'note.txt');
    const raw = readFieldFormData(fields, fd);
    expect(raw.nama).toBeUndefined();
    expect(validateFieldValues(fields, raw).ok).toBe(false);

    const nonStringResult = validateFieldValues(
      [makeField({ key: 'nama', type: 'text', label: 'Nama' })],
      { nama: { toString: () => 'evil' } },
    );
    expect(nonStringResult.ok ? nonStringResult.data.nama : null).not.toBe('evil');
  });

  it('enforces minLength and maxLength within global caps for text and longText', () => {
    const shortField = makeField({ key: 'kode', label: 'Kode', type: 'text', minLength: 4, maxLength: 8 });
    const tooShort = validateFieldValues([shortField], { kode: 'abc' });
    expect(tooShort).toEqual({ ok: false, fieldErrors: { kode: 'Minimal 4 karakter.' } });
    expect(validateFieldValues([shortField], { kode: 'abcd' }).ok).toBe(true);

    const tooLong = validateFieldValues([shortField], { kode: 'abcdefghi' });
    expect(tooLong.ok).toBe(false);

    const longTextField = makeField({ key: 'bio', label: 'Bio', type: 'longText', maxLength: 10 });
    expect(validateFieldValues([longTextField], { bio: '12345678901' }).ok).toBe(false);
    expect(validateFieldValues([longTextField], { bio: '1234567890' }).ok).toBe(true);

    // minLength clamped to global max so impossible minLength cannot bypass validation cleanly.
    const hugeMin = makeField({ key: 'x', label: 'X', type: 'text', minLength: 9000 });
    expect(validateFieldValues([hugeMin], { x: 'a'.repeat(500) }).ok).toBe(true);
  });

  it('validates phone format only on text fields with format phone', () => {
    const phoneField = makeField({ key: 'telp', label: 'Telp', type: 'text', format: 'phone' });
    expect(validateFieldValues([phoneField], { telp: '+62 812-3456-7890' }).ok).toBe(true);
    expect(validateFieldValues([phoneField], { telp: '(021) 555-1234' }).ok).toBe(true);

    const invalid = validateFieldValues([phoneField], { telp: 'abc123' });
    expect(invalid.ok).toBe(false);
    expect(invalid).toEqual({ ok: false, fieldErrors: { telp: copy.render.invalidPhone } });
    expect(validateFieldValues([phoneField], { telp: '123' }).ok).toBe(false);
  });

  it('enforces number min/max bounds and global magnitude cap', () => {
    const field = makeField({ key: 'qty', label: 'Qty', type: 'number', min: 2, max: 10 });
    expect(validateFieldValues([field], { qty: '1' }).ok).toBe(false);
    expect(validateFieldValues([field], { qty: '11' }).ok).toBe(false);
    expect(validateFieldValues([field], { qty: '2' })).toEqual({ ok: true, data: { qty: 2 } });
    expect(validateFieldValues([field], { qty: '10' })).toEqual({ ok: true, data: { qty: 10 } });

    const wideField = makeField({ key: 'n', label: 'N', type: 'number' });
    expect(validateFieldValues([wideField], { n: String(2e12) }).ok).toBe(false);
  });

  it('validates select options, real calendar dates, checkbox required, and email', () => {
    const selectField = makeField({ key: 'p', label: 'P', type: 'select', options: ['A', 'B'] });
    expect(validateFieldValues([selectField], { p: 'C' }).ok).toBe(false);
    expect(validateFieldValues([selectField], { p: 'A' })).toEqual({ ok: true, data: { p: 'A' } });

    const emptyOptions = makeField({ key: 'p2', label: 'P2', type: 'select', options: [] });
    expect(validateFieldValues([emptyOptions], { p2: 'anything' }).ok).toBe(false);

    const dateField = makeField({ key: 'd', label: 'D', type: 'date' });
    expect(validateFieldValues([dateField], { d: '2024-02-29' }).ok).toBe(true);
    expect(validateFieldValues([dateField], { d: '2025-02-29' }).ok).toBe(false);

    const checkField = makeField({ key: 'c', label: 'C', type: 'checkbox', required: true });
    expect(validateFieldValues([checkField], { c: 'on' })).toEqual({ ok: true, data: { c: true } });
    expect(validateFieldValues([checkField], { c: 'false' }).ok).toBe(false);

    const emailField = makeField({ key: 'e', label: 'E', type: 'email', required: true });
    expect(validateFieldValues([emailField], { e: 'bukan-email' }).ok).toBe(false);
    expect(validateFieldValues([emailField], { e: 'a@b.co' })).toEqual({ ok: true, data: { e: 'a@b.co' } });
  });

  it('measures UTF-8 byte payload size with multipart overhead in exceedsSubmissionLimit', () => {
    const small = new FormData();
    small.set('a', 'halo');
    expect(exceedsSubmissionLimit(small)).toBe(false);

    const multibyte = new FormData();
    // Each 'é' is 2 UTF-8 bytes; 17000 chars ≈ 34KB > 32KB cap.
    multibyte.set('data', 'é'.repeat(17000));
    expect(exceedsSubmissionLimit(multibyte)).toBe(true);

    const justUnder = new FormData();
    justUnder.set('data', 'a'.repeat(MAX_SUBMISSION_BYTES - 400));
    expect(exceedsSubmissionLimit(justUnder)).toBe(false);
  });

  it('resolves V2 form bindings and ignores unknown unbound field keys during validation', () => {
    const collection: Collection = {
      key: 'klien',
      name: 'Klien',
      publicRead: true,
      fields: [makeField({ key: 'nama', label: 'Nama', type: 'text', required: true })],
    };
    const formNode = createNode('form', {
      props: { collectionKey: 'klien', submitLabel: 'Kirim' },
      children: [
        createFieldNodeFromField(collection.fields[0]!),
        createNode('fieldEmail', { props: { fieldKey: 'tidak_ada' } }),
      ],
    });
    const resolved = resolveFormFields(formNode, [collection]);
    expect(resolved.effectiveFields).toHaveLength(1);
    expect(resolved.errors.some((issue) => issue.code === 'missing_bound_field')).toBe(true);

    const cleanForm = createNode('form', {
      props: { collectionKey: 'klien', submitLabel: 'Kirim' },
      children: [createFieldNodeFromField(collection.fields[0]!)],
    });
    const clean = resolveFormFields(cleanForm, [collection]);
    expect(clean.errors).toHaveLength(0);
    const fd = new FormData();
    fd.set(fieldInputName('nama'), 'Dewi');
    fd.set(fieldInputName('admin'), 'true');
    const validated = validateFieldValues(clean.effectiveFields, readFieldFormData(clean.effectiveFields, fd));
    expect(validated).toEqual({ ok: true, data: { nama: 'Dewi' } });
  });

  it('returns honeypot fake-success and generic errors in submitPublicForm without database writes', async () => {
    const botForm = new FormData();
    botForm.set(HONEYPOT_FIELD_NAME, 'http://spam.example');
    const botResult = await submitPublicForm({ headers: new Headers(), formData: botForm });
    expect(botResult).toEqual({ status: 'success' });

    const missingForm = new FormData();
    missingForm.set(PUBLIC_FORM_HIDDEN_FIELDS.slug, 'contoh');
    const missingResult = await submitPublicForm({ headers: new Headers(), formData: missingForm });
    expect(missingResult.status).toBe('error');
  });
});
