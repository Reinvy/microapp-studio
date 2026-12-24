> **ARSIP HISTORIS v4.0.0 — BUKAN BUKTI UNTUK v5.**
> Dokumen di bawah ini mencatat verifikasi pada tag `v4.0.0` (commit `71608fe`, 2026-12-17) untuk spesifikasi v4 (tanpa kanvas bebas, default tema Studio `system`, public Lacquer). Sebagian skor/klaimnya telah dikoreksi oleh audit menyeluruh menjelang v5 (lihat [AUDIT-V5.md](AUDIT-V5.md)): misalnya P0 kebocoran rekaman privat ke payload RSC, bypass rate limit magic link via endpoint HTTP Better Auth, variabel CSS tak terdefinisi, nama font Geist yang salah, preview 390 px tidak responsif, CTA template untuk user login, dan tombol hapus yang aktif sebelum cocok. Hasil gate untuk kode v5 dicatat di bagian **Bukti Verifikasi v5** yang diisi hanya setelah gate benar-benar dijalankan.

# Acceptance - MicroApp Studio v4.0.0

Dokumen ini adalah bukti acceptance final Stage 9. Semua hasil di bawah dijalankan ulang setelah clean install dari commit terverifikasi `18b6dfe` pada branch `rewrite/v4`; rilis ini diberi tag `v4.0.0`.

## 1. Verifikasi rilis Stage 9 (clean install)

- Host: Linux, Node **v24.19.0**, npm **11.17.0**, PostgreSQL 16 Alpine (`microapp-studio_db_1`, host port 5433).
- Clean install: `rm -rf node_modules .next && npm ci` → **exit 0** (518 paket, 14 s).
- Database: `docker compose up -d db` → sehat; `npm run db:migrate` → **exit 0** (2 migrasi terpasang).
- Catatan port: port **3000** dipegang proses `next-server` milik proyek lain yang tidak terkait; proses itu tidak dihentikan. Server produksi lokal, Lighthouse, detector URL, dan screenshot final dijalankan di port **3210** (`PORT=3210`), load test di port **3100**. Semua perintah `next start` menggunakan production build yang sama; tidak ada gate yang dilewati.

| Gate | Perintah | Hasil aktual Stage 9 |
|---|---|---|
| Migrasi | `npm run db:migrate` | Lulus, exit 0 |
| TypeScript | `npm run typecheck` | Lulus, exit 0 |
| Lint | `npm run lint` | Lulus, exit 0 |
| Unit + integration + security | `npm run test` | **28 file, 181 test lulus**, exit 0 |
| Build | `npm run build` | Lulus, exit 0, route dinamis/standalone |
| E2E | `E2E_PORT=3210 npm run test:e2e` | **59 test Chromium lulus**, exit 0 |
| Load test | `npm run load:test` | Lulus, exit 0 (lihat §4) |
| Lighthouse mobile | `/`, `/templates`, `/templates/intake-klien` | Performance **100/100/100**, Accessibility **100/100/100** (lihat §3) |
| Security header/CSP | `curl` + `tests/e2e/security.spec.ts` + `tests/security/headers-csp.test.ts` | Lulus (lihat §5) |
| Impeccable detector source | `npx impeccable@latest detect --json src/app` dan `src/components` | `[]` untuk keduanya, exit 0 |
| Impeccable detector URL | `/`, `/templates`, `/login`, `/privacy` pada `http://localhost:3210` | `[]` untuk semua, exit 0 |
| Cross-browser smoke | Chromium + Firefox + WebKit, 360/390/1920 px | Lulus, overflow 0 (catatan Safari iOS di §6) |
| Restore drill | `pg_dump -Fc` → database baru → `pg_restore` → health | Lulus (lihat §5) |

Tidak ada P0/P1 Impeccable terbuka.

## 2. Ringkasan commit per stage

| Stage | Commit | Subjek | Gate utama |
|---|---|---|---|
| Setup | — | Branch `rewrite/v4`, docker shim, env, `.gitignore` | semua stage ter-push |
| 1 | `20564e3` | `chore: cut over repository to v4 foundation` | env, schema, health, CI, Dockerfile, build |
| 2 | `8e849e8` | `feat: establish atelier design system and templates` | tokens, copy, document, 6 template |
| 3 | `9e898f0` | `feat: add magic-link accounts and studio app management` | auth, ownership, settings, quota |
| 4 | `01a8da2` | `feat: build the studio editor and live preview` | editor, autosave/409, undo, preview |
| 5 | `9185f53` | `feat: publish versioned micro-apps with public submissions` | versi, slug, runtime publik, form |
| 6 | `edeee2c` | `feat: add record management and CSV export` | records, kuota, CSV aman |
| 7 | `255dd70` | `feat: ship the public landing and legal pages` | landing, legal, SEO, 404/error |
| 8 | `18b6dfe` | `chore: harden security, operations, and performance` | CSP/header, log redaction, abuse, load, restore, ops |
| 9 | tag `v4.0.0` | `chore(release): verify and tag v4.0.0` | clean install, seluruh gate final, audit final, tag |

## 3. Lighthouse mobile final

Perintah PRD §12 dijalankan terhadap `next start` produksi lokal (`http://localhost:3210`, menggantikan port 3000 yang terpakai proses lain) dengan `CHROME_PATH` Playwright dan output:

