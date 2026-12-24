#!/usr/bin/env node
/**
 * Measures client JS gzip budgets from a production `next build` (Turbopack / Next 16).
 *
 * For each route we read its generated `*_client-reference-manifest.js`, extract the
 * client static JS chunks (`/_next/static/chunks/*.js`), and report:
 *  - `routeStaticJsGzipKb`: gzip bytes of client static chunks referenced by the route
 *  - `sharedRuntimeJsGzipKb`: rootMainFiles from build-manifest.json (Next/React runtime)
 *  - `totalUpperBoundJsGzipKb`: route static chunks + rootMainFiles (upper bound; may include
 *    chunks loaded asynchronously, so it is intentionally conservative)
 *  - `deltaOverBaselineKb`: routeStatic minus the lightweight `/privacy` baseline route,
 *    approximating route-specific client JS beyond shared app chunks.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = process.cwd();
const NEXT_DIR = resolve(ROOT, '.next');
const appPathsPath = resolve(NEXT_DIR, 'server', 'app-paths-manifest.json');
const buildManifestPath = resolve(NEXT_DIR, 'build-manifest.json');

if (!existsSync(appPathsPath) || !existsSync(buildManifestPath)) {
  console.error('Missing production build manifests. Run `npm run build` first.');
  process.exit(2);
}

const appPaths = JSON.parse(readFileSync(appPathsPath, 'utf8'));
const buildManifest = JSON.parse(readFileSync(buildManifestPath, 'utf8'));
const rootMain = (buildManifest.rootMainFiles ?? []).filter((file) => file.endsWith('.js'));

function gzipOfFiles(files) {
  let bytes = 0;
  const missing = [];
  for (const rel of new Set(files)) {
    const full = resolve(NEXT_DIR, rel);
    if (!existsSync(full)) {
      missing.push(rel);
      continue;
    }
    bytes += gzipSync(readFileSync(full), { level: 9 }).length;
  }
  return { bytes, missing };
}

function manifestFor(appPathKey) {
  const serverEntry = appPaths[appPathKey];
  if (typeof serverEntry !== 'string') return null;
  const manifestRel = serverEntry.replace(/\.js$/, '_client-reference-manifest.js');
  const full = resolve(NEXT_DIR, 'server', manifestRel);
  return existsSync(full) ? full : null;
}

function staticChunksFor(appPathKey) {
  const full = manifestFor(appPathKey);
  if (!full) return null;
  const source = readFileSync(full, 'utf8');
  const start = source.indexOf('const s = [');
  const end = source.indexOf('];', start);
  if (start < 0 || end < 0) return [];
  const segment = source.slice(start, end);
  const chunks = new Set();
  for (const match of segment.matchAll(/(?:p0|p2)\+"([^"]+\.js)"/g)) {
    if (match[1]) chunks.add(`static/chunks/${match[1]}`);
  }
  for (const match of segment.matchAll(/"((?:static\/chunks|\/_next\/static\/chunks)\/[^"]+\.js)"/g)) {
    if (match[1]) chunks.add(match[1].replace(/^\/_next\//, ''));
  }
  return [...chunks];
}

const rootBytes = gzipOfFiles(rootMain).bytes;

const baselineKey = '/(public)/privacy/page';
const baselineChunks = staticChunksFor(baselineKey) ?? [];
const baselineStaticBytes = gzipOfFiles(baselineChunks).bytes;

const CHECKS = [
  { name: 'landing', appPathKey: '/(public)/page', label: '/', maxTotalKb: 250, maxDeltaKb: 45 },
  { name: 'templates', appPathKey: '/(public)/templates/page', label: '/templates', maxTotalKb: 250, maxDeltaKb: 45 },
  { name: 'template-detail', appPathKey: '/(public)/templates/[slug]/page', label: '/templates/[slug]', maxTotalKb: 250, maxDeltaKb: 45 },
  { name: 'login', appPathKey: '/(public)/login/page', label: '/login', maxTotalKb: 250, maxDeltaKb: 45 },
  { name: 'public-app', appPathKey: '/a/[slug]/page', label: '/a/[slug]', maxTotalKb: 260, maxDeltaKb: 80 },
  { name: 'editor-canvas', appPathKey: '/(studio)/studio/[appId]/page', label: '/studio/[appId]', maxTotalKb: 520, maxDeltaKb: 165 },
];

const results = [];
let failed = false;

for (const check of CHECKS) {
  const chunks = staticChunksFor(check.appPathKey);
  if (chunks === null) {
    console.error(`Missing client reference manifest for ${check.appPathKey}`);
    failed = true;
    continue;
  }
  const routeGzip = gzipOfFiles(chunks);
  const totalBytes = routeGzip.bytes + rootBytes;
  const deltaBytes = Math.max(0, routeGzip.bytes - baselineStaticBytes);
  const totalKb = Number((totalBytes / 1024).toFixed(1));
  const staticKb = Number((routeGzip.bytes / 1024).toFixed(1));
  const deltaKb = Number((deltaBytes / 1024).toFixed(1));
  const ok = totalKb <= check.maxTotalKb && deltaKb <= check.maxDeltaKb;
  if (!ok || routeGzip.missing.length > 0) failed = true;
  results.push({
    route: check.label,
    staticChunkCount: chunks.length,
    routeStaticJsGzipKb: staticKb,
    deltaOverBaselineKb: deltaKb,
    sharedRootMainJsGzipKb: Number((rootBytes / 1024).toFixed(1)),
    totalUpperBoundJsGzipKb: totalKb,
    budget: { totalUpperBoundKb: check.maxTotalKb, deltaOverBaselineKb: check.maxDeltaKb },
    pass: ok,
  });
}

console.log(
  JSON.stringify(
    {
      measurement: 'Next 16 Turbopack client-reference-manifest + build-manifest rootMainFiles',
      rootMainFilesCount: rootMain.length,
      baselineRoute: '/privacy',
      baselineStaticJsGzipKb: Number((baselineStaticBytes / 1024).toFixed(1)),
      results,
    },
    null,
    2,
  ),
);

if (failed) {
  console.error('JavaScript bundle budget check FAILED.');
  process.exit(1);
}
console.log('JavaScript bundle budgets PASSED.');
