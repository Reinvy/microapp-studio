import type { AppDocumentV1 } from '@/modules/apps/document';
import type { TemplateDemoRecords } from '@/modules/templates/catalog';

export const surveiUmpanBalikDocument: AppDocumentV1 = {
  schemaVersion: 1,
  theme: 'paper',
  collections: [
    {
      key: 'umpan_balik',
      name: 'Umpan Balik',
      publicRead: false,
      fields: [
        { key: 'nama', label: 'Nama', type: 'text', required: false, help: 'Boleh dikosongkan.' },
        {
          key: 'email',
          label: 'Email',
          type: 'email',
          required: false,
          help: 'Isi jika Anda bersedia dihubungi.',
        },
        {
          key: 'penilaian',
          label: 'Penilaian keseluruhan',
          type: 'select',
          required: true,
          options: ['Sangat baik', 'Baik', 'Cukup', 'Kurang'],
        },
        {
          key: 'kecepatan',
          label: 'Kecepatan layanan',
          type: 'select',
          required: true,
          options: ['Sangat cepat', 'Cepat', 'Cukup', 'Lambat'],
        },
        { key: 'saran', label: 'Apa yang bisa kami perbaiki?', type: 'longText', required: true },
        {
          key: 'bersedia_dihubungi',
          label: 'Bersedia dihubungi untuk tindak lanjut',
          type: 'checkbox',
          required: false,
        },
      ],
    },
  ],
  pages: [
    {
      id: '40000000-0000-4000-8000-000000000001',
      path: '',
      title: 'Survei Umpan Balik',
      width: 'narrow',
      blocks: [
        {
          id: '40000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Bagaimana pengalaman Anda?',
          level: 2,
        },
        {
          id: '40000000-0000-4000-8000-000000000012',
          type: 'text',
          body: 'Masukan Anda membantu kami memperbaiki layanan.\nSurvei ini hanya membutuhkan waktu sekitar dua menit.',
        },
        {
          id: '40000000-0000-4000-8000-000000000013',
          type: 'form',
          collectionKey: 'umpan_balik',
          submitLabel: 'Kirim umpan balik',
          successTitle: 'Terima kasih atas masukan Anda',
          successText:
            'Kami membaca setiap umpan balik dan menggunakannya untuk perbaikan layanan.',
          privacyNote: 'Umpan balik disimpan tanpa menampilkan identitas Anda kepada publik.',
        },
        {
          id: '40000000-0000-4000-8000-000000000014',
          type: 'callout',
          tone: 'note',
          title: 'Kerahasiaan',
          body: 'Nama Anda tidak wajib diisi.',
        },
        { id: '40000000-0000-4000-8000-000000000015', type: 'divider' },
      ],
    },
  ],
};

export const surveiUmpanBalikDemoRecords: TemplateDemoRecords = {
  umpan_balik: [
    {
      id: '40000000-0000-4000-8000-000000000101',
      createdAt: '2026-11-09T08:45:00.000Z',
      data: {
        nama: 'Lina Marlina',
        email: 'lina@contoh.id',
        penilaian: 'Sangat baik',
        kecepatan: 'Cepat',
        saran: 'Proses pemesanan sudah jelas, tinggal tambah informasi jam operasional.',
        bersedia_dihubungi: true,
      },
    },
    {
      id: '40000000-0000-4000-8000-000000000102',
      createdAt: '2026-11-10T14:10:00.000Z',
      data: {
        nama: null,
        email: null,
        penilaian: 'Baik',
        kecepatan: 'Cukup',
        saran: 'Konfirmasi via email bisa dibuat lebih cepat.',
        bersedia_dihubungi: false,
      },
    },
  ],
};