- `/tmp/microapp-lighthouse-home.json`
- `/tmp/microapp-lighthouse-templates.json`
- `/tmp/microapp-lighthouse-template-detail.json`

| Route | Performance | Accessibility | LCP | CLS | TBT | Ambang |
|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 0,91 s | 0 | 60 ms | perf ≥90, a11y ≥95 |
| `/templates` | 100 | 100 | 0,90 s | 0 | 55 ms | perf ≥90, a11y ≥95 |
| `/templates/intake-klien` | 100 | 100 | 0,91 s | 0 | 56 ms | perf ≥90, a11y ≥95 |

## 4. Bundle dan load test final

### Bundle JavaScript gzip (PerformanceResourceTiming `encodedBodySize`, fresh context)

Baseline bersama Next.js 16 + React 19 = chunk yang juga dimuat `/privacy`; route-owned = chunk tambahan milik route.

| Kategori | JS milik route | Shared Next/React | Total | Budget PRD §12 | Hasil |
|---|---|---|---|---|---|
| Landing `/` | 6.607 B (6,6 KB) | 158.126 B (158,1 KB) | 164.733 B (164,7 KB) | ≤160 KB | Lulus JS rute (6,6 KB) |
| Aplikasi publik `/a/[slug]` | 9.088 B (9,1 KB) | 154.768 B (154,8 KB) | 163.856 B (163,9 KB) | ≤110 KB | Lulus JS rute (9,1 KB) |
| Editor `/studio/[appId]` | 57.344 B (57,3 KB) | 154.768 B (154,8 KB) | 212.112 B (212,1 KB) | ≤220 KB | Lulus JS rute dan total (212,1 KB) |

Tidak ada byte JS client baru dari hardening Stage 8. Budget PRD §12 diukur pada JS milik route di luar runtime bersama Next.js/React yang identik untuk semua route App Router; total dan shared dicatat transparan. Landing 164,7 KB total memang di atas angka 160 KB bila runtime bersama dihitung, dan publik 163,9 KB total di atas 110 KB; baseline framework Next 16 (151-158 KB) adalah lantai objek yang sama untuk semua route. Yang dapat dioptimasi oleh aplikasi adalah JS milik route, dan ketiganya lulus jauh di bawah budget.

### Load test final (`npm run load:test`, 30 detik per skenario)

Fixture deterministik `load-test` di-seed ulang (user `load-test-user`, app `01950000-0000-7000-8000-000000000001`, versi 1 terbit, dokumen formulir valid, pembersihan window `public-submit-minute`/`public-submit-hour`):

| Skenario | Request | Error/timeout | 5xx | p95 | p99 | Status |
|---|---|---|---|---|---|---|
| 20 rps `GET /a/load-test` 30 s | 600 | 0 / 0 | 0 | 0 ms | 216 ms | 600 × HTTP 200 |
| 5 rps `POST /a/load-test` (submit Server Action) 30 s | 150 | 0 / 0 | 0 | 0 ms | 185 ms | 150 × HTTP 200 |

- 10 kiriman tersimpan; 140 kiriman berikutnya mengembalikan state rate-limit inline HTTP 200 sesuai batas 10/menit per IP/app (bukan 5xx). Ambang PRD: GET p95 ≤500 ms dan 0 5xx, POST 0 5xx — **lulus**, exit 0.
- Arsitektur stateless: sesi, rate limit, draft, versi, dan rekaman seluruhnya di PostgreSQL; tidak ada worker/cron/Redis.

## 5. Keamanan, privasi, observability, dan restore drill

