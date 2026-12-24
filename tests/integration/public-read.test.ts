import { beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql } from '@/db/client';
import type { AppDocumentV2, Collection } from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';
import { createNode } from '@/modules/canvas/factories';
import { loadPublicPageData } from '@/modules/records/server/public-read';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

const OWNER_ID = 'user-public-read';
const APP_ID = '01950000-0000-7000-8000-000000000101';
const OTHER_APP_ID = '01950000-0000-7000-8000-000000000103';
const VERSION_ID = '01950000-0000-7000-8000-000000000102';
const OTHER_VERSION_ID = '01950000-0000-7000-8000-000000000104';
const HOME_PAGE_ID = '20000000-0000-4000-8000-000000000001';
const SECOND_PAGE_ID = '20000000-0000-4000-8000-000000000002';
const PUBLIC_RECORDS_ID = '30000000-0000-4000-8000-000000000001';
const HIDDEN_RECORDS_ID = '30000000-0000-4000-8000-000000000002';
const PRIVATE_RECORDS_ID = '30000000-0000-4000-8000-000000000003';
const HIDDEN_SECTION_RECORDS_ID = '30000000-0000-4000-8000-000000000004';
const SECOND_PAGE_RECORDS_ID = '30000000-0000-4000-8000-000000000005';
const PUBLIC_STAT_ID = '30000000-0000-4000-8000-000000000006';
const PRIVATE_STAT_ID = '30000000-0000-4000-8000-000000000007';
const MANUAL_STAT_ID = '30000000-0000-4000-8000-000000000008';

const PRIVATE_SENTINEL = 'SENTINEL_PRIVAT_PUBLIC_READ_987';
const PROJECTED_EMAIL_SENTINEL = 'email-rahasia@example.test';
const OTHER_APP_SENTINEL = 'SENTINEL_APP_LAIN_456';

const collections: Collection[] = [
  {
    key: 'publik',
    name: 'Direktori Publik',
    publicRead: true,
    fields: [
      { key: 'nama', label: 'Nama', type: 'text', required: true },
      { key: 'email', label: 'Email', type: 'email', required: false },
    ],
  },
  {
    key: 'privat',
    name: 'Catatan Privat',
    publicRead: false,
    fields: [{ key: 'catatan', label: 'Catatan', type: 'text', required: true }],
  },
];

function buildDocument(): AppDocumentV2 {
  const hiddenSectionRecords = createNode('records', {
    id: HIDDEN_SECTION_RECORDS_ID,
    props: { collectionKey: 'publik', columns: ['nama', 'email'], limit: 10, emptyText: 'Kosong' },
  });
  const hiddenSection = createNode('section', {
    id: '30000000-0000-4000-8000-000000000010',
    hidden: true,
    props: { maxWidth: 'wide' },
    children: [hiddenSectionRecords],
  });
  const homeNodes: CanvasNode[] = [
    createNode('heading', { props: { text: 'Direktori', level: 1 } }),
    createNode('records', {
      id: PUBLIC_RECORDS_ID,
      props: {
        collectionKey: 'publik',
        columns: ['nama'],
        limit: 2,
        layout: 'table',
        emptyText: 'Kosong',
      },
    }),
    createNode('records', {
      id: HIDDEN_RECORDS_ID,
      hidden: true,
      props: {
        collectionKey: 'publik',
        columns: ['nama', 'email'],
        limit: 10,
        layout: 'table',
        emptyText: 'Kosong',
      },
    }),
    createNode('records', {
      id: PRIVATE_RECORDS_ID,
      props: {
        collectionKey: 'privat',
        columns: ['catatan'],
        limit: 5,
        layout: 'table',
        emptyText: 'Kosong',
      },
    }),
    hiddenSection,
    createNode('stat', {
      id: PUBLIC_STAT_ID,
      props: { source: 'collectionCount', collectionKey: 'publik', label: 'Total publik' },
    }),
    createNode('stat', {
      id: PRIVATE_STAT_ID,
      props: { source: 'collectionCount', collectionKey: 'privat', label: 'Total privat' },
    }),
    createNode('stat', {
      id: MANUAL_STAT_ID,
      props: { source: 'manual', manualValue: '99', label: 'Manual' },
    }),
  ];
  const secondPageNodes: CanvasNode[] = [
    createNode('heading', { props: { text: 'Halaman Kedua', level: 1 } }),
    createNode('records', {
      id: SECOND_PAGE_RECORDS_ID,
      props: {
        collectionKey: 'publik',
        columns: ['nama'],
        limit: 10,
        layout: 'table',
        emptyText: 'Kosong',
      },
    }),
  ];
  return {
    schemaVersion: 2,
    theme: 'light',
    collections,
    pages: [
      { id: HOME_PAGE_ID, path: '', title: 'Beranda', width: 'wide', nodes: homeNodes },
      {
        id: SECOND_PAGE_ID,
        path: 'kedua',
        title: 'Kedua',
        width: 'wide',
        nodes: secondPageNodes,
      },
    ],
  };
}

