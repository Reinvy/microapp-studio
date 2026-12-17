# PRD v4.0 — MicroApp Studio

Status: final, siap dieksekusi melalui `docs/EXECUTION-PROMPT.md`. Bahasa dokumen: Indonesia. Identifier teknis, route, environment variable, dan commit message dipertahankan dalam bahasa Inggris.

## §1 Produk, prinsip, ruang lingkup

**MicroApp Studio** adalah studio web untuk menyusun, menerbitkan, dan menjalankan micro-app pengumpul data dan direktori dari blok terkurasi — tanpa kode, tanpa kanvas bebas, dan tanpa server milik pengguna.

Produk bersifat **cloud-first**: authoring wajib memakai akun; pengunjung aplikasi publik tidak perlu akun. Sumber kebenaran berada di server (PostgreSQL); browser hanya menangani autosave, state editor, dan transport.

### Prinsip mengikat

**NFR-PRIN-01 — Constrained by design.** Hanya tersedia 7 tipe blok, 3 tema aplikasi publik (`lacquer`, `paper`, `moss`), dan 3 pilihan tema Studio (`system`, `paper`, `lacquer`). Tidak ada editor piksel, input CSS, input HTML, atau input JavaScript pengguna.
- Acceptance: `tests/unit/document.test.ts` menolak tipe blok di luar 7 tipe, properti asing, dan nilai tema di luar daftar; audit editor (`tests/e2e/editor.spec.ts` dan `docs/quality/UI-AUDIT.md`) memastikan Inspector tidak memiliki color picker, font picker, input px, CSS, atau layout bebas.

**NFR-PRIN-02 — No executable content.** Konten pengguna dirender sebagai teks oleh renderer tepercaya. Aplikasi publik tidak boleh memuat iframe, script pengguna, HTML mentah, Markdown yang dieksekusi, atau `dangerouslySetInnerHTML`.
- Acceptance: `tests/security/render-xss.test.tsx` merender payload `<script>`, `<img onerror>`, dan `javascript:` sebagai teks atau URL yang ditolak; pemeriksaan lint/security tidak menemukan `dangerouslySetInnerHTML`; CSP di NFR-SEC-02 tidak mengizinkan `unsafe-eval` atau script eksternal.

**NFR-PRIN-03 — Draft ≠ public.** Publikasi membuat snapshot immutable di `app_versions`. Perubahan draft tidak pernah tampil di publik sebelum Terbitkan.
- Acceptance: `tests/integration/publish-versions.test.ts` mengubah draft setelah publikasi dan membuktikan dokumen versi terbit serta respons `/a/[slug]` tidak berubah sampai publikasi berikutnya; draft dan aplikasi yang dibatalkan publikasinya mengembalikan 404.

**NFR-PRIN-04 — Satu aksi utama per layar.** Setiap layar memiliki satu aksi utama yang jelas. Tidak ada dark pattern, cookie non-esensial, analytics, script pihak ketiga, atau pelacakan.
- Acceptance: `tests/e2e/landing.spec.ts` mencatat seluruh request jaringan dan cookie dan memastikan tidak ada request lintas-origin, analytics, atau cookie non-esensial; `docs/quality/UI-AUDIT.md` mencatat satu aksi utama per layar dan tidak ada dark pattern.

**NFR-PRIN-05 — Aksesibel & cepat secara default.** Produk memenuhi WCAG 2.2 AA dan anggaran performa §12 sejak implementasi pertama.
- Acceptance: NFR-A11Y-01, NFR-PERF-01, dan NFR-PERF-02 lulus; hasil dirangkum di `docs/quality/ACCEPTANCE.md`.

**NFR-PRIN-06 — Operasional minimal.** Satu aplikasi Next.js dan satu PostgreSQL. Tanpa Redis, Rust/WASM, message queue, worker, object storage, atau CDN khusus.
- Acceptance: pemeriksaan manifest dan struktur repo pada Stage 9 (`npm ls --depth=0`, `test ! -d packages`, peninjauan `Dockerfile` dan `compose.yaml`) membuktikan tidak ada layanan atau workspace tambahan; `docs/quality/ACCEPTANCE.md` mencatat hasilnya.

### Ruang lingkup v1

v1 mencakup: landing, galeri template dengan demo hidup, login magic link, Studio (daftar, buat, edit, pratinjau), koleksi dan form publik, publikasi berversi dengan URL publik, rekaman dengan edit/hapus/cari dan ekspor CSV, pengaturan akun, serta halaman legal. Bahasa UI tunggal adalah **Bahasa Indonesia**; seluruh string berada di kamus terketik `src/lib/copy.ts` (tidak ada teks UI literal di komponen), dengan struktur siap untuk locale lain.

### Di luar v1

Batas berikut tegas dan bukan roadmap: billing atau paket berbayar, AI generation, tim/kolaborasi/role, upload file atau gambar, custom domain, kode/CSS/JS pengguna, API/webhook/otomasi/konektor eksternal, aplikasi native atau PWA offline, marketplace/komunitas, multi-bahasa, dan SSO.
- Acceptance: pada rilis v4.0.0 tidak ada route, menu, dependency, atau skema database untuk fitur-fitur tersebut; audit manifest dan route di `docs/quality/ACCEPTANCE.md` mencatat ketiadaannya, dan tidak ada service worker di build produksi.

## §2 Pengguna & jobs

**Operator (utama).** Pemilik usaha atau tim operasional non-teknis yang membutuhkan form intake, permintaan booking, pesanan, survei, atau direktori. Job: membuat aplikasi yang live di satu URL dalam kurang dari 10 menit dan mengekspor rekaman. Implikasi desain: bahasa Indonesia biasa, template siap pakai, alur linear, status simpan yang jelas, tanpa istilah teknis. Red flags: kanvas kosong, istilah teknis seperti JSON/schema, modal cookie, dan form tanpa umpan balik.

**Maker (sekunder).** Freelancer atau konsultan yang membuat tool untuk klien. Job: menghasilkan aplikasi rapi tanpa tuning desain. Implikasi desain: tema terkurasi, kontrol terbatas yang aman, pratinjau cepat, dan publikasi versi yang dapat dipulihkan. Red flags: opsi CSS/HTML, pengaturan piksel, dan ketergantungan pada paket eksternal.

**Pengunjung (publik, tanpa akun).** Orang yang mengisi form di ponsel. Job: memahami halaman dengan cepat, mengirim data tanpa error membingungkan, dan mendapat konfirmasi sukses. Implikasi desain: tipografi jelas, target sentuh memadai, validasi inline, pesan error Indonesia, dan konfirmasi inline. Red flags: halaman lambat, modal cookie, form tanpa umpan balik, dan error teknis yang membocorkan detail internal.

## §3 Flow utama

Setiap flow mencantumkan langkah, state gagal, dan pemulihan.

### 3.1 Discover → sign in → create

1. Pengunjung membuka `/` lalu `/templates` atau `/templates/[slug]` dan mencoba demo hidup tanpa menulis database.
2. Pengunjung menekan CTA (`/login?next=...` bila belum bersesi) lalu meminta magic link.
3. Tautan magic link membuat sesi dan akun bila baru, lalu mengarah ke `next` relatif same-origin atau `/studio`.
4. Pengguna membuka `/studio/new`, memilih satu dari enam template atau "Mulai kosong", lalu masuk ke editor.
- Gagal: email tidak valid atau rate limit → pesan Indonesia di form, tanpa membocorkan apakah email terdaftar. Pemulihan: perbaiki email atau tunggu sesuai pesan, lalu kirim ulang.
- Gagal: tautan kedaluwarsa/terpakai → halaman pesan dengan tombol kirim ulang. Pemulihan: minta tautan baru.

### 3.2 Magic link

1. Pengguna memasukkan email di `/login`.
2. Server menerapkan rate limit, membuat tautan sekali pakai berumur 15 menit, lalu mengirim email melalui transport yang dikonfigurasi.
3. Callback memverifikasi token, membuat sesi dan akun bila email baru, lalu redirect ke `next` relatif same-origin atau `/studio`.
4. Tautan kedaluwarsa atau sudah terpakai menampilkan pesan Indonesia dan aksi kirim ulang.
- Gagal: rate limit terlampaui → pesan "Terlalu banyak percobaan. Coba lagi beberapa saat lagi." tanpa detail internal. Pemulihan: pengguna menunggu dan mengulang.
- Gagal: email tidak terkirim di production → server mencatat error tanpa PII dan pengguna dapat meminta kirim ulang setelah batas mengizinkan. Pemulihan: operator memeriksa transport email sesuai runbook.

### 3.3 Edit → preview → publish

1. Pengguna mengubah blok, halaman, atau koleksi; autosave berjalan dengan debounce 800 ms.
2. Pengguna dapat membuka Pratinjau; submit form di pratinjau disimpan di state lokal dan tidak menulis database.
3. Pengguna menekan Terbitkan; editor melakukan flush simpan, menampilkan review validasi dan slug, lalu membuat versi baru.
4. Publikasi mengembalikan URL publik; publikasi ulang membuat versi berikutnya.
- Gagal: simpan jaringan gagal → retry exponential 1 s/2 s/4 s/8 s maksimum 4 kali; setelah itu status error dengan tombol "Coba lagi"; perubahan tetap ada di state lokal.
- Gagal: konflik revisi (409) → banner "Perubahan disimpan di tab lain" dengan aksi "Muat versi terbaru" setelah konfirmasi; perubahan lokal dibuang bila pengguna setuju.
- Gagal: validasi publish gagal → daftar error per halaman/blok, fokus ke elemen pertama; draft tidak berubah menjadi publik.

### 3.4 Visitor submit

1. Pengunjung membuka `/a/[slug]` atau `/a/[slug]/[page]` dan mengisi form.
2. Validasi inline dan server berjalan; tombol kirim nonaktif saat request berjalan.
3. Sukses: form diganti panel sukses inline dengan judul dan teks dari blok; tidak ada redirect atau reload.
- Gagal: error per bidang dengan `aria-describedby` dan fokus ke error pertama. Pemulihan: pengguna memperbaiki bidang lalu mengirim ulang.
- Gagal: rate limit atau kuota penuh → pesan Indonesia yang dapat dimengerti tanpa detail internal. Pemulihan: pengguna mencoba lagi nanti; operator dapat menghapus data atau menunggu jendela rate limit berakhir.

### 3.5 Records

1. Pemilik membuka Data di `/studio/[appId]/data`.
2. Memilih tab koleksi, mencari, mengurutkan, dan berpindah halaman 50 rekaman.
3. Membuka detail rekaman dalam Sheet, lalu mengedit, menghapus, atau menambah rekaman manual.
4. Mengekspor CSV melalui route ekspor.
- Gagal: validasi manual gagal → error per bidang dan fokus pertama. Pemulihan: perbaiki data.
- Gagal: kuota penuh → penambahan ditolak dengan pesan batas yang jelas; pemulihan: hapus rekaman atau aplikasi untuk membebaskan kuota.
- Gagal: sesi habis → redirect ke `/login?next=<path relatif>` lalu kembali ke halaman data.

### 3.6 Versi & rollback

1. Pemilik membuka `/studio/[appId]/versions` dan melihat daftar versi.
2. "Pulihkan ke draft" menyalin dokumen versi ke draft setelah konfirmasi; revisi naik; publik tidak berubah.
3. "Terbitkan" membuat versi baru dari draft.
4. "Batalkan terbit" membuat URL publik 404 tanpa menghapus data, versi, atau draft.
- Gagal: publikasi gagal karena validasi → draft tetap; tampilkan error validasi. Pemulihan: perbaiki referensi lalu terbitkan ulang.
- Gagal: akses aplikasi milik akun lain → `notFound()` atau error otorisasi tanpa membocorkan keberadaan. Pemulihan: pengguna kembali ke `/studio`.