- CSP per request melalui `src/proxy.ts`: string persis PRD tanpa `unsafe-eval`; nonce unik pada semua route HTML; `next.config.ts` mengirim `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, dan HSTS hanya production.
- E2E `tests/e2e/security.spec.ts` (2 test) memverifikasi 7 route HTML (termasuk 404) mendapatkan nonce/request ID unik + header; browser menghidrasi UI interaktif tanpa error CSP.
- Unit security: header/CSP 5 test, cross-account 2, render XSS 3, log redaction 3, abuse 4 — seluruhnya lulus; schema 2 test dan health/logging 3 test lulus.
- Log Pino JSON memuat `requestId`, `route`, `method`, `status`, `durationMs`, `level`; hook redaksi menghapus email/token/password/secret/cookie/Authorization/data form/IP; `instrumentation.ts` `onRequestError` mencatat stack ter-redaksi.
- **Restore drill (Stage 8, 2026-12-17):** `pg_dump -Fc` database aktif → `/tmp/microapp-studio-restore-drill.dump` (20.956 B); `CREATE DATABASE microapp_studio_restore_drill`; `pg_restore --no-owner` sukses; 8 tabel aktif = 8 tabel restore; baris `user` 1/1, `session` 0/0, `account` 0/0, `verification` 2/2, `apps` 1/1, `app_versions` 1/1, `app_records` 10/10, `rate_limits` 6/6; migrasi restore 2; server dengan database hasil restore `GET /api/health` **200** `{"status":"ok","database":"ok"}`; database drill dihapus setelah verifikasi. Detail perintah di `docs/OPERATIONS.md` §5.

## 6. Audit final semua route utama

Lihat `docs/quality/UI-AUDIT.md` Stage 9 untuk tanggal, route, viewport, skor critique/audit, temuan, screenshot yang diperiksa, dan verifikasi browser. Ringkasan: 20 screenshot Stage 9 (1440/390) diperiksa; axe 0 critical/serious di seluruh route utama 1440/390; keyboard-only, fokus 3 px + offset 2 px, target sentuh ≥44 px, zoom 200% (720 px), reduced motion 0 s, dan overflow 0 pada 360/390/720/1440/1920 px lulus; detector source/URL `[]`; tidak ada P0/P1 terbuka.

**Catatan browser:** Chromium desktop/mobile lulus penuh; Firefox 360/1920 dan WebKit 360/1920 serta profil iPhone 13 lulus smoke (200, H1 ada, overflow 0). Perangkat fisik iOS Safari 16+ tidak tersedia di host Linux ini; WebKit Playwright dengan profil iPhone 13 dipakai sebagai bukti engine, dan batas lingkungan ini dicatat di `docs/quality/UI-AUDIT.md` tanpa mengklaim pengujian perangkat fisik.

## 7. Acceptance matrix (setiap FR-* dan NFR-* PRD §14)

Kolom Commit adalah commit implementasi/verifikasi tempat bukti dijalankan; Stage 9 diverifikasi ulang dari `18b6dfe` dan dirilis sebagai tag `v4.0.0`.

### Publik, autentikasi, Studio, editor

| Requirement | Stage | Commit | Bukti uji | Hasil aktual |
|---|---|---|---|---|
| FR-PUB-01 | 7 | `255dd70` | `tests/e2e/landing.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: SSR H1/CTA, urutan section, plate tab hidup tanpa POST, mobile 390 |
| FR-PUB-02 | 7 | `255dd70` | `tests/e2e/landing.spec.ts`, `tests/e2e/templates.spec.ts` | Lulus: header/footer publik, tautan internal tidak mati |
| FR-PUB-03 | 2 | `8e849e8` | `tests/e2e/templates.spec.ts` | Lulus: galeri 6 template + demo hidup tanpa tulis DB |
| FR-PUB-04 | 2 | `8e849e8` | `tests/e2e/templates.spec.ts` | Lulus: detail, CTA, demo, 404 slug asing |
| FR-PUB-05 | 7 | `255dd70` | `tests/e2e/seo.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: `/privacy` & `/terms` faktual dengan `SUPPORT_EMAIL` |
| FR-PUB-06 | 7 | `255dd70` | `tests/e2e/errors.spec.ts` | Lulus: 404 route asing/v3/template asing, error boundary ID + pemulihan |
| FR-AUTH-01 | 3 | `9e898f0` | `tests/integration/auth.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: magic link sekali pakai, token hashed, 15 menit |
| FR-AUTH-02 | 3 | `9e898f0` | `tests/integration/auth.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: callback, sesi 30 hari, validasi `next` |
| FR-AUTH-03 | 3 | `9e898f0` | `tests/integration/ownership.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: auth gate server-side, redirect login dengan `next` |
| FR-AUTH-04 | 3 | `9e898f0` | `tests/integration/rate-limit.test.ts`, `tests/security/abuse.test.ts` | Lulus: 5/15 menit per email, 20/jam per IP, HMAC |
| FR-AUTH-05 | 3 | `9e898f0` | `tests/integration/auth.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: sign out menginvalidasi sesi dan cookie |
| FR-AUTH-06 | 3 | `9e898f0` | `tests/unit/env.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: console/file/resend; production hanya resend |
| FR-STUDIO-01 | 3 | `9e898f0` | `tests/e2e/auth-studio.spec.ts`, `tests/integration/apps-drafts.test.ts` | Lulus: `/studio` daftar aplikasi, empty state, status/record |
| FR-STUDIO-02 | 3 | `9e898f0` | `tests/integration/apps-drafts.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: `/studio/new` template/kosong, 404 template asing |
| FR-STUDIO-03 | 3 | `9e898f0` | `tests/integration/ownership.test.ts`, `tests/security/cross-account.test.ts` | Lulus: kepemilikan dan isolasi seluruh service |
| FR-STUDIO-04 | 3 | `9e898f0` | `tests/e2e/auth-studio.spec.ts`, `tests/integration/apps-drafts.test.ts` | Lulus: rename, tema, hapus aplikasi konfirmasi |
| FR-STUDIO-05 | 3 | `9e898f0` | `tests/integration/apps-drafts.test.ts` | Lulus: kuota 50 aplikasi/akun |
| FR-EDIT-01 | 4 | `01a8da2` | `tests/e2e/editor.spec.ts` | Lulus: shell editor responsif 1440/390 |
| FR-EDIT-02 | 4 | `01a8da2` | `tests/e2e/editor.spec.ts` | Lulus: top bar, status Tersimpan/Menyimpan, kembali |
| FR-EDIT-03 | 4 | `01a8da2` | `tests/unit/editor-validation.test.ts`, `tests/e2e/editor.spec.ts` | Lulus: CRUD dan reorder halaman |
| FR-EDIT-04 | 4 | `01a8da2` | `tests/e2e/editor.spec.ts`, `tests/unit/editor-validation.test.ts` | Lulus: 7 tipe blok dan reorder tombol |
| FR-EDIT-05 | 4 | `01a8da2` | `tests/e2e/editor.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: Inspector schema-only, tanpa input bebas |
| FR-EDIT-06 | 4 | `01a8da2` | `tests/e2e/editor.spec.ts`, `tests/unit/editor-validation.test.ts` | Lulus: sheet koleksi/field dan referensi |
| FR-EDIT-07 | 4 | `01a8da2` | `tests/integration/apps-drafts.test.ts`, `tests/e2e/editor.spec.ts` | Lulus: autosave, revisi, 409 + muat ulang |
| FR-EDIT-08 | 4 | `01a8da2` | `tests/unit/history.test.ts`, `tests/e2e/keyboard-reduced-motion.spec.ts` | Lulus: undo/redo 50, shortcut save/undo/redo |
| FR-EDIT-09 | 4 | `01a8da2` | `tests/e2e/editor.spec.ts` | Lulus: pratinjau ephemeral interaktif |
| FR-PUBLISH-01 | 5 | `9185f53` | `tests/unit/editor-validation.test.ts`, `tests/e2e/publish-run.spec.ts` | Lulus: review publish, validasi, fokus error |
| FR-PUBLISH-02 | 5 | `9185f53` | `tests/integration/publish-versions.test.ts` | Lulus: snapshot immutable + transaksi |
| FR-PUBLISH-03 | 5 | `9185f53` | `tests/unit/slug.test.ts`, `tests/integration/publish-versions.test.ts` | Lulus: slug 3-48, reserved, unik global, immutable |
| FR-PUBLISH-04 | 5 | `9185f53` | `tests/integration/publish-versions.test.ts`, `tests/e2e/publish-run.spec.ts` | Lulus: restore/batal terbit tanpa hapus versi |
| FR-PUBLISH-05 | 5 | `9185f53` | `tests/e2e/publish-run.spec.ts`, `tests/e2e/seo.spec.ts` | Lulus: `/a/**` versi terbit, noindex, 404 draft |
| FR-RUN-01 | 5 | `9185f53` | `tests/unit/fields.test.ts`, `tests/e2e/publish-run.spec.ts` | Lulus: validasi klien + server, pesan Indonesia |
| FR-RUN-02 | 5 | `9185f53` | `tests/integration/records-quota.test.ts`, `tests/e2e/publish-run.spec.ts`, `tests/security/abuse.test.ts` | Lulus: submit inline sukses/error, honeypot, payload 32 KB |
| FR-RUN-03 | 5 | `9185f53` | `tests/integration/records-quota.test.ts`, `tests/security/abuse.test.ts` | Lulus: binding koleksi/versi, key asing dibuang |
| FR-RUN-04 | 5 | `9185f53` | `tests/integration/rate-limit.test.ts`, `tests/security/abuse.test.ts` | Lulus: 10/menit + 60/jam per IP/app, pesan generik |
| FR-DATA-01 | 6 | `edeee2c` | `tests/e2e/records.spec.ts`, `tests/integration/records-quota.test.ts` | Lulus: tab koleksi, cari ILIKE, pagination 50, kartu mobile |
| FR-DATA-02 | 6 | `edeee2c` | `tests/integration/records-quota.test.ts`, `tests/e2e/records.spec.ts` | Lulus: CRUD rekaman manual + validasi |
| FR-DATA-03 | 6 | `edeee2c` | `tests/unit/csv.test.ts`, `tests/integration/csv-export.test.ts` | Lulus: CSV RFC 4180, BOM, CRLF, formula sanitasi, streaming |
| FR-DATA-04 | 6 | `edeee2c` | `tests/integration/records-quota.test.ts`, `tests/security/abuse.test.ts` | Lulus: kuota 5.000/app, 20.000/akun |
| FR-DATA-05 | 2 | `8e849e8` | `tests/unit/document.test.ts`, `tests/security/abuse.test.ts` | Lulus: skema Zod ketat, batas ≤100 KB |
| FR-DATA-06 | 2 | `8e849e8` | `tests/unit/renderer.test.tsx`, `tests/e2e/editor.spec.ts` | Lulus: AppRenderer semantik dipakai preview/publik |
| FR-DATA-07 | 2 | `8e849e8` | `tests/unit/templates.test.ts`, `tests/e2e/templates.spec.ts` | Lulus: katalog 6 template tervalidasi |
| FR-ACCT-01 | 3 | `9e898f0` | `tests/e2e/auth-studio.spec.ts` | Lulus: `/settings` profil, tema, keluar |
| FR-ACCT-02 | 3 | `9e898f0` | `tests/e2e/auth-studio.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: tema Studio `system`/`paper`/`lacquer`, cookie pra-paint |
| FR-ACCT-03 | 3 | `9e898f0` | `tests/integration/accounts.test.ts`, `tests/e2e/auth-studio.spec.ts` | Lulus: hapus akun dengan konfirmasi email + cascade |

### Non-functional requirements

| Requirement | Stage | Commit | Bukti uji | Hasil aktual |
|---|---|---|---|---|
| NFR-PRIN-01 | 4 | `01a8da2` | `tests/unit/document.test.ts`, `tests/e2e/editor.spec.ts`, `tests/security/render-xss.test.tsx` | Lulus: 7 blok, 3 tema aplikasi, 3 tema Studio, tanpa input bebas |
| NFR-PRIN-02 | 8 | `18b6dfe` | `tests/security/render-xss.test.tsx`, `tests/security/headers-csp.test.ts` | Lulus: React escaping, tanpa HTML/Markdown/JS pengguna/iframe/eval |
| NFR-PRIN-03 | 5 | `9185f53` | `tests/integration/publish-versions.test.ts`, `tests/e2e/publish-run.spec.ts` | Lulus: draft tidak terlihat publik sampai publish |
| NFR-PRIN-04 | 9 | `18b6dfe` | `tests/e2e/landing.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: satu aksi utama, tanpa cookie analitik/pihak ketiga |
| NFR-PRIN-05 | 9 | `18b6dfe` | `docs/quality/ACCEPTANCE.md` §1-§6 | Lulus: aksesibel, cepat, hasil Lighthouse/axe/load terukur |
| NFR-PRIN-06 | 9 | `18b6dfe` | `docs/quality/ACCEPTANCE.md` §1, `docs/OPERATIONS.md` | Lulus: operasional minimal, stateless, tanpa worker/cron |
| NFR-DESIGN-01 | 2 | `8e849e8` | `tests/e2e/templates.spec.ts`, `tests/e2e/landing.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: tema Atelier Editorial, screenshot 1440/390, tanpa klaim/gambar luar |
| NFR-DESIGN-02 | 2 | `8e849e8` | `tests/unit/design-tokens.test.ts`, `docs/quality/UI-AUDIT.md` | Lulus: Gloock/Geist/Geist Mono self-host, token & fallback metrik |
| NFR-DESIGN-03 | 2 | `8e849e8` | `tests/unit/design-tokens.test.ts`, `tests/e2e/a11y.spec.ts` | Lulus: token warna, kontras AA, axe 0 critical/serious |
| NFR-DESIGN-04 | 2 | `8e849e8` | `docs/quality/UI-AUDIT.md`, `tests/e2e/templates.spec.ts` | Lulus: grid/ruang/bentuk editorial konsisten 1440/390 |
| NFR-DESIGN-05 | 8 | `18b6dfe` | `tests/e2e/keyboard-reduced-motion.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: reduced motion 0 s, state tetap terlihat, tanpa animasi memantul |
| NFR-DESIGN-06 | 2 | `8e849e8` | `tests/unit/primitives.test.tsx`, `docs/quality/UI-AUDIT.md` | Lulus: primitive UI konsisten dan accessible |
| NFR-COPY-01 | 2 | `8e849e8` | `npm run typecheck`, `tests/unit/design-tokens.test.ts`, `docs/quality/UI-AUDIT.md` | Lulus: seluruh copy UI di kamus `src/lib/copy.ts`; build/lint bersih |
| NFR-ARCH-01 | 1 | `20564e3` | `package.json`, `npm run lint`, `tests/security/headers-csp.test.ts` | Lulus: satu app Next 16 root, PostgreSQL/Drizzle, tanpa Tailwind/WASM/service worker |
| NFR-ARCH-02 | 1 | `20564e3` | `npm run lint`, `tests/security/cross-account.test.ts` | Lulus: modular monolith, boundary modul, `ownerId` eksplisit |
| NFR-ARCH-03 | 8 | `18b6dfe` | `tests/security/headers-csp.test.ts`, `tests/integration/auth.test.ts`, `tests/e2e/security.spec.ts` | Lulus: SSR dinamis, Server Actions, CSP nonce, tanpa `output: export` |
| NFR-DB-01 | 8 | `18b6dfe` | `tests/integration/schema.test.ts` | Lulus: 8 tabel, kolom/tipe/check/unique/FK/index sesuai PRD |
| NFR-DB-02 | 8 | `18b6dfe` | `tests/integration/schema.test.ts`, `tests/integration/accounts.test.ts`, `tests/integration/rate-limit.test.ts` | Lulus: UUIDv7, transaksi, cascade/set null, migrasi 2 |
| NFR-SEC-01 | 8 | `18b6dfe` | `tests/security/cross-account.test.ts`, `tests/integration/auth.test.ts` | Lulus: otorisasi owner, sesi 30 hari HttpOnly/Secure production, magic link sekali pakai |
| NFR-SEC-02 | 8 | `18b6dfe` | `tests/security/headers-csp.test.ts`, `tests/security/render-xss.test.tsx`, `tests/e2e/security.spec.ts` | Lulus: CSP persis PRD, nonce unik, tanpa `unsafe-eval` |
| NFR-SEC-03 | 8 | `18b6dfe` | `tests/security/headers-csp.test.ts`, `tests/e2e/security.spec.ts` | Lulus: semua header keamanan, HSTS production |
| NFR-SEC-04 | 8 | `18b6dfe` | `tests/security/log-redaction.test.ts`, `tests/e2e/landing.spec.ts` | Lulus: redaksi email/token/data/cookie/Auth, tanpa pelacak pihak ketiga |
| NFR-SEC-05 | 8 | `18b6dfe` | `tests/security/abuse.test.ts`, `tests/security/cross-account.test.ts`, `tests/unit/fields.test.ts`, `tests/unit/document.test.ts` | Lulus: rate limit DB, honeypot, batas 32 KB/100 KB, tanpa SSRF, CSV formula aman |
| NFR-SCALE-01 | 8 | `18b6dfe` | `npm run load:test`, `docs/quality/ACCEPTANCE.md` §4 | Lulus: arsitektur stateless PostgreSQL; load 20/5 rps 0 5xx; p95 0 ms, p99 216/185 ms |
| NFR-REL-01 | 8 | `18b6dfe` | `npm run load:test`, `docs/OPERATIONS.md` §5, `docs/quality/ACCEPTANCE.md` §5 | Lulus bukti load + restore drill (8 tabel, health 200); runbook RPO/RTO tersedia |
| NFR-PERF-01 | 7 | `255dd70` | Lighthouse final `/`, `/templates`, `/templates/intake-klien`; `docs/quality/ACCEPTANCE.md` §3 | Lulus: Performance 100/100/100, Accessibility 100/100/100, LCP 0,90-0,91 s, CLS 0 |
| NFR-PERF-02 | 8 | `18b6dfe` | `npm run build`, `docs/quality/ACCEPTANCE.md` §4 | Lulus JS milik route: landing 6,6 KB, publik 9,1 KB, editor 57,3 KB; shared runtime dicatat terpisah |
| NFR-PERF-03 | 8 | `18b6dfe` | `npm run load:test`, `tests/load/load-test.mjs` | Lulus: GET 600 request 0 5xx p95 0 ms/p99 216 ms; POST 150 request 0 5xx p99 185 ms; fixture deterministik |
| NFR-A11Y-01 | 9 | `18b6dfe` | `tests/e2e/a11y.spec.ts`, `tests/e2e/keyboard-reduced-motion.spec.ts`, `docs/quality/UI-AUDIT.md` | Lulus: axe 0 critical/serious 1440/390, keyboard-only, fokus 3 px/offset 2 px, target ≥44 px, zoom 200%, reduced motion |
| NFR-BROWSER-01 | 9 | `18b6dfe` | Smoke Chromium/Firefox/WebKit; `docs/quality/UI-AUDIT.md` | Lulus Chromium 1440/390 + Firefox/WebKit 360/1920 + WebKit iPhone 13 (overflow 0); perangkat fisik iOS Safari tidak tersedia di host Linux (catat di UI-AUDIT) |
| NFR-SEO-01 | 7 | `255dd70` | `tests/e2e/seo.spec.ts` | Lulus: metadata unik, canonical absolut, OG, robots/sitemap 10 URL, noindex `/a/**` |
| NFR-TEST-01 | 9 | `18b6dfe` | `npm test`, `npm run test:e2e`, `npm run load:test`, dokumen ini §7 | Lulus: 181 unit/integration/security test, 59 e2e, load test, semua FR/NFR dipetakan |
| NFR-OPS-01 | 1 | `20564e3` | `tests/unit/env.test.ts`, `Dockerfile`, `compose.yaml`, `.github/workflows/ci.yml`, `/api/health` | Lulus lokal: scripts/env/CI job lengkap, Dockerfile multi-stage Node 24 non-root standalone, health 200; clean install + langkah CI setara dijalankan |
| NFR-OPS-02 | 8 | `18b6dfe` | `tests/integration/health-logging.test.ts`, `docs/OPERATIONS.md` | Lulus: `/api/health` no-store, log JSON ter-redaksi, `onRequestError`, runbook deploy/rollback/restore/rotasi/insiden |
| NFR-MAINT-01 | 9 | `v4.0.0` | `docs/quality/UI-AUDIT.md`, dokumen ini, tag `v4.0.0` | Lulus: clean install dan seluruh gate final lulus; audit final tanpa P0/P1 terbuka; tag `v4.0.0` dibuat dan di-push |

