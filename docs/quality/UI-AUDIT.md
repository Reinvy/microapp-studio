> **ARSIP HISTORIS v4.0.0 — BUKAN BUKTI UNTUK v5.**
> Dokumen di bawah ini mencatat verifikasi pada tag `v4.0.0` (commit `71608fe`, 2026-12-17) untuk spesifikasi v4 (tanpa kanvas bebas, default tema Studio `system`, public Lacquer). Sebagian skor/klaimnya telah dikoreksi oleh audit menyeluruh menjelang v5 (lihat [AUDIT-V5.md](AUDIT-V5.md)): misalnya P0 kebocoran rekaman privat ke payload RSC, bypass rate limit magic link via endpoint HTTP Better Auth, variabel CSS tak terdefinisi, nama font Geist yang salah, preview 390 px tidak responsif, CTA template untuk user login, dan tombol hapus yang aktif sebelum cocok. Hasil gate untuk kode v5 dicatat di bagian **Bukti Verifikasi v5** yang diisi hanya setelah gate benar-benar dijalankan.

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

## Stage 4 — Editor penuh dan pratinjau hidup

- **Tanggal:** 2026-12-17
- **Route:** `/studio/[appId]` (editor), Sheet Kelola koleksi, mode Pratinjau, Sheet review Terbitkan
- **Viewport:** 1440×900, 768×1024, dan 390×844 (mulai 768–1199 panel samping menjadi Sheet; di bawah 768 bottom tab `Struktur`, `Tambah`, `Atur`)
- **Playbook:** `critique` dan `audit` untuk permukaan Operate editor
- **Screenshot diperiksa:** `.impeccable/review/stage4-editor-1440.png`, `stage4-editor-768.png`, `stage4-editor-390.png`, `stage4-collections-1440.png`, `stage4-preview-1440.png`, `stage4-review-1440.png` (plus `stage4-initial-*`, `stage4-block-1440.png` untuk smoke awal)
- **Critique score:** 31/40 (Good) — panel kiri/kanan 240/320 px, stage pratinjau, Sheet, dan bottom tab mengikuti hierarki Atelier Editorial; temuan utama adalah keterbacaan judul di panel kiri yang langsung diperbaiki. Status simpan, toggle perangkat, dan aksi publikasi tetap satu baris logis di desktop dan melipat rapi di 390 px.
- **Audit score:** 18/20 (Excellent) — axe 0 critical/serious di editor 1440/768/390 (termasuk panel `Atur` terbuka di tablet); target sentuh ≥44 px; field Inspector berlabel; fokus error pertama review terverifikasi; tidak ada overflow horizontal halaman di 390 px.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `npx impeccable@latest detect --json http://localhost:3210/studio/01a28367-5f13-70c0-b8c7-db6cbd45eff1` (app ID dibuat e2e) → `[]` (exit 0). Karena detector URL tidak memiliki opsi cookie sesi, request tanpa sesi diarahkan ke `/login`; seluruh permukaan editor terautentikasi diverifikasi dengan axe Playwright, screenshot, dan detector source. Port 3000 tetap dipegang proses proyek lain; server lokal dijalankan di 3210.
- **PRD conflict:** tidak ada. Inspector hanya schema-only (tanpa color/font picker, input px, CSS, atau layout bebas); pratinjau tidak menulis `app_records`; tidak ada drag-and-drop.

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan |
|---|---|---|---|
| S4-01 | P2 | Di panel Struktur 240 px, judul halaman dan blok terpotong menjadi “Ha…” karena tiga tombol aksi 44 px berbagi baris yang sama dengan judul. | Tombol naik/turun/hapus dipindah ke baris aksi di bawah judul (`EditorStructure.module.css`); judul dan ringkasan blok kini terbaca utuh tanpa mengurangi target sentuh. Screenshot 1440/768/390 diperiksa ulang. |
| S4-02 | P3 | Di 390 px top bar melipat menjadi beberapa baris sehingga area atas lebih tinggi sebelum stage. | Dipertahankan: semua kontrol (nama inline, status, toggle 390/1280, Pratinjau, Terbitkan) tetap terlihat tanpa overflow horizontal dan setiap target ≥44 px; stage tetap penuh lebar layar. |
| S4-03 | P3 | Ringkasan blok di panel kiri memotong teks konten panjang dengan elipsis. | Dipertahankan agar daftar blok tetap dapat dipindai; teks lengkap tetap tersedia di stage dan Inspector, dan accessible label tombol memakai ringkasan yang sama. |

