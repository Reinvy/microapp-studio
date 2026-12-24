import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { createApp, loadDraft, saveDraft } from '@/modules/apps/server/apps';
import { createEmptyDocument } from '@/modules/apps/factories';
import { getPublishedRuntime, listVersions, publishApp } from '@/modules/apps/server/publish';
import { openCsvExport } from '@/modules/records/server/export';
import {
  HONEYPOT_FIELD_NAME,
  PUBLIC_FORM_HIDDEN_FIELDS,
} from '@/modules/records/fields';
import {
  createManualRecord,
  deleteManualRecord,
  getRecordManagementContext,
  listCollectionRecords,
  updateManualRecord,
} from '@/modules/records/server/data';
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

async function readAllCsv(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let output = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    output += decoder.decode(value, { stream: true });
  }
  output += decoder.decode();
  return output;
}

async function seedRecords(appId: string, versionId: string | null, count: number): Promise<void> {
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

    const manualAppQuota = await createManualRecord('user-1', full.appId, 'intake_klien', {
      nama: 'Manual',
      email: 'manual@example.test',
      jenis_layanan: 'Situs web',
    });
    expect(manualAppQuota).toEqual({ ok: false, code: 'APP_QUOTA' });
    const manualAccountQuota = await createManualRecord(
      'user-1',
      target.appId,
      'intake_klien',
      {
        nama: 'Manual',
        email: 'manual@example.test',
        jenis_layanan: 'Situs web',
      },
    );
    expect(manualAccountQuota).toEqual({ ok: false, code: 'ACCOUNT_QUOTA' });
    expect(await countRecords(target.appId)).toBe(0);
  });
});

