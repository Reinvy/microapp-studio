# AGENTS

## Sumber kebenaran

- [docs/PRD.md](docs/PRD.md) adalah satu-satunya spesifikasi produk dan sumber kebenaran.
- [docs/EXECUTION-PROMPT.md](docs/EXECUTION-PROMPT.md) adalah urutan eksekusi Stage 1–9 beserta gate, commit, dan push.
- Jika PRD dan kode atau dokumen lama bertentangan, PRD menang. Kode v3 hanya dipertahankan sampai Stage 1 prompt dan tidak boleh dijadikan rujukan perilaku baru.

## Larangan

- Dilarang menghidupkan kembali Rust/WASM, Tailwind, claymorphism, SQLite/OPFS, iframe/MUIP, `.mapp`, atau mode tanpa akun.
- Jangan memakai dependency di luar daftar PRD, kecuali test-only devDependency yang diizinkan PRD (`@testing-library/*`, `jsdom`, `autocannon`).
- Jangan memakai `any`, `@ts-ignore`, atau `eslint-disable` tanpa komentar alasan.
- Jangan memakai `dangerouslySetInnerHTML`, HTML pengguna, script pengguna, atau iframe di aplikasi publik.
- Jangan menaruh teks UI literal di komponen; gunakan kamus terketik `src/lib/copy.ts`.
- Jangan commit rahasia, `.env`, atau output `.impeccable/review/`.

## Gate dan perintah

Gate produksi mengikuti PRD §13. Perintah utama dari root repo:

```bash
docker compose up -d db
npm ci
npm run db:migrate
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
npm run load:test
npx impeccable detect --json src/app
```

- `npm run test` menjalankan Vitest unit + integration dan membutuhkan `DATABASE_URL`; CI menyediakan PostgreSQL 16.
- Sebelum gate e2e pertama, jalankan `npx playwright install chromium`.
- Lighthouse memakai `CHROME_PATH` dari `chromium.executablePath()` dan perintah PRD §12 pada `next start` production.
- Gate stage, path test yang diharapkan, dan perintah verifikasi tambahan ada di `docs/EXECUTION-PROMPT.md`. Jika environment memblokir PostgreSQL, coba `docker compose up -d db`; jika tetap gagal, berhenti dan laporkan blokir tanpa melewati gate.

## Commit dan push

- Mulai dari HEAD saat ini dengan branch `rewrite/v4`, lalu push branch awal dengan `git push -u origin rewrite/v4`.
- Kerjakan Stage 1–9 berurutan. Setelah setiap stage, jalankan seluruh gate stage sampai lulus, lalu `git add -A`, commit dengan pesan yang ditentukan, dan `git push origin rewrite/v4`.
- Satu stage adalah satu commit yang memuat semua perbaikan dan hasil gate stage tersebut. Jangan push commit parsial sebelum gate lulus, jangan force-push, dan jangan squash antar-stage.
- Akhiri dengan tag `v4.0.0` di Stage 9 dan push commit serta tag sesuai `docs/EXECUTION-PROMPT.md`.
- Jika `git push` gagal, berhenti dan laporkan error; jangan force-push.

## Batas kerja

- Pada kondisi repo setelah cutover dokumen ini, kode v3 dan `.gitignore` tidak disentuh sampai Stage 1 Execution Prompt dijalankan.
- Dua dokumen kanonik untuk spesifikasi produk dan urutan eksekusi adalah `docs/PRD.md` dan `docs/EXECUTION-PROMPT.md`; dokumen v3 sudah dihapus dan tidak boleh dihidupkan kembali. Dokumen pendukung yang dibuat selama eksekusi (`PRODUCT.md`, `DESIGN.md`, `docs/OPERATIONS.md`, `docs/quality/UI-AUDIT.md`, `docs/quality/ACCEPTANCE.md`) tetap berada di bawah PRD.
- Jangan mengklaim gate atau fitur yang belum dijalankan dan diverifikasi.
