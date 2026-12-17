/**
 * Single source of user-facing Indonesian copy. Components and pages must not
 * contain literal UI strings; template documents and user input are data.
 */
export const copy = {
  meta: {
    siteName: 'MicroApp Studio',
    defaultTitle: 'MicroApp Studio — Aplikasi kecil. Dikerjakan serius.',
    defaultDescription:
      'Susun, terbitkan, dan jalankan micro-app pengumpul data dan direktori dari blok terkurasi tanpa kode.',
  },
  brand: {
    name: 'MicroApp Studio',
    skipToContent: 'Lewati ke konten utama',
  },
  common: {
    home: 'Beranda',
    loading: 'Memuat…',
    retry: 'Coba lagi',
    cancel: 'Batal',
    save: 'Simpan',
    saving: 'Menyimpan…',
    saved: 'Tersimpan',
    delete: 'Hapus',
    remove: 'Hapus',
    confirm: 'Konfirmasi',
    back: 'Kembali',
    close: 'Tutup',
    next: 'Berikutnya',
    previous: 'Sebelumnya',
    copy: 'Salin',
    copied: 'Tersalin',
    open: 'Buka',
    edit: 'Ubah',
    add: 'Tambah',
    done: 'Selesai',
    yes: 'Ya',
    no: 'Tidak',
    emptyValue: '—',
  },
  navigation: {
    mainLabel: 'Navigasi utama',
    templates: 'Template',
    login: 'Masuk',
    studio: 'Studio',
    startCreating: 'Mulai membuat',
    footerLabel: 'Navigasi footer',
  },
  footer: {
    description:
      'Micro-app terkurasi untuk mengumpulkan data dan direktori, diterbitkan di satu URL tanpa kode.',
    explore: 'Jelajahi',
    legal: 'Legal',
    privacy: 'Kebijakan Privasi',
    terms: 'Ketentuan Penggunaan',
    attribution: 'Dibuat dengan MicroApp Studio',
    copyright: '© {year} MicroApp Studio',
  },
  homeLink: {
    label: 'MicroApp Studio — Beranda',
  },
  templates: {
    metaTitle: 'Template — MicroApp Studio',
    metaDescription:
      'Enam template siap pakai untuk intake klien, permintaan booking, formulir pesanan, survei, direktori vendor, dan kalender acara.',
    title: 'Template',
    intro:
      'Mulai dari bentuk yang sudah terkurasi. Coba demo langsung di halaman ini, lalu gunakan template saat siap menyusun aplikasi Anda.',
    demoLabel: 'Demo langsung',
    demoNote: 'Demo berjalan lokal di browser ini; tidak ada data yang dikirim atau disimpan.',
    detailLink: 'Lihat detail',
    useTemplate: 'Gunakan template',
    count: '{count} template',
    pagesCount: '{count} halaman',
    fieldsCount: '{count} bidang',
    blocksCount: '{count} blok',
    recordsCount: '{count} rekaman contoh',
    detailBack: 'Semua template',
    detailDemoTitle: 'Coba langsung',
    detailCtaTitle: 'Siap memakai template ini?',
    detailCtaBody:
      'Masuk atau buat akun terlebih dahulu, lalu editor akan terbuka dengan template ini sudah terpasang.',
    metaTitlePattern: '{name} — Template MicroApp Studio',
  },
  renderer: {
    calloutLabels: {
      note: 'Catatan',
      warning: 'Perhatian',
      success: 'Berhasil',
    },
    selectPlaceholder: 'Pilih salah satu',
    submitting: 'Mengirim…',
    formError: 'Terjadi kesalahan saat mengirim. Coba lagi.',
    validationSummary: 'Periksa kembali isian yang ditandai.',
    missingCollection: 'Koleksi untuk blok ini tidak ditemukan.',
    missingLinkPage: 'Halaman tujuan tautan tidak ditemukan.',
    recordsEmptyFallback: 'Belum ada data.',
    tableCaption: 'Tabel {name}',
  },
  primitives: {
    dialogClose: 'Tutup dialog',
    sheetClose: 'Tutup panel',
    closeNotification: 'Tutup notifikasi',
    notificationLabel: 'Notifikasi',
    paginationLabel: 'Navigasi halaman',
    paginationSummary: 'Halaman {page} dari {total}',
    previousPage: 'Halaman sebelumnya',
    nextPage: 'Halaman berikutnya',
    breadcrumbLabel: 'Jejak navigasi',
    menuOpen: 'Buka navigasi',
    menuClose: 'Tutup navigasi',
    skeletonLabel: 'Memuat…',
    loadingButton: 'Memproses…',
    externalLinkLabel: 'Membuka di tab baru',
    requiredLabel: 'wajib',
    toastRegionLabel: 'Notifikasi',
  },
  publicForm: {
    rateLimited: 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.',
    closed: 'Form ini sedang tidak menerima kiriman.',
    payloadTooLarge: 'Kiriman terlalu besar.',
    successFallbackTitle: 'Terima kasih',
    successFallbackText: 'Kiriman Anda sudah kami terima.',
  },
  errors: {
    action: {
      VALIDATION: 'Periksa kembali isian Anda.',
      UNAUTHENTICATED: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      NOT_FOUND: 'Data tidak ditemukan.',
      CONFLICT: 'Perubahan disimpan di tab lain. Muat versi terbaru untuk melanjutkan.',
      RATE_LIMITED: 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.',
      SLUG_TAKEN: 'Slug sudah digunakan. Pilih slug lain.',
      APP_LIMIT:
        'Batas 50 aplikasi per akun telah tercapai. Hapus aplikasi lain untuk membuat yang baru.',
      APP_QUOTA: 'Form ini sedang tidak menerima kiriman.',
      ACCOUNT_QUOTA: 'Batas 20.000 rekaman per akun telah tercapai.',
      INTERNAL: 'Terjadi kesalahan. Coba lagi beberapa saat lagi.',
    },
  },
  validation: {
    document: {
      size: 'Dokumen melebihi batas 100 KB.',
      invalid: 'Dokumen tidak valid.',
      unknownProperty: 'Properti tidak dikenal.',
      invalidType: 'Tipe nilai tidak valid.',
      tooShort: 'Nilai terlalu pendek.',
      tooLong: 'Nilai terlalu panjang.',
      invalidFormat: 'Format tidak valid.',
      invalidValue: 'Nilai tidak diizinkan.',
      duplicatePagePath: 'Path halaman harus unik.',
      duplicatePageId: 'ID halaman harus unik.',
      duplicateBlockId: 'ID blok harus unik.',
      duplicateCollectionKey: 'Key koleksi harus unik.',
      duplicateFieldKey: 'Key bidang harus unik dalam koleksi.',
      duplicateOption: 'Opsi pilihan harus unik.',
      firstPagePath: 'Halaman pertama harus memiliki path kosong.',
      nonFirstPagePath: 'Halaman selain pertama harus memiliki path.',
      invalidOptions: 'Bidang pilihan membutuhkan 1–20 opsi unik.',
      optionsOnlyForSelect: 'Opsi hanya boleh dipakai pada bidang pilihan.',
      missingCollection: 'Koleksi yang direferensikan tidak ditemukan.',
      collectionNotPublic: 'Koleksi untuk blok rekaman harus dapat dibaca publik.',
      missingColumn: 'Kolom rekaman tidak ditemukan pada koleksi.',
      missingLinkTarget: 'Halaman tujuan tautan tidak ditemukan.',
      selfLink: 'Tautan tidak boleh menunjuk ke halaman yang sama.',
      invalidLinkUrl: 'URL tautan harus memakai https:, mailto:, atau tel:.',
    },
    field: {
      required: 'Wajib diisi.',
      invalidEmail: 'Masukkan alamat email yang valid.',
      tooLong: 'Maksimal {max} karakter.',
      invalidNumber: 'Masukkan angka yang valid.',
      numberRange: 'Angka di luar batas yang diizinkan.',
      invalidSelect: 'Pilih salah satu opsi yang tersedia.',
      invalidDate: 'Masukkan tanggal yang valid.',
      checkboxRequired: 'Centang untuk melanjutkan.',
    },
  },
} as const;

export type Copy = typeof copy;

export function interpolate(template: string, params: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key];
    return value === undefined ? match : String(value);
  });
}