### 3.7 Hapus aplikasi atau akun

1. Pengguna membuka pengaturan aplikasi atau `/settings`.
2. Sistem menampilkan peringatan permanen dan anjuran ekspor CSV lebih dahulu; pengguna mengetik nama aplikasi atau email akun untuk konfirmasi.
3. Penghapusan berjalan segera dan permanen dengan cascade; aplikasi mengarah ke `/studio`, akun keluar dan data terhapus.
- Gagal: teks konfirmasi tidak cocok → tombol hapus tetap nonaktif dengan pesan validasi. Pemulihan: ketik teks yang benar.
- Gagal: request gagal → data tidak dihapus sebagian; tampilkan error dan izinkan coba lagi. Pemulihan: ulangi aksi.

## §4 Dunia visual: Atelier Editorial

**Scene.** Ruang kerja direktur kreatif saat senja — lakuer oxblood-hitam, kertas drafting ivory, kuningan kuas, meja kerja presisi. Ini spesifikasi visual yang mengikat, bukan mood board.

**Tema.** Permukaan publik MicroApp Studio (landing, katalog template, halaman legal) selalu memakai tema gelap **Lacquer**. Studio memakai preferensi tema dengan tiga pilihan: `system` (default; mengikuti `prefers-color-scheme` dan diresolusikan ke **Paper** atau **Lacquer**), `paper`, dan `lacquer`. Preferensi disimpan di database dan cookie pra-paint. Aplikasi publik di `/a/**` memakai salah satu dari tiga tema aplikasi: `lacquer`, `paper`, atau `moss`.

**Hindari default AI slop.** Dilarang: glassmorphism atau backdrop blur dekoratif, gradient teks, blob mengambang, kumpulan pill/badge, kartu ikon-dalam-kotak-bulat, shadow clay atau neon, font default Inter/Playfair/Fraunces/Space Grotesk/Plus Jakarta Sans, stok foto generik, logo/testimoni/metrik fiktif, dan animasi spring memantul. Tidak ada gambar eksternal; produk UI dan tipografi adalah citranya.

### Requirement visual

**NFR-DESIGN-01 — Bahasa visual Atelier Editorial.** Seluruh permukaan mengikuti scene dan daftar larangan AI slop; tidak ada gambar eksternal dan tidak ada klaim visual fiktif.
- Acceptance: `tests/e2e/templates.spec.ts`, `tests/e2e/landing.spec.ts`, dan `docs/quality/UI-AUDIT.md` memeriksa screenshot 1440px dan 390px terhadap daftar larangan; log jaringan tidak memuat gambar eksternal.

**NFR-DESIGN-02 — Tipografi.** Font di-self-host via Fontsource dengan `font-display: swap`: **Gloock** 400 hanya untuk judul editorial/landing dan tidak untuk UI kontrol; **Geist** 400/500/600 untuk UI; **Geist Mono** 400/500 untuk data/meta. Ukuran: 12/14/16/18/24/32/48/72/96 px. Leading: 16/20/24/28/32/40/56/72/100. Letter-spacing: −0.02em untuk display ≥48px, 0 untuk body, +0.04em untuk label mono uppercase. Font family lain dilarang.
- Acceptance: `tests/unit/design-tokens.test.ts` memverifikasi token dan aturan keluarga font; `docs/quality/UI-AUDIT.md` dan pemeriksaan computed style memastikan hanya Gloock, Geist, dan Geist Mono yang termuat; fallback metrik memakai `size-adjust` dan CLS ≤0,05 (NFR-PERF-01).

**NFR-DESIGN-03 — Token warna.** Hanya token berikut yang boleh dipakai komponen; status selalu memakai ikon/teks + warna, bukan warna saja. `muted` hanya untuk teks ≥14px pada surface dan tidak untuk teks kecil di bg jika kontras <4,5:1.

| Tema | Peran | Nilai |
|---|---|---|
| lacquer | bg | `#16110F` |
| lacquer | surface | `#201815` |
| lacquer | raised | `#2A1F1B` |
| lacquer | field oxblood | `#35141A` |
| lacquer | fg | `#F3EBDF` |
| lacquer | muted | `#B8A999` |
| lacquer | border | `#3E302B` |
| lacquer | border-strong | `#786257` |
| lacquer | primary | `#D0A86C` |
| lacquer | on-primary | `#1C130D` |
| lacquer | focus | `#E7C58F` |
| lacquer | success | `#86D3AC` |
| lacquer | warning | `#E8B668` |
| lacquer | error | `#F1959B` |
| lacquer | info | `#93C9DF` |
| paper | bg | `#ECE7DD` |
| paper | surface | `#F8F4EC` |
| paper | raised | `#FFFDF8` |
| paper | fg | `#1B1613` |
| paper | muted | `#6A5F55` |
| paper | border | `#D6CCBE` |
| paper | border-strong | `#8F8071` |
| paper | primary | `#6B1E29` |
| paper | on-primary | `#FFF9F0` |
| paper | focus | `#6B1E29` |
| paper | brass | `#9C7435` |
| paper | success | `#246046` |
| paper | warning | `#7A4B00` |
| paper | error | `#A1262F` |
| paper | info | `#2F5568` |
| moss | bg | `#122019` |
| moss | surface | `#1A2B22` |
| moss | raised | `#22372B` |
| moss | fg | `#F2EBDD` |
| moss | muted | `#B6BEAF` |
| moss | border | `#33483B` |
| moss | border-strong | `#728879` |
| moss | primary | `#D8B56C` |
| moss | on-primary | `#1A140C` |
| moss | focus | `#E8CC96` |
| moss | success | `#8CD0AE` |
| moss | warning | `#E5B86B` |
| moss | error | `#F09CA1` |
| moss | info | `#93C7D8` |

- Acceptance: `tests/unit/design-tokens.test.ts` memeriksa nilai token dan rasio kontras pasangan yang dipakai; `tests/e2e/a11y.spec.ts` dan axe menghasilkan 0 critical/serious; computed style tidak memuat nilai warna literal di luar token.

**NFR-DESIGN-04 — Bentuk, ruang, dan grid.** Spacing: 4/8/12/16/20/24/32/40/48/64/80/120 px. Radius: 0/2/4/8 px; pill hanya untuk status bulat kecil. Border 1 px. Satu-satunya shadow adalah overlay `0 24px 64px rgb(10 6 5 / .32)`; tidak ada shadow dekoratif pada kartu. Grid publik 12 kolom, max 1320 px, gutter 24 px desktop dan 16 px mobile. Studio max 1440 px; sidebar 232 px.
- Acceptance: `docs/quality/UI-AUDIT.md` dan screenshot 1440/390 memverifikasi grid, spacing, radius, border, dan satu-satunya shadow; audit CSS memastikan tidak ada shadow kartu.

**NFR-DESIGN-05 — Motion.** Durasi: 120 ms mikro, 200 ms kontrol, 280 ms panel. Easing: `cubic-bezier(0.22, 1, 0.36, 1)`. Hanya `opacity`, `transform`, dan `clip-path` yang boleh dianimasikan; tanpa bounce atau spring. `prefers-reduced-motion: reduce` mengubah durasi menjadi 0 sementara state tetap terlihat. Satu signature interaction: pergantian plate demo template di hero memakai crossfade 220 ms + sapuan garis kuningan 1 px; tanpa parallax atau scroll-jacking.
- Acceptance: `tests/e2e/keyboard-reduced-motion.spec.ts` memverifikasi durasi 0 dan state terlihat pada reduced motion; `docs/quality/UI-AUDIT.md` memverifikasi properti animasi, easing, signature interaction, dan ketiadaan parallax/scroll-jacking.

**NFR-DESIGN-06 — Komponen primitif.** Wajib tersedia dengan state default/hover/focus-visible/active/disabled/loading/error: Button (primary/secondary/ghost/destructive), IconButton, Field (label/help/error), Input, Textarea, Select native, Checkbox, Link, Tabs, Dialog memakai `<dialog>` native, Sheet, Breadcrumb, Badge status, Callout, Table, Toast dalam satu region `aria-live`, Skeleton, EmptyState, ErrorState, Pagination, AppShell (sidebar desktop/drawer mobile), PublicHeader, dan PublicFooter. Ikon adalah SVG internal 20 px, stroke 1.5, square cap; tanpa library ikon.
- Acceptance: `tests/unit/primitives.test.tsx` menguji state dan aksesibilitas primitif; `docs/quality/UI-AUDIT.md` memverifikasi tampilan state, `<dialog>` native, satu region live Toast, dan ikon internal tanpa dependency library ikon.

**NFR-COPY-01 — Kamus copy.** Bahasa UI tunggal v1 adalah Bahasa Indonesia. Semua string UI berasal dari kamus terketik `src/lib/copy.ts`; tidak ada teks UI literal di komponen. Struktur kamus siap untuk locale lain.
- Acceptance: `npm run typecheck` mewajibkan konsumsi kunci copy; pemeriksaan salinan UI di `docs/quality/UI-AUDIT.md` tidak menemukan teks UI literal di komponen.

### Landasan halaman publik

**FR-PUB-01 — Landing `/`.** Landing adalah mode Persuade, selalu memakai tema Lacquer, dan selalu SSR.
- Header publik memuat wordmark teks "MicroApp Studio"; tautan "Template" dan "Masuk"; CTA utama "Mulai membuat" menuju `/studio/new`.
- First viewport asimetris 5/7: kiri H1 **"Aplikasi kecil. Dikerjakan serius."** dengan subjudul dua kalimat tentang micro-app terkurasi, publish ke satu URL, dan tanpa kode, CTA utama, serta CTA sekunder "Lihat template"; kanan plate hidup berisi renderer asli salah satu dari 3 template dengan tab "Intake Klien", "Permintaan Booking", dan "Formulir Pesanan". Form demo interaktif tetapi tidak menyimpan data.
- Urutan section setelah hero: (1) pernyataan masalah "Kanvas kosong bukan kebebasan. Ia pekerjaan rumah." dalam dua kolom editorial; (2) proses tiga bab bernomor 01 Pilih bentuk, 02 Susun isi, 03 Terbitkan dengan bukti UI nyata; (3) indeks template editorial (bukan grid kartu ikon) dengan tautan ke detail; (4) "Rapi di luar, tenang di dalam" tentang tema terkurasi, aksesibilitas, ekspor CSV, dan tanpa pelacak dengan hanya klaim yang bisa dibuktikan; (5) penutup CTA besar dan footer.
- Tanpa logo pelanggan, testimoni, angka pengguna, atau harga fiktif.
- Acceptance: `tests/e2e/landing.spec.ts` memeriksa SSR (HTML awal memuat H1 dan CTA), urutan section, tab plate, interaksi demo tanpa request tulis, tautan `/templates`, `/login`, `/studio/new`, `/privacy`, `/terms`, serta ketiadaan klaim fiktif; audit visual di `docs/quality/UI-AUDIT.md`.

**FR-PUB-02 — PublicHeader dan PublicFooter.** Header dan footer publik dipakai konsisten di `/`, `/templates`, `/templates/[slug]`, `/privacy`, dan `/terms`. Header memuat wordmark teks "MicroApp Studio", tautan "Template", "Masuk" (atau "Studio" bila sesi aktif), dan CTA "Mulai membuat"; footer memuat tautan ke template, legal, dan atribusi yang jujur. Di mobile seluruh navigasi dapat dijangkau tanpa hover.
- Acceptance: `tests/e2e/templates.spec.ts` dan `tests/e2e/landing.spec.ts` memeriksa tautan, navigasi keyboard, viewport 1440/390, dan tidak ada tautan mati.

