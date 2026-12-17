# MicroApp Studio

MicroApp Studio adalah studio web cloud-first untuk menyusun, menerbitkan, dan menjalankan micro-app pengumpul data dan direktori dari blok terkurasi — tanpa kode, tanpa kanvas bebas, dan tanpa server milik pengguna.

## Dokumen kanonik

- [PRD v4.0](docs/PRD.md) — spesifikasi produk, arsitektur, model data, keamanan, NFR, dan acceptance matrix.
- [Execution Prompt](docs/EXECUTION-PROMPT.md) — urutan eksekusi Stage 1–9 dengan gate, commit, dan push.
- [Operations](docs/OPERATIONS.md) — deploy, rollback image, backup/restore drill, rotasi secret, dan insiden email/database.
- [Acceptance](docs/quality/ACCEPTANCE.md) — matriks hasil semua FR-* dan NFR-* beserta bukti uji, commit, dan hasil aktual.
- [UI Audit Log](docs/quality/UI-AUDIT.md) — audit desain, aksesibilitas, responsif, dan temuan Impeccable per stage.

## Status

Status: **rilis v4.0.0 — terverifikasi dan diberi tag `v4.0.0`** (2026-12-17).

Implementasi lengkap v4 berjalan di satu aplikasi Next.js 16 App Router + React 19 + TypeScript strict di root repo, dengan PostgreSQL 16 + Drizzle ORM, Better Auth magic link, enam template terkurasi, editor terbatas tujuh blok dengan pratinjau hidup, publikasi berversi dan runtime publik, manajemen rekaman + ekspor CSV aman, landing dan halaman legal ber-SEO, SSR, CSP per-request, security header production, logging Pino ter-redaksi, serta runbook operasional.

Verifikasi final setelah clean install (`npm ci`): `npm run db:migrate`, `typecheck`, `lint`, `npm run test` (28 file, 181 test), `npm run build`, `npm run test:e2e` (59 test), `npm run load:test` (0 5xx, p95 ≤500 ms), Lighthouse mobile 100/100 untuk performance/accessibility pada `/`, `/templates`, dan `/templates/intake-klien`, audit axe 0 critical/serious pada 1440/390, detector Impeccable source/URL `[]`, restore drill `pg_dump` → `pg_restore` → `/api/health` 200, dan smoke Chromium/Firefox/WebKit (catatan perangkat iOS fisik ada di `docs/quality/UI-AUDIT.md`). Detail lengkap ada di [Acceptance](docs/quality/ACCEPTANCE.md) dan [UI Audit Log](docs/quality/UI-AUDIT.md).

Lisensi Apache-2.0, lihat [LICENSE](LICENSE).
