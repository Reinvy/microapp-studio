# AGENTS — MicroApp Studio v5

## Sumber kebenaran

- [docs/PRD.md](docs/PRD.md) (**PRD v5.0**) adalah spesifikasi produk dan sumber kebenaran utama.
- [PRODUCT.md](PRODUCT.md) dan [DESIGN.md](DESIGN.md) merinci prinsip produk, model kanvas, dan sistem desain di bawah PRD v5.
- [docs/EXECUTION-PROMPT.md](docs/EXECUTION-PROMPT.md) kini bersifat **arsip historis v4** — dilarang menjalankannya ulang karena mengandung instruksi menghapus ulang repo, branch `rewrite/v4`, dan tag `v4.0.0` yang sudah ada.
- File `/PRD.MD` di luar direktori repo hanya pointer ke `docs/PRD.md` dan tidak boleh memuat requirement yang berbeda.
- Dokumen kualitas di `docs/quality/ACCEPTANCE.md` dan `docs/quality/UI-AUDIT.md` berlabel v4 adalah catatan historis rilis `v4.0.0` (commit `71608fe`), bukan bukti otomatis untuk v5. Klaim lulus v5 hanya sah bila gate dijalankan pada kode v5 yang sedang diuji.

## Prinsip produk v5 yang mengikat

- **Kanvas komponen responsif hibrida**: pengguna dapat drag-and-drop, resize, mengatur susunan container bersarang, posisi bebas x/y per komponen, multi-select, copy/paste, serta override tampilan per breakpoint (`mobile` dasar, `tablet` ≥768 px container, `desktop` ≥1024 px container).
- **Light mode default di seluruh permukaan** (landing, login, template, legal, Studio, editor, dan dokumen aplikasi baru). Preferensi tampilan `light`/`dark`/`system` tetap tersedia; `system` mengikuti `prefers-color-scheme`. Preferensi Studio di-resolve dari database pada SSR (cookie legacy `studio-theme` tidak mengalahkan DB).
- **Kustomisasi visual penuh melalui skema terstruktur**: warna token atau hex `#RRGGBB`, tipografi dari keluarga font terkurasi, jarak, ukuran, radius, border, shadow, layout flex/grid, state hover, binding data, dan override tema aplikasi.
- **Aksesibilitas & responsif**: setiap aksi drag/resize/urut memiliki alternatif tombol/field numerik/keyboard (WCAG 2.2 AA termasuk 2.5.7 Dragging Movements). Kompabilitas mundur wajib: dokumen dan snapshot `app_versions` V1 tetap dapat dibaca lewat migrasi murni `V1 → V2` di memori tanpa mengubah baris `app_versions` yang immutable.

## Larangan (tetap berlaku penuh)

- Dilarang menghidupkan Rust/WASM, Tailwind, claymorphism, SQLite/OPFS, iframe/MUIP, `.mapp`, mode tanpa akun, service worker/PWA offline, Redis/queue/worker, atau object storage.
- Dilarang `any`, `@ts-ignore`, atau `eslint-disable` tanpa alasan eksplisit (repo config memblokir `any`/`ts-ignore`).
- Dilarang `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `<iframe>` pada aplikasi publik, HTML pengguna, Markdown tereksekusi, string CSS bebas (`css` textarea), atau JavaScript pengguna.
- URL tautan hanya skema `https:`, `mailto:`, `tel:` valid. URL gambar komponen hanya `https:` valid (atau preset SVG lokal di `public/illustrations/`). Tidak ada fetch server ke URL input pengguna (anti-SSRF).
- Jangan menaruh teks UI literal Bahasa Indonesia di komponen; gunakan kamus terketik `src/lib/copy.ts` dan modul domain `src/lib/copy/*`.
- CSS Modules wajib memakai `var(--token)` dari `src/styles/tokens.css` (tanpa hex/rgb/hsl mentah di `.module.css`) dan semua `styles.foo` harus merujuk class yang benar-benar ada di file CSS module terkait.
- Boundary modul: komponen klien/primitif tidak mengimpor DB, modul server, `next/headers`, Better Auth, atau wrapper server internal; komponen UI tidak mengimpor modul server; service menerima `ownerId` eksplisit dan memfilter kepemilikan dengan respons `NOT_FOUND` (bukan 403).

## Dependency yang diizinkan

Dependency inti tercantum di `package.json` (Next 16, React 19, Drizzle ORM + postgres, Better Auth, Zod, Pino, uuid, Fontsource, serta **`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` untuk interaksi kanvas dan `lucide-react` untuk ikon vektor**). Dev/test: Vitest, Testing Library, jsdom, Playwright + axe, autocannon, TypeScript, ESLint. Jangan menambah Tailwind, state framework eksternal, atau library komponen UI pihak ketiga. Impor ikon `lucide-react` harus named import statis agar tree-shaking optimal.

## Skema database & privasi runtime publik

- Delapan tabel: Better Auth (`user`, `session`, `account`, `verification`) + produk (`apps`, `app_versions`, `app_records`, `rate_limits`). `user.studio_theme` default `'light'` (`'light'|'dark'|'system'`). `app_records.version_id` **nullable** (rekaman manual sebelum publish memiliki `version_id = NULL`, tidak boleh lagi membuat baris `app_versions` versi 0).
- **Privasi `publicRead` adalah kontrol akses runtime, bukan hanya lint publish**: query data publik hanya untuk komponen data di halaman aktif yang mereferensikan koleksi `publicRead: true`, dengan `LIMIT` SQL per komponen, dan proyeksi kolom sebelum dikirim ke komponen klien. Rekaman koleksi privat tidak boleh pernah ikut ter-serialisasi ke HTML/payload RSC publik.
- Migrasi produksi dijalankan lewat `npm run db:migrate` (`scripts/migrate.mjs`). Dilarang `db:push` di production.

## Gate dan perintah verifikasi

Jalankan dari root repo (`microapp-studio/`):

```bash
docker compose up -d db
npm ci
npm run db:migrate
npm run typecheck
npm run lint
npm run test
npm run build
E2E_PORT=3210 npm run test:e2e   # atau hentikan server dev di port 3000 terlebih dahulu
npm run load:test
```

- `npm run test` (Vitest unit + integration + security) menggunakan `DATABASE_URL` database berakhiran `_test` dari `.env.test` (PostgreSQL 16 di port 5433). Jangan pernah mengarahkan test ke database development.
- `npm run test:e2e` menjalankan Playwright terhadap `next start` hasil build produksi segar (`reuseExistingServer: false`) dengan database `_test` yang di-reset oleh `globalSetup`.
- Jangan mengklaim gate, skor Lighthouse, screenshot, atau test lulus sebelum benar-benar dijalankan dan hasilnya dicatat.

## Git, commit, dan push

- Branch pengembangan v5 saat ini: `feat/v5-canvas-studio` (cabang dari `rewrite/v4` pada tag `v4.0.0`).
- **Jangan commit, push, membuat branch baru, atau membuat tag rilis kecuali pengguna memintanya secara eksplisit.** Tidak ada push otomatis per stage.
