import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import postgres from 'postgres';
import autocannon from 'autocannon';

const PORT = Number(process.env.LOAD_TEST_PORT ?? 3100);
const DURATION = Number(process.env.LOAD_TEST_DURATION ?? 30);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const USER_ID = 'load-test-user';
const USER_EMAIL = 'load-test@example.test';
const APP_ID = '01950000-0000-7000-8000-000000000001';
const VERSION_ID = '01950000-0000-7000-8000-000000000002';
const PAGE_ID = '10000000-0000-4000-8000-000000000001';
const FORM_BLOCK_ID = '10000000-0000-4000-8000-000000000014';
const PRIVATE_SENTINEL = 'SENTINEL_PRIVAT_LOAD_987';

// Load .env.test by default so load tests NEVER target the developer's working database.
if (!process.env.DATABASE_URL && existsSync('.env.test')) {
  process.loadEnvFile('.env.test');
}

if (!process.env.DATABASE_URL) {
  console.error('load:test requires DATABASE_URL (or .env.test present).');
  process.exit(1);
}

const parsedDbUrl = new URL(process.env.DATABASE_URL);
const dbName = decodeURIComponent(parsedDbUrl.pathname.replace(/^\//, ''));
if (!dbName.endsWith('_test') && process.env.LOAD_TEST_ALLOW_NON_TEST_DB !== '1') {
  console.error(
    `load:test refuses database "${dbName}" because its name does not end in _test. Use .env.test or LOAD_TEST_ALLOW_NON_TEST_DB=1 explicitly.`,
  );
  process.exit(1);
}
if (!existsSync('.next/BUILD_ID')) {
  console.error('load:test requires a successful production build (npm run build).');
  process.exit(1);
}
if (!Number.isFinite(PORT) || PORT < 1 || PORT > 65535) {
  console.error('load:test requires a valid LOAD_TEST_PORT.');
  process.exit(1);
}
if (!Number.isFinite(DURATION) || DURATION <= 0 || DURATION > 300) {
  console.error('load:test requires LOAD_TEST_DURATION between 1 and 300 seconds.');
  process.exit(1);
}

const fixtureDocument = {
  schemaVersion: 1,
  theme: 'paper',
  collections: [
    {
      key: 'load_test',
      name: 'Load Test',
      publicRead: false,
      fields: [
        { key: 'nama', label: 'Nama lengkap', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        {
          key: 'jenis_layanan',
          label: 'Jenis layanan',
          type: 'select',
          required: true,
          options: ['Situs web', 'Lainnya'],
        },
      ],
    },
    {
      key: 'private_notes',
      name: 'Catatan privat beban',
      publicRead: false,
      fields: [
        { key: 'catatan', label: 'Catatan', type: 'text', required: true },
      ],
    },
  ],
  pages: [
    {
      id: PAGE_ID,
      path: '',
      title: 'Load Test',
      width: 'narrow',
      blocks: [
        {
          id: '10000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Load Test',
          level: 2,
        },
        {
          id: FORM_BLOCK_ID,
          type: 'form',
          collectionKey: 'load_test',
          submitLabel: 'Kirim',
          successTitle: 'Terima kasih',
          successText: 'Data diterima.',
          privacyNote: 'Data uji beban.',
        },
      ],
    },
  ],
};

function readActionId() {
  const manifest = JSON.parse(
    readFileSync(resolve(process.cwd(), '.next/server/server-reference-manifest.json'), 'utf8'),
  );
  for (const [id, metadata] of Object.entries(manifest.node ?? {})) {
    if (
      metadata &&
      typeof metadata === 'object' &&
      metadata.exportedName === 'submitPublicFormAction'
    ) {
      return id;
    }
  }
  throw new Error('submitPublicFormAction was not found in the server reference manifest');
}

async function cleanFixture(sql) {
  await sql.begin(async (tx) => {
    await tx`DELETE FROM apps WHERE slug = 'load-test' OR id = ${APP_ID}::uuid`;
    await tx`DELETE FROM "user" WHERE id = ${USER_ID} OR email = ${USER_EMAIL}`;
    await tx`DELETE FROM rate_limits WHERE scope IN ('public-submit-minute', 'public-submit-hour')`;
  });
}

async function seedFixture(sql) {
  await cleanFixture(sql);
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO "user" (id, name, email, email_verified, studio_theme)
      VALUES (${USER_ID}, '', ${USER_EMAIL}, true, 'light')
    `;
    await tx`
      INSERT INTO apps (
        id, owner_id, name, slug, status, draft_document, draft_revision,
        published_version_id, created_at, updated_at
      ) VALUES (
        ${APP_ID}::uuid, ${USER_ID}, 'Load Test', 'load-test', 'draft',
        ${JSON.stringify(fixtureDocument)}::jsonb, 1, NULL, now(), now()
      )
    `;
    await tx`
      INSERT INTO app_versions (id, app_id, version, document, created_at)
      VALUES (
        ${VERSION_ID}::uuid, ${APP_ID}::uuid, 1,
        ${JSON.stringify(fixtureDocument)}::jsonb, now()
      )
    `;
    await tx`
      UPDATE apps
      SET status = 'published', published_version_id = ${VERSION_ID}::uuid, updated_at = now()
      WHERE id = ${APP_ID}::uuid
    `;
    // Seed thousands of PRIVATE rows in an unreferenced collection to prove public pages
    // neither serialize them nor over-fetch them on form-only pages.
    await tx`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data, created_at, updated_at)
      SELECT gen_random_uuid(), ${APP_ID}::uuid, ${VERSION_ID}::uuid, 'private_notes',
        jsonb_build_object('catatan', ${PRIVATE_SENTINEL} || '-' || gs::text), now(), now()
      FROM generate_series(1, 3000) AS gs
    `;
  });
}

function waitForHealth(url, timeoutMs, childRef) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolvePromise, rejectPromise) => {
    const poll = async () => {
      if (childRef.child && childRef.child.exitCode !== null) {
        rejectPromise(new Error(`next start exited early with code ${childRef.child.exitCode}`));
        return;
      }
      try {
        const response = await fetch(url);
        if (response.ok) {
          resolvePromise(response);
          return;
        }
      } catch {
        // Server is still starting.
      }
      if (Date.now() >= deadline) {
        rejectPromise(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(poll, 250);
    };
    void poll();
  });
}

function multipartBody(actionId) {
  const boundary = '----MicroAppLoadTestBoundary7MA4YWxkTrZu0gW';
  const fields = [
    ['_1_$ACTION_REF_1', ''],
    ['_1_$ACTION_1:0', JSON.stringify({ id: actionId, bound: '$@1' })],
    ['_1_$ACTION_1:1', JSON.stringify([{ status: 'idle' }])],
    ['_1_$ACTION_KEY', 'k11f4c63452f287256d0a871b78a67f62'],
    ['_1___app_slug', 'load-test'],
    ['_1___page_id', PAGE_ID],
    ['_1___block_id', FORM_BLOCK_ID],
    ['_1_field__nama', 'Load Test User'],
    ['_1_field__email', 'load@example.test'],
    ['_1_field__jenis_layanan', 'Situs web'],
    ['_1_website_url', ''],
    ['0', JSON.stringify([{ status: 'idle' }, '$K1'])],
  ];
  const parts = fields.map(
    ([name, value]) =>
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
  );
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: `${parts.join('')}--${boundary}--\r\n`,
  };
}

function postRouterTree() {
  const tree = [
    '',
    {
      children: [
        'a',
        {
          children: [
            ['slug', 'load-test', 'd', null],
            { children: ['__PAGE__', {}, null, null, 0] },
            null,
            null,
            0,
          ],
        },
        null,
        null,
        0,
      ],
    },
    null,
    null,
    16,
  ];
  return encodeURIComponent(JSON.stringify(tree));
}

function count5xx(result) {
  let count = 0;
  for (const [code, stats] of Object.entries(result.statusCodeStats ?? {})) {
    const status = Number(code);
    if (status >= 500) count += Number(stats?.count ?? 0);
  }
  return count;
}

function count2xx(result) {
  let count = 0;
  for (const [code, stats] of Object.entries(result.statusCodeStats ?? {})) {
    const status = Number(code);
    if (status >= 200 && status < 300) count += Number(stats?.count ?? 0);
  }
  return count;
}

function summary(name, result) {
  return {
    name,
    requests: result.requests?.total ?? 0,
    errors: result.errors ?? 0,
    timeouts: result.timeouts ?? 0,
    non2xx: result.non2xx ?? 0,
    p95Ms: Number(result.latency?.p95 ?? 0),
    p99Ms: Number(result.latency?.p99 ?? 0),
    statusCounts: Object.fromEntries(
      Object.entries(result.statusCodeStats ?? {}).map(([code, stats]) => [
        code,
        Number(stats?.count ?? 0),
      ]),
    ),
  };
}

function countStored(sql) {
  return sql`SELECT count(*)::int AS count FROM app_records WHERE app_id = ${APP_ID}::uuid AND collection_key = 'load_test'`;
}

async function main() {
  const sql = postgres(process.env.DATABASE_URL, { max: 2, onnotice: () => undefined });
  let child;
  let fixtureSeeded = false;
  try {
    await seedFixture(sql);
    fixtureSeeded = true;
    console.log('load:test fixture seeded against DB ' + dbName + ' (3,000 private sentinel rows)');

    const serverEnv = {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
      APP_URL: BASE_URL,
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ?? 'load-test-placeholder-secret-at-least-32-chars',
      EMAIL_TRANSPORT: 'resend',
      RESEND_API_KEY: process.env.RESEND_API_KEY || 're_load_test_placeholder',
      EMAIL_FROM: process.env.EMAIL_FROM || 'MicroApp Studio <noreply@example.test>',
      SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@example.test',
    };
    delete serverEnv.MICROAPP_E2E;

    child = spawn(
      process.execPath,
      [resolve(process.cwd(), 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT)],
      { env: serverEnv, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const serverLogs = [];
    const capture = (chunk) => {
      for (const line of String(chunk).split('\n')) {
        if (line.trim().length > 0) serverLogs.push(line);
        if (serverLogs.length > 40) serverLogs.shift();
      }
    };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);

    const childRef = { child };
    await waitForHealth(`${BASE_URL}/api/health`, 30_000, childRef);
    console.log('load:test preflight healthy');

    // Preflight 1: private rows must never leak into HTML/RSC of form-only page.
    const htmlResponse = await fetch(`${BASE_URL}/a/load-test`);
    const htmlText = await htmlResponse.text();
    if (!htmlResponse.ok || htmlText.includes(PRIVATE_SENTINEL)) {
      throw new Error('Privacy preflight failed: private sentinel leaked or public page non-200');
    }

    const actionId = readActionId();
    const { body, contentType } = multipartBody(actionId);
    const baseHeaders = {
      accept: 'text/x-component',
      'next-action': actionId,
      'next-router-state-tree': postRouterTree(),
      'content-type': contentType,
      origin: BASE_URL,
    };

    // Preflight 2: prove one real write succeeds via Server Action before running load.
    const preflightRes = await fetch(`${BASE_URL}/a/load-test`, {
      method: 'POST',
      headers: { ...baseHeaders, 'x-real-ip': '192.0.2.250' },
      body,
    });
    await preflightRes.text();
    const afterPreflight = Number((await countStored(sql))[0]?.count ?? 0);
    if (!preflightRes.ok || afterPreflight !== 1) {
      throw new Error(
        `Action preflight write failed (http ${preflightRes.status}, stored rows ${afterPreflight}). ` +
          'Server log tail: ' +
          serverLogs.slice(-8).join(' | '),
      );
    }
    console.log('load:test preflight privacy + single action write verified (1 row stored)');

    const getResult = await autocannon({
      url: `${BASE_URL}/a/load-test`,
      connections: 20,
      duration: DURATION,
      overallRate: 20,
    });
    if (child.exitCode !== null) throw new Error('next start process died during GET load');
    const getSummary = summary('GET /a/load-test 20 rps', getResult);

    // 120 distinct client IPs in request template pool keeps every IP well below 10 req/min
    // so this benchmark exercises real DB writes rather than inline rate-limit rejections.
    const requestTemplates = Array.from({ length: 120 }, (_, i) => {
      const second = Math.floor(i / 254) + 19;
      const third = (i % 254) + 1;
      return {
        method: 'POST',
        path: '/a/load-test',
        headers: { ...baseHeaders, 'x-real-ip': `198.18.${second}.${third}` },
        body,
      };
    });

    const postResult = await autocannon({
      url: `${BASE_URL}/a/load-test`,
      connections: 5,
      duration: DURATION,
      overallRate: 5,
      requests: requestTemplates,
    });
    if (child.exitCode !== null) throw new Error('next start process died during POST load');
    const postSummary = summary('POST /a/load-test 5 rps (distributed IP)', postResult);

    const totalStored = Number((await countStored(sql))[0]?.count ?? 0);
    const loadStored = Math.max(0, totalStored - 1); // subtract preflight row
    const postTotal = postSummary.requests;
    const getTotal = getSummary.requests;
    const get2xx = count2xx(getResult);
    const post2xx = count2xx(postResult);
    const get5xx = count5xx(getResult);
    const post5xx = count5xx(postResult);

    console.log(
      JSON.stringify(
        {
          durationSeconds: DURATION,
          database: dbName,
          get: getSummary,
          post: postSummary,
          preflightWritesStored: 1,
          loadSubmissionsStored: loadStored,
          get2xx,
          post2xx,
        },
        null,
        2,
      ),
    );

    const failures = [];
    if (getSummary.errors > 0) failures.push(`GET socket errors ${getSummary.errors}`);
    if (getSummary.timeouts > 0) failures.push(`GET timeouts ${getSummary.timeouts}`);
    if (get5xx > 0 || get2xx !== getTotal) failures.push(`GET non-2xx/5xx (2xx=${get2xx}/${getTotal}, 5xx=${get5xx})`);
    if (getSummary.p95Ms > 500) failures.push(`GET p95 ${getSummary.p95Ms}ms > 500ms`);
    if (getSummary.p99Ms > 800) failures.push(`GET p99 ${getSummary.p99Ms}ms > 800ms`);

    if (postSummary.errors > 0) failures.push(`POST socket errors ${postSummary.errors}`);
    if (postSummary.timeouts > 0) failures.push(`POST timeouts ${postSummary.timeouts}`);
    if (post5xx > 0 || post2xx !== postTotal) failures.push(`POST non-2xx/5xx (2xx=${post2xx}/${postTotal}, 5xx=${post5xx})`);
    if (postSummary.p95Ms > 500) failures.push(`POST p95 ${postSummary.p95Ms}ms > 500ms`);
    if (postSummary.p99Ms > 800) failures.push(`POST p99 ${postSummary.p99Ms}ms > 800ms`);
    if (loadStored < Math.floor(post2xx * 0.95)) {
      failures.push(`Stored load rows ${loadStored} < 95% of 2xx POST responses ${post2xx}`);
    }

    if (failures.length > 0) {
      console.error('load:test FAILED: ' + failures.join('; '));
      if (serverLogs.length > 0) console.error('server logs:\n' + serverLogs.join('\n'));
      process.exitCode = 1;
      return;
    }
    console.log('load:test PASSED');
  } catch (error) {
    console.error('load:test failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    if (child) {
      child.kill('SIGTERM');
      await new Promise((resolveExit) => {
        if (child.exitCode !== null) {
          resolveExit();
          return;
        }
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolveExit();
        }, 3000);
        timer.unref();
        child.once('exit', () => {
          clearTimeout(timer);
          resolveExit();
        });
      });
    }
    if (fixtureSeeded) {
      try {
        await cleanFixture(sql);
        console.log('load:test fixture cleaned up');
      } catch (cleanupError) {
        console.error('load:test fixture cleanup failed:', cleanupError instanceof Error ? cleanupError.message : cleanupError);
      }
    }
    await sql.end({ timeout: 5 });
  }
}

await main();
