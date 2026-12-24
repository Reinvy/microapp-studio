# DESIGN — MicroApp Studio v5 (Light Studio & Hibrida Kanvas)

## Dunia visual

**Editorial cerah: kertas hangat, tinta tegas, dan blok warna berani.** Permukaan default light memakai latar kertas krem hangat (`#FFF7E8`), panel putih bersih, teks tinta (`#1B1714`), dan aksen merek **vermilion** (`#C53A1B`) yang dipadu kuning matahari (`#F4B93E`), cobalt (`#1D4ED8`) untuk fokus/seleksi, serta emerald (`#16704A`). Karakternya majalah cetak: judul display Gloock besar, label mono huruf kapital, garis tinta 2 px, bayangan offset datar, dan bidang warna blush/sky/butter pada kartu serta panel proses—bukan template SaaS ungu generik. Dark mode (`dark`) memakai arang hangat (`#17130F`) dengan coral terang (`#FF8A5B`) dan kuning (`#F5C451`); palet legacy `paper`, `moss`, `lacquer` dipertahankan hex aslinya khusus untuk kesetiaan snapshot aplikasi yang sudah diterbitkan pada versi lama.

Dilarang: glassmorphism/backdrop blur dekoratif, teks gradient, blob mengambang, shadow clay/neon, logo/testimoni/metrik fiktif, emoji sebagai ikon UI, spring bounce (`back.out`), scroll-jacking, dan teks literal Bahasa Indonesia di luar kamus `copy`.

## Tipografi

Font di-self-host via Fontsource (subset Latin, `font-display: swap`):
- **Geist Sans** (`@fontsource/geist-sans` — nama family CSS Fontsource adalah **`'Geist Sans'`**, token `--font-sans: 'Geist Sans', ...`) — UI, panel, tombol, form, judul produk Operate.
- **Gloock 400** (`--font-display`) — display editorial besar di landing dan pilihan font judul (`fontFamily: 'display'`) pada komponen kanvas; bukan default judul item kecil UI Studio.
- **Geist Mono 400/500** (`--font-mono`) — koordinat x/y, ukuran px, hex warna, path/slug, angka tabular, dan data teknis ringkas (bukan paragraf UI panjang).

Skala ukuran token: 11/12/13/14/16/18/20/24/28/32/40/48/64/72/96 px. `letter-spacing: -0.02em` (`--tracking-display`) hanya untuk judul display ≥48 px; ukuran di bawahnya `0` atau `-0.01em`. Body default 14–16 px dengan line-height 1.4–1.6, ukuran teks pengguna pada aplikasi publik idealnya ≥14 px (utama 16 px).

## Arsitektur Design Token Tiga Lapis

Seluruhnya terpusat di `src/styles/tokens.css` dan dibagi tiga bagian eksplisit:

1. **Layer 1 — Primitive (`:root`)**: skala font/leading/spacing (px-named `--space-4` = 4px, termasuk `--space-2`, `--space-6`, `--space-10`), radius (`0/2/4/6/8/10/12/16/pill`), bayangan (`xs/sm/md/lg/overlay`), durasi motion, z-index, ukuran target kontrol, dan lebar panel editor.
2. **Layer 2 — Semantic (`:root` + `[data-theme]`)**:
   - `:root` menyediakan token light default agar `<html>`, `<body>`, portal, dan error boundary selalu memiliki nilai valid.
   - Selector tema: `[data-theme='light']` (default), `'dark'`, `'system'` (light default + `@media (prefers-color-scheme: dark)` → dark), dan legacy `'paper'`, `'lacquer'`, `'moss'` (nilai hex palette lama dipertahankan).
   - Token warna: `--color-bg`, `surface`, `raised`, `subtle`, `field`, `fg`, `muted`, `border`, `border-strong` (≥3:1 terhadap permukaan kontrol pada tema baru), `primary`, `primary-hover`, `primary-active`, `on-primary`, `accent`, `focus`, `scrim`, pasangan status `success/warning/error/info` + `-bg` (soft tint) + `-border` (pasangan teks/tint ≥4,5:1), serta `error-solid` + `on-error-solid` untuk tombol aksi destruktif.