async function insertPublishedApp(appId: string, versionId: string, slug: string): Promise<void> {
  const document = buildDocument();
  await sql`
    INSERT INTO apps (
      id, owner_id, name, slug, status, draft_document, draft_revision,
      published_version_id, created_at, updated_at
    ) VALUES (
      ${appId}::uuid, ${OWNER_ID}, 'Aplikasi Uji', ${slug}, 'draft',
      ${JSON.stringify(document)}::jsonb, 1, NULL, now(), now()
    )
  `;
  await sql`
    INSERT INTO app_versions (id, app_id, version, document, created_at)
    VALUES (${versionId}::uuid, ${appId}::uuid, 1, ${JSON.stringify(document)}::jsonb, now())
  `;
  await sql`
    UPDATE apps
    SET status = 'published', published_version_id = ${versionId}::uuid
    WHERE id = ${appId}::uuid
  `;
}

async function insertRecord(
  appId: string,
  versionId: string,
  collectionKey: string,
  data: Record<string, unknown>,
  createdAt: string,
): Promise<void> {
  await sql`
    INSERT INTO app_records (id, app_id, version_id, collection_key, data, created_at, updated_at)
    VALUES (
      ${randomUUID()}::uuid,
      ${appId}::uuid,
      ${versionId}::uuid,
      ${collectionKey},
      ${JSON.stringify(data)}::jsonb,
      ${createdAt}::timestamptz,
      ${createdAt}::timestamptz
    )
  `;
}

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser(OWNER_ID, 'public-read@example.test');
  await insertPublishedApp(APP_ID, VERSION_ID, 'public-read-app');
  await insertPublishedApp(OTHER_APP_ID, OTHER_VERSION_ID, 'public-read-other');
});

describe('public runtime data loader privacy and bounds', () => {
  it('loads only visible referenced public collections, applies SQL limits, and projects allowed columns', async () => {
    // Three public rows; newest two should be returned (limit = 2) without the unselected email column.
    await insertRecord(APP_ID, VERSION_ID, 'publik', { nama: 'Lama', email: 'lama@example.test' }, '2026-01-01T10:00:00.000Z');
    await insertRecord(
      APP_ID,
      VERSION_ID,
      'publik',
      { nama: 'Tengah', email: 'tengah@example.test' },
      '2026-02-01T10:00:00.000Z',
    );
    await insertRecord(
      APP_ID,
      VERSION_ID,
      'publik',
      { nama: 'Baru', email: PROJECTED_EMAIL_SENTINEL },
      '2026-03-01T10:00:00.000Z',
    );
    // Private collection rows must never be queried or returned.
    for (let index = 0; index < 5; index += 1) {
      await insertRecord(
        APP_ID,
        VERSION_ID,
        'privat',
        { catatan: `${PRIVATE_SENTINEL}-${index}` },
        '2026-03-02T10:00:00.000Z',
      );
    }
    // Records of another app with the same collection key must never leak across tenants.
    await insertRecord(
      OTHER_APP_ID,
      OTHER_VERSION_ID,
      'publik',
      { nama: OTHER_APP_SENTINEL, email: 'other@example.test' },
      '2026-04-01T10:00:00.000Z',
    );

    const document = buildDocument();
    const homePage = document.pages[0]!;
    const result = await loadPublicPageData(APP_ID, document, homePage);

    expect(Object.keys(result.recordsByNode)).toEqual([PUBLIC_RECORDS_ID]);
    const rows = result.recordsByNode[PUBLIC_RECORDS_ID] ?? [];
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.data)).toEqual([{ nama: 'Baru' }, { nama: 'Tengah' }]);
    expect(rows[0]?.data).not.toHaveProperty('email');
    expect(result.recordsByNode[HIDDEN_RECORDS_ID]).toBeUndefined();
    expect(result.recordsByNode[HIDDEN_SECTION_RECORDS_ID]).toBeUndefined();
    expect(result.recordsByNode[PRIVATE_RECORDS_ID]).toBeUndefined();
    expect(result.recordsByNode[SECOND_PAGE_RECORDS_ID]).toBeUndefined();
    expect(result.countsByCollection).toEqual({ publik: 3 });

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(PRIVATE_SENTINEL);
    expect(serialized).not.toContain(PROJECTED_EMAIL_SENTINEL);
    expect(serialized).not.toContain(OTHER_APP_SENTINEL);
  });

  it('returns no data for hidden-only or non-public pages and isolates second-page nodes', async () => {
    await insertRecord(APP_ID, VERSION_ID, 'publik', { nama: 'Publik Satu' }, '2026-03-01T10:00:00.000Z');
    const document = buildDocument();
    const secondPage = document.pages[1]!;
    const result = await loadPublicPageData(APP_ID, document, secondPage);
    expect(Object.keys(result.recordsByNode)).toEqual([SECOND_PAGE_RECORDS_ID]);
    expect(result.recordsByNode[SECOND_PAGE_RECORDS_ID]?.map((row) => row.data)).toEqual([
      { nama: 'Publik Satu' },
    ]);
    expect(result.countsByCollection).toEqual({});

    const emptyPage = {
      id: '20000000-0000-4000-8000-000000000099',
      path: 'kosong',
      title: 'Kosong',
      width: 'wide' as const,
      nodes: [
        createNode('records', {
          id: '30000000-0000-4000-8000-000000000098',
          hidden: true,
          props: { collectionKey: 'publik', columns: ['nama'], limit: 5, emptyText: 'Kosong' },
        }),
      ],
    };
    const emptyResult = await loadPublicPageData(APP_ID, document, emptyPage);
    expect(emptyResult).toEqual({ recordsByNode: {}, countsByCollection: {} });
  });
});
