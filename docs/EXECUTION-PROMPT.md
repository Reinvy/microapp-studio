# Execution Prompt — Status & Panduan Eksekusi v5

> **PERINGATAN — JANGAN JALANKAN ULANG PROMPT STAGE 1–9 v4.**
> Dokumen ini sebelumnya adalah prompt sekali jalan untuk membangun ulang repo dari v3 menjadi v4. Prompt tersebut **sudah selesai dieksekusi** pada branch `rewrite/v4` dan berakhir pada commit `71608fe` dengan tag `v4.0.0` (sudah ada di origin).
> Menjalankannya kembali akan gagal (`git switch -c rewrite/v4` pada branch yang sudah ada), **menghapus kode aplikasi yang ada**, mengembalikan editor terbatas 7 blok tanpa kanvas, dan mencoba mem-push tag yang sudah ada.

## Riwayat rilis v4.0.0 (selesai, arsip)

- Cutover fondasi: `20564e3` (`rewrite/v4`).
- Implementasi Stage 2–8: `8e849e8` → `18b6dfe`.
- Rilis verifikasi v4.0.0: `71608fe` (`chore(release): verify and tag v4.0.0`, tag `v4.0.0`).
- Catatan historis gate v4 disimpan di `docs/quality/ACCEPTANCE.md` dan `docs/quality/UI-AUDIT.md` dengan label arsip.

## Pelaksanaan v5.0 (kanvas komponen + light default)

Pengembangan v5 dilakukan bertahap pada branch lokal `feat/v5-canvas-studio` mengikuti [PRD v5.0](PRD.md) dan [AGENTS.md](../AGENTS.md):

1. **Fondasi & kontrak dokumen V2** — `node-schema.ts` (30 tipe komponen, style/frame/responsive/hover, caps), `tree.ts` (operasi pohon murni bebas cycle), `migrate.ts` (`V1 → V2` lossless di memori), `document.ts` (validator draft longgar-struktural vs validator publish ketat grafik/binding), `commands.ts` (provisioning form/koleksi otomatis, preset pola, operasi halaman tanpa mengubah path saat reorder), kamus copy modular.
2. **Design token 3 lapis & light default** — `tokens.css` (primitive → semantic → component, `'Geist Sans'` yang benar, tema `light`/`dark`/`system` + legacy `paper`/`moss`/`lacquer`), token kanvas `--canvas-*`, token komponen UI, tema Studio default `'light'` dari DB (migrasi `0002`), tema publik default light dengan toggle, tema dokumen aplikasi baru `'light'`.
3. **Renderer modular & keamanan runtime publik** — renderer server-compatible untuk komponen statik + client islands untuk form/tabs/search; P0 fix rekaman privat (`public-read.ts` hanya `publicRead: true` di halaman aktif, `LIMIT` SQL per node, proyeksi kolom); binding submit server dari turunan field wadah form versi terbit; preview akurat dengan data contoh lokal.
4. **Editor kanvas penuh** — palette komponen + pola, layers tree, Inspector Konten/Desain/Posisi + Theme Builder + cek kontras, drag-and-drop `@dnd-kit`, resize handles, posisi bebas, multi-select/marquee, align, inline edit teks, zoom/fit/ruler/grid, clipboard/duplikat, undo/redo ber-koalesensi, autosave + cadangan localStorage + penjaga keluar halaman, konflik revision + publish `expectedRevision`.
5. **Hardening keamanan, backend, dan flow lain** — allowlist HTTP Better Auth (blokir bypass `POST /sign-in/magic-link` dan `/update-user`), logger Better Auth ke Pino ter-redaksi, ekstraksi IP proxy yang aman, `app_records.version_id` nullable tanpa versi 0 palsu, arsip koleksi terhapus agar kuota dapat dibebaskan, primitif UI aksesibel, halaman dashboard/new/data/versions/settings/login/template, 404 dinamis bernonce.
6. **Verifikasi E2E & dokumentasi bukti** — jalankan `typecheck`, `lint`, `vitest` (PostgreSQL `_test` di 5433), `build` produksi bersih, `test:e2e` (Playwright + axe, alur kanvas penuh, keamanan payload publik, nonce CSP pada 404, light default), `load:test` terhadap DB `_test`, dan pencatatan bukti aktual di `docs/quality/ACCEPTANCE.md`.

Tidak ada commit/push/tag otomatis: semua operasi git tulis dilakukan hanya bila diminta eksplisit oleh pengguna.