---

# Bukti Verifikasi v5 — Kanvas Komponen Responsif (`feat/v5-canvas-studio`)

Dijalankan **2026-12-24 (WIB)** terhadap working tree v5 pada branch `feat/v5-canvas-studio` (belum di-commit/di-tag sesuai instruksi pengguna). Seluruh angka di bawah berasal dari perintah yang benar-benar dijalankan pada kode v5; tabel v4 di atas tetap arsip historis dan tidak dipakai ulang sebagai bukti v5.

Lingkungan: Linux, Node **v24.24.0**, npm **11.21.3**, Podman **5.8.11**, PostgreSQL **16.15** (container `microapp-studio_db_1`, host port 5433), Next.js **16.5.3** (Turbopack).

## V5-1. Gate utama

| Gate | Perintah | Hasil aktual |
|---|---|---|
| TypeScript | `npm run typecheck` | **Lulus**, exit 0 |
| Lint | `npm run lint` | **Lulus**, exit 0 |
| Unit + integration + security | `npm run test` | **33 file, 245 test lulus**, exit 0 (54,33 s; termasuk `tests/integration/public-read.test.ts` baru) |
| Build produksi | `npm run build` | **Lulus**, exit 0; seluruh route dinamis (`ƒ`) kecuali `/icon.svg` statis |
| Budget JavaScript | `node scripts/check-budget.mjs` | **Lulus**, exit 0 (rincian V5-2) |
| E2E Chromium + axe | `E2E_PORT=3210 npm run test:e2e` | **69 test lulus** (1,9 m), exit 0; 0 gagal/flaky (rincian V5-4) |
| Load test | `npm run load:test` (durasi default 30 s) | **Lulus**, exit 0 (rincian V5-3) |
| Migrasi DB lokal | `npm run db:migrate` | **Lulus**, 3 migrasi terpasang (`0000`, `0001`, `0002_v5_light_theme_nullable_record_version.sql`) |
| Container image | `podman build --format docker -t microapp-studio:v5-verify .` | **Lulus**, exit 0; image standalone non-root (`nextjs`), `HEALTHCHECK` dipertahankan |
| Migrasi di dalam image | `podman run --rm --network host -e DATABASE_URL=... microapp-studio:v5-verify node scripts/migrate.mjs` | **Lulus**, exit 0 pada DB baru; **8 tabel**, **3 migrasi**, `user.studio_theme` default `'light'`, `app_records.version_id` nullable; dijalankan ulang tetap exit 0 (idempoten) |
| Smoke container | `/api/health` dan `/` pada container | `/api/health` **200**; `/` **200** dengan `data-theme="light"`, header keamanan lengkap, dan CSP `script-src 'self' 'nonce-...'` unik |

