# UI Audit Log — MicroApp Studio v4

Semua screenshot disimpan di `.impeccable/review/` (diabaikan git). Tanggal audit memakai waktu lokal host.

## Stage 2 — Sistem desain Atelier dan template

- **Tanggal:** 2026-12-17
- **Route:** `/templates` dan `/templates/intake-klien`
- **Viewport:** 1440×900 dan 390×844
- **Playbook:** `new-work` (permukaan publik baru), `critique`, `audit`
- **Screenshot diperiksa:** `.impeccable/review/stage2-templates-1440.png`, `stage2-templates-390.png`, `stage2-detail-1440.png`, `stage2-detail-390.png`
- **Critique score:** 33/40 (Good) — hierarki editorial jelas, identitas Atelier konsisten, demo hidup terasa produk; ruang kosong dan pengulangan blok demo masih bisa dirapikan pada stage berikutnya.
- **Audit score:** 18/20 (Excellent) — axe 0 critical/serious, kontras palet lolos AA, target utama ≥44px, tidak ada overflow horizontal pada 390px; temuan mekanis detector sudah diperbaiki.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `http://localhost:3210/templates` dan `http://localhost:3210/templates/intake-klien` → `[]` (exit 0). Catatan lingkungan: port 3000 dipegang proses `next-server` proyek lain yang tidak terkait sehingga server produksi lokal untuk audit dijalankan di port 3210; server dihentikan setelah audit.
- **PRD conflict:** tidak ada. Token dan tema mengikuti PRD §4 tanpa perubahan.

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan |
|---|---|---|---|
| S2-01 | P2 | Detector URL: `nested-cards` pada panel demo yang membungkus callout/form/tabel di dalam kartu ber-border. | Panel demo dibuat plate datar dengan aturan atas/bawah tanpa border+background kartu; label demo dipisahkan sebagai bar tipis. Detector URL kembali `[]`. |
| S2-02 | P2 | Detector URL: `first-viewport-column-overflow` pada entri galeri dua kolom yang membuat satu kolom jauh lebih tinggi dari sibling. | Entri galeri disusun vertikal editorial: teks maksimal 65ch lalu plate demo lebar penuh. Detector URL kembali `[]`. |
| S2-03 | P2 | Prefetch `next/link` ke route yang belum ada (`/login`, `/studio/new`, `/`) menghasilkan request 404 menggantung sehingga tooling `networkidle` timeout. | `Link` primitive mematikan prefetch bawaan secara default; navigasi tetap SSR dan dapat di-override per pemakaian. |
| S2-04 | P2 | Nested `<article>` ganda antara entri galeri dan `AppRenderer`, serta selector e2e ambigu karena heading demo. | Wrapper `AppRenderer` memakai `<div>` netral; e2e menargetkan entry/heading utama secara spesifik. |
| S2-05 | P3 | Label field wajib sebelumnya menambahkan teks tersembunyi ke accessible name sehingga query label menjadi tidak persis. | Indikator wajib mengandalkan atribut native `required`; label tetap ringkas. |

### Verifikasi pemeriksaan

- `npm run test` — 6 file, 74 test lulus (dokumen, template, renderer, primitif, token desain, env).
- `npm run test:e2e` — 8 test Chromium lulus (template desktop/mobile, CTA `next`, demo lokal tanpa request tulis/origin eksternal, 404 slug asing, axe 1440/390).
- `npm run typecheck`, `npm run lint`, `npm run build` — lulus.
- Rute publik selalu Lacquer; demo publik berjalan lokal tanpa menulis database.

## Stage 3 — Akun magic link dan manajemen aplikasi Studio

- **Tanggal:** 2026-12-17
- **Route:** `/login`, `/studio`, `/studio/new`, `/studio/[appId]` (editor awal), `/studio/[appId]/settings`, `/settings`
- **Viewport:** 1440×900 dan 390×844
- **Playbook:** `critique` dan `audit` untuk permukaan Operate baru
- **Screenshot diperiksa:** `.impeccable/review/stage3-login-1440.png`, `stage3-login-390.png`, `stage3-studio-1440.png`, `stage3-studio-390.png`, `stage3-studio-new-1440.png`, `stage3-studio-new-390.png`, `stage3-settings-1440.png`, `stage3-settings-390.png`, `stage3-editor-1440.png`, `stage3-editor-390.png`
- **Critique score:** 32/40 (Good) — hierarki editorial dan struktur Studio konsisten dengan Atelier Editorial; form dan pengaturan mudah dipindai; presentasi kartu template masih fungsional-editorial dan dapat disederhanakan pada polish berikutnya.
- **Audit score:** 18/20 (Excellent) — axe 0 critical/serious pada `/login`, `/studio`, `/studio/new`, `/settings`, dan editor awal di 1440/390; kontras AA; target ≥44px; tidak ada overflow horizontal; fokus terlihat.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `http://localhost:3210/login` (viewport default dan 390×844) → `[]` (exit 0). Catatan lingkungan: port 3000 tetap dipegang proses `next-server` proyek lain; server produksi lokal dijalankan di 3210. Rute Studio terautentikasi diverifikasi dengan axe/e2e dan screenshot; detector URL tidak memiliki opsi autentikasi, detector source mencakup seluruh kode route tersebut.
- **PRD conflict:** tidak ada. Tema Studio `system`/`paper`/`lacquer` mengikuti PRD §4 dan preferensi disimpan di database melalui field Better Auth `studioTheme` serta cookie `studio-theme`.

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan |
|---|---|---|---|
| S3-01 | P2 | Pada 390px, judul halaman H1 dan heading blok H2 di preview `AppRenderer` sama-sama 32px sehingga hierarki visual melemah. | Skala mobile H2 diturunkan ke 24/32 dan H3 ke 18/28; screenshot editor 390 diperbarui dan diperiksa ulang. |
| S3-02 | P2 | Label field wajib di form login/studio sempat berpotensi menyertakan teks tersembunyi ke accessible name. | Indikator wajib memakai atribut native `required`; accessible name tetap bersih dan axe lulus. |
| S3-03 | P3 | Tombol aksi utama pada layar kosong `/studio` bersaing dengan CTA header. | Empty state memakai satu aksi utama yang jelas dan header tetap ringkas; hierarki tetap satu aksi utama per layar. |

### Verifikasi pemeriksaan

- Unit + integration: 13 file, 107 test lulus (env, dokumen, template, renderer, primitif, token, safe-next, email transport, auth magic link, rate limit PostgreSQL, aplikasi/draft/kuota, ownership, akun).
- E2E: 17 test Chromium lulus (auth gate dan redirect `next`, login magic link via `file` outbox, atribut cookie sesi, sign out, tautan bekas menampilkan pesan invalid, buat dari template dan kosong, reload draft, rename/tema/hapus aplikasi, profil/tema/System color scheme/hapus akun, axe 1440/390).
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:migrate` — lulus.
- Katalog/template publik tetap Lacquer; Studio dan editor awal mengikuti tema Studio; preview tidak menulis DB.