**FR-PUB-03 — Galeri `/templates`.** Menampilkan enam template dengan demo hidup: `intake-klien`, `permintaan-booking`, `formulir-pesanan`, `survei-umpan-balik`, `direktori-vendor`, dan `kalender-acara`. Seluruh konten contoh realistis dan berbahasa Indonesia; demo publik tidak menulis database.
- Acceptance: `tests/e2e/templates.spec.ts` memeriksa enam kartu/entri, setiap demo dapat diinteraksikan, dan tidak ada request tulis atau perubahan database.

**FR-PUB-04 — Detail `/templates/[slug]`.** Menampilkan detail template, demo hidup, dan CTA "Gunakan template". Pengunjung tanpa sesi diarahkan ke `/login?next=` dengan path relatif `/studio/new` beserta parameter query `template` berisi salah satu dari enam slug template; pengguna bersesi diarahkan ke `/studio/new` dengan parameter yang sama. Slug tidak dikenal mengembalikan 404.
- Acceptance: `tests/e2e/templates.spec.ts` memeriksa keenam slug, CTA untuk pengunjung dan pengguna bersesi beserta parameter query `template` pada tujuan, demo tanpa menulis DB, dan 404 untuk slug asing.

**FR-PUB-05 — Halaman legal `/privacy` dan `/terms`.** Keduanya ringkas, faktual, berbahasa Indonesia, memuat alamat kontak `SUPPORT_EMAIL`, menjelaskan data yang dikumpulkan (email akun, nama opsional, isi form), penggunaan rate limit berbasis HMAC, tidak adanya analytics/cookie non-esensial/script pihak ketiga, serta bukan nasihat hukum.
- Acceptance: `tests/e2e/seo.spec.ts` memeriksa kedua route 200, memuat `SUPPORT_EMAIL`, dan dapat diakses dari footer; `docs/quality/UI-AUDIT.md` memverifikasi isi faktual sesuai implementasi.

## §5 IA, route, istilah

### Glosarium UI

| Istilah | Arti |
|---|---|
| Aplikasi | Project micro-app milik pengguna |
| Halaman | Satu halaman dalam dokumen aplikasi |
| Blok | Unit konten terkurasi pada halaman |
| Koleksi | Kumpulan bidang dan rekaman |
| Bidang | Field pada koleksi |
| Rekaman | Record atau kiriman pada koleksi |
| Versi | Snapshot dokumen yang dipublikasikan |
| Terbitkan | Membuat versi publik baru dari draft |
| Pratinjau | Mode interaktif editor yang tidak menulis DB |
| Studio | Area authoring terautentikasi |

Istilah tersebut dipakai konsisten di seluruh UI dan dokumen.

### Route

| Route | Akses | Perilaku |
|---|---|---|
| `/` | Publik | Landing, selalu Lacquer, SSR |
| `/templates` | Publik | Galeri enam template dengan demo hidup |
| `/templates/[slug]` | Publik | Detail template dan demo hidup; slug asing 404 |
| `/a/[slug]` | Publik | Halaman pertama aplikasi berstatus `published`; selain itu 404 |
| `/a/[slug]/[page]` | Publik | Subhalaman berdasarkan `path`; path tidak dikenal 404 |
| `/login` | Publik | Form magic link; pengguna bersesi diarahkan ke `/studio` |
| `/privacy` | Publik | Kebijakan privasi faktual |
| `/terms` | Publik | Ketentuan penggunaan faktual |
| `/studio` | Terautentikasi | Daftar aplikasi milik pengguna |
| `/studio/new` | Terautentikasi | Buat draft dari template atau kosong |
| `/studio/[appId]` | Terautentikasi | Editor aplikasi |
| `/studio/[appId]/data` | Terautentikasi | Manajemen rekaman |
| `/studio/[appId]/versions` | Terautentikasi | Daftar versi, rollback, batal terbit |
| `/studio/[appId]/settings` | Terautentikasi | Nama, tema aplikasi, salin URL, hapus aplikasi |
| `/settings` | Terautentikasi | Nama opsional, tema Studio, keluar, hapus akun |

### Handler

| Handler | Akses | Perilaku |
|---|---|---|
| `/api/auth/[...all]` | Publik | Handler Better Auth |
| `/api/health` | Publik | `GET`, menjalankan `select 1`, tanpa auth, `Cache-Control: no-store` |
| `/api/apps/[appId]/export/[collectionKey]` | Terautentikasi + pemilik | Ekspor CSV streaming |

Semua mutasi lain memakai **Server Actions**. Tidak ada REST API publik v1.

### Autentikasi dan gate

Layout `(studio)` dan `/settings` memeriksa sesi di server dan mengarahkan pengguna tanpa sesi ke `/login?next=<path relatif>`. Nilai `next` hanya boleh path relatif same-origin; tolak `//`, `http`, dan backslash. Jika pengguna sudah login dan membuka `/login`, arahkan ke `/studio`.

**FR-AUTH-01 — Permintaan magic link.** `/login` menerima email dan mengirim tautan sekali pakai berumur 15 menit. Callback membuat akun bila email baru. Respons tidak boleh membocorkan apakah email sudah terdaftar. Kirim ulang dibatasi rate limit; tautan kedaluwarsa atau terpakai menampilkan pesan Indonesia dan aksi kirim ulang.
- Acceptance: `tests/integration/auth.test.ts` menguji email baru dan lama, token sekali pakai, kedaluwarsa, tautan terpakai, kirim ulang, dan respons seragam; `tests/e2e/auth-studio.spec.ts` menguji alur UI dengan transport `file`.

**FR-AUTH-02 — Callback, sesi, dan `next`.** Callback memverifikasi token, membuat sesi dan akun bila perlu, lalu redirect ke `next` relatif same-origin atau `/studio`. Nilai `next` yang mengandung `//`, skema `http`, atau backslash ditolak dan jatuh ke `/studio`. Pengguna yang sudah login dan membuka `/login` diarahkan ke `/studio`.
- Acceptance: `tests/integration/auth.test.ts` menguji seluruh kasus `next` (valid, `//evil.example`, `https://evil.example`, `\\evil`, kosong) dan sesi yang dibuat; `tests/e2e/auth-studio.spec.ts` menguji redirect nyata.

**FR-AUTH-03 — Auth gate server-side.** Layout `(studio)` dan `/settings` memeriksa sesi di server; pengguna tanpa sesi diarahkan ke `/login?next=<path relatif>` dan setelah login kembali ke tujuan relatif tersebut. Mutasi Server Actions dan handler ekspor memeriksa sesi di server, bukan hanya di klien.
- Acceptance: `tests/integration/ownership.test.ts` dan `tests/e2e/auth-studio.spec.ts` menguji akses tanpa sesi ke seluruh route terautentikasi, redirect `next`, dan penolakan Server Action tanpa sesi.

**FR-AUTH-04 — Rate limit magic link.** Batas: 5 permintaan per 15 menit per email dan 20 per jam per IP. Rate limit dijalankan sebelum memanggil Better Auth. Respons: "Terlalu banyak percobaan. Coba lagi beberapa saat lagi." tanpa detail internal. Tanpa CAPTCHA pihak ketiga.
- Acceptance: `tests/integration/rate-limit.test.ts` menguji kedua jendela, isolasi key, pesan generik, dan tidak ada panggilan pengiriman email saat limit tercapai.

**FR-AUTH-05 — Sign out.** Sign out menginvalidasi sesi di server, menghapus cookie sesi, dan mengarahkan ke `/` atau `/login`; route terautentikasi berikutnya harus redirect ke `/login`.
- Acceptance: `tests/integration/auth.test.ts` dan `tests/e2e/auth-studio.spec.ts` memverifikasi sesi lama tidak dapat dipakai setelah sign out.

**FR-AUTH-06 — Transport email.** Transport yang didukung: `console` (dev/test, tautan ditulis ke stdout tanpa data lain), `file` (hanya test, menulis JSON tautan ke `EMAIL_OUTBOX_DIR`), dan `resend` (production, memanggil Resend HTTP API via `fetch`). Production tidak boleh memakai `console` atau `file`; konfigurasi tidak valid gagal saat boot.
- Acceptance: `tests/unit/env.test.ts` memvalidasi konfigurasi tiap transport dan kegagalan production tanpa Resend; `tests/integration/auth.test.ts` dan `tests/e2e/auth-studio.spec.ts` membaca tautan dari `EMAIL_OUTBOX_DIR` dengan transport `file`.

### Slug publik

Slug publik berukuran 3–48 karakter, hanya `[a-z0-9]` dengan strip tunggal di tengah. Saat publish pertama, slug dibuat dari nama: lowercase, NFKD, non-alfanumerik menjadi `-`, trim, fallback `app`; harus unik global. Slug tidak dapat diubah setelah publish pertama dan tidak dipakai ulang selama aplikasi ada. Slug terlarang: `api`, `app`, `a`, `www`, `admin`, `studio`, `templates`, `login`, `settings`, `privacy`, `terms`, `health`, `new`, `assets`, `favicon.ico`. Aturan lengkap dan acceptance ada di FR-PUBLISH-03.

### Robots, sitemap, dan error

`/a/**` mengirim header `X-Robots-Tag: noindex, nofollow` dan meta robots yang sama. `robots.txt` melarang `/studio`, `/api`, dan `/a`; sitemap hanya memuat `/`, `/templates`, `/templates/[slug]` (keenam slug), `/privacy`, dan `/terms`. Route v3 tidak dipertahankan dan tidak di-redirect.

**FR-PUB-06 — Route error dan 404.** `not-found.tsx`, `error.tsx`, dan `global-error.tsx` wajib ada dengan copy Bahasa Indonesia dan aksi pemulihan yang dapat dijalankan. Route tidak dikenal, route v3, draft, aplikasi belum terbit, dan path halaman tidak valid mengembalikan 404 tanpa redirect v3.
- Acceptance: `tests/e2e/errors.spec.ts` memeriksa 404 untuk route asing dan route v3, copy Indonesia, serta aksi pemulihan pada error boundary.

## §6 Model dokumen & template

Dokumen draft dan versi adalah JSON yang divalidasi Zod dengan batas keras. Tipe `AppDocumentV1`:

- `schemaVersion: 1`.
- `theme: 'lacquer' | 'paper' | 'moss'`.
- `collections: Collection[]` (boleh kosong pada draft kosong).
- `pages: Page[]` berisi 1–8 halaman; `pages[0]` selalu halaman pertama dengan `path: ''`.

### Collection, Field, Page, dan blok

- `Collection`: `key` cocok `^[a-z][a-z0-9_]{0,31}$`; `name` 1–60 karakter; `publicRead: boolean`; `fields` 1–12.
- `Field`: `key` dengan pola yang sama dan unik per koleksi; `label` 1–80; `type` salah satu `'text' | 'longText' | 'email' | 'number' | 'select' | 'date' | 'checkbox'`; `required: boolean`; `help?` ≤160; `options?` hanya untuk `select`, 1–20 string unik masing-masing 1–60.
- `Page`: `id` UUID v4 dari browser; `path` `''` untuk halaman pertama, lainnya cocok `^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$` dan unik; `title` 1–80 (dirender sebagai H1); `width: 'narrow' | 'wide'` (640 px atau 960 px); `blocks` 0–40.
- Semua blok memiliki `id` UUID v4 dan `type` salah satu dari 7 tipe:
  - `heading`: `text` 1–140; `level: 2 | 3`.
  - `text`: `body` 1–2000; newline dipertahankan; tanpa Markdown atau HTML.
  - `callout`: `tone: 'note' | 'warning' | 'success'`; `title?` ≤80; `body` 1–400.
  - `divider`: tanpa field tambahan.
  - `form`: `collectionKey`; `submitLabel` 1–40 (default "Kirim"); `successTitle` 1–80; `successText` 1–300; `privacyNote?` ≤240. Blok merender seluruh bidang koleksi berurutan.
  - `records`: `collectionKey` dengan `publicRead: true`; `columns` 1–6 key bidang; `limit` 5–50; `emptyText` 1–160. Tabel di desktop, daftar kartu di mobile.
  - `link`: `label` 1–40; `target` berupa `{ type: 'page', pageId }` dengan halaman yang ada dan bukan diri sendiri, atau `{ type: 'url', url }` dengan skema `https:`, `mailto:`, atau `tel:` saja.