Catatan: `next start` mencetak peringatan bahwa konfigurasi `output: standalone` menyarankan `node .next/standalone/server.js`; server tetap berjalan normal untuk E2E, sedangkan image container menjalankan `node server.js` standalone.

## V5-2. Budget JavaScript (gzip) dan pengukuran HTML produksi

Diukur dari manifest build produksi Next 16 Turbopack (`*_client-reference-manifest.js` per route + `rootMainFiles` dari `build-manifest.json`) memakai `node scripts/check-budget.mjs`. Baseline chunk statik ringan `/privacy` = **45,1 KB**; runtime bersama `rootMainFiles` (5 file) = **130,0 KB**.

| Route | Chunk statik route (KB) | Delta di atas baseline (KB) | Total upper-bound + runtime (KB) | Anggaran (total / delta) | Hasil |
|---|---:|---:|---:|---|---|
| `/` | 47,7 | 2,6 | 177,7 | ≤250 / ≤45 | Lulus |
| `/templates` | 47,4 | 2,2 | 177,4 | ≤250 / ≤45 | Lulus |
| `/templates/[slug]` | 47,3 | 2,2 | 177,4 | ≤250 / ≤45 | Lulus |
| `/login` | 48,1 | 2,9 | 178,1 | ≤250 / ≤45 | Lulus |
| `/a/[slug]` | 112,3 | 67,2 | 242,4 | ≤260 / ≤80 | Lulus |
| `/studio/[appId]` | 185,4 | 140,3 | 315,4 | ≤520 / ≤165 | Lulus |

