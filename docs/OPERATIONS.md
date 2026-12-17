# Operations - MicroApp Studio v4

Runbook ini berlaku untuk deployment cloud-first MicroApp Studio v4. Arsitektur stateless: satu proses Next.js Node.js 24 (`output: 'standalone'`) per instance, PostgreSQL 16 sebagai sumber kebenaran, tanpa worker, cron, Redis, atau penyimpanan file pengguna. Seluruh sesi dan rate limit berada di PostgreSQL sehingga instance dapat ditambah secara horizontal di belakang load balancer.

## 1. Konfigurasi environment

Validasi berjalan saat boot melalui `parseEnv` di `src/lib/env.ts`; konfigurasi tidak valid membuat proses gagal cepat dengan daftar nama variabel, tanpa pernah mencetak nilainya.

| Variabel | Wajib | Aturan |
|---|---|---|
| `APP_URL` | ya | URL absolut `http://` atau `https://`; dipakai canonical, Better Auth, dan callback magic link. |
| `DATABASE_URL` | ya | URL PostgreSQL (`postgres://` atau `postgresql://`) dengan nama database. |
| `BETTER_AUTH_SECRET` | ya | Minimal 32 karakter; jangan dirotasi tanpa rencana sesi (lihat §6). |
| `EMAIL_TRANSPORT` | ya | `console` hanya development/test, `file` hanya test atau seam e2e, `resend` untuk production. |
| `EMAIL_FROM` | ya | Pengirim terverifikasi Resend di production. |
| `RESEND_API_KEY` | untuk production/resend | Kunci API Resend; rahasia, hanya server. |
| `EMAIL_OUTBOX_DIR` | untuk file/test | Direktori outbox file test; bukan production. |
| `SUPPORT_EMAIL` | production | Ditampilkan di `/privacy` dan `/terms` sebagai kontak dukungan. |
| `LOG_LEVEL` | opsional | Default `info`; level Pino (`fatal` sampai `silent`). |
| `PORT` | opsional | Default `3000`. |

`.env.example` memuat nama variabel tanpa rahasia. Jangan pernah commit `.env`, `.env.test`, `.env.production.local`, token, atau secret. Production menolak `console`/`file` kecuali `MICROAPP_E2E=1` yang hanya dipasang oleh harness Playwright lokal (bukan mode deployment).

## 2. Local development

```bash
docker compose up -d db
cp .env.example .env   # isi secret lokal; jangan commit
npm ci
npm run db:migrate
npm run dev
```

`compose.yaml` memakai `postgres:16-alpine`, database `microapp_studio` dan `microapp_studio_test`, serta healthcheck `pg_isready`. Port host dikendalikan `DB_PORT` (default lokal 5433 agar tidak bertabrakan dengan PostgreSQL lain). Test membutuhkan database bernama `_test`; `tests/helpers/prepare-test-db.ts` menolak database lain. Untuk e2e lokal gunakan `E2E_PORT` bila port 3000 sudah dipakai proses lain.

## 3. Deploy production dan migrasi

1. Bangun image dari `Dockerfile` multi-stage Node 24 (`npm ci` → `next build` → runner non-root uid 1001, `output: 'standalone'`).
2. Siapkan env production (semua variabel wajib di atas; `EMAIL_TRANSPORT=resend`, `EMAIL_FROM`, `RESEND_API_KEY`, `SUPPORT_EMAIL`, `BETTER_AUTH_SECRET` ≥32 karakter, `DATABASE_URL`).
3. **Sebelum** instance baru menerima trafik, jalankan migrasi dari image/repo rilis:
   ```bash
   npm run db:migrate
   ```
   Migrasi berada di `drizzle/` dan masuk git. Gunakan expand/contract untuk perubahan merusak; dilarang `db:push` di production. Jangan menjalankan container aplikasi sebelum migrasi selesai; bila migrasi gagal, batalkan rollout.
4. Jalankan container (`node server.js`), expose `PORT` (default 3000). Readiness/liveness memakai `GET /api/health`:
   - `200 {"status":"ok","database":"ok"}` dengan `Cache-Control: no-store` — siap menerima trafik.
   - `503 {"status":"error"}` — database tidak dapat dijangkau; keluarkan instance dari rotasi sampai pulih.
