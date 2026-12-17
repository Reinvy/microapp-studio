# Execution Prompt — MicroApp Studio v4

Dokumen ini adalah prompt siap copy-paste untuk coding agent. Salin seluruh isi dokumen ini dan jalankan secara berurutan dari Stage 1 sampai Stage 9 tanpa melewati gate.

## 1. Mandat & sumber

Baca `docs/PRD.md` seluruhnya sebelum menulis kode. PRD adalah satu-satunya spesifikasi produk; dokumen ini adalah urutan eksekusi. Jika PRD dan kode lama bertentangan, PRD menang. Jangan bertanya; semua keputusan sudah ada di PRD. Jika environment memblokir (mis. PostgreSQL tidak tersedia), coba `docker compose up -d db`; jika tetap gagal, berhenti dan laporkan blokir — jangan lewati gate.

Jalankan Stage 1 sampai Stage 9 secara berurutan. Setiap stage harus lulus seluruh gate sebelum masuk stage berikutnya. Jika sebuah gate gagal, perbaiki penyebabnya di stage tersebut; stage tidak boleh ditandai selesai dan tidak boleh di-push parsial.

## 2. Git policy

Dari HEAD saat ini, buat branch `rewrite/v4` lalu push branch tersebut:

```bash
git switch -c rewrite/v4
git push -u origin rewrite/v4
```

Kerjakan Stage 1–9 secara berurutan. Setelah setiap stage: jalankan semua gate stage, pastikan lulus, `git add -A`, commit dengan pesan yang ditentukan, lalu `git push origin rewrite/v4`. Jangan force-push, jangan squash antar-stage, dan jangan menandai stage selesai bila gate gagal atau dilewati. Jangan commit rahasia, file `.env`, atau output `.impeccable/review/`. Pastikan `.impeccable/review/` diabaikan oleh git sebelum menjalankan Impeccable.

Satu stage adalah satu commit yang memuat semua perbaikan dan hasil gate stage tersebut. Jangan push commit parsial sebelum gate lulus. Jika `git push` gagal, berhenti dan laporkan error; jangan force-push.

Akhiri dengan push tag `v4.0.0` di Stage 9 menggunakan perintah yang ditentukan pada Stage 9.

## 3. Aturan teknis global

- Patuhi PRD §9–§13 tanpa pengecualian. Arsitektur adalah satu aplikasi Next.js 16 root repo, bukan workspace.
- Dilarang memasukkan kembali stack v3 (Rust/WASM, Tailwind, claymorphism, SQLite/OPFS, iframe/MUIP, service worker/PWA, `.mapp`, Zustand, Monaco, dexie).
- Tanpa dependency baru di luar daftar PRD kecuali test-only devDependency yang diizinkan PRD (`@testing-library/*`, `jsdom`, `autocannon`).
- Tidak ada `any`, `@ts-ignore`, atau `eslint-disable` tanpa komentar alasan.
- Tidak ada `dangerouslySetInnerHTML`.
- Tidak ada teks UI literal di komponen; semua string UI berasal dari kamus terketik `src/lib/copy.ts`.
- Semua mutasi produk memakai Server Actions dengan validasi Zod yang sama dengan klien; error pengguna dikembalikan sebagai nilai `{ ok: false, code, fieldErrors? }`, bukan exception.
- Rahasia tidak boleh masuk bundle klien. Jangan pernah membuat komit berisi `.env`, token, atau kredensial.
- Sebelum gate e2e pertama, jalankan `npx playwright install chromium`. Lighthouse memakai `CHROME_PATH` dari `chromium.executablePath()` seperti perintah di PRD §12.
- Gate e2e dan Lighthouse memakai server produksi lokal (`npm run build` lalu `npm run start`) dengan PostgreSQL aktif melalui `docker compose up -d db`.
- Jika environment memblokir (PostgreSQL, Docker, browser Playwright, atau jaringan), coba pemulihan yang tersedia di PRD; jika tetap gagal, berhenti dan laporkan blokir tanpa melewati gate. Jika Docker tidak tersedia tetapi PostgreSQL 16 lokal sudah ada, gunakan `DATABASE_URL` lokal tersebut; gate tetap wajib.

## 4. Impeccable

Di Stage 2, jalankan:

```bash
npx impeccable@latest install --providers=opencode --scope=project
npx impeccable@latest telemetry off
```

Jika provider `opencode` ditolak, jalankan `npx impeccable@latest install --help`, pilih provider OpenCode yang terdaftar, lalu jalankan ulang dengan `--scope=project`. Jangan menginstal global. Commit file skill dan konfigurasi project yang dihasilkan, kecuali output `.impeccable/review/`. Jika command skill belum muncul di sesi berjalan, baca langsung file `SKILL.md` hasil instalasi.

Sebelum UI pertama ditulis di Stage 2, tulis `PRODUCT.md` ringkas dari PRD §1–§3 dan `DESIGN.md` dari PRD §4.

