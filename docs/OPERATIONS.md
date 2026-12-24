# Operations — MicroApp Studio v5

Runbook ini berlaku untuk deployment cloud-first MicroApp Studio v5 (`docs/PRD.md` v5.0). Arsitektur stateless: satu proses Next.js Node.js 24 (`output: 'standalone'`) per instance, PostgreSQL 16 sebagai sumber kebenaran, tanpa worker, cron, Redis, object storage, atau penyimpanan file pengguna. Seluruh sesi dan rate limit berada di PostgreSQL sehingga instance dapat ditambah secara horizontal di belakang load balancer / reverse proxy.

## 1. Konfigurasi environment

Validasi berjalan saat boot melalui `parseEnv` di `src/lib/env.ts`; konfigurasi tidak valid membuat proses gagal cepat dengan daftar nama variabel dan alasan aturan, tanpa pernah mencetak nilai rahasia.

| Variabel | Wajib | Aturan |
|---|---|---|
| `APP_URL` | ya | URL origin absolut `http://` atau `https://` tanpa path non-root, tanpa query/hash (dinormalisasi tanpa trailing slash). Contoh `https://studio.example.com`. Dipakai canonical, Better Auth `baseURL`/`trustedOrigins`, dan callback magic link. Path non-root ditolak karena merusak URL verifikasi Better Auth. |
| `DATABASE_URL` | ya | URL PostgreSQL (`postgres://` atau `postgresql://`) dengan nama database. Untuk test, nama database wajib berakhiran `_test`. |
| `BETTER_AUTH_SECRET` | ya | Minimal 32 karakter; jangan dirotasi tanpa rencana sesi (lihat §6). |
| `EMAIL_TRANSPORT` | ya | `console` hanya development/test, `file` hanya test atau seam e2e (`MICROAPP_E2E=1` khusus harness Playwright), `resend` untuk production. |
| `EMAIL_FROM` | ya | Pengirim terverifikasi Resend di production (format email polos atau `Nama <email@domain>`). Pengiriman HTTP Resend memiliki timeout 10 detik. |
| `RESEND_API_KEY` | untuk production/resend | Kunci API Resend; rahasia, hanya server. |
| `EMAIL_OUTBOX_DIR` | untuk file/test | Direktori outbox file test; bukan untuk deployment production nyata. |
| `SUPPORT_EMAIL` | production | Ditampilkan di `/privacy` dan `/terms` sebagai kontak dukungan. |
| `LOG_LEVEL` | opsional | Default `info`; level Pino (`fatal` sampai `silent`). |
| `PORT` | opsional | Default `3000`. |
| `MIGRATIONS_FOLDER` | opsional untuk migrasi | Override folder SQL migrasi untuk `scripts/migrate.mjs` (default `<cwd>/drizzle`). |

`.env.example` memuat nama variabel tanpa rahasia. Jangan pernah commit `.env`, `.env.test`, `.env.production.local`, token, atau secret.

### Batas transport `file` dan seam E2E
`EMAIL_TRANSPORT=file` ditolak di production **kecuali** `MICROAPP_E2E=1` untuk kebutuhan harness Playwright yang menjalankan `next start` pada mesin test lokal dengan outbox di `.tmp/email-outbox`. `MICROAPP_E2E=1` **tidak boleh** diset pada environment deployment produksi nyata. Halaman `/templates?e2eError=1` adalah pemicu uji error boundary yang hanya aktif saat `MICROAPP_E2E=1` — batasi akses jaringan harness test pada loopback/private network.

## 2. Local development

```bash
docker compose up -d db
cp .env.example .env   # isi secret lokal; jangan commit
npm ci
npm run db:migrate
npm run dev
```

`compose.yaml` memakai `postgres:16-alpine`, database `microapp_studio` dan `microapp_studio_test`, serta healthcheck `pg_isready`. Port host dikendalikan `DB_PORT` (default lokal 5433 agar tidak bertabrakan dengan PostgreSQL lain). Bila port 5433 atau 5432 sudah terisi oleh PostgreSQL host lain, pastikan `.env` `DATABASE_URL` dan `DB_PORT` menunjuk instance yang benar; gejala khas salah port adalah `/api/health` mengembalikan `503` sementara halaman statik tetap 200.