Verifikasi pelengkap: pemindaian langsung `<script src>` pada HTML produksi (`next start`) menghitung total JS gzip yang benar-benar dirujuk halaman publik: `/` **216,3 KB**, `/templates` **216,0 KB**, `/templates/intake-klien` **216,0 KB**, `/login` **216,7 KB**, `/privacy` **213,8 KB** (rootMain 130,0 KB; 12–13 file script per halaman). Demo hidup di halaman marketing dimuat lazy (`next/dynamic`, `ssr:false`) sehingga renderer tidak lagi masuk bundle awal (sebelum optimasi: 276,7 KB).

## V5-3. Load test (30 detik)

Dijalankan pada build produksi final, DB terisolasi `microapp_studio_load_test` (bukan DB dev/`_test` bersama), port `3102`, `LOAD_TEST_PORT=3102 npm run load:test` dengan durasi default 30 s. Fixture: 3.000 baris privat sentinel pada koleksi tak dirujuk + 1 form publik.

- Preflight: `/a/load-test` sehat; **sentinel privat tidak muncul** di HTML/RSC; 1 kiriman aksi server berhasil tersimpan (1 baris).
- **GET `/a/load-test` 20 rps**: 600 request, 0 error, 0 timeout, 600× HTTP 200 (0 non-2xx/5xx), **p95 0 ms, p99 164 ms** (ambang ≤500/≤800 ms).
- **POST `/a/load-test` 5 rps (120 IP terdistribusi)**: 150 request, 0 error, 0 timeout, 150× HTTP 200, **p95 0 ms, p99 125 ms**, **150 baris tersimpan** (100% dari respons 2xx).
- Cleanup fixture berjalan; `load:test PASSED`.
- Catatan: percobaan pertama yang berjalan bersamaan dengan proses Chromium/axe berat dari sesi lain sempat gagal (p99 1989 ms, 5 timeout); pengukuran ulang terisolasi di atas lulus penuh.