3. **Layer 3 — Component**:
   - Token komponen UI: `--button-*`, `--field-*`, `--panel-*`, `--card-*`, `--topbar-*`, `--tabs-*`, `--row-selected-bg`, `--dialog-*`, `--badge-radius`, `--status-stripe-width`.
   - Token kanvas: `--canvas-bg`, `--canvas-grid-dot`, `--canvas-grid-line`, `--canvas-artboard-bg`, `--canvas-artboard-shadow`, `--canvas-selection`, `--canvas-hover`, `--canvas-drop`, `--canvas-drop-bg`, `--canvas-handle-bg`, `--canvas-handle-border`, `--canvas-badge-bg`, `--canvas-badge-fg`, `--canvas-ruler-*`, `--canvas-marquee-*`. Overlay seleksi/handle berada **di luar subtree `[data-theme]` dokumen** agar tidak terpengaruh warna tema aplikasi pengguna.

### Aturan integritas token yang ditegakkan test
- Tidak ada hex/rgb/hsl mentah di file `.module.css` (hanya `tokens.css`).
- Setiap `var(--nama)` di CSS harus mengacu ke custom property yang benar-benar didefinisikan (test integritas token statis).
- Setiap `styles.namaKelas` di komponen TSX harus ada di `.module.css` terkait (test statis, mencegah class tak terdefinisi yang diam-diam hilang karena `Record<string, string>`).
- Kontras WCAG AA diverifikasi pada matriks `fg`, `muted`, `primary`, dan status di atas `bg`, `surface`, `raised`, pasangan tint status, teks tombol, serta token editorial dekoratif (`sun/on-sun`, `cobalt/on-cobalt`, `mint/on-mint`).

## Bentuk, ruang, fokus & motion

- Spacing berbasis kelipatan 4 px (plus token 2/6/10 untuk detail mikro). Border default 1 px; indikator tab/status memakai token khusus (`--tab-indicator-width`, `--status-stripe-width`).
- Radius kontrol 6–8 px; radius aplikasi dapat diubah via `--app-radius` / `themeOverrides.radiusScale`.
- Fokus terlihat: `outline: var(--focus-width) solid var(--color-focus)` (2 px kontras tinggi, `dark`/`lacquer` memakai focus terang) dengan `outline-offset: var(--focus-offset)` (2 px).
- Target interaksi: aksi utama dan tombol form ≥40–44 px tinggi; ikon alat kanvas kompak ≥32×32 px (di atas minimum WCAG 2.2 AA 24×24 px) dengan jarak antar target memadai dan label aksesibel. Alternatif non-drag selalu tersedia.
- Motion: durasi `--duration-micro` 120 ms, `--duration-control` 180 ms, `--duration-panel` 240 ms, `--duration-plate` 220 ms, easing `cubic-bezier(0.22, 1, 0.36, 1)`. Properti transisi hover harus mencakup properti yang benar-benar berubah (`background-color`, `border-color`, `color`, `opacity`, `transform`) dengan durasi token. `prefers-reduced-motion: reduce` membuat semua durasi token 0 s dan state akhir tetap tampil.

## Tata letak permukaan

