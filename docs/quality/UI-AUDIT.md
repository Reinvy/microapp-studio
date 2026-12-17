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
