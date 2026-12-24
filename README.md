# MicroApp Studio

MicroApp Studio adalah studio web cloud-first untuk menyusun, mengkustomisasi, menerbitkan, dan menjalankan micro-app (formulir pengumpul data, booking, pesanan, survei, direktori) di atas **kanvas komponen responsif hibrida** — tanpa kode, dengan light mode default dan opsi dark/system.

## Dokumen kanonik

- [PRD v5.0](docs/PRD.md) — spesifikasi produk, model dokumen V2, katalog komponen, arsitektur, keamanan, NFR, dan acceptance matrix.
- [PRODUCT.md](PRODUCT.md) — prinsip produk, persona, dan alur utama v5.
- [DESIGN.md](DESIGN.md) — sistem visual light-first, token 3 lapis, layout IDE kanvas, dan 30 komponen.
- [AGENTS.md](AGENTS.md) — aturan kerja, larangan, boundary, dan gate verifikasi.
- [Operations](docs/OPERATIONS.md) — deploy, migrasi, reverse proxy/IP rate limit, backup/restore, dan insiden.
- [Audit Temuan Pra-v5](docs/quality/AUDIT-V5.md) — temuan keamanan/UX/token nyata yang diperbaiki dalam transisi v4→v5.

## Status

Rilis historis **v4.0.0** bertag `v4.0.0` (Atelier terbatas 7 blok, tanpa kanvas bebas) sudah selesai dan diarsipkan. Pekerjaan aktif berada pada branch `feat/v5-canvas-studio` (PRD v5.0: kanvas komponen penuh, light default, token 3 lapis; working tree belum di-commit/di-tag).

Status gate kandidat rilis v5 (2026-12-24, terverifikasi pada working tree): `typecheck` dan `lint` lulus; **33 file / 245 test** Vitest lulus; build produksi lulus dengan budget JS manifest lulus (editor 315,4 KB upper-bound; halaman publik 177,4–178,1 KB); **69 test E2E Chromium** lulus (termasuk axe 0 critical/serious, kanvas interaktif, privasi HTML/RSC publik); load test 30 detik lulus (GET 600 req p99 164 ms, POST 150 req p99 125 ms, 0 error/5xx); image container standalone lulus build, migrasi di dalam image idempoten, dan `/api/health` 200. Rincian bukti, angka per route, dan keterbatasan ada di [Bukti Verifikasi v5](docs/quality/ACCEPTANCE.md#bukti-verifikasi-v5--kanvas-komponen-responsif-featv5-canvas-studio).

## Menjalankan lokal

Prasyarat: Node 24, npm, Docker/Podman Compose (PostgreSQL 16).

```bash
cp .env.example .env    # isi BETTER_AUTH_SECRET >= 32 karakter; port DB default 5433
docker compose up -d db
npm ci
npm run db:migrate      # scripts/migrate.mjs memakai driver drizzle migrator
npm run db:seed         # opsional: buat akun bawaan demo@microapp.test / DemoStudio123 (khusus lokal)
npm run dev
```

Buka `http://localhost:3000`. Masuk dengan akun bawaan **`demo@microapp.test` / `DemoStudio123`** (dapat diubah lewat `SEED_EMAIL`, `SEED_PASSWORD`, `SEED_NAME`), atau daftar akun baru di tab **Daftar** pada `/login`. Opsi magic link tetap tersedia; dengan `EMAIL_TRANSPORT=console`, tautan masuk tercetak di terminal server. `db:seed` bersifat idempoten dan menolak berjalan di production kecuali `SEED_ALLOW_PRODUCTION=1` diset secara eksplisit.

## Gate verifikasi

```bash
npm run typecheck
npm run lint
npm run test              # Vitest unit + integration + security (memakai DB *_test di .env.test)
npm run build
E2E_PORT=3210 npm run test:e2e   # bila port 3000 dipakai server dev; hentikan server dev sebelum gate build bila berbagi .next
npm run load:test
```

Stack: Next.js 16 App Router, React 19, TypeScript strict, PostgreSQL 16 + Drizzle ORM, Better Auth (email + kata sandi dan magic link), Zod, CSS Modules + CSS custom properties (3 lapis token), `@dnd-kit` dan `lucide-react` untuk kanvas, Pino logging ter-redaksi. Tanpa Tailwind, iframe, user HTML/JS, atau layanan tambahan.

Lisensi Apache-2.0, lihat [LICENSE](LICENSE).
