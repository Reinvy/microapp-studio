import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { createApp } from '@/modules/apps/server/apps';
import { getPublishedRuntime, publishApp } from '@/modules/apps/server/publish';
import {
  HONEYPOT_FIELD_NAME,
  PUBLIC_FORM_HIDDEN_FIELDS,
} from '@/modules/records/fields';
import { submitPublicForm } from '@/modules/records/server/submissions';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

const NOW = new Date('2026-03-01T10:00:00.000Z');
const PAGE_ID = '10000000-0000-4000-8000-000000000001';
const FORM_BLOCK_ID = '10000000-0000-4000-8000-000000000014';
const LINK_BLOCK_ID = '10000000-0000-4000-8000-000000000016';

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'one@example.com');
});

async function publishTemplateApp(
  slug: string,
  ownerId = 'user-1',
): Promise<{ appId: string; versionId: string }> {
  const created = await createApp(ownerId, 'intake-klien');
  if (!created.ok) throw new Error('create app failed');
  const published = await publishApp(ownerId, created.data.id, { slug });
  if (!published.ok) throw new Error('publish failed');
  return { appId: created.data.id, versionId: published.data.versionId };
}

function makeHeaders(ip: string): Headers {
  const headers = new Headers();
  headers.set('x-forwarded-for', ip);
  return headers;
}

function makeFormData(
  slug: string,
  values: {
    nama?: string;
    email?: string;
    telepon?: string;
    jenis_layanan?: string;
    anggaran?: string;
    tanggal_mulai?: string;
    catatan?: string;
    extra?: Record<string, string>;
  } = {
    nama: 'Budi Santoso',
    email: 'budi@example.test',
    jenis_layanan: 'Situs web',
  },
  ids: { pageId?: string; blockId?: string } = {},
): FormData {
  const formData = new FormData();
  formData.set(PUBLIC_FORM_HIDDEN_FIELDS.slug, slug);
  formData.set(PUBLIC_FORM_HIDDEN_FIELDS.pageId, ids.pageId ?? PAGE_ID);
  formData.set(PUBLIC_FORM_HIDDEN_FIELDS.blockId, ids.blockId ?? FORM_BLOCK_ID);
  if (values.nama !== undefined) formData.set('field__nama', values.nama);
  if (values.email !== undefined) formData.set('field__email', values.email);
  if (values.telepon !== undefined) formData.set('field__telepon', values.telepon);
  if (values.jenis_layanan !== undefined) {
    formData.set('field__jenis_layanan', values.jenis_layanan);
  }
  if (values.anggaran !== undefined) formData.set('field__anggaran', values.anggaran);
  if (values.tanggal_mulai !== undefined) {
    formData.set('field__tanggal_mulai', values.tanggal_mulai);
  }
  if (values.catatan !== undefined) formData.set('field__catatan', values.catatan);
  if (values.extra) {
    for (const [key, value] of Object.entries(values.extra)) {
      formData.set(key, value);
    }
  }
  return formData;
}

