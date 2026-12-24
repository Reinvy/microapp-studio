# PRODUCT — MicroApp Studio v5

## Produk

MicroApp Studio adalah studio web cloud-first untuk **merancang, menyesuaikan, menerbitkan, dan menjalankan micro-app** — formulir pengumpul data, direktori, katalog, dashboard sederhana, hingga landing mini — di atas **kanvas komponen responsif hibrida** yang kaya dan dapat dikustomisasi tanpa kode.

Authoring wajib memakai akun. Pengunjung aplikasi publik tidak perlu akun. Sumber kebenaran adalah server (PostgreSQL); browser menangani state editor, undo/redo, cache draft lokal sementara, dan transport autosave.

## Mode permukaan

- **Persuade** — landing publik `/`, katalog `/templates` dan `/templates/[slug]`, halaman legal. Default **light**, dengan toggle mode gelap (`public-theme` cookie preferensi tampilan).
- **Operate** — Studio, editor kanvas, data, versi, pengaturan, autentikasi. Studio default **light** (`light`/`dark`/`system`, preferensi DB).
- **Runtime publik aplikasi** — `/a/[slug]` dan `/a/[slug]/[page]` mengikuti tema dokumen terbit (default aplikasi baru `light`, preset `paper`, `moss`, `lacquer` tetap didukung) ditambah override warna/radius/tipografi kustom pemilik.

## Pengguna dan job

- **Operator (utama)** — pemilik usaha/tim operasional non-teknis yang membutuhkan form intake, booking, pesanan, survei, atau direktori. Job: mulai dari template atau pola bagian siap pakai, mengubah isi dan tampilan sesuai brand dalam bahasa Indonesia biasa, menerbitkan ke satu URL cepat, dan mengelola/mengekspor rekaman. Kanvas sudah terisi kerangka awal yang jelas dan pola siap susun agar tidak membingungkan, tetapi pengguna bebas mengubah susunannya.
- **Maker (sekunder)** — freelancer/konsultan yang membuat tool untuk klien. Job: kebebasan menyusun tata letak, container bersarang, grid kolom, tab, posisi bebas, kustomisasi warna/tipografi/spacing/state hover, serta tema merek sendiri, dengan pratinjau perangkat yang akurat (ponsel/tablet/desktop) dan versi yang dapat dipulihkan.
- **Pengunjung publik (tanpa akun)** — orang yang membuka aplikasi atau mengisi form di ponsel. Job: halaman cepat dan jelas, kontras terbaca, target sentuh memadai, validasi inline Indonesia, fokus error pertama yang tidak melompat saat mengetik, dan konfirmasi sukses inline.

## Prinsip mengikat v5