Untuk setiap stage UI (2, 3, 4, 5, 6, 7, 8, 9): baca skill Impeccable yang terpasang dan jalankan playbook berikut pada route yang diubah:

- `new-work` untuk permukaan baru di Stage 2 dan Stage 7;
- `critique` dan `audit` untuk route yang diubah pada stage tersebut.

Jalankan juga detector Impeccable pada source utama dan URL aplikasi lokal produksi:

```bash
npx impeccable@latest detect --json src/app
npx impeccable@latest detect --json http://localhost:3000/
```

Gunakan path source utama dan URL route yang diubah pada stage terkait. Perbaiki semua temuan P0/P1 dan temuan detector yang valid sebelum commit. Simpan ringkasan di `docs/quality/UI-AUDIT.md`: tanggal, route, viewport, skor critique/audit, temuan P0/P1, dan perbaikannya. Jangan mengubah token atau keputusan desain PRD hanya untuk menyenangkan detector bila temuan bertentangan dengan PRD; catat alasannya di `docs/quality/UI-AUDIT.md`.

## 5. Stage plan

| Stage | Scope | Gate wajib sebelum commit | Commit message | Push |
|---|---|---|---|---|
| 1 | Cutover repo: hapus kode/paket/scripts v3, scaffold satu app Next.js 16 TS ketat di root, scripts, env Zod, PostgreSQL + Drizzle + `compose.yaml`, `/api/health`, Dockerfile, CI dasar, test runner skeleton | `npm install` menghasilkan lockfile lalu `npm ci`; `docker compose up -d db`; `npm run db:migrate`; `npm run typecheck`; `npm run lint`; `npm run test`; `npm run build`; `curl -fsS http://localhost:3000/api/health` 200 dengan DB | `chore: cut over repository to v4 foundation` | `git push origin rewrite/v4` |
| 2 | Impeccable install + PRODUCT/DESIGN; token/font/CSS Modules + primitif; `AppDocumentV1` Zod + batas; 6 template; `AppRenderer`; `/templates`, `/templates/[slug]`, header/footer, demo hidup; unit test dokumen/template; Playwright + axe + Impeccable critique/audit | Semua gate Stage 1; test dokumen/template/renderer; e2e template desktop/mobile; axe 0 critical/serious; UI-AUDIT diperbarui; screenshot 1440/390 diperiksa | `feat: establish atelier design system and templates` | `git push origin rewrite/v4` |
| 3 | Better Auth magic link + transport email (`console`/`file`/`resend`) + rate limit DB; `/login`, callback, redirect `next`; layout terautentikasi; `/studio` list; `/settings` (nama, tema, keluar, hapus akun); `/studio/new`; create dari template/kosong; simpan draft dengan revisi; editor awal dengan preview renderer; test ownership + auth | Semua gate Stage 2; e2e login magic link via transport `file` (server + test berbagi `EMAIL_OUTBOX_DIR`), create app, reload draft; integration cross-account ditolak; axe login/studio; Impeccable critique/audit; UI-AUDIT diperbarui | `feat: add magic-link accounts and studio app management` | `git push origin rewrite/v4` |
| 4 | Editor lengkap sesuai PRD §7: 3 panel/responsif, 7 blok, halaman, koleksi/bidang, reorder tombol, inspector, studio tema, preview interaktif ephemeral, autosave 800 ms + retry + 409, undo/redo 50, Cmd/Ctrl+S, validasi publish; Impeccable critique/audit editor | Semua gate Stage 3; e2e edit template → tambah/susun blok → reload → preview submit tidak tercatat; unit history/reorder/validasi; axe editor 1440/768/390; UI-AUDIT diperbarui | `feat: build the studio editor and live preview` | `git push origin rewrite/v4` |
| 5 | Publish + versi + runtime publik: slug, review/validasi, `app_versions`, publish/unpublish/restore, `/a/[slug]` + subhalaman, form publik Server Action + validasi + honeypot + rate limit + kuota, sukses inline, noindex, attribution, 404 draft/unpublished | Semua gate Stage 4; integration publish/rollback/slug/ownership; e2e publish → pengunjung baru submit → pemilik lihat record; unit validasi field; axe halaman publik; rate-limit test; Impeccable critique/audit halaman publik; UI-AUDIT diperbarui | `feat: publish versioned micro-apps with public submissions` | `git push origin rewrite/v4` |
| 6 | Rekaman & ekspor: `/studio/[appId]/data`, tab koleksi, tabel/daftar, cari, pagination 50, Sheet detail, tambah/edit/hapus manual tervalidasi, kuota, CSV streaming aman formula; audit UI | Semua gate Stage 5; integration CRUD record + kuota + isolasi + CSV; e2e tambah/edit/hapus/cari/ekspor; axe data page; Impeccable critique/audit; UI-AUDIT diperbarui | `feat: add record management and CSV export` | `git push origin rewrite/v4` |
| 7 | Landing `/` final sesuai PRD §4, `/privacy`, `/terms`, metadata/OG/canonical, sitemap, robots, 404/error; polish template pages; Impeccable critique (dua asesmen) + audit landing & template; Lighthouse | Semua gate Stage 6; e2e landing CTA + plate demo + template detail; Lighthouse mobile `/`, `/templates`, `/templates/[slug]` perf ≥90/a11y ≥95 dengan perintah PRD §12; budget JS PRD §12; axe; UI-AUDIT diperbarui; tidak ada tautan mati | `feat: ship the public landing and legal pages` | `git push origin rewrite/v4` |
| 8 | Hardening & operasi: CSP nonce/header, error boundary + `onRequestError`, log PII-safe, loading/empty/error state, keyboard/reduced-motion audit, optimasi bundle, lengkapi CI/Docker/runbook/backup docs, load test autocannon threshold PRD §12, security tests | Semua unit/integration/e2e; security headers/CSP test; load test lulus; restore drill `pg_dump` → DB baru → `pg_restore` → verifikasi; Impeccable audit final; UI-AUDIT diperbarui; budget bundle | `chore: harden security, operations, and performance` | `git push origin rewrite/v4` |
| 9 | Penerimaan rilis: clean install `npm ci`; jalankan semua gate produksi; Impeccable critique + audit final semua route utama (landing, templates, login, studio, editor, data, public app, legal) desktop/mobile; perbaiki P0/P1; tulis `docs/quality/UI-AUDIT.md` final + `docs/quality/ACCEPTANCE.md` (setiap FR/NFR → bukti); perbarui README status; tag `v4.0.0` | Semua gate PRD §13 dan gate produksi lulus; tidak ada P0/P1 terbuka; acceptance matrix lengkap; `git tag v4.0.0`; push commit & tag | `chore(release): verify and tag v4.0.0` | `git push origin rewrite/v4 && git push origin v4.0.0` |