5. HSTS (`max-age=63072000; includeSubDomains; preload`) hanya dikirim pada `NODE_ENV=production`; pastikan TLS diakhiri di reverse proxy/load balancer dan `APP_URL` memakai HTTPS.
6. Header keamanan (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Frame-Options: DENY`) dikirim untuk semua route; CSP bernonce dibuat per request oleh `src/proxy.ts` untuk semua route HTML dinamis (tanpa `unsafe-eval`). Untuk static asset `_next/static` Next mengirim header keamanan dari `next.config.ts`, cache immutable.

## 4. Rollback image

1. Simpan image sebelumnya dengan tag immutable; rollback aplikasi = deploy ulang tag image sebelumnya dengan environment yang masih kompatibel.
2. Rollback tidak membatalkan migrasi database yang sudah berjalan (forward-only). Karena migrasi mengikuti expand/contract, image sebelumnya harus tetap kompatibel dengan skema saat ini; jika tidak, pulihkan dari backup/PITR ke database baru (lihat §5) sebelum menurunkan image.
3. Jangan pernah `db:push` atau menjalankan migrasi mundur manual di production.
4. Setelah rollback, verifikasi `GET /api/health` = 200 dan periksa log JSON Pino untuk lonjakan 5xx; rate limit dan sesi tetap berada di PostgreSQL.

## 5. Backup, restore, dan drill

RPO target ≤5 menit dengan PITR PostgreSQL terkelola; RTO ≤1 jam. Backup logis periodik (`pg_dump -Fc`) untuk drill dan pemulihan cepat. Restore selalu ke database **baru** terlebih dahulu, verifikasi, baru arahkan trafik.

Contoh prosedur restore (jalankan `pg_dump`/`pg_restore` dari dalam container atau host dengan `DATABASE_URL`):

```bash
# 1. Backup aktif
pg_dump "$DATABASE_URL" -Fc -f /tmp/microapp-studio-backup.dump

# 2. Buat database baru (connection database postgres)
psql "$POSTGRES_ADMIN_URL" -c 'CREATE DATABASE microapp_studio_restore OWNER microapp'

# 3. Restore ke database baru
pg_restore --no-owner -d "$RESTORE_DATABASE_URL" /tmp/microapp-studio-backup.dump

# 4. Verifikasi jumlah tabel, baris, migrasi, lalu health dengan env DATABASE_URL=$RESTORE_DATABASE_URL
psql "$RESTORE_DATABASE_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'"
```

### Hasil drill Stage 8 (2026-12-17)

- Sumber: `microapp_studio` pada container lokal `microapp-studio_db_1` (PostgreSQL 16 Alpine, host port 5433).
- Dump: `/tmp/microapp-studio-restore-drill.dump`, ukuran **20.956 byte** (`pg_dump -Fc`).
- Database tujuan: `microapp_studio_restore_drill` (baru, dibuat dengan `CREATE DATABASE ... OWNER microapp`).
- Restore: `pg_restore --no-owner` selesai tanpa error.
- Verifikasi tabel: **8** tabel basis data di database aktif dan hasil restore (`user`, `session`, `account`, `verification`, `apps`, `app_versions`, `app_records`, `rate_limits`).
- Verifikasi baris saat drill: `user` 1/1, `session` 0/0, `account` 0/0, `verification` 2/2, `apps` 1/1, `app_versions` 1/1, `app_records` 10/10, `rate_limits` 6/6 (aktif/restore); `drizzle.__drizzle_migrations` = 2.
- Health server sementara dengan `DATABASE_URL` hasil restore: `GET /api/health` → **200** `{"status":"ok","database":"ok"}`.
- Database drill dihapus setelah verifikasi (`DRILL OK`); dump lokal hanya untuk bukti drill dan tidak di-commit.

Untuk insiden produksi: hentikan trafik tulis bila perlu, pulihkan ke database baru dari backup/PITR, jalankan `npm run db:migrate` jika backup lebih lama dari migrasi terbaru, verifikasi health dan jumlah baris, lalu arahkan `DATABASE_URL`/instance ke database baru. Jangan menimpa database aktif secara langsung tanpa backup verifikasi.

## 6. Rotasi `BETTER_AUTH_SECRET`

Rotasi secret mengakhiri semua sesi yang ada (cookie Better Auth tidak lagi valid). Prosedur:

1. Buat secret acak baru minimal 32 byte (mis. `openssl rand -hex 32`), simpan di secret manager, jangan pernah commit/log.
2. Jadwalkan jendela singkat; perbarui env semua instance secara atomik, lalu restart/rolling deploy semua instance. Jangan menjalankan dua secret berbeda dalam waktu lama.
3. Untuk memastikan tidak ada sesi lama yang masih dapat dipakai, setelah semua instance memakai secret baru jalankan pembersihan sesi di database:
   ```bash
   psql "$DATABASE_URL" -c 'DELETE FROM "session";'
   ```
   Rate limit tetap memakai HMAC secret baru; baris rate limit lama otomatis kedaluwarsa dalam ≤24 jam.
4. Verifikasi `/api/health` 200, pengguna diarahkan login ulang melalui magic link, dan log tidak memuat secret.

## 7. Insiden email

- Cek `EMAIL_TRANSPORT=resend`, `EMAIL_FROM` terverifikasi, dan validitas/kuota `RESEND_API_KEY` di dashboard Resend. Jangan mencetak API key atau URL magic link ke log production.
- Kegagalan pengiriman tidak mengungkap apakah email terdaftar; Server Action tetap mengembalikan sukses seragam dan error dicatat ter-redaksi (email/token diganti `[redacted-email]`/`[redacted]`).
- Jika Resend down: pengguna dapat meminta tautan baru setelah jendela rate limit (5 email/15 menit; 20 IP/jam). Jangan mematikan rate limit; jangan mengganti ke `console`/`file` di production (validasi env menolak).
- Rotasi kunci Resend: buat kunci baru, perbarui secret manager + rolling restart, cabut kunci lama setelah instance baru sehat.
- Bila email pengguna salah/compromised: pengguna meminta magic link baru; sesi lama dapat diakhiri dengan rotasi secret atau `DELETE FROM "session" WHERE user_id = ...` setelah verifikasi.

## 8. Insiden database

- Gejala: `/api/health` 503, log `health-check` status 503, error service ter-redaksi; cek konektivitas jaringan/port, kredensial `DATABASE_URL`, dan health container PostgreSQL (`pg_isready`).
- Jangan menaikkan pool secara buta (`src/db/client.ts` max 10 per instance); hitung kapasitas PostgreSQL sebelum menambah instance web.
- Koneksi/transaksi gagal pada operasi tulis mengembalikan error pengguna yang aman dan tidak membocorkan detail internal. Untuk kegagalan database berulang, hentikan rollout instance baru, pulihkan database/PITR ke database baru (§5), verifikasi health, lalu lanjutkan.
- Kunci/blocking lama: periksa `pg_stat_activity`, `pg_locks`; migrasi memakai transaksi dan dapat dihentikan sebelum rollout. Jangan kill sesi database tanpa memeriksa dampak.
- `rate_limits` dibersihkan oportunistik (peluang 1% saat request, menghapus window >24 jam); tidak perlu cron/worker.

## 9. Observability dan penanganan error

- Log berupa JSON Pino ke stdout (satu baris per event) memuat `requestId`, `route`, `method`, `status`, `durationMs`, `level` dan `msg`. `requestId` dibuat unik per request di `src/proxy.ts`, dikirim ke klien sebagai header `x-request-id` (bukan PII) dan dipakai log request/health/public-submit/error.
- Redaksi berlapis: hook Pino menyensor kunci sensitif (`email`, `token`, `password`, `secret`, `cookie`, `authorization`, `data`/form, `ip`, header terkait) dan pola teks email/token/Bearer; `sanitizeError` membersihkan pesan/stack. Jangan menambahkan log berisi isi form mentah atau alamat IP/email mentah.
- Error boundary React (`src/app/error.tsx`, `src/app/global-error.tsx`) menampilkan ID error (`digest`) dan aksi pemulihan; `instrumentation.ts` `onRequestError` mencatat stack ter-redaksi tanpa PII untuk error request server.
- Alert yang disarankan: rasio 5xx >0,1%, p95 API >500 ms, `/api/health` 503, laju `request-error`, kegagalan migrasi, dan waktu backup/PITR terakhir.

## 10. Keamanan dan checklist rilis

- Tidak ada `dangerouslySetInnerHTML`, HTML/Markdown/JavaScript pengguna, iframe, service worker, analytics, atau script pihak ketiga. URL keluar allow-list `https:`, `mailto:`, `tel:` dan memakai `rel="noopener noreferrer nofollow"`.
- CSP per request tanpa `unsafe-eval`; HSTS production; security header global; cookie sesi `HttpOnly`, `SameSite=Lax`, `Secure` di production.
- Sebelum rilis: `npm ci`, `npm run db:migrate`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`, `npm run load:test`, Lighthouse mobile `/`, `/templates`, `/templates/intake-klien`, Impeccable detect/audit, dan drill restore terdokumentasi di `docs/quality/ACCEPTANCE.md`.