Vitest memakai `.env.test` dan helper `prepareTestDatabase()` yang menolak nama database tanpa akhiran `_test`, menjalankan migrasi SQL Drizzle langsung ke database test, lalu mengosongkan tabel test (`TRUNCATE ... CASCADE`). Jangan mengarahkan `.env.test` ke database development maupun produksi.

Untuk e2e lokal bila port 3000 masih dipakai server dev, jalankan `E2E_PORT=3210 npm run test:e2e` setelah `npm run build` segar. Sebaiknya hentikan server `next dev` terlebih dahulu agar direktori `.next` tidak bergantian ditulis mode dev dan produksi. `playwright.config.ts` menerima `E2E_BASE_URL` dan menurunkan nomor port server `next start` dari URL tersebut agar server yang di-spawn selalu cocok dengan `baseURL`.

## 3. Migrasi skema & rilis v4 → v5

`npm run db:migrate` menjalankan `node scripts/migrate.mjs`, yaitu runner JS murni berbasis `postgres` + `drizzle-orm/postgres-js/migrator` yang membaca folder `drizzle/` dari working directory (atau `MIGRATIONS_FOLDER`) dan mencatat hash/jurnal di schema `drizzle` yang sama dengan drizzle-kit. Runner ini tidak bergantung pada `drizzle-kit` devDependency maupun file TypeScript `drizzle.config.ts` sehingga dapat dijalankan di image produksi.

Migrasi `0002` untuk v5 melakukan hal-hal berikut (jalankan di lingkungan staging terlebih dahulu):
1. Mengubah default `user.studio_theme` menjadi `'light'` dan menormalkan nilai lama: `'system'`/`'paper'` → `'light'`, `'lacquer'` → `'dark'`. Preferensi DB menjadi satu-satunya sumber untuk shell Studio SSR; cookie legacy `studio-theme` dihapus oleh aksi pengaturan tema dan tidak lagi mengalahkan DB.
2. Mengubah `app_records.version_id` menjadi **nullable** (`DROP NOT NULL`). Rekaman manual sebelum publish sekarang menyimpan `version_id = NULL`.
3. Memindahkan referensi `version_id` rekaman yang menunjuk ke baris `app_versions` sintetis `version = 0` ke `NULL`, lalu **menghapus baris `app_versions` `version = 0`**. `listVersions` juga difilter `version > 0` sehingga baris 0 tidak pernah muncul di UI maupun dapat dipulihkan.
4. Menambahkan constraint `studio_theme` yang sesuai dengan nilai `light`/`dark`/`system`.

Perubahan ini **expand/contract kompatibel** terhadap data aplikasi lama: dokumen JSONB `draft_document` dan `app_versions.document` dengan `schemaVersion: 1` **tidak ditulis ulang** oleh migrasi SQL. Kode v5 menjalankan normalisasi V1→V2 murni di memori saat membaca, menyimpan V2 pada autosave berikutnya, dan menulis snapshot V2 pada publish baru. URL publik lama tidak menjadi 404 karena versi terbit V1 tetap dapat diparse dan dirender.

**Akun bawaan (khusus lokal/demo).** `npm run db:seed` (`scripts/seed.mjs`) membuat atau mengatur ulang akun kredensial bawaan `demo@microapp.test` / `DemoStudio123` (dapat diubah lewat `SEED_EMAIL`, `SEED_PASSWORD`, `SEED_NAME`). Seed bersifat idempoten (kata sandi di-hash memakai hasher Better Auth) dan **menolak berjalan bila `NODE_ENV=production`** kecuali `SEED_ALLOW_PRODUCTION=1` diset secara sadar. Di production, jangan memakai akun demo; buat akun melalui `/login` atau mekanisme administrasi terpisah. Image runner hanya menyertakan `scripts/migrate.mjs`, bukan `seed.mjs`.

## 4. Deploy production, reverse proxy, dan migrasi