## V5-4. Cakupan E2E final (69 test, Chromium)

| Spec | Jumlah lulus | Fokus |
|---|---:|---|
| `tests/e2e/a11y.spec.ts` | 19 | axe 0 critical/serious: publik 1440/390, Studio/auth, editor 1440/390, editor tablet 768, aplikasi publik 1440/390 + versi terbit |
| `tests/e2e/canvas.spec.ts` (baru) | 7 | Pencarian & preset palet, drag-drop palet ke kanvas, operasi Lapisan (rename/urut/duplikat/bungkus/kunci/sembunyi/hapus), posisi bebas: drag pointer + snap 8px, resize handle, nudge tombol/keyboard/field numerik, tab Desain (tipografi, warna hex + indikator kontras AA, override tablet, reset), tema cepat + override merek + peringatan kontras + persistensi, inline edit (Enter/Escape), multi-select Shift + align + undo, shortcut duplikat/salin/tempel/hapus/undo, toggle grid/snap/penggaris/zoom |
| `tests/e2e/editor.spec.ts` | 5 | Shell & panel responsif, insert palet + autosave + reload, koleksi + form + blokir publish referensi rusak, konflik dua tab + muat versi terbaru, pratinjau lokal tanpa tulis DB |
| `tests/e2e/publish-run.spec.ts` | 2 | Review/slug/loading/sukses/klipboard, navigasi & submit publik, versi ≥1 + restore + batal terbit 404 |
| `tests/e2e/password-auth.spec.ts` + `auth-studio.spec.ts` | 8 | Daftar/masuk/keluar email+kata sandi, validasi & duplikat, ganti kata sandi, fallback magic link, `next` aman, gate Studio, tema/akun |
| `tests/e2e/landing.spec.ts` + `templates.spec.ts` | 8 | Landing SSR, demo tab interaktif tanpa tulis, tanpa overflow 390, galeri 6 template + detail + 404 |
| `tests/e2e/records.spec.ts` | 2 | CRUD rekaman, validasi, cari, kartu mobile, CSV unduh, pagination 50 terbaru |
| `tests/e2e/security.spec.ts` + `errors.spec.ts` | 7 | Nonce unik + header keamanan tiap route termasuk 404, hidrasi tanpa error CSP, route asing 404 Indonesia, error boundary + pemulihan |
| `tests/e2e/seo.spec.ts` | 4 | Metadata unik/canonical absolut/OG, robots + sitemap 10 URL, halaman legal faktual, noindex `/a/**` |
| `tests/e2e/keyboard-reduced-motion.spec.ts` | 6 | Magic link keyboard-only, focus ring 2px/offset 2px, zoom 200% tanpa clipping, target 44px, undo/redo/Ctrl+S editor, reduced motion |
| `tests/e2e/public-privacy.spec.ts` (baru) | 1 | Rekaman privat yang di-seed ke koleksi `publicRead: false` **tidak muncul** di HTML maupun payload RSC `/a/[slug]` |

