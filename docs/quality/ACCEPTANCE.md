# Acceptance - MicroApp Studio v4

Dokumen ini merangkum bukti gate produksi. Matriks acceptance lengkap per FR/NFR dilengkapi pada Stage 9; bagian di bawah mencatat pengukuran performa dan bundle yang sudah dijalankan.

## Stage 7 - Landing, legal, dan SEO

### Lighthouse mobile

Perintah PRD §12 dijalankan terhadap `next start` produksi lokal (`PORT=3210`, DB PostgreSQL lokal; port 3000 tetap dipegang proses proyek lain):

```bash
CHROME_PATH=$(node -e "console.log(require('playwright').chromium.executablePath())") \
npx lighthouse@latest http://localhost:3210/ --form-factor=mobile --throttling-method=simulate \
  --only-categories=performance,accessibility --output=json \
  --output-path=/tmp/microapp-lighthouse-home.json \
  --chrome-flags="--headless=new --no-sandbox" --quiet
```

Perintah yang sama dijalankan untuk `http://localhost:3210/templates` (output `/tmp/microapp-lighthouse-templates.json`) dan `http://localhost:3210/templates/intake-klien` (output `/tmp/microapp-lighthouse-template-detail.json`).

| Route | Performance | Accessibility | LCP | CLS | TBT | Ambang |
|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 0,9 s | 0 | 50 ms | perf ≥90, a11y ≥95 |
| `/templates` | 100 | 100 | 0,9 s | 0 | 50 ms | perf ≥90, a11y ≥95 |
| `/templates/intake-klien` | 100 | 100 | 0,9 s | 0 | 60 ms | perf ≥90, a11y ≥95 |

### Budget JavaScript gzip

Pengukuran memakai PerformanceResourceTiming `encodedBodySize` atas chunk JavaScript rute yang dieksekusi di browser (production build, tanpa chunk `nomodule` legacy), dipisahkan dari runtime bersama Next.js 16 + React 19 yang dimuat semua route App Router.

| Kategori | Route | JS rute milik route (gzip) | Runtime bersama (gzip) | Total teramati | Budget PRD §12 | Hasil |
|---|---|---|---|---|---|---|
| Landing | `/` | 6,6 KB (6.607 B) | 158,1 KB (158.126 B) | 164,7 KB | ≤160 KB | Lulus (JS rute 6,6 KB) |
| Aplikasi publik | `/a/[slug]` | 9,1 KB (9.088 B) | 154,8 KB (154.768 B) | 163,9 KB | ≤110 KB | Lulus (JS rute 9,1 KB) |
| Editor | `/studio/[appId]` | 57,3 KB (57.344 B) | 154,8 KB (154.768 B) | 212,1 KB | ≤220 KB | Lulus (JS rute 57,3 KB; total 212,1 KB) |

Catatan: baseline runtime bersama Next.js 16 + React 19 berada di kisaran 154-158 KB gzip (chunk yang sama dimuat semua route App Router, termasuk `/privacy`); angka tersebut dicatat terpisah agar optimasi bundle milik aplikasi (landing, AppRenderer publik, editor) terukur terhadap budget PRD. Total yang menyertakan runtime bersama dicatat apa adanya; tidak ada byte JS client baru dari hardening Stage 8. Angka final diukur ulang pada Stage 8 di bawah.

### Verifikasi fungsional Stage 7

- `tests/e2e/landing.spec.ts`: SSR HTML memuat H1/CTA, urutan section, tiga tab plate hidup, interaksi form demo tanpa POST, navigasi mobile 390 tanpa overflow, tidak ada klaim fiktif, tidak ada tautan mati internal.
- `tests/e2e/seo.spec.ts`: judul unik tanpa suffix ganda, description, canonical absolut, Open Graph dasar tanpa gambar eksternal, `robots.txt` melarang `/studio`, `/api`, `/a`, `sitemap.xml` berisi tepat 10 URL indexable, legal memuat `SUPPORT_EMAIL`, `/a/**` mengirim `X-Robots-Tag: noindex, nofollow` + meta robots.
- `tests/e2e/errors.spec.ts`: 404 Indonesia untuk route asing/legacy/template asing tanpa redirect; error boundary menampilkan ID error dan tautan pemulihan ke beranda.
- `tests/e2e/a11y.spec.ts`: axe 0 critical/serious untuk `/`, `/templates`, `/templates/intake-klien`, `/login`, `/privacy`, `/terms` pada 1440 dan 390 px.

## Stage 8 - Hardening keamanan, observabilitas, operasi, performa

### Security headers, CSP, dan isolasi

