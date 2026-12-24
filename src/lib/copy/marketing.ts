export const marketingOverrides = {
  meta: {
    siteName: 'MicroApp Studio',
    defaultTitle: 'MicroApp Studio — Kanvas bebas. Aplikasi nyata.',
    defaultDescription:
      'Rancang, kustomisasi, dan terbitkan micro-app di kanvas komponen responsif tanpa kode.',
  },
  landing: {
    metaTitle: 'MicroApp Studio — Kanvas bebas. Aplikasi nyata.',
    metaDescription:
      'Studio kanvas komponen untuk merancang micro-app, formulir, dan direktori. Kustomisasi penuh tanpa kode, terbit ke satu URL.',
    heroTitle: 'Kanvas bebas. Aplikasi nyata.',
    heroSubtitle:
      'Rancang micro-app, formulir, dan direktori di kanvas komponen yang hidup. Seret komponen, atur gayanya, hubungkan data, lalu terbitkan ke satu URL.',
    heroPrimary: 'Mulai membuat gratis',
    heroSecondary: 'Jelajahi template',
    plateLabel: 'Coba aplikasi hidup',
    plateTabsLabel: 'Contoh aplikasi hidup',
    plateNote: 'Demo berjalan lokal di browser ini; tidak ada data yang dikirim atau disimpan.',
    problemTitle: 'Kanvas fleksibel. Hasil tetap rapi di semua layar.',
    problemLeft:
      'Susun halaman dengan kebebasan studio desain modern: seret komponen ke posisi mana pun, ubah ukuran, duplikasi, dan kustomisasi warna maupun tipografi langsung di tempat.',
    problemRight:
      'Di balik kebebasan itu, sistem container responsif dan token desain menjaga hasil tetap aksesibel, cepat, dan konsisten tanpa menulis CSS atau JavaScript.',
    processTitle: 'Dari ide ke aplikasi terbit dalam tiga langkah',
    processIntro:
      'Alur yang singkat untuk pemilik usaha maupun kreator—tanpa istilah teknis yang membingungkan.',
    steps: [
      {
        number: '01',
        title: 'Pilih titik awal',
        body: 'Gunakan template siap pakai, pola bagian seperti Hero atau Form Kontak, atau mulai dari kanvas terang yang bersih.',
        evidenceLabel: 'Template & pola siap pakai',
      },
      {
        number: '02',
        title: 'Rancang di kanvas',
        body: 'Drag-and-drop komponen, edit teks langsung, atur warna, tipografi, jarak, posisi, dan tampilan responsif per perangkat.',
        evidenceLabel: 'Kanvas interaktif penuh',
      },
      {
        number: '03',
        title: 'Hubungkan & terbitkan',
        body: 'Pasangkan input formulir ke koleksi data. Terbitkan snapshot versi ke satu URL publik dan kelola kiriman serta CSV.',
        evidenceLabel: 'Draft terpisah dari publik',
      },
    ],
    processHeadingSample: 'Susun dengan gaya Anda',
    processSavedSample: 'Tersimpan otomatis',
    templateIndexTitle: 'Mulai cepat dari template',
    templateIndexIntro:
      'Enam titik awal yang sudah rapi dan sepenuhnya dapat diubah di kanvas. Coba demonya langsung.',
    templateIndexAll: 'Lihat semua template',
    calmTitle: 'Dibangun dengan fondasi yang serius',
    calmIntro: 'Kemampuan nyata yang dapat langsung Anda rasakan di editor dan aplikasi terbit.',
    calmPoints: [
      {
        title: 'Light mode & tema kustom',
        body: 'Pengalaman default terang yang bersih, opsi mode gelap, serta palet warna dan tipografi aplikasi yang bisa Anda sesuaikan.',
      },
      {
        title: 'Aksesibel sejak awal',
        body: 'Navigasi keyboard lengkap termasuk alternatif drag-and-drop, fokus terlihat, kontras terukur, dan dukungan reduced motion.',
      },
      {
        title: 'Data tetap milik Anda',
        body: 'Koleksi privat tidak pernah dikirim ke publik. Kelola kiriman, cari, tambah, dan ekspor CSV yang aman.',
      },
      {
        title: 'Privasi tanpa pelacak',
        body: 'Tanpa analytics pihak ketiga atau iklan. Sesi menggunakan cookie HttpOnly yang diperlukan untuk keamanan akun.',
      },
    ],
    closingTitle: 'Siap merancang aplikasi pertamamu?',
    closingBody:
      'Masuk dengan tautan email sekali pakai dan mulai menyusun di kanvas dalam hitungan detik.',
    closingPrimary: 'Mulai merancang',
    closingSecondary: 'Lihat template',
  },
} as const;