- Total dokumen terserialisasi ≤100 KB. Referensi (`collectionKey`, `columns`, `pageId`) wajib valid saat publish. Draft boleh menyimpan referensi rusak sementara dengan peringatan di editor; publish diblokir sampai diperbaiki.
- Semantic render: satu `<h1>` adalah judul halaman; heading blok menjadi H2/H3; callout memakai role yang sesuai; link eksternal memakai `rel="noopener noreferrer nofollow"`; teks selalu di-escape React; newline dipertahankan via CSS `white-space: pre-line`; tanpa `dangerouslySetInnerHTML`.
- Enam template dibundel sebagai kode TypeScript di `src/templates/`, bukan di database, dan masing-masing wajib lolos validator dokumen di unit test. Template boleh terdiri dari 1–2 halaman dan 1 koleksi; tidak boleh memakai blok di luar 7 tipe.
- Form publik dan preview memakai komponen renderer yang sama (`AppRenderer`) dengan adaptor submit berbeda: preview menyimpan ke state lokal; publik memanggil Server Action.

**FR-DATA-05 — Skema dan batas dokumen.** `AppDocumentV1` divalidasi Zod dengan batas keras dan penolakan properti asing; seluruh batas di atas berlaku, termasuk total serialisasi ≤100 KB. Draft boleh menyimpan referensi rusak sementara dengan peringatan; publish mewajibkan semua referensi valid.
- Acceptance: `tests/unit/document.test.ts` menguji setiap batas, regex, enum, keunikan path/field, referensi link, total ukuran, dan penolakan properti/tipe asing.

**FR-DATA-06 — Renderer semantic dan `AppRenderer`.** Renderer tunggal merender ketujuh blok sesuai aturan semantic render di atas, termasuk heading H2/H3, callout role, external link `rel`, teks escaped, newline `pre-line`, form berurutan, records tabel desktop/daftar kartu mobile, satu `<h1>`, tanpa HTML mentah. `AppRenderer` dipakai bersama preview (state lokal) dan publik (Server Action).
- Acceptance: `tests/unit/renderer.test.tsx` merender setiap blok dan kombinasi, memeriksa semantic HTML, escaping payload berbahaya, dan dua adaptor submit; `tests/e2e/editor.spec.ts` membuktikan preview memakai renderer yang sama tanpa menulis DB.

**FR-DATA-07 — Katalog enam template.** Enam template berada sebagai kode TypeScript di `src/templates/`, berisi konten contoh realistis berbahasa Indonesia, masing-masing 1–2 halaman dan 1 koleksi, dan hanya memakai 7 tipe blok. Template: `intake-klien` (form + halaman sukses; panel sukses form tetap inline tanpa redirect), `permintaan-booking` (form), `formulir-pesanan` (form), `survei-umpan-balik` (form), `direktori-vendor` (koleksi `publicRead` + blok records), dan `kalender-acara` (koleksi `publicRead` + records).
- Acceptance: `tests/unit/templates.test.ts` memvalidasi keenam dokumen dengan `AppDocumentV1`, memeriksa jumlah halaman/koleksi, tipe blok, `publicRead` untuk direktori/kalender, ID valid, dan konten Indonesia; demo publik diuji tidak menulis DB.

## §7 Studio: daftar, buat, editor, publish, versi

### Daftar, buat, dan pengaturan aplikasi

**FR-STUDIO-01 — `/studio`.** Menampilkan daftar aplikasi milik pengguna, urut `updated_at desc`. Setiap item menampilkan nama, status (Draft/Terbit), tema, jumlah rekaman, waktu diperbarui, tautan buka, dan URL publik bila terbit. Tersedia aksi "Aplikasi baru". Empty state memiliki CTA ke `/studio/new`. Saat batas 50 aplikasi per akun tercapai, tombol tambah nonaktif dengan penjelasan.
- Acceptance: `tests/e2e/auth-studio.spec.ts` memeriksa urutan, field item, empty state, tautan, dan status; `tests/integration/apps-drafts.test.ts` menguji batas 50 dan isolasi data antar-akun.

**FR-STUDIO-02 — `/studio/new`.** Menyediakan dua jalur: "Mulai dari template" (6 kartu pilihan) dan "Mulai kosong". `template` query opsional memilih template valid dari `/templates/[slug]` dan menolak slug asing. Jalur kosong membuat draft bernama `Aplikasi baru` dengan dokumen kosong: 1 halaman `path: ''`, `title: 'Halaman 1'`, 0 blok, 0 koleksi, tema `lacquer`. Jalur template menyalin dokumen template tervalidasi. Keduanya redirect ke `/studio/[appId]`.
- Acceptance: `tests/integration/apps-drafts.test.ts` menguji kedua jalur, nilai default dokumen kosong, validasi query `template`, dan redirect; `tests/e2e/auth-studio.spec.ts` menguji UI enam kartu dan jalur kosong.

**FR-STUDIO-03 — Kepemilikan dan isolasi.** Setiap halaman terautentikasi dan service memeriksa `owner_id = session.user.id`. ID aplikasi milik pengguna lain harus mengembalikan `notFound()` atau error otorisasi tanpa membocorkan keberadaan, bukan 403. Service menerima `ownerId` eksplisit.
- Acceptance: `tests/integration/ownership.test.ts` dan `tests/security/cross-account.test.ts` menguji seluruh operasi baca/tulis/ekspor untuk aplikasi lintas akun dan memastikan respons tidak membedakan keberadaan resource.

**FR-STUDIO-04 — `/studio/[appId]/settings`.** Mendukung rename aplikasi (1–80 karakter), pemilihan tema aplikasi (3 opsi: `lacquer`, `paper`, `moss`), menyalin URL publik bila ada, dan menghapus aplikasi dengan mengetik nama aplikasi. Penghapusan bersifat permanen, cascade ke versi/rekaman, lalu redirect ke `/studio`.
- Acceptance: `tests/e2e/auth-studio.spec.ts` menguji rename, perubahan tema, salin URL, validasi ketik nama, dan redirect setelah hapus; `tests/integration/apps-drafts.test.ts` memverifikasi cascade dan pembebasan kuota.

**FR-STUDIO-05 — Kuota 50 aplikasi per akun.** Pembuatan aplikasi ke-51 ditolak di server dan tombol tambah nonaktif dengan penjelasan saat kuota tercapai. Penghapusan aplikasi membebaskan kuota.
- Acceptance: `tests/integration/apps-drafts.test.ts` menguji batas 50, penolakan server, pembebasan setelah hapus, dan isolasi kuota antar-akun.

### Editor

**FR-EDIT-01 — Shell editor responsif.** Route `/studio/[appId]`. Desktop ≥1200 px: panel kiri 240 px berisi daftar Halaman dan Struktur blok (tombol "Kelola koleksi" membuka Sheet koleksi), tengah stage preview hidup, panel kanan 320 px berisi Inspector kontekstual. Tablet 768–1199 px: panel kiri dan kanan menjadi Sheet yang dibuka tombol. Mobile <768 px: stage penuh dengan bottom tab "Struktur", "Tambah", dan "Atur". Semua fitur dapat dijangkau tanpa hover.
- Acceptance: `tests/e2e/editor.spec.ts` menguji layout pada viewport 1440, 768, 390 dan akses keyboard ke semua panel, tombol, dan Sheet.

**FR-EDIT-02 — Top bar editor.** Top bar memuat kembali ke `/studio`, nama aplikasi dengan edit inline (1–80 karakter), status simpan (`Menyimpan…`, `Tersimpan`, `Gagal menyimpan — Coba lagi`, `Konflik`), toggle perangkat Ponsel 390 / Desktop 1280, tombol **Pratinjau**, dan **Terbitkan**.
- Acceptance: `tests/e2e/editor.spec.ts` memeriksa seluruh kontrol, edit nama, status simpan, toggle perangkat 390/1280, serta tombol Pratinjau dan Terbitkan.

**FR-EDIT-03 — Halaman.** Pengguna dapat menambah halaman (maksimal 8), menghapus halaman (minimal 1 tersisa), mengubah judul, path, dan lebar (`narrow` 640 px / `wide` 960 px), serta mengubah urutan halaman hanya lewat tombol naik/turun yang dapat dioperasikan keyboard. Halaman pertama selalu `path: ''`. Tidak ada drag-and-drop.
- Acceptance: `tests/unit/editor-validation.test.ts` menguji batas halaman, path unik, dan urutan; `tests/e2e/editor.spec.ts` menguji tambah/hapus/reorder via keyboard dan reload.

**FR-EDIT-04 — Blok.** Menambah blok melalui tombol "Tambah blok" dengan menu 7 tipe. Blok baru masuk setelah blok terpilih atau di akhir halaman dan langsung terpilih. Reorder blok hanya lewat tombol naik/turun; hapus blok lewat Inspector dengan konfirmasi inline. Tidak ada drag-and-drop di v1.
- Acceptance: `tests/e2e/editor.spec.ts` menguji penambahan ketujuh tipe, posisi penyisipan, reorder tombol, konfirmasi hapus, dan ketiadaan drag-and-drop; `tests/unit/editor-validation.test.ts` menguji batas 40 blok.

**FR-EDIT-05 — Inspector schema-only.** Inspector hanya mengubah konten dan opsi terbatas yang ada di skema; tidak ada color picker, font picker, input px, CSS, atau layout bebas. Pilihan tema aplikasi ada di `/studio/[appId]/settings` dengan 3 opsi.
- Acceptance: `tests/e2e/editor.spec.ts` memeriksa setiap tipe blok memiliki field Inspector sesuai skema dan tidak ada kontrol terlarang; `docs/quality/UI-AUDIT.md` mencatat hasil audit.

**FR-EDIT-06 — Sheet koleksi.** Sheet berisi daftar koleksi; pengguna dapat menambah/menghapus koleksi, menambah/edit/hapus/urutkan bidang, dan mengubah toggle `publicRead` dengan peringatan bahwa isi koleksi dapat dilihat publik. Perubahan langsung tercermin di preview form/records. Menghapus bidang/koleksi yang masih direferensikan menampilkan peringatan dan publish diblokir sampai referensi diperbaiki.
- Acceptance: `tests/e2e/editor.spec.ts` menguji CRUD koleksi/bidang, reorder tombol, toggle dan peringatan `publicRead`, pembaruan preview, serta peringatan referensi rusak; `tests/unit/editor-validation.test.ts` memastikan referensi rusak memblokir publish.

**FR-EDIT-07 — Autosave, optimistic concurrency, dan retry.** Server Action `saveDraft` dipanggil dengan debounce 800 ms setelah perubahan. Optimistic concurrency memakai `draftRevision`: sukses menaikkan revisi; respons 409 menampilkan banner "Perubahan disimpan di tab lain" dengan aksi "Muat versi terbaru" yang membuang perubahan lokal setelah konfirmasi. Kegagalan jaringan menyimpan state lokal dan retry exponential 1 s/2 s/4 s/8 s maksimum 4 kali, lalu status `Gagal menyimpan — Coba lagi` dengan tombol **Coba lagi**. Sebelum publish, editor memanggil flush simpan dan menunggu sukses.
- Acceptance: `tests/integration/apps-drafts.test.ts` menguji revisi naik, 409, dan penolakan revisi basi; `tests/e2e/editor.spec.ts` menguji debounce 800 ms, banner konflik, muat versi terbaru, retry terjadwal, tombol coba lagi, dan flush sebelum publish.