1. Bangun image dari `Dockerfile` multi-stage Node 24 (`npm ci` → `next build` → runner non-root uid 1001, `output: 'standalone'`). Stage runner menyertakan `drizzle/`, `scripts/migrate.mjs`, dan paket `drizzle-orm` + `postgres` yang dibutuhkan runner migrasi.
2. Siapkan env production (`EMAIL_TRANSPORT=resend`, `EMAIL_FROM`, `RESEND_API_KEY`, `SUPPORT_EMAIL`, `BETTER_AUTH_SECRET` ≥32 karakter, `DATABASE_URL`, `APP_URL` origin HTTPS tanpa path). Pastikan `MICROAPP_E2E` **tidak** diset.
3. **Sebelum** instance baru menerima trafik, jalankan migrasi dari image atau checkout rilis:
   ```bash
   # Dari checkout rilis dengan dependencies terinstal:
   DATABASE_URL="$PROD_DATABASE_URL" npm run db:migrate

   # Atau dari container image rilis sekali jalan:
   docker run --rm -e DATABASE_URL="$PROD_DATABASE_URL" <image-rilis> node scripts/migrate.mjs
   ```
   Jangan menjalankan container aplikasi baru sebelum migrasi selesai; bila migrasi gagal, batalkan rollout (migrasi memakai jurnal dan tidak menandai selesai bila gagal). Dilarang `db:push` di production.
4. Jalankan container (`node server.js`), expose `PORT` (default 3000). Readiness/liveness memakai `GET /api/health`:
   - `200 {"status":"ok","database":"ok"}` dengan `Cache-Control: no-store` — siap menerima trafik.
   - `503 {"status":"error"}` — database tidak dapat dijangkau; keluarkan instance dari rotasi sampai pulih.
5. **Wajib di reverse proxy / load balancer (Cloudflare, Caddy, Nginx, ALB)**:
   - Akhiri TLS di edge lalu teruskan ke aplikasi.
   - **Timpa (overwrite, bukan hanya append tanpa filter)** header IP klien dengan IP koneksi peer yang sebenarnya: set `X-Real-IP` ke IP client dan bersihkan/atur rantai `X-Forwarded-For`. Aplikasi memprioritaskan `X-Real-IP` yang valid dan memakai entri paling kanan XFF bila `X-Real-IP` tidak ada — ini mencegah penyerang memalsukan entri kiri XFF untuk menghindari rate limit magic link (5 email/15 mnt, 20 IP/jam) atau rate limit kiriman form.
   - Contoh Caddy `reverse_proxy 127.0.0.1:3000` secara default menyetel `X-Real-IP` ke IP remote peer; pada Nginx gunakan `proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` di belakang proxy terpercaya. Jangan mengekspos port aplikasi Node langsung ke internet publik tanpa proxy.
6. HSTS (`max-age=63072000; includeSubDomains; preload`) hanya dikirim pada `NODE_ENV=production`; pastikan `APP_URL` memakai HTTPS agar cookie sesi `Secure` terkirim dan tidak terjadi loop redirect HTTP↔HTTPS.
7. CSP dibuat per request dengan nonce oleh `src/proxy.ts` (`script-src 'self' 'nonce-…'` tanpa `unsafe-eval` dan tanpa `unsafe-inline` script; `style-src 'self' 'unsafe-inline'` untuk inline style tervalidasi serializer; `img-src 'self' data: https:` untuk gambar komponen `https:`). Halaman 404 dibuat dinamis agar inline script bootstrap Next ikut memiliki nonce yang cocok. Aplikasi publik dengan komponen gambar URL `https:` dapat memuat gambar dari domain host yang ditentukan pemilik aplikasi (telah diungkapkan di `/privacy`); landing dan template demo tidak memuat gambar eksternal.

## 5. Rollback image

1. Simpan image sebelumnya dengan tag immutable; rollback aplikasi = deploy ulang tag image sebelumnya dengan environment yang masih kompatibel.
2. Migrasi database bersifat forward-only dan tidak dibatalkan oleh rollback image. Skema v5 (`studio_theme` default `'light'`, nilai `'light'|'dark'|'system'`, `version_id` nullable) masih kompatibel dengan kode v4 dalam batas berikut:
   - Kode v4 membaca `studio_theme` dengan parser lama (`system|paper|lacquer`) — nilai `'light'`/`'dark'` dari v5 tidak dikenali parser lama sehingga fallback ke `'system'` di v4 (tampilan berubah ke system, **tidak merusak data**). Dokumen JSONB v5 (`schemaVersion: 2`) **tidak dapat dibaca editor/publish v4** (validator v4 menolak versi selain 1 → draft v4 akan tampil error).
   - Oleh karena itu, **setelah aplikasi mulai disimpan dengan dokumen V2 oleh v5, rollback ke binary v4 tidak aman untuk aplikasi yang sudah diedit di v5**. Bila diperlukan rollback, pulihkan database ke titik sebelum migrasi/penulisan V2 melalui database restore baru (§6), atau jalankan fix-forward patch v5. Rencanakan rilis v5 dengan jendela backup tepat sebelum migrasi `0002`.