- **Marketing / Publik**: grid 12 kolom nyata, max 1320 px, gutter 24 px desktop / 16 px mobile. Landing default light dengan hero 5/7 (kiri narasi Gloock besar, kanan live demo berbingkai tinta dengan bayangan offset tanpa inner scroll terpotong), header bergaris tinta 2 px dengan wordmark serif, dan panel proses berwarna blush/sky/butter. Header memiliki toggle mode terang/gelap. Seluruh embed demo memakai `embedded` sehingga tidak ada `<h1>` ganda.
- **Studio non-editor**: shell dengan header kontekstual (navigasi global + sub-nav aplikasi Data/Versi/Pengaturan dengan indikator aktif), container max 1320–1440 px, kartu aplikasi dengan mini preview tema dan aksi jelas, pengalih template ber-radio dengan satu CTA utama.
- **Editor kanvas (IDE layout)**: satu bar perintah atas (kembali, nama, status simpan, undo/redo, perangkat Ponsel 390 / Tablet 768 / Desktop 1280, tema cepat, Pratinjau, Terbitkan, akses Data/Versi/Pengaturan, bantuan pintasan). Tanpa header global ganda di atas editor.
  - Desktop ≥1200 px: 3 kolom bounded `height: 100dvh` — dock kiri (Sisip / Lapisan / Data) default ~284 px, kanvas tengah fluid dengan latar `--canvas-bg` dan artboard putih ter-skala zoom (default **Fit to screen** sehingga Desktop 1280 terlihat utuh tanpa scroll horizontal paksa), panel kanan Inspector default ~348 px, dan status bar bawah tipis non-scroll. Panel dapat di-collapse.
  - Tablet 768–1199 px & mobile <768 px: panel dipasang sebagai `<Sheet>` (hanya satu instance ter-mount per panel, tidak ada duplikasi DOM/ID), dock bawah mobile adalah baris layout non-overlay (bukan bar fixed yang menutupi input form).

## Katalog 30 komponen kanvas (5 kategori)

- **Tata letak (6)**: `section`, `container`, `stack`, `grid`, `spacer`, `divider`.
- **Konten (11)**: `heading` (H1–H4), `text`, `button`, `link`, `badge`, `callout`, `icon`, `quote`, `list`, `image` (5 preset SVG lokal atau URL `https:`), `accordion` (native `<details>`).
- **Interaktif & navigasi (2)**: `tabs` (slot konten per tab), `navMenu` (otomatis dari halaman atau kustom).
- **Formulir & input (9)**: `form` (wadah `<form>` + state submit/sukses) dan 8 komponen field individual (`fieldText`, `fieldEmail`, `fieldNumber`, `fieldTextarea`, `fieldSelect`, `fieldRadio`, `fieldCheckbox`, `fieldDate`) yang terikat ke field koleksi dengan override label, placeholder, required mode, dan opsi label tersembunyi (tetap ada untuk screen reader).
- **Data & rekaman (2)**: `records` (tabel/kartu/grid, pilihan kolom & urutan mandiri, limit, urutan waktu, pencarian lokal opsional) dan `stat` (jumlah rekaman koleksi publik atau nilai manual).

## Aturan model kanvas & responsif

- Posisi alur (flow) adalah default agar responsif secara alami; **posisi bebas** (`frame.positioned = true`) menggunakan `x`, `y`, `width`, `height` dalam koordinat logis artboard dan dapat di-override per breakpoint.
- Breakpoint mengikuti **lebar kontainer artboard/halaman**, bukan lebar window browser: `mobile` dasar (<768), `tablet` (≥768), `desktop` (≥1024). Karena itu "Ponsel 390" di layar desktop benar-benar merender layout mobile dan sebaliknya. Style, frame, dan visibilitas dapat dioverride per breakpoint; props konten dibagi konsisten.
- Setiap node DOM memiliki `data-node-id` dan `data-node-type` (serta `data-node-container` untuk container). Editor memakai event delegation & manipulasi atribut overlay agar tidak menambah wrapper layout yang merusak grid/flex.
- Hidden node (`hidden: true`) tidak dirender di preview/publik dan tidak memblokir publish; di editor kanvas tetap tampil sebagai ghost redup agar mudah dipilih dan ditampilkan kembali. Menghapus override breakpoint mengembalikan warisan gaya dasar.
- Tema aplikasi dan `themeOverrides` disimpan di dalam dokumen versi sehingga ikut terbawa autosave, undo/redo, snapshot Terbitkan, dan Pulihkan versi.

## Bahasa & copy

Bahasa UI tunggal: **Bahasa Indonesia** dari kamus terketik di `src/lib/copy.ts` (komposisi modul `src/lib/copy/{base,canvas,render,marketing}.ts`). Hindari jargon internal di permukaan operator (mis. "schema-only", "Versi 0"); key koleksi/bidang dibuat otomatis dan tidak ditonjolkan sebagai input teknis utama.
