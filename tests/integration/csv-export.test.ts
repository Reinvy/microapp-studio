import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { createApp } from '@/modules/apps/server/apps';
import { publishApp } from '@/modules/apps/server/publish';
import { createManualRecord } from '@/modules/records/server/data';
import { openCsvExport } from '@/modules/records/server/export';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

async function readStream(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  let text = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    text += decoder.decode(chunk.value, { stream: true });
  }
  text += decoder.decode();
  return text;
}

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'one@example.com');
  await insertTestUser('user-2', 'two@example.com');
});

describe('CSV export service', () => {
  it('streams BOM, CRLF, field labels, sanitized formula cells, and ISO timestamps in created order', async () => {
    const created = await createApp('user-1', 'intake-klien');
    if (!created.ok) throw new Error('create app failed');
    const appId = created.data.id;
    const published = await publishApp('user-1', appId, { slug: 'export-app' });
    expect(published.ok).toBe(true);

    const first = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: 'Budi, "Santoso"',
      email: 'budi@example.test',
      telepon: '+62812',
      jenis_layanan: 'Situs web',
      catatan: 'Baris satu\nBaris dua',
    });
    const second = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: '=1+1',
      email: 'e@x.co',
      jenis_layanan: 'Identitas visual',
      anggaran: 'Belum ditentukan',
    });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    await sql`UPDATE app_records SET created_at = '2026-03-01T10:00:00.000Z'::timestamptz WHERE id = ${first.data.id}`;
    await sql`UPDATE app_records SET created_at = '2026-03-01T11:00:00.000Z'::timestamptz WHERE id = ${second.data.id}`;

    const opened = await openCsvExport('user-1', appId, 'intake_klien', {
      now: new Date('2026-12-17T12:00:00.000Z'),
    });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.data.filename).toBe('export-app-intake_klien-20261217.csv');
    expect(opened.data.stream).toBeInstanceOf(ReadableStream);
    const csv = await readStream(opened.data.stream);
    const header =
      'Nama lengkap,Email,Nomor telepon,Jenis layanan,Perkiraan anggaran,Target mulai,Ceritakan kebutuhan Anda,created_at';
    const rowOne =
      '"Budi, ""Santoso""",budi@example.test,\'+62812,Situs web,,,"Baris satu\nBaris dua",2026-03-01T10:00:00.000Z';
    const rowTwo =
      "'=1+1,e@x.co,,Identitas visual,Belum ditentukan,,,2026-03-01T11:00:00.000Z";
    expect(csv).toBe(`\uFEFF${header}\r\n${rowOne}\r\n${rowTwo}\r\n`);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);

    expect(await openCsvExport('user-2', appId, 'intake_klien')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await openCsvExport('user-1', appId, 'tidak_ada')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await openCsvExport('user-1', 'not-a-uuid', 'intake_klien')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
  });

  it('exports empty collections with header only and supports draft apps with app-id filename', async () => {
    const draft = await createApp('user-1', 'intake-klien');
    if (!draft.ok) throw new Error('create app failed');
    const draftExport = await openCsvExport('user-1', draft.data.id, 'intake_klien', {
      now: new Date('2026-01-02T00:00:00.000Z'),
    });
    expect(draftExport.ok).toBe(true);
    if (draftExport.ok) {
      expect(draftExport.data.filename).toBe(`${draft.data.id}-intake_klien-20260102.csv`);
      expect(await readStream(draftExport.data.stream)).toBe(
        '\uFEFFNama lengkap,Email,Nomor telepon,Jenis layanan,Perkiraan anggaran,Target mulai,Ceritakan kebutuhan Anda,created_at\r\n',
      );
    }

    const publishedApp = await createApp('user-1', 'intake-klien');
    if (!publishedApp.ok) throw new Error('create app failed');
    const published = await publishApp('user-1', publishedApp.data.id, {
      slug: 'export-empty',
    });
    expect(published.ok).toBe(true);
    const emptyExport = await openCsvExport('user-1', publishedApp.data.id, 'intake_klien', {
      now: new Date('2026-12-17T23:59:00.000Z'),
    });
    expect(emptyExport.ok).toBe(true);
    if (emptyExport.ok) {
      expect(emptyExport.data.filename).toBe('export-empty-intake_klien-20261217.csv');
      expect(await readStream(emptyExport.data.stream)).toBe(
        '\uFEFFNama lengkap,Email,Nomor telepon,Jenis layanan,Perkiraan anggaran,Target mulai,Ceritakan kebutuhan Anda,created_at\r\n',
      );
    }
  });
});