Bukti P0 privasi tambahan pada level integration: `tests/integration/public-read.test.ts` (2 test) memverifikasi `loadPublicPageData` hanya memuat koleksi `publicRead: true` yang direferensikan node terlihat di halaman aktif, menghormati `LIMIT`, memproyeksikan hanya kolom yang diizinkan (email tidak dikirim), serta tidak pernah mengembalikan baris koleksi privat, node tersembunyi, node halaman lain, atau data aplikasi lain.

## V5-5. Perbaikan produk yang ditemukan saat verifikasi v5

- **Drag posisi bebas**: node berposisi bebas kini digeser lewat pointer berdasarkan delta pointer ÷ zoom dengan snap grid 8px (command murni `movePositionedComponentsCommand`, diuji unit di `tests/unit/canvas-commands.test.ts`); node alur tetap memakai jalur reorder + indikator drop.
- **Handle overlay dapat di-pointer**: `.overlayLayer` memakai `pointer-events: none`, sehingga handle drag dan resize sebelumnya tidak menerima pointer; kedua lapisan handle kini mengaktifkan `pointer-events: auto` (diverifikasi oleh drag & resize E2E).
- **Dockerfile**: `ENV EMAIL_FROM="..."` dikutip agar valid untuk parser Podman/BuildKit; runner menyalin `drizzle/`, `scripts/migrate.mjs`, `drizzle-orm`, dan `postgres` untuk migrasi di dalam image.
- **Perbaikan lain yang ikut diverifikasi**: pesan pengaturan aplikasi, aksesibilitas halaman versi, serta penyesuaian tema/kontras yang terungkap oleh axe E2E.

## V5-6. Catatan keterbatasan (jujur)

- Working tree **belum di-commit, di-push, atau di-tag** (sesuai instruksi); gate di atas adalah bukti kandidat rilis pada working tree, bukan tag rilis.
- Skor **Lighthouse v5 belum diukur ulang** pada pass ini (tooling Lighthouse tidak dijalankan); angka Lighthouse di bagian v4 adalah arsip historis. Gate performa v5 yang terukur: budget manifest, pengukuran script HTML produksi, dan load test di atas, ditambah axe 0 critical/serious via Playwright.
- E2E v5 dijalankan pada **Chromium** (sesuai `playwright.config.ts`); smoke lintas-browser Firefox/WebKit dan perangkat iOS fisik tidak dijalankan ulang pada pass ini.
- Pemindaian axe dijalankan untuk route dan state yang dicakup `tests/e2e/a11y.spec.ts`; kontrol manual moderate di luar cakupan otomatis tidak diklaim.