describe('manual record CRUD, search, pagination, and effective document validation', () => {
  it('creates, searches, paginates, updates, deletes, and isolates manual records on a draft app', async () => {
    await insertTestUser('user-2', 'two@example.com');
    const created = await createApp('user-1', 'intake-klien');
    if (!created.ok) throw new Error('create app failed');
    const appId = created.data.id;

    const context = await getRecordManagementContext('user-1', appId);
    expect(context.ok).toBe(true);
    if (!context.ok) return;
    expect(context.data.published).toBe(false);
    expect(context.data.collections.map((collection) => collection.key)).toEqual(['intake_klien']);

    const invalid = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: '',
      email: 'bukan-email',
      jenis_layanan: 'Tidak ada',
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.code).toBe('VALIDATION');
      expect(invalid.fieldErrors).toMatchObject({
        nama: copy.validation.field.required,
        email: copy.validation.field.invalidEmail,
        jenis_layanan: copy.validation.field.invalidSelect,
      });
    }
    expect(await countRecords(appId)).toBe(0);

    const made = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: 'Budi Santoso',
      email: 'budi@example.test',
      jenis_layanan: 'Situs web',
      asing: 'abaikan',
    });
    expect(made.ok).toBe(true);
    if (!made.ok) return;

    const draftVersions = await sql<{ version: number; id: string }[]>`
      SELECT id, version FROM app_versions WHERE app_id = ${appId} ORDER BY version
    `;
    expect(draftVersions).toHaveLength(0);
    const neverPublishedVersions = await listVersions('user-1', appId);
    expect(neverPublishedVersions.ok).toBe(true);
    if (neverPublishedVersions.ok) expect(neverPublishedVersions.data.versions).toEqual([]);
    const stored = await sql<
      { version_id: string | null; collection_key: string; data: Record<string, unknown> }[]
    >`SELECT version_id, collection_key, data FROM app_records WHERE id = ${made.data.id}`;
    expect(stored[0]?.version_id).toBeNull();
    expect(stored[0]?.collection_key).toBe('intake_klien');
    expect(stored[0]?.data).toMatchObject({
      nama: 'Budi Santoso',
      email: 'budi@example.test',
      jenis_layanan: 'Situs web',
      telepon: null,
    });
    expect(stored[0]?.data.asing).toBeUndefined();

    const search = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
      query: 'BUDI',
    });
    expect(search.ok).toBe(true);
    if (search.ok) {
      expect(search.data.total).toBe(1);
      expect(search.data.items[0]?.id).toBe(made.data.id);
      expect(search.data.page).toBe(1);
      expect(search.data.pageSize).toBe(50);
    }
    const wildcardSearch = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
      query: '%',
    });
    expect(wildcardSearch.ok).toBe(true);
    if (wildcardSearch.ok) expect(wildcardSearch.data.total).toBe(0);

    const updated = await updateManualRecord('user-1', appId, made.data.id, 'intake_klien', {
      nama: 'Budi Diperbarui',
      email: 'budi.baru@example.test',
      jenis_layanan: 'Identitas visual',
    });
    expect(updated).toEqual({ ok: true, data: { id: made.data.id } });
    const afterUpdate = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
      query: 'Diperbarui',
    });
    expect(afterUpdate.ok).toBe(true);
    if (afterUpdate.ok) {
      expect(afterUpdate.data.items[0]?.data).toMatchObject({
        nama: 'Budi Diperbarui',
        email: 'budi.baru@example.test',
        jenis_layanan: 'Identitas visual',
      });
    }

    const invalidUpdate = await updateManualRecord('user-1', appId, made.data.id, 'intake_klien', {
      nama: 'Budi',
      email: 'salah',
      jenis_layanan: 'Identitas visual',
    });
    expect(invalidUpdate.ok).toBe(false);
    if (!invalidUpdate.ok) {
      expect(invalidUpdate.code).toBe('VALIDATION');
      expect(invalidUpdate.fieldErrors?.email).toBe(copy.validation.field.invalidEmail);
    }

    expect(await createManualRecord('user-2', appId, 'intake_klien', { nama: 'X' })).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(
      await updateManualRecord('user-2', appId, made.data.id, 'intake_klien', { nama: 'X' }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await deleteManualRecord('user-2', appId, made.data.id)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(
      await listCollectionRecords('user-2', appId, { collectionKey: 'intake_klien' }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await getRecordManagementContext('user-2', appId)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });

    await seedRecords(appId, null, 55);
    const pageOne = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
      page: 1,
    });
    expect(pageOne.ok).toBe(true);
    if (pageOne.ok) {
      expect(pageOne.data.total).toBe(56);
      expect(pageOne.data.items).toHaveLength(50);
      expect(pageOne.data.totalPages).toBe(2);
      expect(pageOne.data.page).toBe(1);
    }
    const pageTwo = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
      page: 2,
    });
    expect(pageTwo.ok).toBe(true);
    if (pageTwo.ok) {
      expect(pageTwo.data.items).toHaveLength(6);
      expect(pageTwo.data.page).toBe(2);
    }
    const clamped = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
      page: 99,
    });
    expect(clamped.ok).toBe(true);
    if (clamped.ok) expect(clamped.data.page).toBe(2);

    expect(await deleteManualRecord('user-1', appId, made.data.id)).toEqual({
      ok: true,
      data: { id: made.data.id },
    });
    expect(await deleteManualRecord('user-1', appId, made.data.id)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await countRecords(appId)).toBe(55);
  });

  it('validates manual records against the published version while published, not the draft', async () => {
    const created = await createApp('user-1', 'intake-klien');
    if (!created.ok) throw new Error('create app failed');
    const appId = created.data.id;
    const published = await publishApp('user-1', appId, { slug: 'manual-published' });
    expect(published.ok).toBe(true);
    if (!published.ok) return;

    const draft = await loadDraft('user-1', appId);
    if (!draft.ok) throw new Error('draft load failed');
    const saved = await saveDraft('user-1', appId, {
      document: { ...draft.data.document, collections: [] },
      expectedRevision: draft.data.draftRevision,
    });
    expect(saved.ok).toBe(true);

    const context = await getRecordManagementContext('user-1', appId);
    expect(context.ok).toBe(true);
    if (context.ok) {
      expect(context.data.published).toBe(true);
      expect(context.data.collections).toHaveLength(1);
    }

    const createdManual = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: 'Valid pada versi terbit',
      email: 'terbit@example.test',
      jenis_layanan: 'Situs web',
    });
    expect(createdManual.ok).toBe(true);
    if (!createdManual.ok) return;
    const rows = await sql<{ version_id: string }[]>`
      SELECT version_id FROM app_records WHERE id = ${createdManual.data.id}
    `;
    expect(rows[0]?.version_id).toBe(published.data.versionId);
    expect(
      await createManualRecord('user-1', appId, 'intake_klien', {
        nama: 'Valid',
        email: 'valid@example.test',
        jenis_layanan: 'Situs web',
      }),
    ).toMatchObject({ ok: true });

    const updateInvalid = await updateManualRecord(
      'user-1',
      appId,
      createdManual.data.id,
      'intake_klien',
      { nama: '', email: 'bukan', jenis_layanan: 'Salah' },
    );
    expect(updateInvalid.ok).toBe(false);
    if (!updateInvalid.ok) expect(updateInvalid.code).toBe('VALIDATION');

    await sql`
      UPDATE app_records
      SET data = data || '{"catatan_internal":"jangan dihapus"}'::jsonb
      WHERE id = ${createdManual.data.id}
    `;
    const mergedUpdate = await updateManualRecord(
      'user-1',
      appId,
      createdManual.data.id,
      'intake_klien',
      {
        nama: 'Tetap Lengkap',
        email: 'tetap@example.test',
        jenis_layanan: 'Situs web',
      },
    );
    expect(mergedUpdate.ok).toBe(true);
    const mergedRows = await sql<{ data: Record<string, unknown> }[]>`
      SELECT data FROM app_records WHERE id = ${createdManual.data.id}
    `;
    expect(mergedRows[0]?.data.catatan_internal).toBe('jangan dihapus');
    expect(mergedRows[0]?.data.nama).toBe('Tetap Lengkap');
  });

  it('keeps archived collections visible, editable, exportable, and deletable after removal from published version', async () => {
    const created = await createApp('user-1', 'intake-klien');
    if (!created.ok) throw new Error('create app failed');
    const appId = created.data.id;

    const manual = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: 'Rekaman Arsip',
      email: 'arsip@example.test',
      jenis_layanan: 'Situs web',
      catatan: 'Catatan lama',
    });
    expect(manual.ok).toBe(true);
    if (!manual.ok) return;

    const countBeforeRemove = await countRecords(appId);
    expect(countBeforeRemove).toBe(1);
    await sql`
      UPDATE app_records
      SET data = data || '{"ExtraLegacyKey":"nilai lama"}'::jsonb
      WHERE id = ${manual.data.id}
    `;

    const draft = await loadDraft('user-1', appId);
    if (!draft.ok) throw new Error('load draft failed');
    const stripped = createEmptyDocument();
    const saved = await saveDraft('user-1', appId, {
      document: stripped,
      expectedRevision: draft.data.draftRevision,
    });
    expect(saved.ok).toBe(true);

    const published = await publishApp('user-1', appId, { slug: 'arsip-koleksi' });
    expect(published.ok).toBe(true);

    const context = await getRecordManagementContext('user-1', appId);
    expect(context.ok).toBe(true);
    if (!context.ok) return;
    expect(context.data.collections.map((item) => item.key)).toContain('intake_klien');
    expect(context.data.archivedKeys).toEqual(['intake_klien']);
    const archivedCollection = context.data.collections.find((item) => item.key === 'intake_klien');
    expect(archivedCollection?.archived).toBe(true);
    expect(archivedCollection?.fields.every((field) => field.required === false)).toBe(true);

    const listedWithoutContext = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
    });
    expect(listedWithoutContext.ok).toBe(true);
    if (listedWithoutContext.ok) expect(listedWithoutContext.data.total).toBe(1);

    const listedWithContext = await listCollectionRecords(
      'user-1',
      appId,
      { collectionKey: 'intake_klien', query: 'Arsip' },
      context.data,
    );
    expect(listedWithContext.ok).toBe(true);
    if (listedWithContext.ok) {
      expect(listedWithContext.data.total).toBe(1);
      expect(listedWithContext.data.items[0]?.id).toBe(manual.data.id);
    }

    const updated = await updateManualRecord('user-1', appId, manual.data.id, 'intake_klien', {
      nama: 'Nama Arsip Baru',
      email: 'arsip.baru@example.test',
      catatan: 'Catatan lama',
    });
    expect(updated).toEqual({ ok: true, data: { id: manual.data.id } });
    const afterUpdateRows = await sql<{ data: Record<string, unknown> }[]>`
      SELECT data FROM app_records WHERE id = ${manual.data.id}
    `;
    expect(afterUpdateRows[0]?.data.nama).toBe('Nama Arsip Baru');
    expect(afterUpdateRows[0]?.data.email).toBe('arsip.baru@example.test');
    expect(afterUpdateRows[0]?.data.ExtraLegacyKey).toBe('nilai lama');
    expect(afterUpdateRows[0]?.data.catatan).toBe('Catatan lama');

    const exported = await openCsvExport('user-1', appId, 'intake_klien');
    expect(exported.ok).toBe(true);
    if (exported.ok) {
      const csv = await readAllCsv(exported.data.stream);
      expect(csv).toContain('nama,');
      expect(csv).toContain('Nama Arsip Baru');
      expect(csv).toContain('created_at');
    }

    const foreignDelete = await deleteManualRecord('user-1', appId, manual.data.id, 'wrong_key');
    expect(foreignDelete.ok).toBe(false);
    expect(await countRecords(appId)).toBe(1);

    expect(await deleteManualRecord('user-1', appId, manual.data.id, 'intake_klien')).toEqual({
      ok: true,
      data: { id: manual.data.id },
    });
    expect(await countRecords(appId)).toBe(0);
    const afterDeleteContext = await getRecordManagementContext('user-1', appId);
    expect(afterDeleteContext.ok).toBe(true);
    if (afterDeleteContext.ok) {
      expect(afterDeleteContext.data.archivedKeys).toEqual([]);
      expect(afterDeleteContext.data.collections).toHaveLength(0);
    }
  });
});