3. Jangan pernah `db:push` atau menghapus tabel jurnal migrasi manual di production.
4. Setelah rollback, verifikasi `GET /api/health` = 200 dan periksa log JSON Pino untuk lonjakan 5xx; rate limit dan sesi tetap berada di PostgreSQL.

## 6. Backup, restore, dan drill

RPO target ≤5 menit dengan PITR PostgreSQL terkelola; RTO ≤1 jam. Backup logis periodik (`pg_dump -Fc`) untuk drill dan pemulihan cepat. Restore selalu ke database **baru** terlebih dahulu, verifikasi, baru arahkan trafik.

```bash
# 1. Backup aktif
pg_dump "$DATABASE_URL" -Fc -f /tmp/microapp-studio-backup.dump

# 2. Buat database baru (melalui connection database postgres)
psql "$POSTGRES_ADMIN_URL" -c 'CREATE DATABASE microapp_studio_restore OWNER microapp'

# 3. Restore ke database baru
pg_restore --no-owner -d "$RESTORE_DATABASE_URL" /tmp/microapp-studio-backup.dump

# 4. Verifikasi jumlah tabel, jumlah migrasi di drizzle.__drizzle_migrations, dan baris kunci
psql "$RESTORE_DATABASE_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'"
psql "$RESTORE_DATABASE_URL" -Atc "SELECT count(*) FROM drizzle.__drizzle_migrations"
```

Verifikasi tabel basis data harus **8** tabel (`user`, `session`, `account`, `verification`, `apps`, `app_versions`, `app_records`, `rate_limits`), dan jalankan `GET /api/health` pada instance dengan `DATABASE_URL` database hasil restore (harus 200). Lalu hapus database drill setelah selesai. (Catatan hasil drill historis v4 2026-12-17 pada dokumen lama terverifikasi pada skema 8 tabel 2 migrasi; pengulangan drill v5 dicatat di `docs/quality/ACCEPTANCE.md` bila dijalankan.)

Untuk insiden produksi: hentikan trafik tulis bila perlu, pulihkan ke database baru dari backup/PITR, jalankan `npm run db:migrate` bila backup lebih lama dari migrasi terbaru, verifikasi health dan jumlah baris, lalu arahkan `DATABASE_URL` ke database baru. Jangan menimpa database aktif secara langsung tanpa backup verifikasi.

## 7. Rotasi `BETTER_AUTH_SECRET`

Rotasi secret mengakhiri semua sesi yang ada (cookie Better Auth tidak lagi valid). Prosedur:

1. Buat secret acak baru minimal 32 byte (`openssl rand -hex 32`), simpan di secret manager, jangan pernah commit/log.
2. Jadwalkan jendela singkat; perbarui env semua instance secara atomik, lalu rolling deploy semua instance. Jangan menjalankan dua secret berbeda dalam waktu lama.
3. Setelah semua instance memakai secret baru, jalankan pembersihan sesi di database:
   ```bash
   psql "$DATABASE_URL" -c 'DELETE FROM "session";'
   ```
   Rate limit memakai HMAC secret baru; baris rate limit lama kedaluwarsa dalam ≤24 jam.
4. Verifikasi `/api/health` 200, pengguna diarahkan login ulang melalui magic link, dan log tidak memuat secret.

## 8. Insiden email