export const marketingAdditions = {
  themeSwitcher: {
    label: 'Pilih tema tampilan',
    light: 'Mode terang',
    dark: 'Mode gelap',
    system: 'Ikuti sistem',
    toggleToDark: 'Beralih ke mode gelap',
    toggleToLight: 'Beralih ke mode terang',
  },
  dashboard: {
    searchLabel: 'Cari aplikasi',
    searchPlaceholder: 'Cari nama aplikasi…',
    filterLabel: 'Filter status',
    filterAll: 'Semua status',
    filterPublished: 'Terbit',
    filterDraft: 'Draft',
    sortLabel: 'Urutkan',
    sortUpdated: 'Terakhir diperbarui',
    sortName: 'Nama A–Z',
    viewGrid: 'Tampilan grid',
    viewList: 'Tampilan daftar',
    componentSummary: '{pages} halaman · {components} komponen',
    versionsAction: 'Versi',
    openAppAction: 'Buka publik',
    emptySearchTitle: 'Tidak ada aplikasi yang cocok',
    emptySearchBody: 'Ubah kata kunci pencarian atau filter status.',
    resetFilter: 'Atur ulang filter',
    summaryTotal: 'Total aplikasi',
    summaryPublished: 'Aplikasi terbit',
    summaryDraft: 'Aplikasi draft',
    summaryRecords: 'Total rekaman',
    viewLabel: 'Mode tampilan',
    publicUrlLabel: 'URL aplikasi publik',
  },
  newAppV2: {
    createFromTemplate: 'Buat dari template',
    createBlank: 'Mulai dengan kanvas kosong',
    blankCardLabel: 'Kanvas kosong (Tema terang)',
    blankCardBadge: 'Default terang',
    blankPageFact: '1 halaman awal',
    blankComponentsFact: '{count} komponen siap pakai',
    choiceGroupLabel: 'Pilih titik awal aplikasi',
    previewHeading: 'Pratinjau titik awal',
    previewBadge: 'Demo lokal',
    previewNote:
      'Coba isi formulir di pratinjau. Data tidak disimpan dan dokumen asli tidak berubah.',
    blankPreviewTitle: 'Mulai dari kanvas terang yang bersih',
    selectedBadge: 'Terpilih',
    createSelectedLabel: 'Buat aplikasi dari pilihan',
  },
  loginExtra: {
    resendSubmit: 'Kirim ulang tautan',
    sideTitle: 'Satu akun, langsung ke kanvas Anda.',
    benefit1: 'Masuk cepat dengan email dan kata sandi.',
    benefit2: 'Draft, template, dan rekaman aplikasi tersimpan di satu akun.',
    benefit3: 'Butuh tanpa kata sandi? Minta tautan masuk sekali pakai kapan saja.',
    emailHelp: 'Masukkan email aktif yang dapat Anda buka sekarang.',
    emailPlaceholder: 'nama@contoh.id',
    alertTitle: 'Periksa kembali email Anda',
  },
  studioNavExtra: {
    dataShort: 'Data',
    versionsShort: 'Versi',
    appsShort: 'Aplikasi',
    appNavLabel: 'Navigasi aplikasi',
    copyFailed: 'Tidak dapat menyalin otomatis. Salin URL secara manual.',
  },
} as const;