async function countRecords(appId: string): Promise<number> {
  const rows = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM app_records WHERE app_id = ${appId}
  `;
  return rows[0]?.count ?? 0;
}

async function seedRecords(appId: string, versionId: string, count: number): Promise<void> {
  if (count <= 0) return;
  const now = NOW.toISOString();
  await sql`
    INSERT INTO app_records (id, app_id, version_id, collection_key, data, created_at, updated_at)
    SELECT gen_random_uuid(), ${appId}::uuid, ${versionId}::uuid, 'intake_klien', '{}'::jsonb,
           ${now}::timestamptz, ${now}::timestamptz
    FROM generate_series(1, ${count})
  `;
}

describe('public form submissions, binding, and quotas', () => {
  it('validates and stores a record bound to the published version and form collection', async () => {
    const { appId, versionId } = await publishTemplateApp('form-test');
    const before = await getPublishedRuntime('form-test');
    expect(before.ok).toBe(true);

    const result = await submitPublicForm({
      headers: makeHeaders('203.0.113.10'),
      formData: makeFormData('form-test', {
        nama: 'Budi Santoso',
        email: 'budi@example.test',
        jenis_layanan: 'Situs web',
        tanggal_mulai: '2026-06-01',
        catatan: 'Halo tim',
        extra: { 'field__asing': 'abaikan', collectionKey: 'palsu' },
      }),
      now: NOW,
    });
    expect(result).toEqual({ status: 'success' });

    const rows = await sql<
      {
        app_id: string;
        version_id: string;
        collection_key: string;
        data: Record<string, unknown>;
      }[]
    >`SELECT app_id, version_id, collection_key, data FROM app_records WHERE app_id = ${appId}`;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      app_id: appId,
      version_id: versionId,
      collection_key: 'intake_klien',
    });
    expect(rows[0]?.data).toMatchObject({
      nama: 'Budi Santoso',
      email: 'budi@example.test',
      jenis_layanan: 'Situs web',
      tanggal_mulai: '2026-06-01',
      catatan: 'Halo tim',
    });
    expect(rows[0]?.data.asing).toBeUndefined();
    expect(rows[0]?.data.collectionKey).toBeUndefined();
    expect(rows[0]?.data.telepon).toBeNull();
    expect(rows[0]?.data.anggaran).toBeNull();
  });

  it('rejects invalid fields, forged binding IDs, oversized payloads, and honeypot submissions', async () => {
    const { appId } = await publishTemplateApp('form-invalid');

    const invalid = await submitPublicForm({
      headers: makeHeaders('203.0.113.11'),
      formData: makeFormData('form-invalid', {
        nama: '',
        email: 'salah',
        jenis_layanan: 'Tidak ada',
        tanggal_mulai: '2025-02-29',
      }),
      now: NOW,
    });
    expect(invalid.status).toBe('error');
    if (invalid.status === 'error') {
      expect(invalid.fieldErrors).toMatchObject({
        nama: copy.validation.field.required,
        email: copy.validation.field.invalidEmail,
        jenis_layanan: copy.validation.field.invalidSelect,
        tanggal_mulai: copy.validation.field.invalidDate,
      });
    }

    const forgedBlock = await submitPublicForm({
      headers: makeHeaders('203.0.113.12'),
      formData: makeFormData(
        'form-invalid',
        { nama: 'Budi', email: 'budi@example.test', jenis_layanan: 'Situs web' },
        { blockId: LINK_BLOCK_ID },
      ),
      now: NOW,
    });
    expect(forgedBlock).toEqual({ status: 'error', formError: copy.renderer.formError });

    const forgedPage = await submitPublicForm({
      headers: makeHeaders('203.0.113.13'),
      formData: makeFormData(
        'form-invalid',
        { nama: 'Budi', email: 'budi@example.test', jenis_layanan: 'Situs web' },
        { pageId: '00000000-0000-4000-8000-000000000000' },
      ),
      now: NOW,
    });
    expect(forgedPage).toEqual({ status: 'error', formError: copy.renderer.formError });

    expect(await countRecords(appId)).toBe(0);

    const oversized = makeFormData('form-invalid', {
      nama: 'Budi',
      email: 'budi@example.test',
      jenis_layanan: 'Situs web',
      catatan: 'x'.repeat(33 * 1024),
    });
    const tooLarge = await submitPublicForm({
      headers: makeHeaders('203.0.113.14'),
      formData: oversized,
      now: NOW,
    });
    expect(tooLarge).toEqual({ status: 'error', formError: copy.publicForm.payloadTooLarge });
    expect(await countRecords(appId)).toBe(0);

    const honeypot = makeFormData('form-invalid');
    honeypot.set(HONEYPOT_FIELD_NAME, 'https://spam.example');
    const trap = await submitPublicForm({
      headers: makeHeaders('203.0.113.15'),
      formData: honeypot,
      now: NOW,
    });
    expect(trap).toEqual({ status: 'success' });
    expect(await countRecords(appId)).toBe(0);
  });

  it('enforces public rate limits per IP and app with generic messages and no writes past the limit', async () => {
    const appA = await publishTemplateApp('form-rate-a');
    const appB = await publishTemplateApp('form-rate-b');
    const headers = makeHeaders('198.51.100.20');

    for (let index = 0; index < 10; index += 1) {
      const result = await submitPublicForm({
        headers,
        formData: makeFormData('form-rate-a'),
        now: NOW,
      });
      expect(result).toEqual({ status: 'success' });
    }
    const eleventh = await submitPublicForm({
      headers,
      formData: makeFormData('form-rate-a'),
      now: NOW,
    });
    expect(eleventh).toEqual({
      status: 'error',
      formError: copy.publicForm.rateLimited,
    });
    expect(await countRecords(appA.appId)).toBe(10);

    const otherApp = await submitPublicForm({
      headers,
      formData: makeFormData('form-rate-b'),
      now: NOW,
    });
    expect(otherApp).toEqual({ status: 'success' });
    expect(await countRecords(appB.appId)).toBe(1);

    const otherIp = await submitPublicForm({
      headers: makeHeaders('198.51.100.21'),
      formData: makeFormData('form-rate-a'),
      now: NOW,
    });
    expect(otherIp).toEqual({ status: 'success' });
    expect(await countRecords(appA.appId)).toBe(11);
  });

  it('enforces 5,000 records per app and 20,000 per account and frees quota when a record is deleted', async () => {
    const full = await publishTemplateApp('form-quota-app');
    await seedRecords(full.appId, full.versionId, 5000);
    expect(await countRecords(full.appId)).toBe(5000);

    const blocked = await submitPublicForm({
      headers: makeHeaders('192.0.2.10'),
      formData: makeFormData('form-quota-app'),
      now: NOW,
    });
    expect(blocked).toEqual({ status: 'error', formError: copy.publicForm.closed });
    expect(await countRecords(full.appId)).toBe(5000);

    await sql`DELETE FROM app_records WHERE id = (
      SELECT id FROM app_records WHERE app_id = ${full.appId} LIMIT 1
    )`;
    expect(await countRecords(full.appId)).toBe(4999);
    const allowedAgain = await submitPublicForm({
      headers: makeHeaders('192.0.2.10'),
      formData: makeFormData('form-quota-app'),
      now: NOW,
    });
    expect(allowedAgain).toEqual({ status: 'success' });
    expect(await countRecords(full.appId)).toBe(5000);

    const otherApps: Array<{ appId: string; versionId: string }> = [];
    for (let index = 0; index < 3; index += 1) {
      const seeded = await publishTemplateApp(`form-account-seed-${index}`);
      await seedRecords(seeded.appId, seeded.versionId, 5000);
      otherApps.push(seeded);
    }
    const accountTotal = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count
      FROM app_records
      INNER JOIN apps ON apps.id = app_records.app_id
      WHERE apps.owner_id = 'user-1'
    `;
    expect(accountTotal[0]?.count).toBe(20000);

    const target = await publishTemplateApp('form-account-target');
    const accountBlocked = await submitPublicForm({
      headers: makeHeaders('192.0.2.11'),
      formData: makeFormData('form-account-target'),
      now: NOW,
    });
    expect(accountBlocked).toEqual({ status: 'error', formError: copy.publicForm.closed });
    expect(await countRecords(target.appId)).toBe(0);
    expect(otherApps).toHaveLength(3);
  });
});