**FR-EDIT-08 — Undo/redo lokal dan shortcut.** Undo/redo lokal hingga 50 langkah dengan Cmd/Ctrl+Z dan Cmd/Ctrl+Shift+Z, mencakup edit dokumen, tambah, hapus, dan reorder; tidak mencakup perubahan yang sudah dimuat ulang. Cmd/Ctrl+S memaksa simpan segera.
- Acceptance: `tests/unit/history.test.ts` menguji batas 50 langkah, cakupan operasi, dan reset saat muat ulang; `tests/e2e/keyboard-reduced-motion.spec.ts` menguji shortcut di browser.

**FR-EDIT-09 — Pratinjau interaktif.** Mode Pratinjau membuat stage interaktif: navigasi halaman dan submit form disimpan di state lokal tanpa menulis DB; keluar pratinjau mempertahankan dokumen. Tidak ada route preview terpisah.
- Acceptance: `tests/e2e/editor.spec.ts` menguji navigasi halaman, submit form yang tidak menambah `app_records`, dan dokumen tetap utuh setelah keluar pratinjau.

### Publikasi, versi, dan pembatalan terbit

**FR-PUBLISH-01 — Sheet review dan validasi publish.** Tombol Terbitkan membuka sheet review berisi nama, slug (auto-suggest; dapat diedit sebelum publish pertama, read-only setelahnya), jumlah halaman dan koleksi, peringatan bila ada `publicRead`, serta daftar error validasi. Error ditampilkan per halaman/blok dan fokus ke elemen pertama. Selama request tombol disabled dengan teks spinner. Sukses menampilkan URL publik, tombol Salin, dan tombol "Buka aplikasi".
- Acceptance: `tests/unit/editor-validation.test.ts` menguji daftar error per halaman/blok; `tests/e2e/editor.spec.ts` dan `tests/e2e/publish-run.spec.ts` menguji review, slug editable/read-only, peringatan `publicRead`, fokus error pertama, state loading, URL hasil, Salin, dan Buka aplikasi.

**FR-PUBLISH-02 — Publikasi snapshot immutable.** Publish memvalidasi dokumen dan referensi, mem-flush draft, lalu dalam satu transaksi membuat baris `app_versions` berikutnya, mengatur `published_version_id`, serta mengatur `status = 'published'` dan slug bila publish pertama. Publikasi ulang membuat versi baru. Perubahan draft tidak mengubah publik sampai Terbitkan.
- Acceptance: `tests/integration/publish-versions.test.ts` menguji transaksi publish, nomor versi naik, snapshot tidak berubah saat draft diedit, publikasi ulang membuat versi berikutnya, dan kegagalan validasi tidak membuat versi.

**FR-PUBLISH-03 — Aturan dan pembuatan slug.** Slug publik 3–48 karakter `[a-z0-9]` dengan strip tunggal di tengah; dibuat dari nama saat publish pertama dengan lowercase, NFKD, non-alfanumerik menjadi `-`, trim, fallback `app`; unik global; tidak dapat diubah setelah publish pertama; tidak dipakai ulang selama aplikasi ada. Slug terlarang: `api`, `app`, `a`, `www`, `admin`, `studio`, `templates`, `login`, `settings`, `privacy`, `terms`, `health`, `new`, `assets`, `favicon.ico`.
- Acceptance: `tests/unit/slug.test.ts` menguji normalisasi NFKD, fallback, format 3–48, strip tunggal, reserved list, dan keunikan; `tests/integration/publish-versions.test.ts` menguji benturan global dan imutabilitas setelah publish pertama.

**FR-PUBLISH-04 — Versi, pulihkan, dan batalkan terbit.** `/studio/[appId]/versions` menampilkan daftar versi (nomor, waktu, jumlah halaman, label "Terbit saat ini" untuk `published_version_id`). "Pulihkan ke draft" dengan konfirmasi menyalin dokumen versi ke draft dan menaikkan revisi; publik tidak berubah sampai Terbitkan. Versi tidak dapat dihapus. "Batalkan terbit" dengan konfirmasi membuat URL publik 404, status kembali Draft, serta mempertahankan data, draft, dan versi.
- Acceptance: `tests/integration/publish-versions.test.ts` dan `tests/e2e/publish-run.spec.ts` menguji daftar versi, restore tanpa mengubah publik, kenaikan revisi, larangan hapus versi, cancel publish 404, dan data/draft/versi tetap ada.

### Pengaturan dan penghapusan akun

**FR-ACCT-01 — `/settings`.** Pengguna terautentikasi dapat melihat email akun, mengubah nama opsional, memilih preferensi tema Studio, keluar, dan membuka aksi hapus akun. Halaman memakai auth gate server-side dan seluruh perubahan disimpan ke akun aktif.
- Acceptance: `tests/e2e/auth-studio.spec.ts` menguji akses tanpa sesi, tampilan email, edit nama, pilihan tema, sign out, dan aksi hapus akun; `tests/integration/accounts.test.ts` memverifikasi nama tersimpan pada akun yang benar.

**FR-ACCT-02 — Perilaku tema Studio.** Preferensi tema Studio memiliki tiga pilihan: `system` (default), `paper`, dan `lacquer`. Mode `system` mengikuti `prefers-color-scheme` dan diresolusikan ke Paper atau Lacquer. Preferensi disimpan di database dan cookie pra-paint sehingga tema diterapkan sebelum paint tanpa kilatan tema salah. Permukaan publik MicroApp Studio selalu Lacquer; aplikasi di `/a/**` memakai tema dari dokumen terbit.
- Acceptance: `tests/e2e/auth-studio.spec.ts` menguji pilihan Paper/Lacquer, mode `system` pada emulasi `prefers-color-scheme: light` dan `dark`, persistensi setelah reload, serta tidak ada flash tema salah; `docs/quality/UI-AUDIT.md` memverifikasi publik selalu Lacquer.

**FR-ACCT-03 — Hapus akun.** Penghapusan akun memerlukan konfirmasi dengan mengetik email akun. Sistem menampilkan peringatan permanen dan anjuran ekspor CSV lebih dahulu, lalu menghapus akun beserta seluruh aplikasi, versi, rekaman, dan sesi secara cascade segera dan permanen, mengakhiri sesi, dan mengarahkan ke `/`.
- Acceptance: `tests/integration/accounts.test.ts` menguji teks konfirmasi, cascade ke apps/versions/records/sessions, dan penolakan terhadap akun lain; `tests/e2e/auth-studio.spec.ts` menguji dialog konfirmasi, validasi email, dan redirect setelah hapus.

## §8 Runtime publik, kiriman, rekaman

**FR-PUBLISH-05 — Runtime `/a/[slug]` dan `/a/[slug]/[page]`.** Hanya merender `published_version_id` untuk aplikasi berstatus `published`; draft, belum terbit, atau slug tidak dikenal mengembalikan `notFound()` 404. Halaman pertama di `/a/[slug]`, halaman lain di `/a/[slug]/[path]`; path tidak dikenal 404. Navigasi antar halaman memakai `<Link>`. Halaman mengirim `X-Robots-Tag: noindex, nofollow` dan meta robots yang sama. Footer memuat atribusi "Dibuat dengan MicroApp Studio" yang menaut ke `/`. Tidak ada data pemilik atau email di halaman publik. Form menampilkan `privacyNote` di bawah tombol bila ada.
- Acceptance: `tests/e2e/publish-run.spec.ts` menguji akses halaman pertama dan subhalaman, navigasi, 404 untuk draft/unpublished/path asing, header dan meta robots, atribusi, ketiadaan data pemilik, dan `privacyNote`; `tests/security/cross-account.test.ts` memastikan draft tidak bocor.

**FR-RUN-01 — Validasi form klien dan server.** Form publik memakai Server Action. Validasi server selalu dijalankan ulang dari dokumen versi terbit, bukan dari klien: `text` 1–500; `longText` 1–5000; `email` ≤254 dengan format valid; `number` finite dalam ±1e12; `select` salah satu opsi; `date` berformat `YYYY-MM-DD` dan valid; `checkbox` boolean (`required` harus `true`). Bidang wajib menolak kosong; opsional kosong disimpan `null` atau tidak disimpan; key asing dibuang; payload >32 KB ditolak. Error Indonesia per bidang, `aria-describedby`, dan fokus ke error pertama.
- Acceptance: `tests/unit/fields.test.ts` menguji setiap tipe, batas, required/opsional, opsi select, tanggal tidak valid, key asing dibuang, dan payload >32 KB; `tests/e2e/publish-run.spec.ts` menguji error inline, `aria-describedby`, dan fokus pertama.

**FR-RUN-02 — Submit, sukses inline, dan honeypot.** Honeypot tersembunyi bernama `website_url` (`tabIndex=-1`, `autocomplete=off`, `aria-hidden`); jika terisi, server mengembalikan sukses tanpa menulis data. Sukses mengganti form dengan panel sukses berisi `successTitle` dan `successText` di dalam `aria-live="polite"` tanpa redirect atau reload. Tombol kirim disabled saat pending sehingga tidak dapat double-submit.
- Acceptance: `tests/integration/records-quota.test.ts` menguji honeypot tidak menulis baris dan submit valid menulis satu baris; `tests/e2e/publish-run.spec.ts` menguji panel sukses inline, tidak ada redirect/reload, dan pencegahan double-submit.

**FR-RUN-03 — Penulisan rekaman dan binding koleksi.** Setiap kiriman sah menulis satu baris `app_records` dengan `app_id`, `version_id` versi terbit saat itu, `collection_key`, dan `data` JSON tervalidasi. Form publik hanya boleh menulis ke koleksi yang direferensikan blok `form` pada versi terbit untuk halaman tersebut; pengunjung tidak dapat memilih `collectionKey` bebas.
- Acceptance: `tests/integration/records-quota.test.ts` menguji baris tersimpan dengan versi benar dan percobaan memalsukan `collectionKey` ditolak; `tests/security/abuse.test.ts` menguji payload yang dimodifikasi.

**FR-RUN-04 — Rate limit kiriman publik.** Batas 10 kiriman per menit dan 60 kiriman per jam per kombinasi (IP, app). Saat terlampaui, server mengembalikan pesan "Terlalu banyak percobaan. Coba lagi beberapa saat lagi." tanpa detail internal. Tidak ada CAPTCHA pihak ketiga.
- Acceptance: `tests/integration/rate-limit.test.ts` menguji kedua jendela, isolasi per app, pesan generik, dan tidak ada penulisan record saat limit tercapai.

### Rekaman dan ekspor

**FR-DATA-01 — Halaman data `/studio/[appId]/data`.** Menampilkan tab per koleksi, tabel di desktop atau daftar kartu di mobile, pencarian case-insensitive atas nilai teks (ILIKE `data::text`), urutan default `created_at desc`, pagination 50 rekaman, dan detail rekaman sebagai Sheet. Semua data dibatasi pada pemilik aplikasi.
- Acceptance: `tests/e2e/records.spec.ts` menguji tab koleksi, pencarian, urutan, pagination 50, tampilan 1440/390, dan Sheet detail; `tests/integration/records-quota.test.ts` menguji isolasi dan query pencarian.

**FR-DATA-02 — CRUD rekaman manual.** Pemilik dapat menambah, mengedit, dan menghapus rekaman. Validasi memakai dokumen versi terbit saat ini, atau draft bila aplikasi belum pernah terbit. Kuota dicek di server; error validasi berbahasa Indonesia per bidang.
- Acceptance: `tests/integration/records-quota.test.ts` menguji tambah/edit/hapus, validasi terhadap versi terbit vs draft, isolasi owner, dan penolakan kuota; `tests/e2e/records.spec.ts` menguji alur UI lengkap.