### Stage 1 — Cutover repositori ke fondasi v4

Kerjakan cutover repositori ke fondasi v4; baca PRD §5, §9–§13, dan §14; gate: `npm install` menghasilkan lockfile lalu `npm ci`, `docker compose up -d db`, `npm run db:migrate`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, dan `curl` `/api/health` 200 dengan DB; commit & push.

- Hapus seluruh kode, paket, workspace, dan scripts v3 di root (`apps/`, `packages/`, konfigurasi workspace, lockfile lama, dan script v3). Pertahankan `LICENSE`, `CODE_OF_CONDUCT.md`, `README.md`, `AGENTS.md`, `docs/PRD.md`, dan `docs/EXECUTION-PROMPT.md`.
- Scaffold satu aplikasi Next.js 16 App Router + React 19 + TypeScript strict di root repo dengan Node 24; tambahkan `next.config.ts` tanpa `output: 'export'`, compression aktif, dan image optimization tidak dipakai.
- Buat scripts root persis: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`, `db:generate`, `db:migrate`, `load:test`.
- Buat validasi environment Zod di `src/lib/env.ts` untuk semua variabel PRD §13, `.env.example` tanpa rahasia, dan test `tests/unit/env.test.ts`.
- Siapkan PostgreSQL 16 melalui `compose.yaml` (service `db`, image `postgres:16-alpine`, healthcheck), Drizzle di `src/db/**` dan `drizzle/**`, serta migrasi awal yang dapat dijalankan dengan `npm run db:migrate`.
- Buat route `/api/health` (`GET`, `select 1`, tanpa auth, `Cache-Control: no-store`) di `src/app/api/health/route.ts`.
- Buat `Dockerfile` multi-stage Node 24 non-root dengan `output: 'standalone'`, `.github/workflows/ci.yml` job `verify` sesuai PRD §13, dan skeleton Vitest/Testing Library/Playwright/axe.
- Pastikan tidak ada sisa workspace, dependency, atau script v3 yang lolos ke repo baru.

**Gate:** `docker compose up -d db`, `npm install` menghasilkan lockfile, `npm ci`, `npm run db:migrate`, `npm run typecheck`, `npm run lint`, `npm run test` (Vitest, membutuhkan `DATABASE_URL`), `npm run build`, lalu jalankan `npm run start` dan verifikasi `curl -fsS http://localhost:3000/api/health` mengembalikan 200 dengan body sehat serta `Cache-Control: no-store`; hentikan server setelah verifikasi. `docker compose up -d db` harus tersedia dan sehat.

**Commit:** `chore: cut over repository to v4 foundation`

**Push:** `git push origin rewrite/v4`

### Stage 2 — Sistem desain Atelier dan template

Kerjakan fondasi desain Atelier Editorial, skema dokumen, template, dan renderer; baca PRD §4, §5, §6, §9, dan §12; gate: semua script Stage 1, unit dokumen/template/renderer, e2e template desktop/mobile, axe 0 serious/critical, Impeccable critique/audit, screenshot 1440/390 diperiksa; commit & push.

- Jalankan instalasi Impeccable dan `npx impeccable@latest telemetry off` sesuai bagian 4; commit skill/konfigurasi project dan pastikan `.impeccable/review/` tidak di-commit.
- Tulis `PRODUCT.md` ringkas dari PRD §1–§3 dan `DESIGN.md` dari PRD §4 sebelum menulis UI pertama.
- Implementasikan token CSS, font Fontsource (Gloock, Geist, Geist Mono) dengan `font-display: swap` dan fallback metrik, CSS Modules, serta komponen primitif PRD §4 di `src/components/ui/**`.
- Implementasikan kamus `src/lib/copy.ts` Bahasa Indonesia dan struktur `AppDocumentV1` Zod dengan seluruh batas PRD §6 di `src/modules/apps/**`.
- Implementasikan enam template TypeScript di `src/templates/` (`tests/unit/templates.test.ts` memvalidasi semuanya) dan `AppRenderer` di `src/components/app-renderer/**` dengan semantic render serta adaptor submit preview/publik.
- Buat route publik `/templates` dan `/templates/[slug]` dengan PublicHeader/PublicFooter, demo hidup yang tidak menulis DB, dan CTA "Gunakan template". Jangan membuat route preview terpisah.
- Tulis test minimal: `tests/unit/document.test.ts`, `tests/unit/templates.test.ts`, `tests/unit/renderer.test.tsx`, `tests/unit/primitives.test.tsx`, `tests/unit/design-tokens.test.ts`, `tests/e2e/templates.spec.ts`, dan `tests/e2e/a11y.spec.ts`.
- Jalankan `npx playwright install chromium` sebelum gate e2e pertama. Ambil screenshot 1440px dan 390px untuk `/templates` dan `/templates/[slug]`, periksa hasilnya, dan perbarui `docs/quality/UI-AUDIT.md`.
- Jalankan `npx impeccable@latest detect --json src/app`, `npx impeccable@latest detect --json src/components`, dan detector URL `/templates` serta `/templates/intake-klien` terhadap server produksi lokal. Jalankan playbook `new-work`, `critique`, dan `audit` pada route baru; perbaiki semua P0/P1 dan temuan valid.

**Gate:** semua gate Stage 1; `npm run test` mencakup unit dokumen/template/renderer/primitif/token; `npm run test:e2e` lulus untuk template desktop/mobile; axe 0 critical/serious; `docs/quality/UI-AUDIT.md` diperbarui dengan tanggal, route, viewport, skor, temuan, dan perbaikan; screenshot 1440/390 diperiksa; tidak ada temuan P0/P1 terbuka.

**Commit:** `feat: establish atelier design system and templates`

**Push:** `git push origin rewrite/v4`

### Stage 3 — Akun magic link dan manajemen aplikasi Studio

Kerjakan autentikasi magic link, pengaturan akun, dan manajemen aplikasi Studio; baca PRD §3 (flow 1, 2, 7), §5, §7, §9–§13; gate: semua gate Stage 2 plus e2e login magic link via transport `file`, create app, reload draft, integration cross-account ditolak, axe login/studio, Impeccable critique/audit; commit & push.

- Implementasikan Better Auth magic link di `src/modules/accounts/**`, handler `/api/auth/[...all]`, sesi 30 hari, cookie `HttpOnly`/`Secure` production/`SameSite=Lax`, dan validasi `next` relatif same-origin.
- Implementasikan transport email `console`, `file`, dan `resend`, rate limit magic link database (5/15 menit per email, 20/jam per IP) di `src/modules/security/**` dan `src/modules/records/**`, serta test `tests/integration/auth.test.ts` dan `tests/integration/rate-limit.test.ts`.
- Buat `/login` dan callback dengan pesan sukses/gagal Indonesia; pengguna bersesi di `/login` diarahkan ke `/studio`.
- Buat layout terautentikasi, `/studio` (daftar aplikasi, empty state, batas 50), `/studio/new` (template/kosong, query `template` valid), dan `/settings` (nama opsional, tema Studio 3 pilihan, sign out, hapus akun dengan ketik email).
- Implementasikan tema Studio `system`/`paper`/`lacquer`, persistensi database + cookie pra-paint, serta test `tests/integration/accounts.test.ts` dan `tests/e2e/auth-studio.spec.ts`.
- Implementasikan pembuatan draft dari template atau kosong, `saveDraft` dengan `draftRevision`, dan editor awal yang merender `AppRenderer` dengan preview interaktif; siapkan `tests/integration/ownership.test.ts` dan `tests/integration/apps-drafts.test.ts`.
- E2E login wajib memakai transport `file` dengan server dan test berbagi direktori `EMAIL_OUTBOX_DIR`; jangan memakai email nyata.

**Gate:** semua gate Stage 2; `npm run test` dan `npm run test:e2e` lulus untuk login magic link, create app, reload draft, settings, dan hapus akun; integration cross-account menolak seluruh akses; axe 0 critical/serious pada `/login`, `/studio`, `/studio/new`, `/settings`; Impeccable critique/audit dan `npx impeccable@latest detect` pada source/URL terkait; `docs/quality/UI-AUDIT.md` diperbarui tanpa P0/P1 terbuka.

**Commit:** `feat: add magic-link accounts and studio app management`

**Push:** `git push origin rewrite/v4`

### Stage 4 — Editor Studio dan preview hidup

Kerjakan editor lengkap sesuai PRD §7; baca PRD §3 (flow 3), §5, §6, §7, dan §12; gate: semua gate Stage 3 plus e2e edit template → tambah/susun blok → reload → preview submit tidak tercatat, unit history/reorder/validasi, axe editor 1440/768/390, Impeccable critique/audit editor; commit & push.

- Implementasikan shell editor responsif tiga panel (desktop ≥1200 px), Sheet tablet 768–1199 px, dan bottom tab mobile <768 px dengan seluruh fitur dapat dijangkau tanpa hover.
- Implementasikan top bar: kembali ke `/studio`, edit nama inline, status simpan (`Menyimpan…`, `Tersimpan`, `Gagal menyimpan — Coba lagi`, `Konflik`), toggle perangkat 390/1280, Pratinjau, Terbitkan.
- Implementasikan manajemen halaman (1–8, halaman pertama `path: ''`, reorder tombol), 7 tipe blok (tambah menu, penyisipan setelah blok terpilih/akhir, reorder tombol, hapus dengan konfirmasi inline), tanpa drag-and-drop.
- Implementasikan Inspector schema-only, Sheet koleksi (CRUD koleksi/bidang, reorder tombol, toggle `publicRead` dengan peringatan, peringatan referensi rusak), serta tema aplikasi 3 opsi di `/studio/[appId]/settings`.
- Implementasikan autosave `saveDraft` debounce 800 ms, optimistic concurrency, 409 banner "Perubahan disimpan di tab lain" + "Muat versi terbaru", retry 1 s/2 s/4 s/8 s maksimum 4 kali, status gagal + coba lagi, dan flush sebelum publish.
- Implementasikan undo/redo lokal 50 langkah (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z) dan Cmd/Ctrl+S, preview interaktif ephemeral tanpa menulis DB, serta validasi publish yang menampilkan error per halaman/blok.
- Tulis test minimal: `tests/unit/history.test.ts`, `tests/unit/editor-validation.test.ts`, `tests/e2e/editor.spec.ts`, dan perluas `tests/e2e/a11y.spec.ts` untuk editor di 1440/768/390.
- Jalankan Impeccable playbook `critique` dan `audit` pada editor; perbarui `docs/quality/UI-AUDIT.md`; jalankan `npx impeccable@latest detect --json src/app` dan `npx impeccable@latest detect --json "http://localhost:3000/studio/$APP_ID"` terhadap server produksi lokal dengan `APP_ID` dari fixture e2e Stage 4.

**Gate:** semua gate Stage 3; e2e membuktikan edit template, tambah/susun blok, reload draft, preview submit tidak menambah `app_records`, shortcut dan undo/redo; unit history/reorder/validasi lulus; axe 0 critical/serious pada editor di 1440/768/390; `docs/quality/UI-AUDIT.md` diperbarui tanpa P0/P1 terbuka.

**Commit:** `feat: build the studio editor and live preview`

**Push:** `git push origin rewrite/v4`

### Stage 5 — Publikasi berversi dan kiriman publik

Kerjakan publikasi, versi, rollback, runtime publik, dan kiriman form; baca PRD §3 (flow 4, 6), §5, §6, §7, §8, §9–§11, dan §12; gate: semua gate Stage 4 plus integration publish/rollback/slug/ownership, e2e publish → pengunjung baru submit → pemilik lihat record, unit validasi field, axe halaman publik, rate-limit test, Impeccable critique/audit halaman publik; commit & push.

- Implementasikan aturan slug (3–48 karakter, normalisasi NFKD, fallback `app`, unik global, reserved list, immutable setelah publish pertama) dan `tests/unit/slug.test.ts`.
- Siapkan fixture e2e yang mempublikasikan aplikasi dengan slug `intake-klien-demo` untuk alur publish dan audit URL.
- Implementasikan review publish: nama, slug auto-suggest/edit sebelum publish pertama dan read-only sesudahnya, jumlah halaman/koleksi, peringatan `publicRead`, daftar error validasi per halaman/blok dengan fokus pertama, state loading, hasil URL + Salin + Buka aplikasi.
- Implementasikan publikasi transaksional di `src/modules/apps/**`: buat `app_versions` berikutnya, update `published_version_id`, `status`, dan slug; publish ulang membuat versi baru; draft tidak mengubah publik.
- Implementasikan `/studio/[appId]/versions` (daftar versi, label "Terbit saat ini", "Pulihkan ke draft" dengan konfirmasi, "Batalkan terbit" dengan konfirmasi, tanpa hapus versi).
- Implementasikan `/a/[slug]` dan `/a/[slug]/[page]`: hanya versi terbit, 404 untuk draft/unpublished/slug/path tak dikenal, `<Link>` antar halaman, `X-Robots-Tag: noindex, nofollow` + meta robots, footer atribusi "Dibuat dengan MicroApp Studio" ke `/`, tanpa data pemilik/email, `privacyNote` di bawah tombol.
- Implementasikan form publik via Server Action dengan validasi ulang server dari dokumen versi terbit, batas tiap tipe field, pembuangan key asing, payload >32 KB ditolak, error Indonesia + `aria-describedby` + fokus pertama, honeypot `website_url`, panel sukses inline `aria-live="polite"`, tombol disabled saat pending.
- Implementasikan penulisan `app_records` terikat `version_id` dan koleksi yang direferensikan blok form halaman; rate limit 10/menit + 60/jam per (IP, app) dengan pesan generik; kuota 5.000/aplikasi dan 20.000/akun dengan pesan "Form ini sedang tidak menerima kiriman." untuk publik.
- Tulis test minimal: `tests/unit/fields.test.ts`, `tests/integration/publish-versions.test.ts`, `tests/integration/rate-limit.test.ts`, `tests/integration/records-quota.test.ts`, `tests/e2e/publish-run.spec.ts`, dan axe halaman publik di `tests/e2e/a11y.spec.ts`.
- Jalankan Impeccable `critique` dan `audit` pada route publik `/a/...` dan `/studio/[appId]/versions`; perbarui `docs/quality/UI-AUDIT.md`; jalankan `npx impeccable@latest detect --json src/app` dan `npx impeccable@latest detect --json http://localhost:3000/a/intake-klien-demo` terhadap server produksi lokal.

**Gate:** semua gate Stage 4; integration publish/rollback/slug/ownership lulus; e2e publish → pengunjung baru submit → pemilik melihat record lulus; unit validasi field lulus; axe 0 critical/serious pada halaman publik; test rate limit lulus; `docs/quality/UI-AUDIT.md` diperbarui tanpa P0/P1 terbuka.

**Commit:** `feat: publish versioned micro-apps with public submissions`

**Push:** `git push origin rewrite/v4`

### Stage 6 — Manajemen rekaman dan ekspor CSV

Kerjakan rekaman dan ekspor CSV; baca PRD §3 (flow 5), §7, §8, §10, §11, dan §12; gate: semua gate Stage 5 plus integration CRUD record + kuota + isolasi + CSV, e2e tambah/edit/hapus/cari/ekspor, axe data page, Impeccable critique/audit, UI-AUDIT; commit & push.

- Implementasikan `/studio/[appId]/data`: tab per koleksi, tabel desktop/daftar kartu mobile, pencarian case-insensitive `ILIKE data::text`, urutan default `created_at desc`, pagination 50, Sheet detail, dan isolasi pemilik.
- Implementasikan tambah/edit/hapus rekaman manual dengan validasi terhadap dokumen versi terbit saat ini atau draft bila belum pernah terbit; kuota dicek di server; error Indonesia per bidang.
- Implementasikan route `GET /api/apps/[appId]/export/[collectionKey]` dengan sesi + kepemilikan, header `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="<slug-or-appId>-<collection>-YYYYMMDD.csv"`, kolom bidang koleksi saat ini + `created_at` ISO, RFC 4180, UTF-8 BOM, CRLF, prefix `'` untuk sel berawalan `=`, `+`, `-`, `@`, tab, atau CR, dan respons streaming.
- Tegakkan kuota 5.000 rekaman/aplikasi dan 20.000 rekaman/akun di Server Action dan route ekspor; pembebasan kuota setelah hapus.
- Tulis test minimal: `tests/unit/csv.test.ts`, `tests/integration/records-quota.test.ts`, `tests/integration/csv-export.test.ts`, dan `tests/e2e/records.spec.ts`.
- Jalankan Impeccable `critique` dan `audit` pada `/studio/[appId]/data`; perbarui `docs/quality/UI-AUDIT.md`; jalankan `npx impeccable@latest detect --json src/app` dan `npx impeccable@latest detect --json "http://localhost:3000/studio/$APP_ID/data"` terhadap server produksi lokal dengan `APP_ID` dari fixture e2e Stage 6.

**Gate:** semua gate Stage 5; integration CRUD record, kuota, isolasi, dan CSV lulus; e2e tambah/edit/hapus/cari/ekspor lulus; axe 0 critical/serious pada halaman data desktop/mobile; `docs/quality/UI-AUDIT.md` diperbarui tanpa P0/P1 terbuka.

**Commit:** `feat: add record management and CSV export`

**Push:** `git push origin rewrite/v4`

### Stage 7 — Landing publik dan halaman legal

Kerjakan landing `/` final, halaman legal, SEO, error routes, dan polish template; baca PRD §2, §3 (flow 1), §4, §5, §9, §12, dan §13; gate: semua gate Stage 6 plus e2e landing CTA + plate demo + template detail + SEO, Lighthouse mobile threshold PRD §12 untuk `/`, `/templates`, `/templates/[slug]`, budget JS, axe, tidak ada tautan mati, Impeccable critique (dua asesmen) + audit landing & template; commit & push.

- Implementasikan landing `/` sesuai FR-PUB-01: tema Lacquer, SSR, header publik, hero asimetris 5/7 dengan H1 "Aplikasi kecil. Dikerjakan serius.", plate hidup dengan tab "Intake Klien", "Permintaan Booking", "Formulir Pesanan" yang interaktif tanpa menulis DB, urutan section sesuai PRD §4, dan klaim yang dapat dibuktikan tanpa logo/testimoni/metrik/harga fiktif.
- Implementasikan `/privacy` dan `/terms` faktual dengan `SUPPORT_EMAIL`, serta `not-found.tsx`, `error.tsx`, `global-error.tsx` berbahasa Indonesia dengan aksi pemulihan; route v3 tidak dipertahankan dan tidak di-redirect.
- Lengkapi metadata unik, canonical, Open Graph tanpa gambar eksternal, `robots.txt` (disallow `/studio`, `/api`, `/a`), `sitemap.xml` (hanya `/`, `/templates`, keenam `/templates/[slug]`, `/privacy`, `/terms`), dan noindex `/a/**` via header + meta.
- Polish `/templates` dan `/templates/[slug]` agar konsisten dengan landing final; pastikan tidak ada tautan mati dan demo tetap tidak menulis DB.
- Tulis test minimal: `tests/e2e/landing.spec.ts`, `tests/e2e/seo.spec.ts`, `tests/e2e/errors.spec.ts`, dan perluas `tests/e2e/a11y.spec.ts`.
- Jalankan Impeccable `new-work`, `critique` (dua asesmen: landing dan template), dan `audit` untuk landing/template; perbarui `docs/quality/UI-AUDIT.md`; jalankan `npx impeccable@latest detect --json src/app` dan `npx impeccable@latest detect --json http://localhost:3000/` terhadap server produksi lokal.
- Ukur Lighthouse mobile pada server produksi lokal dengan perintah PRD §12 untuk `http://localhost:3000/`, `http://localhost:3000/templates`, dan `http://localhost:3000/templates/intake-klien`; simpan hasil di `/tmp/microapp-lighthouse-home.json`, `/tmp/microapp-lighthouse-templates.json`, dan `/tmp/microapp-lighthouse-template-detail.json`.
- Periksa initial JS gzip terhadap budget PRD §12 (landing ≤160 KB, aplikasi publik ≤110 KB, editor ≤220 KB) dan catat hasilnya di `docs/quality/ACCEPTANCE.md`.

**Gate:** semua gate Stage 6; e2e landing CTA + plate demo + template detail + SEO + error routes lulus; ketiga Lighthouse mobile performance ≥90 dan accessibility ≥95; budget JS PRD §12 lulus; axe 0 critical/serious; tidak ada tautan mati; `docs/quality/UI-AUDIT.md` diperbarui tanpa P0/P1 terbuka; skor dan temuan detector tercatat.

**Commit:** `feat: ship the public landing and legal pages`

**Push:** `git push origin rewrite/v4`

### Stage 8 — Hardening keamanan, operasi, dan performa

Kerjakan hardening keamanan, observability, operasi, performa, dan load test; baca PRD §4 (motion/a11y), §5, §9–§13; gate: semua unit/integration/e2e, security headers/CSP test, load test lulus, restore drill `pg_dump` → DB baru → `pg_restore` → verifikasi, Impeccable audit final, UI-AUDIT, budget bundle; commit & push.

- Implementasikan CSP per request dengan nonce untuk semua route HTML melalui middleware, expose nonce ke Next, dan header keamanan PRD §11 (`HSTS` production, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY`).
- Implementasikan error boundary dengan ID error, hook `instrumentation.ts` `onRequestError` tanpa PII, log JSON Pino dengan redaksi email/token/isi data/cookie/Authorization, serta `requestId`, route, status, durasi, level, dan user ID ter-hash bila perlu. Pastikan `/api/health` sesuai PRD §13.
- Audit dan lengkapi loading, empty, error state, keyboard-only seluruh alur, fokus terlihat 3 px + offset 2 px, target sentuh ≥44 px, zoom 200%, serta `prefers-reduced-motion: reduce` (durasi 0, state tetap terlihat). Tulis/perluas `tests/e2e/keyboard-reduced-motion.spec.ts`.
- Optimasi bundle agar memenuhi budget PRD §12 dan catat ukuran final di `docs/quality/ACCEPTANCE.md`.
- Lengkapi/rapikan CI, Dockerfile non-root Node 24 `output: 'standalone'`, migrasi aman, dan tulis `docs/OPERATIONS.md` berisi deploy, rollback image, restore backup `pg_dump`/`pg_restore` ke database baru + verifikasi, rotasi `BETTER_AUTH_SECRET` (mengakhiri semua sesi), serta insiden email/database.
- Tulis test minimal: `tests/security/headers-csp.test.ts`, `tests/security/cross-account.test.ts`, `tests/security/render-xss.test.tsx`, `tests/security/log-redaction.test.ts`, `tests/security/abuse.test.ts`, `tests/integration/schema.test.ts`, `tests/integration/health-logging.test.ts`, serta harness `tests/load/load-test.mjs`.
- Jalankan `npm run load:test` dengan `next start` + PostgreSQL lokal: 20 rps `GET /a/load-test` selama 30 detik p95 ≤500 ms dan 0 5xx; 5 rps submit form selama 30 detik 0 5xx; fixture seed deterministik.
- Jalankan restore drill: `pg_dump` database aktif ke file dump, buat database baru, `pg_restore` dump ke database baru, verifikasi jumlah tabel/baris dan `/api/health` pada database hasil restore; catat hasil di `docs/OPERATIONS.md` dan `docs/quality/ACCEPTANCE.md`.
- Jalankan Impeccable playbook `critique` dan `audit` final pada route yang diubah serta `npx impeccable@latest detect` source/URL; perbarui `docs/quality/UI-AUDIT.md`; perbaiki semua P0/P1 dan temuan valid.

**Gate:** semua unit/integration/e2e lulus; security test header/CSP, XSS, lintas akun, log redaction, dan abuse lulus; `npm run load:test` memenuhi threshold; restore drill berhasil dan terdokumentasi; budget bundle memenuhi PRD §12; `docs/OPERATIONS.md` lengkap; `docs/quality/UI-AUDIT.md` diperbarui tanpa P0/P1 terbuka.

**Commit:** `chore: harden security, operations, and performance`

**Push:** `git push origin rewrite/v4`

### Stage 9 — Verifikasi rilis dan tag v4.0.0

Kerjakan penerimaan rilis, verifikasi akhir, dokumentasi acceptance, dan tag; baca PRD §12 (definisi selesai), §13, dan §14; gate: clean install `npm ci`, semua gate produksi, Impeccable critique + audit final semua route utama desktop/mobile, tidak ada P0/P1 terbuka, acceptance matrix lengkap, tag `v4.0.0`; commit & push.

- Lakukan clean install dari root repo dengan `npm ci` tanpa memakai cache node_modules lama; jalankan PostgreSQL 16 dan migrasi.
- Jalankan semua gate produksi PRD §13: `npm run db:migrate`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`, `npm run load:test`, plus verifikasi security header/CSP dan perintah Lighthouse PRD §12 untuk `/`, `/templates`, dan `/templates/intake-klien`.
- Jalankan Impeccable `critique` dan `audit` final untuk semua route utama: landing, templates, login, studio, editor, data, public app, legal; periksa desktop dan mobile; perbaiki semua P0/P1 sebelum commit. Jalankan `npx impeccable@latest detect --json src/app` dan `npx impeccable@latest detect --json http://localhost:3000/` pada server produksi lokal.
- Tulis `docs/quality/UI-AUDIT.md` final berisi tanggal, route, viewport, skor critique/audit, temuan P0/P1, dan perbaikannya; tidak boleh ada P0/P1 terbuka.
- Tulis `docs/quality/ACCEPTANCE.md` yang memetakan setiap `FR-*` dan `NFR-*` di PRD §14 ke stage, bukti uji, commit hash, dan hasil aktual; jangan mengklaim gate yang tidak dijalankan.
- Perbarui `README.md` status dari "belum diimplementasikan" menjadi status rilis v4.0.0 yang benar-benar terverifikasi.
- Pastikan `git status --short` bersih, seluruh perubahan stage sudah di-commit, branch sudah ter-push, lalu buat tag `v4.0.0` dan push commit serta tag.

**Gate:** clean install `npm ci` lulus; semua gate PRD §13 dan gate produksi (unit, integration, e2e, build, typecheck, lint, load test, Lighthouse, security) lulus; acceptance matrix lengkap dan setiap requirement memiliki bukti yang dijalankan; `docs/quality/UI-AUDIT.md` final tanpa P0/P1 terbuka; `docs/OPERATIONS.md` ada; README telah diperbarui; `git status --short` bersih; `git tag v4.0.0` dibuat.

**Commit:** `chore(release): verify and tag v4.0.0`

**Push:** `git push origin rewrite/v4 && git push origin v4.0.0`

## 6. Aturan akhir

Setelah Stage 9 selesai, laporkan:

- ringkasan per stage berisi commit hash, gate yang lulus, dan skor Impeccable;
- path dokumen kanonik dan hasil: `docs/PRD.md`, `docs/EXECUTION-PROMPT.md`, `README.md`, `AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, `docs/quality/UI-AUDIT.md`, `docs/quality/ACCEPTANCE.md`, `docs/OPERATIONS.md`;
- konfirmasi `git status --short` kosong dan branch `rewrite/v4` sudah ter-push, beserta tag `v4.0.0`;
- konfirmasi tidak ada P0/P1 Impeccable terbuka.

Jangan mengklaim gate yang tidak dijalankan. Jika blokir environment terjadi, laporkan perintah yang gagal, pesan error, dan stage terakhir yang lulus gate; jangan force-push dan jangan melewati gate.
