# PRODUCT — MicroApp Studio v4

## Produk

MicroApp Studio adalah studio web cloud-first untuk menyusun, menerbitkan, dan menjalankan micro-app pengumpul data dan direktori dari blok terkurasi — tanpa kode, tanpa kanvas bebas, dan tanpa server milik pengguna.

Authoring wajib memakai akun. Pengunjung aplikasi publik tidak perlu akun. Sumber kebenaran adalah server (PostgreSQL); browser hanya menangani autosave, state editor, dan transport.

## Mode permukaan

- **Persuade** — landing publik `/` dan halaman legal.
- **Operate** — Studio, editor, halaman data, pengaturan, autentikasi, dan aplikasi publik.

## Pengguna dan job

- **Operator (utama)** — pemilik usaha atau tim operasional non-teknis yang membutuhkan form intake, permintaan booking, pesanan, survei, atau direktori. Job: membuat aplikasi live di satu URL dalam kurang dari 10 menit dan mengekspor rekaman. Bahasa Indonesia biasa, template siap pakai, alur linear, status simpan jelas, tanpa istilah teknis.
- **Maker (sekunder)** — freelancer atau konsultan yang membuat tool untuk klien. Job: aplikasi rapi tanpa tuning desain. Tema terkurasi, kontrol terbatas yang aman, pratinjau cepat, versi yang dapat dipulihkan.
- **Pengunjung (publik, tanpa akun)** — orang yang mengisi form di ponsel. Job: memahami halaman cepat, mengirim tanpa error membingungkan, mendapat konfirmasi sukses. Tipografi jelas, target sentuh memadai, validasi inline, pesan Indonesia.

## Prinsip mengikat

1. **Constrained by design** — hanya 7 tipe blok, 3 tema aplikasi publik, 3 pilihan tema Studio, tanpa editor piksel/CSS/HTML/JS pengguna.
2. **No executable content** — konten pengguna dirender sebagai teks oleh renderer tepercaya; tanpa `dangerouslySetInnerHTML`, iframe, script pengguna, atau Markdown tereksekusi.
3. **Draft ≠ public** — publikasi membuat snapshot immutable di `app_versions`; draft tidak pernah tampil sebelum Terbitkan.
4. **Satu aksi utama per layar** — tanpa dark pattern, cookie non-esensial, analytics, script pihak ketiga, atau pelacakan.
5. **Aksesibel & cepat secara default** — WCAG 2.2 AA dan anggaran performa sejak implementasi pertama.
6. **Operasional minimal** — satu aplikasi Next.js, satu PostgreSQL; tanpa Redis, worker, queue, object storage, atau CDN khusus.

## Alur utama

1. **Discover → sign in → create** — `/` → `/templates` → demo hidup tanpa menulis DB → CTA ke `/login?next=...` → magic link → `/studio/new` (template atau kosong) → editor.
2. **Magic link** — email → rate limit → tautan sekali pakai 15 menit via transport email → callback membuat sesi 30 hari → redirect `next` relatif same-origin atau `/studio`. Tautan kedaluwarsa/terpakai menampilkan pesan Indonesia dan aksi kirim ulang.
3. **Edit → preview → publish** — autosave debounce 800 ms, preview ephemeral tanpa menulis DB, review validasi + slug, Terbitkan membuat versi immutable. Gagal jaringan: retry 1/2/4/8 detik maksimum 4 kali; konflik 409: banner "Perubahan disimpan di tab lain" dan muat versi terbaru.
4. **Visitor submit** — `/a/[slug]` atau `/a/[slug]/[page]` → validasi inline + server → sukses berupa panel inline tanpa redirect/reload. Gagal: error per bidang dengan `aria-describedby`, fokus error pertama; rate limit/kuota memberi pesan Indonesia tanpa detail internal.
5. **Records** — `/studio/[appId]/data`: tab koleksi, cari, urut `created_at desc`, 50 per halaman, Sheet detail, CRUD tervalidasi, ekspor CSV aman formula.
6. **Versi & rollback** — `/studio/[appId]/versions`: daftar versi, pulihkan ke draft, terbitkan ulang, batalkan terbit (URL publik 404 tanpa menghapus data/draft/versi).
7. **Hapus aplikasi/akun** — konfirmasi mengetik nama aplikasi atau email; penghapusan permanen dengan cascade; akun keluar dan data terhapus.

## Di luar v1

Billing, AI generation, tim/kolaborasi/role, upload file/gambar, custom domain, kode/CSS/JS pengguna, API/webhook/otomasi eksternal, native/PWA offline, marketplace, multi-bahasa, SSO.