**FR-DATA-03 — Ekspor CSV.** `GET /api/apps/[appId]/export/[collectionKey]` wajib sesi dan kepemilikan. Header `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="<slug-or-appId>-<collection>-YYYYMMDD.csv"`. Kolom adalah bidang koleksi saat ini ditambah `created_at` dalam ISO; format RFC 4180, UTF-8 BOM, newline `\r\n`; sel yang diawali `=`, `+`, `-`, `@`, tab, atau CR diberi prefix `'` untuk mencegah formula injection; respons streaming.
- Acceptance: `tests/unit/csv.test.ts` menguji escaping RFC 4180, BOM, CRLF, prefix formula, dan penamaan file; `tests/integration/csv-export.test.ts` menguji auth, kepemilikan, header, isi streaming, dan koleksi kosong; `tests/e2e/records.spec.ts` menguji unduhan dari UI.

**FR-DATA-04 — Kuota rekaman.** Batas keras di server: 5.000 rekaman per aplikasi dan 20.000 rekaman per akun. Saat kuota aplikasi penuh, form publik menampilkan "Form ini sedang tidak menerima kiriman." tanpa detail internal; tambah/edit manual ditolak dengan pesan yang menjelaskan batas. Menghapus aplikasi atau rekaman membebaskan kuota.
- Acceptance: `tests/integration/records-quota.test.ts` menguji batas 5.000/aplikasi dan 20.000/akun, penolakan publik dan manual, pesan yang benar, serta pembebasan setelah hapus.

## §9 Arsitektur & stack

**NFR-ARCH-01 — Stack tunggal di root repo.** Satu aplikasi Next.js 16 App Router + React 19 + TypeScript strict di root repo (bukan workspace); Node 24; PostgreSQL 16 + Drizzle ORM (driver `postgres`); Better Auth (magic link) + Resend HTTP API via `fetch` untuk production; Zod; CSS Modules + tokens CSS; Pino; Vitest + Testing Library + Playwright + axe. **Hapus** Tailwind, komponen pihak ketiga, state library, Monaco, dexie, sqlite-wasm, WASM, Rust, service worker/PWA. Tidak ada worker/proses background; pembersihan rate limit dilakukan oportunistik saat request (mis. peluang 1% menghapus window >24 jam).
- Acceptance: pemeriksaan manifest dan struktur repo (`npm ls --depth=0`, `test ! -d packages`, `test ! -d apps`) memastikan hanya dependency dan folder yang diizinkan; `tests/security/headers-csp.test.ts` memastikan tidak ada service worker; `npm run lint` gagal bila modul terlarang diimpor.

**NFR-ARCH-02 — Modular monolith dan batas modul.** Struktur wajib:
- `src/app/**` — route, layout, `actions.ts`, dan `route.ts` tipis.
- `src/modules/accounts/**` — konfigurasi Better Auth, magic link, sesi, hapus akun.
- `src/modules/apps/**` — dokumen Zod, validasi, draft, publish, versi, slug.
- `src/modules/records/**` — validasi kiriman, kuota, CRUD, CSV, rate limit.
- `src/modules/templates/**` — katalog enam template dan helper pembuatan draft.
- `src/modules/security/**` — rate limit database, header/CSP.
- `src/components/ui/**` dan `src/components/app-renderer/**` — primitif dan renderer; tidak boleh mengimpor DB atau service server.
- `src/db/**` (schema Drizzle, client), `drizzle/**` (SQL migration), `src/lib/**` (env, logger, copy, errors, ids), `tests/**` (unit, integration, e2e, security, load).

Aturan boundary: komponen klien tidak pernah mengimpor modul server; hanya `src/modules/**` dan `src/app/**` server yang mengakses DB; modul tidak mengimpor `src/app/**`; route tidak berisi logika bisnis; service menerima `ownerId` eksplisit. Aturan ditegakkan dengan ESLint `no-restricted-imports` dan review.
- Acceptance: `npm run lint` gagal untuk impor yang melanggar boundary; `docs/quality/ACCEPTANCE.md` mencatat review struktur; `tests/security/cross-account.test.ts` membuktikan `ownerId` diterapkan di service.

**NFR-ARCH-03 — Rendering, Server Action, dan konfigurasi build.** Server Components menjadi default; Client Components hanya untuk editor, form interaktif, plate landing, dan dialog. Semua HTML dinamis dirender SSR dengan nonce CSP per request; aset statis dan font di-cache immutable. Mutasi memakai Server Actions; tidak ada `useEffect` fetch untuk data halaman. Autosave editor boleh memanggil Server Action dari klien. Server Action memvalidasi dengan Zod yang sama dengan form klien dan mengembalikan error sebagai nilai `{ ok: false, code, fieldErrors? }`; kesalahan pengguna tidak dilempar sebagai exception. `next.config.ts` tanpa `output: 'export'`; Next.js image optimization tidak dipakai karena tanpa gambar; body limit action default; compression aktif.
- Acceptance: `npm run lint` dan review komponen memastikan aturan Client Component; `tests/security/headers-csp.test.ts` memverifikasi nonce dan CSP pada HTML dinamis; test integration Server Action memverifikasi bentuk error `{ ok: false, code, fieldErrors? }`; konfigurasi build diperiksa di `docs/quality/ACCEPTANCE.md`.

## §10 Model data PostgreSQL

**NFR-DB-01 — Skema PostgreSQL.** Tabel Better Auth dibuat via Drizzle adapter dan tidak diubah manual: `user`, `session`, `account`, `verification`. Tabel produk:
- `apps`: `id uuid` primary key (UUIDv7); `owner_id text not null references user(id) on delete cascade`; `name varchar(80) not null`; `slug varchar(48) unique null`; `status varchar(16) not null default 'draft'` dengan check `('draft','published')`; `draft_document jsonb not null`; `draft_revision integer not null default 1`; `published_version_id uuid null references app_versions(id) on delete set null`; `created_at timestamptz`; `updated_at timestamptz`; index `(owner_id, updated_at desc)`.
- `app_versions`: `id uuid` primary key (UUIDv7); `app_id uuid not null references apps(id) on delete cascade`; `version integer not null`; `document jsonb not null`; `created_at timestamptz`; unique `(app_id, version)`; index `(app_id, version desc)`.
- `app_records`: `id uuid` primary key (UUIDv7); `app_id uuid not null references apps(id) on delete cascade`; `version_id uuid not null references app_versions(id) on delete cascade`; `collection_key text not null`; `data jsonb not null`; `created_at timestamptz`; `updated_at timestamptz`; index `(app_id, collection_key, created_at desc)` dan `(app_id, collection_key, updated_at desc)`.
- `rate_limits`: `scope text not null`; `key text not null`; `window_start timestamptz not null`; `count integer not null`; primary key `(scope, key, window_start)`; index `window_start`. Operasi consume memakai `INSERT ... ON CONFLICT DO UPDATE SET count = count + 1 RETURNING count` dengan fixed window. `key` adalah HMAC-SHA256 dari IP/email memakai secret server; IP dan email mentah tidak disimpan di tabel ini. Baris window >24 jam dihapus oportunistik saat request (peluang 1%).

- Acceptance: `tests/integration/schema.test.ts` memeriksa tabel, kolom, check constraint, unique constraint, foreign key cascade/set null, dan index melalui database PostgreSQL nyata; migrasi Drizzle dijalankan dari state kosong.

**NFR-DB-02 — ID, waktu, transaksi, dan migrasi.** Semua ID aplikasi, versi, dan rekaman adalah UUIDv7 memakai paket `uuid`; ID halaman dan blok di dokumen adalah UUIDv4 dari browser. Semua timestamp UTC `timestamptz`. FK memakai `on delete cascade`; penghapusan akun cascade ke apps lalu versions/records. Publish (buat versi + update apps + slug) berjalan dalam transaksi. Tidak ada tabel audit, usage, atau telemetry; log aplikasi bukan data produk. Migrasi Drizzle masuk git; migrasi merusak mengikuti expand/contract; `db:push` dilarang di production.
- Acceptance: `tests/integration/schema.test.ts` memverifikasi format UUID dan waktu; `tests/integration/publish-versions.test.ts` memverifikasi rollback transaksi; `tests/integration/accounts.test.ts` memverifikasi cascade penghapusan akun; CI menjalankan `npm run db:migrate` dari database kosong.

## §11 Keamanan, privasi, abuse

**NFR-SEC-01 — Otorisasi, sesi, dan kredensial.** Setiap service memeriksa kepemilikan resource; publik hanya membaca `status = 'published'` dengan `published_version_id`; form publik hanya menulis ke koleksi yang direferensikan blok `form` pada versi terbit halaman tersebut. Sesi Better Auth berumur 30 hari; cookie sesi `HttpOnly`, `Secure` di production, `SameSite=Lax`; `BETTER_AUTH_SECRET` minimal 32 karakter. Magic link adalah satu-satunya metode auth, token sekali pakai 15 menit, dan tidak membocorkan apakah email terdaftar. Sign out menginvalidasi sesi; hapus akun menghapus semua data.
- Acceptance: `tests/security/cross-account.test.ts` menguji lintas akun untuk seluruh service dan route; `tests/integration/auth.test.ts` memeriksa atribut cookie, umur sesi, token sekali pakai, invalidasi sign out, dan tidak ada enumerasi email; `tests/unit/env.test.ts` menolak secret <32 karakter.

**NFR-SEC-02 — XSS dan CSP.** React escaping wajib; tanpa HTML, Markdown, atau `dangerouslySetInnerHTML`. URL link divalidasi skemanya; link eksternal memakai `rel="noopener noreferrer nofollow"`. CSP per request: `default-src 'self'; script-src 'self' 'nonce-<request>'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`, tanpa `unsafe-eval`. Nonce dibuat per request untuk semua route HTML melalui middleware dan diekspos ke Next.
- Acceptance: `tests/security/headers-csp.test.ts` memeriksa string CSP dan nonce unik per request pada seluruh route HTML; `tests/security/render-xss.test.tsx` dan pemeriksaan kode memastikan tidak ada `dangerouslySetInnerHTML` serta URL berbahaya ditolak.

