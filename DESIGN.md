# DESIGN — Atelier Editorial

## Dunia visual

Ruang kerja direktur kreatif saat senja: lakuer oxblood-hitam, kertas drafting ivory, kuningan kuas, meja kerja presisi. Ini spesifikasi mengikat, bukan mood board.

Permukaan publik selalu **Lacquer**. Studio memakai preferensi `system` (default; mengikuti `prefers-color-scheme`, dipetakan ke Paper atau Lacquer), `paper`, atau `lacquer`. Aplikasi publik `/a/**` memakai salah satu dari `lacquer`, `paper`, atau `moss`. Preferensi Studio disimpan di database dan cookie pra-paint; tema server-rendered tanpa inline script.

Dilarang: glassmorphism/backdrop blur dekoratif, gradient teks, blob mengambang, kumpulan pill/badge, kartu ikon-dalam-kotak-bulat, shadow clay/neon, font Inter/Playfair/Fraunces/Space Grotesk/Plus Jakarta Sans, stok foto generik, logo/testimoni/metrik fiktif, animasi spring memantul, gambar eksternal, ikon library.

## Tipografi

Self-host via Fontsource, hanya subset Latin, `font-display: swap`:

- **Gloock 400** — judul editorial/landing; bukan kontrol UI.
- **Geist 400/500/600** — UI.
- **Geist Mono 400/500** — data, meta, label teknis.

Fallback `@font-face` lokal memakai `size-adjust` serta `ascent-override`/`descent-override`/`line-gap-override` untuk stabilitas layout (CLS ≤ 0.05).

Skala ukuran (px): 12, 14, 16, 18, 24, 32, 48, 72, 96. Line-height (px): 16, 20, 24, 28, 32, 40, 56, 72, 100. Letter-spacing: display ≥48px −0.02em; body 0; label mono uppercase +0.04em.

## Token warna

Nilai persis PRD §4 disimpan di `src/styles/tokens.css` sebagai CSS variable per `[data-theme]`:

- **lacquer**: bg `#16110F`, surface `#201815`, raised `#2A1F1B`, field `#35141A`, fg `#F3EBDF`, muted `#B8A999`, border `#3E302B`, border-strong `#786257`, primary `#D0A86C`, on-primary `#1C130D`, focus `#E7C58F`, success `#86D3AC`, warning `#E8B668`, error `#F1959B`, info `#93C9DF`.
- **paper**: bg `#ECE7DD`, surface `#F8F4EC`, raised `#FFFDF8`, fg `#1B1613`, muted `#6A5F55`, border `#D6CCBE`, border-strong `#8F8071`, primary `#6B1E29`, on-primary `#FFF9F0`, focus `#6B1E29`, brass `#9C7435`, success `#246046`, warning `#7A4B00`, error `#A1262F`, info `#2F5568`.
- **moss**: bg `#122019`, surface `#1A2B22`, raised `#22372B`, fg `#F2EBDD`, muted `#B6BEAF`, border `#33483B`, border-strong `#728879`, primary `#D8B56C`, on-primary `#1A140C`, focus `#E8CC96`, success `#8CD0AE`, warning `#E5B86B`, error `#F09CA1`, info `#93C7D8`.

Status selalu memakai ikon/teks + warna, bukan warna saja. `muted` hanya untuk teks ≥14px pada surface; tidak untuk teks kecil dengan kontras < 4.5:1.

## Bentuk, ruang, grid

- Spacing (px): 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 120.
- Radius (px): 0, 2, 4, 8; pill hanya untuk status bulat kecil.
- Border 1px. Satu-satunya shadow: overlay `0 24px 64px rgb(10 6 5 / .32)`; tidak ada shadow dekoratif kartu.
- Grid publik 12 kolom, max 1320px, gutter 24px desktop / 16px mobile. Studio max 1440px; sidebar 232px (editor panel kiri 240px, kanan 320px).
- Target sentuh utama ≥ 44×44 CSS px; focus outline 3px, offset 2px.
- Body measure 65–75ch. Tidak ada horizontal clipping pada 360–1920px.

## Motion

Durasi: 120ms mikro, 200ms kontrol, 280ms panel; easing `cubic-bezier(0.22, 1, 0.36, 1)`. Hanya `opacity`, `transform`, `clip-path` yang dianimasikan; tanpa bounce/spring. `prefers-reduced-motion: reduce` membuat durasi token 0 dan menonaktifkan transisi/animasi tanpa menyembunyikan state akhir. Satu signature interaction: pergantian plate demo template crossfade 220ms + sapuan garis kuningan 1px; tanpa parallax atau scroll-jacking.

## Komponen primitif

Wajib ada dengan state default/hover/focus-visible/active/disabled/loading/error: Button (primary/secondary/ghost/destructive), IconButton, Field (label/help/error), Input, Textarea, Select native, Checkbox, Link, Tabs, Dialog (`<dialog>` native), Sheet, Breadcrumb, Badge status, Callout, Table, Toast (satu region `aria-live`), Skeleton, EmptyState, ErrorState, Pagination, AppShell, PublicHeader, PublicFooter. Ikon SVG internal 20px, stroke 1.5, square cap; tanpa library ikon.

## Bahasa dan salinan

Bahasa UI tunggal: Bahasa Indonesia. Seluruh string UI berasal dari kamus terketik `src/lib/copy.ts`; konten contoh template dan input pengguna adalah data, bukan copy UI. Copy menjelaskan masalah dan pemulihan, tanpa istilah teknis internal. Glosarium: Aplikasi, Halaman, Blok, Koleksi, Bidang, Rekaman, Versi, Terbitkan, Pratinjau, Studio.

## Direction contract — permukaan publik

- **THESIS:** Meja kerja editorial yang tenang namun berani: tipografi editorial besar, garis tipis presisi, dan plate demo produk nyata yang bisa dicoba — menolak template SaaS generik.
- **OWN-WORLD:** Lacquer gelap + kertas ivory + kuningan, tanpa gambar eksternal; tipografi Gloock/Geist/Geist Mono; komponen border 1px, radius kecil, satu shadow overlay.
- **STORY:** Pengunjung memahami bahwa micro-app terkurasi lebih cepat dibuat daripada kanvas kosong, mencoba demo langsung, lalu memilih template atau masuk untuk mulai.
- **FIRST VIEWPORT:** Grid asimetris 5/7; kiri H1 "Aplikasi kecil. Dikerjakan serius." + subjudul + CTA; kanan plate demo hidup bertab dengan renderer asli.
- **FORM:** Editorial asimetris 12 kolom dengan urutan section mengikuti PRD §4; code-led, tanpa comp raster.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance".
