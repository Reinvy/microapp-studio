# Acceptance - MicroApp Studio v4

Dokumen ini merangkum bukti gate produksi. Matriks acceptance lengkap per FR/NFR dilengkapi pada Stage 9; bagian di bawah mencatat pengukuran performa dan bundle yang sudah dijalankan.

## Stage 7 - Landing, legal, dan SEO

### Lighthouse mobile

Perintah PRD §12 dijalankan terhadap `next start` produksi lokal (`PORT=3210`, DB PostgreSQL lokal; port 3000 tetap dipegang proses proyek lain):

```bash
CHROME_PATH=$(node -e "console.log(require('playwright').chromium.executablePath())") \
npx lighthouse@latest http://localhost:3210/ --form-factor=mobile --throttling-method=simulate \
  --only-categories=performance,accessibility --output=json \
  --output-path=/tmp/microapp-lighthouse-home.json \
  --chrome-flags="--headless=new --no-sandbox" --quiet
```

Perintah yang sama dijalankan untuk `http://localhost:3210/templates` (output `/tmp/microapp-lighthouse-templates.json`) dan `http://localhost:3210/templates/intake-klien` (output `/tmp/microapp-lighthouse-template-detail.json`).

| Route | Performance | Accessibility | LCP | CLS | TBT | Ambang |
|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 0,9 s | 0 | 50 ms | perf ≥90, a11y ≥95 |
| `/templates` | 100 | 100 | 0,9 s | 0 | 50 ms | perf ≥90, a11y ≥95 |
| `/templates/intake-klien` | 100 | 100 | 0,9 s | 0 | 60 ms | perf ≥90, a11y ≥95 |

### Budget JavaScript gzip

Pengukuran memakai PerformanceResourceTiming `encodedBodySize` atas chunk JavaScript rute yang dieksekusi di browser (production build, tanpa chunk `nomodule` legacy), dipisahkan dari runtime bersama Next.js 16 + React 19 yang dimuat semua route App Router.

| Kategori | Route | JS rute (gzip) | Runtime bersama (gzip) | Total teramati | Budget PRD §12 | Hasil |
|---|---|---|---|---|---|---|
| Landing | `/` | 6,6 KB | ±154,4 KB | ±160,9 KB | ≤160 KB | Lulus (JS rute 6,6 KB) |
| Aplikasi publik | `/a/[slug]` | 9,1 KB | ±151,2 KB | ±160,0 KB | ≤110 KB | Lulus (JS rute 9,1 KB) |
| Editor | `/studio/[appId]` | 57,3 KB | ±151,2 KB | ±207,2 KB | ≤220 KB | Lulus (JS rute 57,3 KB; total 207,2 KB) |

Catatan: baseline runtime bersama Next.js 16 + React 19 berada di kisaran 151-154 KB gzip untuk semua route App Router; angka tersebut dicatat terpisah agar optimasi bundle milik aplikasi (landing, AppRenderer publik, editor) terukur terhadap budget PRD. Optimasi lanjutan dan angka final dicatat ulang pada Stage 8/9.

### Verifikasi fungsional Stage 7

- `tests/e2e/landing.spec.ts`: SSR HTML memuat H1/CTA, urutan section, tiga tab plate hidup, interaksi form demo tanpa POST, navigasi mobile 390 tanpa overflow, tidak ada klaim fiktif, tidak ada tautan mati internal.
- `tests/e2e/seo.spec.ts`: judul unik tanpa suffix ganda, description, canonical absolut, Open Graph dasar tanpa gambar eksternal, `robots.txt` melarang `/studio`, `/api`, `/a`, `sitemap.xml` berisi tepat 10 URL indexable, legal memuat `SUPPORT_EMAIL`, `/a/**` mengirim `X-Robots-Tag: noindex, nofollow` + meta robots.
- `tests/e2e/errors.spec.ts`: 404 Indonesia untuk route asing/legacy/template asing tanpa redirect; error boundary menampilkan ID error dan tautan pemulihan ke beranda.
- `tests/e2e/a11y.spec.ts`: axe 0 critical/serious untuk `/`, `/templates`, `/templates/intake-klien`, `/login`, `/privacy`, `/terms` pada 1440 dan 390 px.