**NFR-SEC-03 — Security header.** Production mengirim `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`; semua respons mengirim `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, dan `X-Frame-Options: DENY`.
- Acceptance: `tests/security/headers-csp.test.ts` memeriksa seluruh header pada route HTML dan handler; HSTS hanya diwajibkan di production.

**NFR-SEC-04 — Privasi dan logging.** Kumpulkan hanya email akun, nama opsional, dan isi form. IP/email untuk rate limit hanya disimpan sebagai HMAC (NFR-DB-01). Tanpa cookie analitik/iklan, script pihak ketiga, atau fingerprinting. Log tidak boleh memuat email, token, isi `data` form, cookie, atau header Authorization; redact; simpan `requestId`, route, status, durasi, dan user ID ter-hash bila perlu. `/privacy` dan `/terms` menyatakan fakta ini dan `SUPPORT_EMAIL`; keduanya bukan nasihat hukum.
- Acceptance: `tests/security/log-redaction.test.ts` memicu log dengan data sensitif dan memastikan tidak ada PII mentah; `tests/e2e/landing.spec.ts` memverifikasi tidak ada request pihak ketiga atau cookie non-esensial; `tests/integration/auth.test.ts` memeriksa key rate limit berupa HMAC dan tidak ada IP/email mentah.

**NFR-SEC-05 — Abuse, batas input, dan SSRF.** Rate limit berbasis database tanpa Redis; honeypot form publik; batas payload 32 KB, panjang teks, kuota, dan ukuran dokumen 100 KB. Tidak ada fetch URL eksternal dari input pengguna (tidak ada SSRF). CSV disanitasi terhadap formula injection. Publikasi hanya untuk pengguna terautentikasi; magic link rate-limited. Tanpa CAPTCHA pihak ketiga.
- Acceptance: `tests/security/abuse.test.ts`, `tests/unit/fields.test.ts`, `tests/unit/document.test.ts`, `tests/integration/rate-limit.test.ts`, dan `tests/integration/csv-export.test.ts` menguji setiap batas dan sanitasi.

## §12 NFR, skala, kualitas

**NFR-SCALE-01 — Skala referensi.** 10.000 akun, 50.000 aplikasi, dan 5 juta rekaman; 100 pageview/detik dan 20 kiriman/detik pada puncak dengan 2 instance web + PostgreSQL 16 (4 vCPU). Arsitektur web stateless (sesi di PostgreSQL) dapat ditambah instance secara horizontal.
- Acceptance: `docs/quality/ACCEPTANCE.md` mencatat review arsitektur stateless dan hasil `npm run load:test`; sesi tersimpan di PostgreSQL diuji di `tests/integration/auth.test.ts`.

**NFR-REL-01 — SLO dan pemulihan.** Ketersediaan 99,9% per bulan; p95 end-to-end ≤500 ms dan p99 ≤800 ms pada beban uji PRD §12 (server processing time p95 ≤300 ms); error rate 5xx <0,1%; RPO ≤5 menit (PITR PostgreSQL terkelola); RTO ≤1 jam. Backup/restore drill wajib di Stage 8.
- Acceptance: `npm run load:test` mengukur p95/p99 dan error rate; drill `pg_dump` → database baru → `pg_restore` → verifikasi jumlah baris dan `/api/health` dicatat di `docs/OPERATIONS.md` dan `docs/quality/ACCEPTANCE.md`.

**NFR-PERF-01 — Anggaran performa landing.** Landing LCP ≤2,0 s p75 mobile (Slow 4G/4× CPU), CLS ≤0,05, INP ≤200 ms; Lighthouse mobile performance ≥90 dan accessibility ≥95 untuk `/`, `/templates`, dan `/templates/[slug]`. Diukur pada `next start` production dengan perintah:
```bash
CHROME_PATH=$(node -e "console.log(require('playwright').chromium.executablePath())") npx lighthouse@latest http://localhost:3000/ --form-factor=mobile --throttling-method=simulate --only-categories=performance,accessibility --output=json --output-path=/tmp/microapp-lighthouse-home.json --chrome-flags="--headless=new --no-sandbox" --quiet
```
Ulangi perintah yang sama untuk `http://localhost:3000/templates` dengan output `/tmp/microapp-lighthouse-templates.json` dan `http://localhost:3000/templates/intake-klien` dengan output `/tmp/microapp-lighthouse-template-detail.json`.
- Acceptance: ketiga laporan Lighthouse memenuhi performance ≥90 dan accessibility ≥95; Core Web Vitals sesuai anggaran; hasil dicatat di `docs/quality/UI-AUDIT.md` dan `docs/quality/ACCEPTANCE.md`.

**NFR-PERF-02 — Anggaran JavaScript dan stabilitas font.** Initial JS gzip ≤160 KB untuk landing, ≤110 KB untuk aplikasi publik, dan ≤220 KB untuk editor. Tidak ada layout shift dari font; gunakan `size-adjust` atau fallback metrik.
- Acceptance: output `npm run build` dianalisis untuk tiga kategori rute dan ukuran gzip dicatat di `docs/quality/ACCEPTANCE.md`; angka melebihi anggaran memblokir rilis; CLS ≤0,05 pada Lighthouse.

**NFR-PERF-03 — Load test.** `autocannon` (devDependency) dijalankan dengan `next start` + PostgreSQL lokal: 20 rps `GET /a/load-test` selama 30 detik menghasilkan p95 ≤500 ms dan 0 respons 5xx; 5 rps submit form selama 30 detik menghasilkan 0 respons 5xx. Fixture seed deterministik disediakan untuk load test.
- Acceptance: `npm run load:test` mencetak metrik dan keluar 0 hanya jika threshold terpenuhi; fixture tercatat di `tests/load/load-test.mjs`; hasil dicatat di `docs/quality/ACCEPTANCE.md`.

**NFR-A11Y-01 — Aksesibilitas.** WCAG 2.2 AA; axe 0 critical/serious di semua route utama pada 1440 px dan 390 px; seluruh alur dapat dilayani keyboard-only termasuk editor; focus visible 3 px + offset 2 px; target sentuh ≥44 px untuk aksi utama; zoom 200% tanpa clipping; `prefers-reduced-motion`; error diumumkan via live region; label/aria benar.
- Acceptance: `tests/e2e/a11y.spec.ts` menjalankan axe pada seluruh route utama di 1440/390; `tests/e2e/keyboard-reduced-motion.spec.ts` menguji keyboard-only, fokus, zoom 200%, dan reduced motion; `docs/quality/UI-AUDIT.md` mencatat hasil.

**NFR-BROWSER-01 — Dukungan browser.** Dua versi terakhir Chrome, Edge, Firefox, dan Safari; iOS Safari 16+; viewport 360–1920 px.
- Acceptance: Playwright menjalankan alur utama pada Chromium desktop/mobile 1440/390; smoke lintas-browser WebKit/Firefox dan matriks manual Safari iOS 16+ dicatat di `docs/quality/UI-AUDIT.md`; tidak ada clipping pada 360/1920.

**NFR-SEO-01 — SEO dan indeks.** `/`, `/templates`, `/templates/[slug]`, `/privacy`, dan `/terms` indexable dengan metadata unik, canonical, dan Open Graph dasar tanpa gambar eksternal. `/a/**` noindex melalui header dan meta. `robots.txt` melarang `/studio`, `/api`, `/a`; `sitemap.xml` hanya memuat route indexable termasuk keenam template.
- Acceptance: `tests/e2e/seo.spec.ts` memeriksa metadata, canonical, OG, `robots.txt`, `sitemap.xml`, header dan meta noindex `/a/**`, serta 404 route v3.

**NFR-TEST-01 — Testing minimum.** Unit (validasi dokumen, template, slug, CSV, validasi field); integration PostgreSQL (auth/ownership, optimistic concurrency, publish/versi/rollback, kuota, rate limit, honeypot, cascade, CSV); e2e Playwright (alur utama §3, mobile + desktop, axe, reduced motion); security test (header/CSP, lintas akun, akses draft via URL publik); load test `autocannon`. Tidak ada target coverage angka, tetapi setiap `FR-*` dan `NFR-*` memiliki minimal satu test/check di acceptance matrix Stage 9.
- Acceptance: `npm test`, `npm run test:e2e`, dan `npm run load:test` lulus; `docs/quality/ACCEPTANCE.md` memetakan setiap requirement ke bukti yang benar-benar dijalankan.

**NFR-MAINT-01 — Definisi selesai rilis.** Semua requirement diterima; gate CI hijau dari clean install; audit dan critique Impeccable final tanpa P0/P1 terbuka; tidak ada placeholder; dokumentasi deploy, rollback, backup, dan operasi tersedia; tag `v4.0.0` dibuat.
- Acceptance: `docs/quality/UI-AUDIT.md` final tanpa P0/P1 terbuka; `docs/quality/ACCEPTANCE.md` lengkap; `docs/OPERATIONS.md` ada; `npm ci` dan seluruh gate PRD §13 lulus; `git tag v4.0.0`.

## §13 Operasional & deployment

**NFR-OPS-01 — Scripts, environment, CI, dan image.** Script root: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`, `db:generate`, `db:migrate`, `load:test`. `test` menjalankan Vitest unit + integration dan membutuhkan `DATABASE_URL`; CI menyediakan service PostgreSQL 16. `compose.yaml` menyediakan service `db` dengan `postgres:16-alpine` dan healthcheck untuk dev.

Environment divalidasi Zod saat boot dan gagal cepat dengan pesan jelas:
- `APP_URL` (URL absolut);
- `DATABASE_URL`;
- `BETTER_AUTH_SECRET` (minimal 32 karakter);
- `EMAIL_TRANSPORT` (`console | file | resend`);
- `EMAIL_FROM`;
- `RESEND_API_KEY`;
- `EMAIL_OUTBOX_DIR` (wajib untuk `file`);
- `SUPPORT_EMAIL` (wajib di production);
- `LOG_LEVEL` (opsional, default `info`);
- `PORT` (opsional).

`.env.example` mencantumkan semua variabel tanpa nilai rahasia. Secret tidak pernah masuk bundle klien. Production mewajibkan `EMAIL_TRANSPORT=resend`, `EMAIL_FROM`, `RESEND_API_KEY`, dan `SUPPORT_EMAIL`; `console` hanya dev/test dan `file` hanya test.

CI GitHub Actions memiliki satu job `verify`: `npm ci`, `npm run db:migrate` ke service PostgreSQL, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`, dan `npx impeccable detect` pada source utama. Temuan Impeccable harus 0 atau dijelaskan di PR; detector tidak dijadikan gate keras bila membutuhkan mesin eksternal yang tidak tersedia. Job build Docker opsional setelah verify.

Deployment memakai Docker multi-stage Node 24 (non-root, `output: 'standalone'`); `npm run db:migrate` dijalankan sebelum instance baru menerima trafik; readiness memakai `GET /api/health`. Tanpa worker atau cron; aset statis immutable, HTML dinamis.
- Acceptance: `tests/unit/env.test.ts` menguji seluruh aturan env; `compose.yaml`, `Dockerfile`, `.env.example`, dan `.github/workflows/ci.yml` diperiksa pada Stage 1 gate dan CI `verify` hijau dari clean install; `/api/health` 200 dengan database.

**NFR-OPS-02 — Observability, health, dan runbook.** Log JSON Pino ke stdout memuat `requestId`, route, status, durasi, dan level. Error boundary menampilkan ID error. `instrumentation.ts` hook `onRequestError` mencatat stack tanpa PII. `/api/health` untuk liveness/readiness menjalankan `select 1`, tanpa auth, `Cache-Control: no-store`. `docs/OPERATIONS.md` memuat runbook singkat: deploy, rollback image, restore backup `pg_dump`/`pg_restore` ke database baru + verifikasi, rotasi `BETTER_AUTH_SECRET` (mengakhiri semua sesi), serta insiden email dan database.
- Acceptance: `tests/integration/health-logging.test.ts` memverifikasi `/api/health`, format log, redaksi, dan `onRequestError`; `docs/OPERATIONS.md` ditinjau dan drill restore dijalankan pada Stage 8 dengan hasil dicatat.

## §14 Acceptance matrix

Setiap requirement di bawah memiliki minimal satu stage pemilik dan satu bukti uji. Bukti dijalankan ulang pada Stage 9 dan dirangkum di `docs/quality/ACCEPTANCE.md`.

### Publik, autentikasi, Studio, editor