- Cek `EMAIL_TRANSPORT=resend`, `EMAIL_FROM` terverifikasi, dan validitas/kuota `RESEND_API_KEY` di Resend. Jangan mencetak API key atau URL magic link ke log production. Panggilan Resend memiliki timeout 10 detik sehingga socket menggantung tidak menahan request selamanya.
- Logger internal Better Auth dikonfigurasi menerus ke logger Pino aplikasi dengan sanitasi/redaksi (bukan `console.warn` polos), sehingga pesan error origin/adapter turut mengikuti format JSON ter-redaksi.
- Kegagalan pengiriman tidak mengungkap apakah email terdaftar; Server Action tetap mengembalikan respons sukses seragam dan error dicatat ter-redaksi.
- Endpoint `POST /api/auth/sign-in/magic-link`, `/sign-in/email`, dan `/sign-up/email` sengaja diblokir (404) oleh allowlist route HTTP aplikasi; pengguna masuk/daftar lewat form `/login` yang menjalankan rate limit database (`magic-link-email` 5/15 mnt, `magic-link-ip` 20/jam, `password-signin-email` 8/15 mnt, `password-signin-ip` 30/15 mnt, `password-signup-ip` 15/jam, `password-manage-email` 10/15 mnt) sebelum memanggil Better Auth. Jangan membuka kembali endpoint POST tersebut tanpa menempatkan rate limit database yang setara di dalam handler.
- Rotasi kunci Resend: buat kunci baru, perbarui secret manager + rolling restart, cabut kunci lama setelah instance baru sehat.

## 9. Insiden database

- Gejala: `/api/health` 503, log `health-check` status 503, error service ter-redaksi; cek konektivitas jaringan/port, kredensial `DATABASE_URL`, dan health container PostgreSQL (`pg_isready`). Pastikan port di `DATABASE_URL` cocok dengan container DB proyek (`DB_PORT` default 5433, bukan PostgreSQL host 5432 bila berbeda instance).
- Jangan menaikkan pool secara buta (`src/db/client.ts` max 10 per instance); hitung kapasitas PostgreSQL sebelum menambah instance web.
- Untuk kegagalan database berulang, hentikan rollout instance baru, pulihkan database/PITR ke database baru (§6), verifikasi health, lalu lanjutkan.
- Kunci/blocking lama: periksa `pg_stat_activity` dan `pg_locks`. Migrasi berjalan dalam transaksi per file SQL sesuai runner Drizzle dan dapat gagal atomik tanpa meninggalkan setengah migrasi.
- `rate_limits` dibersihkan oportunistik (peluang 1% saat request, menghapus window >24 jam); tidak perlu cron/worker.

## 10. Observability dan penanganan error

- Log berupa JSON Pino ke stdout memuat `requestId`, `route`, `method`, `status`, `durationMs`, `level` dan `msg` pada event request yang diinstrumentasi. `requestId` dibuat unik per request di `src/proxy.ts`, dikirim ke klien sebagai header `x-request-id`, dan diteruskan ke request headers untuk server rendering/log.
- Redaksi berlapis: hook Pino menyensor kunci sensitif (`email`, `token`, `password`, `secret`, `cookie`, `authorization`, `data`/form, `ip`, header terkait) dan pola teks email/token/Bearer; `sanitizeError` membersihkan pesan/stack; logger Better Auth juga dilewatkan ke Pino ter-redaksi. Jangan menambahkan log berisi isi form mentah atau alamat IP/email mentah.
- Error boundary React (`src/app/error.tsx`, `src/app/global-error.tsx`) menampilkan ID error (`digest`) dan aksi pemulihan (retry primary + home secondary); `instrumentation.ts` `onRequestError` mencatat stack ter-redaksi tanpa PII.
- Alert yang disarankan: rasio 5xx >0,1%, p95 >500 ms, `/api/health` 503, laju `request-error`, kegagalan migrasi, dan waktu backup/PITR terakhir.

## 11. Checklist keamanan & gate rilis

- Tanpa `dangerouslySetInnerHTML`, HTML/JS pengguna, string CSS bebas, iframe, service worker, analytics, atau script pihak ketiga. URL tautan allow-list `https:`/`mailto:`/`tel:` (`rel` aman; `mailto:`/`tel:` tidak dipaksa tab baru). URL gambar komponen hanya `https:`.
- Rekaman koleksi `publicRead: false` **tidak pernah** muncul di HTML/payload RSC publik — diverifikasi test dengan membaca respons HTTP mentah.
- Tautan magic link dan endpoint Better Auth HTTP hanya lewat jalur ber-rate-limit / allowlist; edge proxy menimpa header IP.
- Sebelum rilis jalankan dari clean state (setelah menghentikan `next dev` agar `.next` bersih):
  `npm ci`, `docker compose up -d db`, `npm run db:migrate`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, pengukuran budget JS manifest, `npm run test:e2e` (Playwright + axe, CSP nonce runtime browser, privasi data publik), dan `npm run load:test` (DB `_test`), lalu catat hasil aktual di `docs/quality/ACCEPTANCE.md`.