### Verifikasi pemeriksaan

- Unit + integration: 15 file, 129 test lulus (termasuk `tests/unit/history.test.ts` batas 50 langkah/reset/selection, `tests/unit/editor-validation.test.ts` invariant path, batas 8 halaman/40 blok/12 bidang, referensi rusak, serta integration draft revision/409).
- E2E: 28 test Chromium lulus — shell responsif 1440/768/390, edit nama inline, toggle perangkat 390/1280, halaman CRUD/reorder/path, tujuh tipe blok + Inspector schema-only + inline delete, Sheet koleksi CRUD/publicRead/referensi, debounce autosave, konflik + Muat versi terbaru, retry 1/2/4/8 detik + Coba lagi, pratinjau lokal tanpa `app_records`, review validasi + fokus error pertama + flush sebelum review, shortcut undo/redo/Ctrl+S, reduced motion, axe editor 1440/768/390.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:migrate` — lulus.
- Preview mode tidak menulis jaringan/DB; screenshot dan detector source bersih.

## Stage 5 — Publikasi berversi, runtime publik, dan kiriman

- **Tanggal:** 2026-12-17
- **Route:** `/a/intake-klien-demo`, `/a/intake-klien-demo/langkah-berikutnya`, `/studio/[appId]/versions`, dan Sheet review publish sukses di `/studio/[appId]`
- **Viewport:** 1440×900 dan 390×844 (public runtime serta halaman versi)
- **Playbook:** `critique` dan `audit` untuk halaman publik `/a/**` dan versi aplikasi
- **Screenshot diperiksa:** `.impeccable/review/stage5-public-1440.png`, `stage5-public-390.png`, `stage5-versions-1440.png`, `stage5-versions-390.png`, `stage5-publish-result-1440.png`
- **Critique score:** 32/40 (Good) — runtime publik mengikuti tema dokumen terbit (Paper pada template Intake Klien), tipografi editorial, form satu kolom, callout informatif, dan footer atribusi tenang; halaman versi memakai hierarki editorial Studio dengan aksi konfirmasi yang jelas. Review sukses menampilkan URL, Salin, Buka aplikasi, dan tautan Lihat versi tanpa bersaing dengan satu CTA utama.
- **Audit score:** 18/20 (Excellent) — axe 0 critical/serious pada halaman publik utama, subhalaman, dan halaman versi di 1440/390; error field memiliki `aria-describedby` dan fokus pertama; tombol submit disabled saat pending; atribusi menaut ke `/`; tidak ada email pemilik di DOM publik; `X-Robots-Tag: noindex, nofollow` dan meta robots terkirim.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `npx impeccable@latest detect --json http://localhost:3210/a/intake-klien-demo` → `[]` (exit 0) terhadap `next start` produksi lokal dengan DB test; header `X-Robots-Tag: noindex, nofollow` dan status 200 diverifikasi. Port 3000 tetap dipegang proses proyek lain; halaman versi terautentikasi diverifikasi lewat axe Playwright, screenshot, detector source, dan curl/e2e.
- **PRD conflict:** tidak ada. `/a/**` hanya merender `published_version_id` untuk status `published`; draft/unpublish/path asing 404; slug immutable setelah publish pertama; form publik memvalidasi ulang dari versi terbit dan mengikat rekaman ke `version_id` + koleksi blok form; tema publik mengikuti dokumen, bukan preferensi Studio.

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan / keputusan |
|---|---|---|---|
| S5-01 | P3 | Input tanggal native menampilkan placeholder locale browser (`mm/dd/yyyy`) pada Chromium, sementara nilai tersimpan tetap ISO `YYYY-MM-DD`. | Dipertahankan sebagai kontrol tanggal native yang aksesibel; validasi server menolak format/ tanggal tidak valid dengan pesan Indonesia. |
| S5-02 | P3 | Daftar versi dengan satu versi menyisakan ruang kosong besar di bawah daftar. | Dipertahankan sesuai ritme editorial Atelier; hierarki judul, badge “Terbit saat ini”, metadata mono, dan aksi konfirmasi tetap jelas di desktop/mobile. |
| S5-03 | P3 | Baris aksi Sheet sukses publikasi mencampur dua tombol dan satu tautan teks. | Dipertahankan karena aksi berbeda (Salin, Buka aplikasi di tab baru, Lihat versi) memiliki affordance dan target 44 px yang jelas; tidak ada aksi utama ganda. |

### Verifikasi pemeriksaan

- Unit + integration: 19 file, 150 test lulus (termasuk `tests/unit/slug.test.ts`, `tests/unit/fields.test.ts`, `tests/integration/publish-versions.test.ts`, `tests/integration/records-quota.test.ts`, dan `tests/integration/rate-limit.test.ts`).
- E2E: 32 test Chromium lulus — publish review dengan slug editable/read-only, peringatan `publicRead`, loading, hasil URL + Salin + Buka aplikasi, navigasi `/a/intake-klien-demo` dan subhalaman, validasi form + submit tanpa reload, honeypot/ikatan rekaman, versi/restore/unpublish 404, serta axe publik + versi 1440/390.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:migrate` — lulus.
- Fixture e2e mempublikasikan aplikasi dengan slug `intake-klien-demo`; halaman publik tidak memuat data pemilik.

## Stage 6 — Manajemen rekaman dan ekspor CSV

- **Tanggal:** 2026-12-17
- **Route:** `/studio/[appId]/data` (tab koleksi, pencarian, tabel desktop/daftar kartu mobile, Sheet detail, Sheet tambah/ubah), `GET /api/apps/[appId]/export/[collectionKey]`
- **Viewport:** 1440×900 dan 390×844
- **Playbook:** `critique` dan `audit` untuk permukaan Operate data
- **Screenshot diperiksa:** `.impeccable/review/stage6-data-1440.png`, `stage6-data-390.png`, `stage6-data-detail-1440.png`, `stage6-data-form-390.png`
- **Critique score:** 32/40 (Good) — halaman data mengikuti ritme editorial Studio: judul display, tab koleksi bergaris, toolbar cari/ekspor, tabel desktop yang dapat digulir horizontal di dalam wrapper, daftar kartu editorial di mobile, dan Sheet detail/form yang tenang. Aksi tambah memakai satu CTA utama; hapus selalu lewat konfirmasi inline di Sheet detail.
- **Audit score:** 18/20 (Excellent) — axe 0 critical/serious pada halaman data 1440/390; tabel memakai header scope dan label, daftar mobile memakai label, field form berlabel dengan error per bidang, fokus Sheet native, tombol 44 px, tanpa overflow horizontal halaman di 390; CSV diunduh dengan header `text/csv; charset=utf-8` dan nama file aman.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `npx impeccable@latest detect --json http://localhost:3210/studio/01a28388-cf57-7215-94f9-30870c1e44c7/data` (APP_ID dari capture e2e Stage 6, DB test) → `[]` (exit 0). Detector URL tanpa cookie sesi mengikuti redirect `/login`; halaman data terautentikasi diverifikasi dengan axe Playwright, screenshot, e2e CRUD/unduhan, dan detector source. Port 3000 tetap dipegang proses proyek lain; server lokal dijalankan di 3210.
- **PRD conflict:** tidak ada. Validasi memakai dokumen versi terbit saat ini bila published atau draft bila belum pernah terbit; kuota 5.000/aplikasi dan 20.000/akun dicek di server; CSV memakai BOM UTF-8, CRLF RFC 4180, prefix `'` untuk sel formula, dan streaming.

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan / keputusan |
|---|---|---|---|
| S6-01 | P2 | Judul kartu mobile memakai bidang pertama apa adanya; bila bidang pertama opsional dan kosong, kartu menampilkan placeholder kosong sebagai judul. | Ditambahkan `recordHeadline` di `RecordsManager.client.tsx`: memilih nilai terisi pertama dari urutan bidang, dengan fallback waktu dibuat; e2e mobile dan screenshot 390 diperiksa ulang. |
| S6-02 | P3 | Input tanggal native menampilkan placeholder locale browser (`mm/dd/yyyy`) sementara nilai divalidasi dan disimpan ISO `YYYY-MM-DD`. | Dipertahankan sebagai kontrol tanggal native yang aksesibel; validasi server menolak format/tanggal tidak valid dengan pesan Indonesia. |
| S6-03 | P3 | Tabel desktop dengan tujuh bidang lebar dan mengandalkan scroll horizontal di dalam wrapper tabel. | Dipertahankan; scroll dibatasi di wrapper sehingga halaman tidak overflow, sementara mobile memakai daftar kartu yang menampilkan semua bidang. |

### Verifikasi pemeriksaan

- Unit + integration: 21 file, 159 test lulus (termasuk `tests/unit/csv.test.ts` escaping/BOM/CRLF/formula/filename, `tests/integration/csv-export.test.ts` streaming/kepemilikan/koleksi kosong, `tests/integration/records-quota.test.ts` CRUD manual, pencarian ILIKE, paginasi 50, isolasi, validasi versi terbit vs draft, kuota 5.000/20.000).
- E2E: 34 test Chromium lulus — tambah/edit/hapus rekaman, validasi per bidang, pencarian case-insensitive + hapus pencarian, Sheet detail, kartu mobile 390, paginasi 50 (55 rekaman), unduhan CSV + header/filename/BOM/CRLF/formula, serta axe halaman data 1440/390.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:migrate` — lulus.
- Route ekspor memerlukan sesi + kepemilikan; data terisolasi per pemilik.

## Stage 7 — Landing publik, halaman legal, SEO, dan error

- **Tanggal:** 2026-12-17
- **Route:** `/`, `/privacy`, `/terms`, `/templates`, `/templates/[slug]`, `not-found`, `error`, dan `global-error`
- **Viewport:** 1440×900 dan 390×844
- **Playbook:** `new-work` untuk landing/legal, `critique` (dua asesmen: landing dan template), serta `audit` untuk landing dan halaman template
- **Screenshot diperiksa:** `.impeccable/review/stage7-landing-1440.png`, `stage7-landing-390.png`, `stage7-templates-1440.png`, `stage7-templates-390.png`, `stage7-template-detail-1440.png`, `stage7-template-detail-390.png`, `stage7-privacy-1440.png`, `stage7-privacy-390.png`, `stage7-terms-1440.png`, `stage7-notfound-1440.png`, `stage7-notfound-390.png`
- **Critique score:** landing 35/40 (Excellent) — hero 5/7 dengan H1 “Aplikasi kecil. Dikerjakan serius.”, plate hidup tiga template, urutan lima section editorial, indeks template berbentuk daftar/bukan grid kartu ikon, dan penutup CTA jelas; template 33/40 (Good) — galeri dan detail mempertahankan grid editorial, metadata mono, demo hidup per template, dan CTA tunggal yang konsisten dengan landing.
- **Audit score:** landing 19/20 (Excellent), template 18/20 (Excellent) — axe 0 critical/serious untuk `/`, `/templates`, `/templates/[slug]`, `/privacy`, `/terms` di 1440/390; navigasi keyboard dan tab plate berfungsi; tidak ada overflow horizontal; tidak ada tautan mati internal; tidak ada gambar/script pihak ketiga atau klaim fiktif.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `http://localhost:3210/` dan `http://localhost:3210/privacy` terhadap `next start` produksi lokal → `[]` (exit 0). Port 3000 tetap dipegang proses proyek lain; server lokal dijalankan di 3210.
- **PRD conflict:** tidak ada. Landing dan halaman legal selalu tema Lacquer, SSR, memuat `SUPPORT_EMAIL`, dan menyatakan keterbatasan faktual. `/a/**` noindex via header + meta; `robots.txt` melarang `/studio`, `/api`, `/a`; sitemap tepat memuat 10 URL indexable.
- **Lighthouse mobile (PRD §12):** `/` performance 100 / accessibility 100 (LCP 0,9 s, CLS 0, TBT 50 ms); `/templates` 100 / 100 (LCP 0,9 s, CLS 0, TBT 50 ms); `/templates/intake-klien` 100 / 100 (LCP 0,9 s, CLS 0, TBT 60 ms). Laporan di `/tmp/microapp-lighthouse-home.json`, `/tmp/microapp-lighthouse-templates.json`, `/tmp/microapp-lighthouse-template-detail.json`.
- **Budget JS:** lihat `docs/quality/ACCEPTANCE.md` — JS rute gzip landing 6,6 KB (≤160), aplikasi publik 9,1 KB (≤110), editor 57,3 KB (≤220); baseline runtime bersama Next 16/React 19 dicatat terpisah.

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan / keputusan |
|---|---|---|---|
| S7-01 | P2 | Aturan mobile untuk CTA hero dan penutup menargetkan kelas modul `.link` yang tidak ada pada anchor, sehingga CTA tidak melebar penuh di 390 px. | Selektor diubah menjadi `.heroActions a, .closingActions a { width: 100% }` di `landing.module.css`; screenshot 390 dan e2e overflow diperiksa ulang. |
| S7-02 | P2 | `robots.txt` dan `sitemap.xml` ter-generate statis saat build dengan `APP_URL` build-time, sehingga URL sitemap bisa tidak sesuai origin runtime. | Keduanya diberi `export const dynamic = 'force-dynamic'` sehingga membaca `APP_URL` saat request; e2e memverifikasi origin 3210 dan tepat 10 URL. |
| S7-03 | P3 | Galeri `/templates` menampilkan enam demo hidup sekaligus sehingga halaman panjang. | Dipertahankan karena PRD mewajibkan demo hidup pada galeri; separator editorial dan ritme antarentri dipertahankan, detail memiliki CTA tunggal. |
| S7-04 | P3 | Input tanggal native menampilkan placeholder locale browser (`mm/dd/yyyy`). | Dipertahankan; data dan validasi server tetap ISO `YYYY-MM-DD` dengan pesan Indonesia. |

### Verifikasi pemeriksaan

- Unit + integration: 21 file, 159 test lulus (tidak berubah dari Stage 6).
- E2E: 53 test Chromium lulus — termasuk `tests/e2e/landing.spec.ts` (SSR hero/CTA, urutan section, tab plate + submit demo tanpa POST, mobile 390, tautan mati), `tests/e2e/seo.spec.ts` (metadata unik, canonical absolut, OG tanpa gambar eksternal, robots, sitemap 10 URL, legal `SUPPORT_EMAIL`, noindex `/a/**`), `tests/e2e/errors.spec.ts` (404 Indonesia untuk route asing/legacy/template asing, error boundary ID + pemulihan), dan axe seluruh route publik di 1440/390.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:migrate` — lulus.
- Tidak ada tautan mati internal dari `/`, `/templates`, `/templates/intake-klien`, `/privacy`, `/terms`.

## Stage 8 — Hardening keamanan, loading/error state, fokus, zoom, dan reduced motion

- **Tanggal:** 2026-12-17
- **Route diaudit:** `/studio`, `/studio/new`, `/studio/[appId]`, `/studio/[appId]/data`, `/studio/[appId]/versions`, `/studio/[appId]/settings`, `/settings`, `/login`, `/`, `/templates`, `/privacy`, `/terms`, `error.tsx`, `global-error.tsx`.
- **Viewport:** 1440×900, 390×844, dan 720×900 (ekuivalen zoom 200% pada layar 1440), plus `prefers-reduced-motion: reduce`.
- **Playbook:** `critique` dan `audit` final pada route yang diubah (editor, data, settings, loading/pending state, focus ring, target sentuh) serta regresi landing/template.
- **Screenshot diperiksa:** `.impeccable/review/stage8-editor-1440.png`, `stage8-editor-390.png`, `stage8-studio-390.png`; screenshot Stage 7 untuk landing/legal/template tidak berubah visual.
- **Critique score:** Studio/editor 34/40 (Good) — hirarki editorial dan panel terstruktur tetap konsisten, aksi utama jelas, state tersimpan/pending terbaca; ruang panel kiri-kanan seimbang, tidak ada kartu generik atau dekorasi berlebih. Data/settings 34/40 (Good) — tabel/daftar kartu mobile, empty state, dan form pengaturan konsisten dengan token Atelier.
- **Audit score:** 18/20 (Excellent) — axe 0 critical/serious di 59 e2e test; fokus keyboard terlihat 3 px + offset 2 px; tombol aksi utama ≥44 px; tidak ada overflow horizontal pada 390/720 px untuk publik dan Studio; reduced motion 0 s dan state tetap terlihat; error boundary menampilkan ID error.
- **Detector source:** `npx impeccable@latest detect --json src/app src/components` → `[]` (exit 0).
- **Detector URL:** `http://localhost:3210/`, `/templates`, `/login`, `/privacy` pada `next start` produksi lokal → `[]` (exit 0).
- **PRD conflict:** tidak ada. Loading state memakai pending/loading button, status editor, live region form, toast, dan Skeleton primitive; route loading boundary tidak dipasang pada `(studio)` karena membuat respons streamed `notFound()` kehilangan status HTTP 404 (lihat S8-01).

### Temuan P0/P1

Tidak ada P0/P1 terbuka.

### Temuan dan perbaikan

| ID | Severity | Temuan | Perbaikan / keputusan |
|---|---|---|---|
| S8-01 | P2 | `src/app/(studio)/loading.tsx` yang ditambahkan sempat membuat `/studio/new?template=tidak-ada` mengembalikan HTTP 200 (streaming boundary) alih-alih 404. | Boundary dihapus; state loading tetap tersedia pada tombol pending, status editor, toast, live region, dan `Skeleton`. `tests/e2e/auth-studio.spec.ts` kembali memverifikasi 404. |
| S8-02 | P2 | `.nameInput:focus` memakai outline 2 px, di bawah standar 3 px + offset 2 px. | Diubah ke `var(--focus-width)` dan `var(--focus-offset)`; test e2e computed style memverifikasi 3 px/2 px. |
| S8-03 | P2 | Tombol aksi `Tambah halaman`/`Tambah blok` dan tombol kecil panel koleksi memakai `min-height: 36px`. | Dinaikkan ke `min-height: 44px`; screenshot 1440/390 dan pengukuran target sentuh e2e lulus. |
| S8-04 | P3 | Breadcrumb link tetap `min-height: 32px` (di atas minimum WCAG 2.2 24 px, bukan aksi utama). | Dipertahankan; seluruh aksi utama baru/dipublikasikan/editor/form terukur ≥44 px. |

### Verifikasi pemeriksaan

- Unit + integration + security: 28 file, **181 test** lulus (termasuk 22 test security/schema/health baru).
- E2E Chromium: **59 test** lulus — termasuk security headers/CSP nonce unik + hidrasi tanpa error CSP, keyboard-only login, fokus 3 px/offset 2 px, target sentuh 44 px, zoom 200% (720 px) untuk publik dan Studio/editor/data/versions/settings, reduced motion, error boundary, axe seluruh route utama 1440/390.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:migrate` — lulus; `npm run load:test` lulus (GET 600 request 0 5xx p95 0 ms/p99 214 ms; POST 150 request 0 5xx p99 186 ms).
- Restore drill `pg_dump` → database baru → `pg_restore` → verifikasi 8 tabel/baris/health 200 berhasil; detail di `docs/OPERATIONS.md`.

## Stage 9 — Audit dan critique final rilis v4.0.0

- **Tanggal:** 2026-12-17
- **Commit terverifikasi:** `18b6dfe` (clean install `npm ci`, build, test, e2e, load, Lighthouse, detector dijalankan ulang); tag rilis `v4.0.0`.
- **Route utama diaudit:** `/`, `/templates`, `/templates/[slug]`, `/login`, `/studio`, `/studio/new`, `/studio/[appId]`, `/studio/[appId]/data`, `/studio/[appId]/versions`, `/studio/[appId]/settings`, `/settings`, `/a/[slug]`, `/privacy`, `/terms`, `not-found`, `error.tsx`, `global-error.tsx`.
- **Viewport:** 1440×900 desktop dan 390×844 mobile; zoom 200% (720×900) untuk publik dan Studio; 360/1920 untuk smoke lintas-browser; `prefers-reduced-motion: reduce`.
- **Playbook:** `critique` dan `audit` final semua route utama, plus regresi Stage 7/8.
- **Screenshot final dihasilkan dan diperiksa:** `.impeccable/review/stage9-{landing,templates,template-detail,login,privacy,terms,studio,studio-new,editor,data,public-app}-{1440,390}.png` (22 file). Seluruh route juga diukur `documentElement.scrollWidth - innerWidth` (overflow ≤1) dan diaudit axe pada kedua viewport; screenshot representatif landing, templates, template-detail, login, privacy, public app, data, dan editor ditinjau visual (legal/studio lain konsisten dengan audit Stage 7/8).
- **Critique score final:** landing 35/40 (Excellent), template 33/40 (Good), Studio/editor 34/40 (Good), data/settings 34/40 (Good), login/legal 35/40 (Excellent) — tidak ada AI slop, glassmorphism, blob, stok foto, logo/testimoni/metrik fiktif, atau dekorasi berlebih; satu aksi utama per layar.
- **Audit score final:** 18/20 (Excellent) — axe 0 critical/serious untuk seluruh route utama 1440/390; fokus keyboard 3 px + offset 2 px; target sentuh aksi utama ≥44 px; reduced motion 0 s dengan state tetap terlihat; error boundary menampilkan ID error; zoom 200% tanpa clipping.
- **Detector source:** `npx impeccable@latest detect --json src/app` → `[]`; `src/components` → `[]` (exit 0).
- **Detector URL:** `http://localhost:3210/`, `/templates`, `/login`, `/privacy` pada production server lokal → `[]` (exit 0). Port 3000 tetap dipegang proses proyek lain; tidak dihentikan, server lokal memakai 3210.

### Lighthouse dan browser final

| Route | Performance | Accessibility | LCP | CLS | TBT |
|---|---|---|---|---|---|
| `/` | 100 | 100 | 0,91 s | 0 | 60 ms |
| `/templates` | 100 | 100 | 0,90 s | 0 | 55 ms |
| `/templates/intake-klien` | 100 | 100 | 0,91 s | 0 | 56 ms |

| Mesin | Viewport diuji | Route smoke | Hasil |
|---|---|---|---|
| Chromium (Playwright) | 390, 1440, 720 zoom 200% | seluruh route utama + ax e2e | Lulus, 0 overflow, 59 e2e |
| Firefox (Playwright) | 360, 1920 | `/`, `/templates`, `/login`, `/privacy` | Lulus, status 200, H1 ada, 0 overflow |
| WebKit (Playwright) | 360, 1920 | `/`, `/templates`, `/login`, `/privacy` | Lulus, status 200, H1 ada, 0 overflow |
| WebKit profil iPhone 13 | 390×844 | `/`, `/templates`, `/login`, `/privacy` | Lulus, status 200, H1 ada, 0 overflow (proxy engine Safari iOS 16+) |

Catatan lingkungan: host Linux ini tidak memiliki perangkat fisik iOS Safari 16+; profil WebKit iPhone 13 dijalankan sebagai proxy engine dan lulus. WebKit smoke memakai library runtime lokal ICU 74/libjpeg 8 di cache browser karena host Fedora tidak menyediakan paket apt Ubuntu; tidak ada perubahan repo. Ini satu-satunya bagian acceptance NFR-BROWSER-01 yang tidak dijalankan pada perangkat fisik dan dicatat transparan.

### Temuan P0/P1

Tidak ada P0/P1 terbuka. Temuan P2/P3 Stage 7/8 (CTA mobile, robots/sitemap dinamis, boundary 404, fokus 2 px, target 36 px) sudah diperbaiki; P3 native date input (`mm/dd/yyyy`), halaman galeri panjang karena demo hidup, dan breadcrumb 32 px dipertahankan dengan alasan terdokumentasi.

### Verifikasi final

- Clean install `rm -rf node_modules .next && npm ci` → exit 0; `docker compose up -d db`, `npm run db:migrate` → exit 0.
- `npm run typecheck`, `npm run lint`, `npm run build` → exit 0; `npm run test` → 28 file, 181 test lulus; `E2E_PORT=3210 npm run test:e2e` → 59 test lulus; `npm run load:test` → 30 s × 2 skenario, 0 5xx, p95 0 ms, p99 216/185 ms, exit 0.
- Lighthouse final dijalankan pada production server lokal (3210) dengan output `/tmp/microapp-lighthouse-home.json`, `/tmp/microapp-lighthouse-templates.json`, `/tmp/microapp-lighthouse-template-detail.json`.