| Requirement | Ringkasan | Stage | Bukti uji |
|---|---|---|---|
| FR-PUB-01 | Landing Persuade SSR, plate hidup | 7 | `tests/e2e/landing.spec.ts`, `docs/quality/UI-AUDIT.md` |
| FR-PUB-02 | PublicHeader/Footer | 7 | `tests/e2e/landing.spec.ts`, `tests/e2e/templates.spec.ts` |
| FR-PUB-03 | Galeri enam template + demo | 2 | `tests/e2e/templates.spec.ts` |
| FR-PUB-04 | Detail template + CTA + 404 | 2 | `tests/e2e/templates.spec.ts` |
| FR-PUB-05 | Halaman legal faktual | 7 | `tests/e2e/seo.spec.ts`, `docs/quality/UI-AUDIT.md` |
| FR-PUB-06 | 404/error boundary + tanpa redirect v3 | 7 | `tests/e2e/errors.spec.ts` |
| FR-AUTH-01 | Permintaan magic link sekali pakai | 3 | `tests/integration/auth.test.ts`, `tests/e2e/auth-studio.spec.ts` |
| FR-AUTH-02 | Callback, sesi, validasi `next` | 3 | `tests/integration/auth.test.ts`, `tests/e2e/auth-studio.spec.ts` |
| FR-AUTH-03 | Auth gate server-side | 3 | `tests/integration/ownership.test.ts`, `tests/e2e/auth-studio.spec.ts` |
| FR-AUTH-04 | Rate limit magic link | 3 | `tests/integration/rate-limit.test.ts` |
| FR-AUTH-05 | Sign out invalidasi sesi | 3 | `tests/integration/auth.test.ts`, `tests/e2e/auth-studio.spec.ts` |
| FR-AUTH-06 | Transport email console/file/resend | 3 | `tests/unit/env.test.ts`, `tests/e2e/auth-studio.spec.ts` |
| FR-STUDIO-01 | `/studio` daftar aplikasi | 3 | `tests/e2e/auth-studio.spec.ts`, `tests/integration/apps-drafts.test.ts` |
| FR-STUDIO-02 | `/studio/new` template/kosong | 3 | `tests/integration/apps-drafts.test.ts`, `tests/e2e/auth-studio.spec.ts` |
| FR-STUDIO-03 | Kepemilikan dan isolasi | 3 | `tests/integration/ownership.test.ts`, `tests/security/cross-account.test.ts` |
| FR-STUDIO-04 | Pengaturan dan hapus aplikasi | 3 | `tests/e2e/auth-studio.spec.ts`, `tests/integration/apps-drafts.test.ts` |
| FR-STUDIO-05 | Kuota 50 aplikasi | 3 | `tests/integration/apps-drafts.test.ts` |
| FR-EDIT-01 | Shell editor responsif | 4 | `tests/e2e/editor.spec.ts` |
| FR-EDIT-02 | Top bar dan status simpan | 4 | `tests/e2e/editor.spec.ts` |
| FR-EDIT-03 | CRUD dan reorder halaman | 4 | `tests/unit/editor-validation.test.ts`, `tests/e2e/editor.spec.ts` |
| FR-EDIT-04 | Tujuh blok dan reorder tombol | 4 | `tests/e2e/editor.spec.ts`, `tests/unit/editor-validation.test.ts` |
| FR-EDIT-05 | Inspector schema-only | 4 | `tests/e2e/editor.spec.ts`, `docs/quality/UI-AUDIT.md` |
| FR-EDIT-06 | Sheet koleksi dan referensi | 4 | `tests/e2e/editor.spec.ts`, `tests/unit/editor-validation.test.ts` |
| FR-EDIT-07 | Autosave, revisi, 409, retry | 4 | `tests/integration/apps-drafts.test.ts`, `tests/e2e/editor.spec.ts` |
| FR-EDIT-08 | Undo/redo 50 dan shortcut | 4 | `tests/unit/history.test.ts`, `tests/e2e/keyboard-reduced-motion.spec.ts` |
| FR-EDIT-09 | Pratinjau interaktif ephemeral | 4 | `tests/e2e/editor.spec.ts` |

### Publikasi, runtime, data, akun

| Requirement | Ringkasan | Stage | Bukti uji |
|---|---|---|---|
| FR-PUBLISH-01 | Review publish dan validasi | 5 | `tests/unit/editor-validation.test.ts`, `tests/e2e/publish-run.spec.ts` |
| FR-PUBLISH-02 | Snapshot immutable dan transaksi | 5 | `tests/integration/publish-versions.test.ts` |
| FR-PUBLISH-03 | Aturan slug publik | 5 | `tests/unit/slug.test.ts`, `tests/integration/publish-versions.test.ts` |
| FR-PUBLISH-04 | Versi, restore, batal terbit | 5 | `tests/integration/publish-versions.test.ts`, `tests/e2e/publish-run.spec.ts` |
| FR-PUBLISH-05 | Runtime publik, noindex, 404 | 5 | `tests/e2e/publish-run.spec.ts` |
| FR-RUN-01 | Validasi form klien + server | 5 | `tests/unit/fields.test.ts`, `tests/e2e/publish-run.spec.ts` |
| FR-RUN-02 | Submit inline dan honeypot | 5 | `tests/integration/records-quota.test.ts`, `tests/e2e/publish-run.spec.ts` |
| FR-RUN-03 | Binding koleksi dan versi rekaman | 5 | `tests/integration/records-quota.test.ts`, `tests/security/abuse.test.ts` |
| FR-RUN-04 | Rate limit kiriman publik | 5 | `tests/integration/rate-limit.test.ts` |
| FR-DATA-01 | Halaman data, cari, pagination | 6 | `tests/e2e/records.spec.ts`, `tests/integration/records-quota.test.ts` |
| FR-DATA-02 | CRUD rekaman manual | 6 | `tests/integration/records-quota.test.ts`, `tests/e2e/records.spec.ts` |
| FR-DATA-03 | Ekspor CSV aman | 6 | `tests/unit/csv.test.ts`, `tests/integration/csv-export.test.ts` |
| FR-DATA-04 | Kuota rekaman 5.000/20.000 | 6 | `tests/integration/records-quota.test.ts` |
| FR-DATA-05 | Skema dan batas dokumen | 2 | `tests/unit/document.test.ts` |
| FR-DATA-06 | Renderer semantic dan AppRenderer | 2 | `tests/unit/renderer.test.tsx` |
| FR-DATA-07 | Katalog enam template | 2 | `tests/unit/templates.test.ts` |
| FR-ACCT-01 | `/settings` profil, tema, keluar | 3 | `tests/e2e/auth-studio.spec.ts` |
| FR-ACCT-02 | Tema Studio, cookie pra-paint | 3 | `tests/e2e/auth-studio.spec.ts`, `docs/quality/UI-AUDIT.md` |
| FR-ACCT-03 | Hapus akun dengan ketik email | 3 | `tests/integration/accounts.test.ts`, `tests/e2e/auth-studio.spec.ts` |

### Non-functional requirements

| Requirement | Ringkasan | Stage | Bukti uji |
|---|---|---|---|
| NFR-PRIN-01 | Constrained by design | 4 | `tests/unit/document.test.ts`, `tests/e2e/editor.spec.ts` |
| NFR-PRIN-02 | No executable content | 8 | `tests/security/render-xss.test.tsx`, `tests/security/headers-csp.test.ts` |
| NFR-PRIN-03 | Draft ≠ public | 5 | `tests/integration/publish-versions.test.ts` |
| NFR-PRIN-04 | Satu aksi utama, tanpa pelacakan | 9 | `tests/e2e/landing.spec.ts`, `docs/quality/UI-AUDIT.md` |
| NFR-PRIN-05 | Aksesibel & cepat default | 9 | `docs/quality/ACCEPTANCE.md` |
| NFR-PRIN-06 | Operasional minimal | 9 | `docs/quality/ACCEPTANCE.md` |
| NFR-DESIGN-01 | Dunia visual Atelier Editorial | 2 | `tests/e2e/templates.spec.ts`, `docs/quality/UI-AUDIT.md` |
| NFR-DESIGN-02 | Tipografi terkurasi | 2 | `tests/unit/design-tokens.test.ts`, `docs/quality/UI-AUDIT.md` |
| NFR-DESIGN-03 | Token warna dan kontras | 2 | `tests/unit/design-tokens.test.ts`, `tests/e2e/a11y.spec.ts` |
| NFR-DESIGN-04 | Bentuk, ruang, grid | 2 | `docs/quality/UI-AUDIT.md`, `tests/e2e/templates.spec.ts` |
| NFR-DESIGN-05 | Motion dan reduced motion | 8 | `tests/e2e/keyboard-reduced-motion.spec.ts`, `docs/quality/UI-AUDIT.md` |
| NFR-DESIGN-06 | Komponen primitif | 2 | `tests/unit/primitives.test.tsx`, `docs/quality/UI-AUDIT.md` |
| NFR-COPY-01 | Kamus copy Bahasa Indonesia | 2 | `npm run typecheck`, `docs/quality/UI-AUDIT.md` |
| NFR-ARCH-01 | Stack tunggal dan penghapusan stack lama | 1 | `package.json`, `npm run lint`, `docs/quality/ACCEPTANCE.md` |
| NFR-ARCH-02 | Modular monolith dan boundary | 1 | `npm run lint`, `tests/security/cross-account.test.ts` |
| NFR-ARCH-03 | Rendering, Server Action, konfigurasi build | 8 | `tests/security/headers-csp.test.ts`, `tests/integration/auth.test.ts` |
| NFR-DB-01 | Skema PostgreSQL | 8 | `tests/integration/schema.test.ts` |
| NFR-DB-02 | UUID, transaksi, HMAC, migrasi | 8 | `tests/integration/schema.test.ts`, `tests/integration/rate-limit.test.ts`, `tests/integration/accounts.test.ts` |
| NFR-SEC-01 | Otorisasi, sesi, kredensial | 8 | `tests/security/cross-account.test.ts`, `tests/integration/auth.test.ts` |
| NFR-SEC-02 | XSS, CSP, nonce | 8 | `tests/security/headers-csp.test.ts`, `tests/security/render-xss.test.tsx` |
| NFR-SEC-03 | Security header | 8 | `tests/security/headers-csp.test.ts` |
| NFR-SEC-04 | Privasi, HMAC, log redaction | 8 | `tests/security/log-redaction.test.ts`, `tests/e2e/landing.spec.ts` |
| NFR-SEC-05 | Abuse, batas input, tanpa SSRF | 8 | `tests/security/abuse.test.ts`, `tests/security/cross-account.test.ts` |
| NFR-SCALE-01 | Skala referensi dan web stateless | 8 | `npm run load:test`, `docs/quality/ACCEPTANCE.md` |
| NFR-REL-01 | SLO, RPO, RTO, restore drill | 8 | `npm run load:test`, `docs/OPERATIONS.md`, `docs/quality/ACCEPTANCE.md` |
| NFR-PERF-01 | Lighthouse dan Core Web Vitals | 7 | perintah Lighthouse PRD §12, `docs/quality/UI-AUDIT.md` |
| NFR-PERF-02 | Anggaran JS dan stabilitas font | 8 | `npm run build`, `docs/quality/ACCEPTANCE.md` |
| NFR-PERF-03 | Load test autocannon | 8 | `npm run load:test` |
| NFR-A11Y-01 | WCAG 2.2 AA, axe, keyboard | 9 | `tests/e2e/a11y.spec.ts`, `tests/e2e/keyboard-reduced-motion.spec.ts`, `docs/quality/UI-AUDIT.md` |
| NFR-BROWSER-01 | Dukungan browser dan viewport | 9 | `tests/e2e/a11y.spec.ts`, `docs/quality/UI-AUDIT.md` |
| NFR-SEO-01 | Metadata, robots, sitemap, noindex | 7 | `tests/e2e/seo.spec.ts` |
| NFR-TEST-01 | Testing minimum dan pemetaan | 9 | `npm test`, `npm run test:e2e`, `npm run load:test`, `docs/quality/ACCEPTANCE.md` |
| NFR-OPS-01 | Scripts, env, CI, Docker | 1 | `tests/unit/env.test.ts`, CI `verify`, `/api/health` |
| NFR-OPS-02 | Observability, health, runbook | 8 | `tests/integration/health-logging.test.ts`, `docs/OPERATIONS.md` |
| NFR-MAINT-01 | Definisi selesai rilis | 9 | `docs/quality/UI-AUDIT.md`, `docs/quality/ACCEPTANCE.md`, tag `v4.0.0` |