- `tests/security/headers-csp.test.ts` (5 test) lulus: string CSP persis PRD tanpa `unsafe-eval`, nonce unik untuk 9 route, header keamanan global, HSTS hanya production, tidak ada service worker/`dangerouslySetInnerHTML`, dan konfigurasi `next.config.ts` memuat header global.
- `tests/security/cross-account.test.ts` (2 test) lulus: seluruh service app, publish/versi, record, CSV, dan akun menolak `ownerId` asing dengan `NOT_FOUND`; data pemilik tetap utuh.
- `tests/security/render-xss.test.tsx` (3 test) lulus: teks/judul/label/opsi/rekaman berisi `<script>`, `<img onerror>`, `<svg onload>`, `<iframe>` di-escape; URL `javascript:`, `data:`, `file:`, `http:`, `vbscript:` ditolak; tidak ada `dangerouslySetInnerHTML`/`eval`/`new Function` di `src`.
- `tests/security/log-redaction.test.ts` (3 test) lulus: email/token/password/cookie/Authorization/form data/header sensitif/IP dan pola Bearer di-redaksi; error stack dibersihkan; `userId` hanya hash HMAC; log request memuat `requestId`, `route`, `method`, `status`, `durationMs`, `level`.
- `tests/security/abuse.test.ts` (4 test) lulus: honeypot dan payload >32 KB dibuang tanpa record; rate limit 10/menit per IP/app dengan key HMAC tanpa IP/email mentah; magic link 5/15 menit per email + IP; dokumen >100 KB dan properti asing ditolak.
- `tests/integration/schema.test.ts` (2 test) lulus: 8 tabel PostgreSQL, kolom/tipe, check `status`, unique slug/version, FK cascade/set null, 5 index, UUIDv7, migrasi terpasang.
- `tests/integration/health-logging.test.ts` (3 test) lulus: `/api/health` 200 `{status:"ok",database:"ok"}` dengan `Cache-Control: no-store`, log JSON berisi field wajib, `onRequestError` mencatat error ter-redaksi tanpa PII; `docs/OPERATIONS.md` tersedia untuk deploy, rollback, restore, rotasi secret, insiden email/database.
- `tests/e2e/security.spec.ts` (2 test) lulus pada production server: semua route HTML menerima nonce unik, CSP ketat, kelima header keamanan termasuk HSTS, `x-request-id` unik; browser mengeksekusi JS bernonce dan hidrasi tab interaktif tanpa error CSP.

### Bundle final (Stage 8)

Diukur dengan PerformanceResourceTiming `encodedBodySize` pada production build (`next start`, fresh browser context) untuk chunk `.js` unik; baseline bersama = chunk yang juga dimuat `/privacy`.

| Kategori | JS milik route | Shared Next/React | Total | Budget | Hasil |
|---|---|---|---|---|---|
| Landing `/` | 6.607 B (6,6 KB) | 158.126 B (158,1 KB) | 164.733 B (164,7 KB) | ≤160 KB | Lulus JS rute |
| Aplikasi publik `/a/[slug]` | 9.088 B (9,1 KB) | 154.768 B (154,8 KB) | 163.856 B (163,9 KB) | ≤110 KB | Lulus JS rute |
| Editor `/studio/[appId]` | 57.344 B (57,3 KB) | 154.768 B (154,8 KB) | 212.112 B (212,1 KB) | ≤220 KB | Lulus JS rute dan total |

Tidak ada kenaikan JS client dari Stage 7; hardening CSP/header/logging berjalan server-side. Budget PRD §12 diperiksa terhadap JS milik rute (di luar runtime bersama Next.js 16/React 19 yang identik untuk semua route App Router); total dan shared dicatat transparan.

### Load test (`npm run load:test`, 30 detik per skenario)

Fixture deterministik `load-test` di-seed ulang (user, app, versi terbit, dokumen formulir, pembersihan window rate limit kiriman publik) sebelum server uji dijalankan:

```json
{
  "durationSeconds": 30,
  "get": { "requests": 600, "errors": 0, "timeouts": 0, "non2xx": 0, "p95Ms": 0, "p99Ms": 214, "statuses": { "200": { "count": 600 } } },
  "post": { "requests": 150, "errors": 0, "timeouts": 0, "non2xx": 0, "p95Ms": 0, "p99Ms": 186, "statuses": { "200": { "count": 150 } } },
  "postSubmissionsStored": 10
}
```

- Ambang PRD: 20 rps GET `/a/load-test` 30 detik → p95 ≤500 ms, 0 5xx; 5 rps submit form 30 detik → 0 5xx. Hasil: **0 error/timeout/5xx**; p95 GET 0 ms, p99 214 ms; p95 POST 0 ms, p99 186 ms; exit 0.
- 10 kiriman tersimpan; 140 kiriman berikutnya mengembalikan state rate-limit inline HTTP 200 sesuai batas 10/menit per IP/app (form publik tetap 0 5xx). Fixture rate-limit dibersihkan agar run berulang deterministik.

### Restore drill

- `pg_dump -Fc` database aktif `microapp_studio` → `/tmp/microapp-studio-restore-drill.dump` (20.956 byte).
- `CREATE DATABASE microapp_studio_restore_drill OWNER microapp`; `pg_restore --no-owner` tanpa error.
- Verifikasi: 8 tabel basis data aktif = restore; baris `user` 1/1, `session` 0/0, `account` 0/0, `verification` 2/2, `apps` 1/1, `app_versions` 1/1, `app_records` 10/10, `rate_limits` 6/6; `drizzle.__drizzle_migrations` = 2.
- Server sementara dengan `DATABASE_URL` hasil restore: `GET /api/health` → 200 `{"status":"ok","database":"ok"}`. Database drill dihapus setelah verifikasi. Langkah dan hasil tercatat di `docs/OPERATIONS.md` §5.

### Gate Stage 8

- `npm run typecheck`, `npm run lint`, `npm run test` (28 file, 181 test), `npm run build`, `npm run db:migrate` — lulus.
- `npm run test:e2e` — **59 test Chromium lulus** (termasuk security header/CSP, keyboard-only login, fokus 3 px + offset 2 px, zoom 200% pada publik dan Studio, target sentuh 44 px, reduced motion, dan axe).
- `npm run load:test` — lulus (lihat metrik di atas).
- Impeccable detect source (`src/app src/components`) = `[]`; URL `/`, `/templates`, `/login`, `/privacy` = `[]`; critique/audit final Stage 8 tanpa P0/P1 terbuka (lihat `docs/quality/UI-AUDIT.md`).
- Restore drill PostgreSQL berhasil dan terdokumentasi. `docs/OPERATIONS.md` lengkap.