1. **Kanvas hibrida yang bebas namun responsif** — komponen dapat digeser, di-resize, diubah urutan, disusun dalam container (`section`, `container`, `stack`, `grid`, `tabs`), atau diposisikan bebas (x/y). Override gaya & geometri per breakpoint (`mobile` dasar, `tablet` ≥768 px, `desktop` ≥1024 px) disimpan terstruktur di dokumen.
2. **Kustomisasi terstruktur, tanpa konten eksekusi** — 30 tipe komponen lintas 5 kategori (tata letak, konten, interaktif/navigasi, formulir/input, data), diperkaya kontrol visual lengkap. Tetap **tanpa** HTML pengguna, `dangerouslySetInnerHTML`, iframe, Markdown tereksekusi, JavaScript pengguna, atau string CSS bebas. Semua nilai gaya melewati skema Zod dan diserialisasi menjadi properti CSS yang di-whitelist oleh kode tepercaya.
3. **Draft ≠ public dan kompatibilitas versi** — publikasi membuat snapshot immutable di `app_versions`; edit draft tidak mengubah URL publik sampai Terbitkan. Dokumen `schemaVersion: 1` disimpan dan dimigrasikan ke `schemaVersion: 2` murni di memori saat dibaca; baris `app_versions` lama tidak pernah ditulis ulang sehingga URL lama tidak menjadi 404 dan rollback tetap bekerja.
4. **Privasi data sebagai kontrol runtime** — koleksi dengan `publicRead: false` hanya ditulis melalui formulir publik tervalidasi dan tidak pernah dikirim sebagai data rekaman ke browser publik. Query data publik dibatasi pada halaman aktif, koleksi `publicRead: true`, kolom yang dikonfigurasi, dan `LIMIT` SQL per komponen.
5. **Light default & design token 3 lapis** — seluruh permukaan default light dengan palet modern yang kontras AA; token tersusun dalam primitive → semantic → component di `src/styles/tokens.css`, tanpa referensi variabel tak terdefinisi dan tanpa warna hex mentah di CSS Modules.
6. **Aksesibel & dapat dioperasikan keyboard** — WCAG 2.2 AA, semua operasi drag/resize/urut memiliki alternatif tombol, menu, field numerik, atau pintasan keyboard, fokus terlihat, reduced motion dihormati, dan satu CTA utama yang jelas per layar kerja.
7. **Operasional minimal** — satu aplikasi Next.js 16 + satu PostgreSQL; tanpa Redis, worker, queue, object storage, atau Tailwind.

## Alur utama v5

1. **Discover → login → pilih titik awal**: `/` atau `/templates` → coba demo lokal tanpa tulis DB → `/login?next=...` (email + kata sandi sebagai jalur utama, magic link sebagai alternatif; keduanya rate-limited melalui Server Action dan endpoint HTTP auth dibatasi allowlist) → `/studio/new` (pilih 1 template dengan preview + satu CTA utama, atau kanvas kosong terang) → editor.
2. **Susun di kanvas**: pilih komponen dari pustaka 30 komponen atau pola siap pakai (klik atau seret ke kanvas), klik komponen di kanvas untuk memilih, klik dua kali teks untuk edit inline, geser/resize dengan handle atau kontrol numerik, atur gaya di Inspector, atur breakpoint dengan device switcher + zoom fit, kelola koleksi & field di tab Data dan taruh input terhubung ke kanvas.
3. **Autosave & recovery**: debounce 800 ms dengan optimistic concurrency `draftRevision`; retry 1/2/4/8 detik maksimal 4 kali; cadangan lokal `localStorage` untuk pemulihan crash/tab tertutup; konflik 409 menampilkan banner dengan opsi memuat versi server setelah konfirmasi atau mengunduh salinan JSON lokal. Undo/redo menggabungkan burst ketikan/gestur (bukan 1 langkah per huruf).
4. **Preview → Publish**: mode Pratinjau membersihkan kanvas dari chrome editing, menjaga halaman edit terpisah dari halaman navigasi preview, dan menampilkan kiriman uji ke tampilan data lokal tanpa menulis DB. **Terbitkan** mem-flush autosave, membuka review validasi dengan lompat-ke-komponen bermasalah, dan menerbitkan dengan pemeriksaan `expectedRevision` agar tidak menerbitkan draft tab lain yang belum direview.
5. **Visitor submit & data**: validasi klien dan server memakai himpunan field yang benar-benar terhubung sebagai turunan wadah `form` pada versi terbit (bukan daftar klien mentah); honeypot, rate limit (IP + app), dan kuota tetap berlaku. Rekaman manual sebelum publish menyimpan `version_id = NULL` (tanpa versi 0 palsu). Koleksi yang dihapus dari versi baru tetap dapat dilihat/diekspor/dihapus sebagai **arsip** di halaman Data agar kuota selalu bisa dibebaskan.

## Di luar v5

Billing/pembayaran, AI generation, tim/role/kolaborasi real-time, upload file ke object storage, custom domain, kode HTML/CSS/JS bebas milik pengguna, webhook/integrasi API eksternal, marketplace, multi-bahasa runtime, SSO.
