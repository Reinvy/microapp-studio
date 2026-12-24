import type { AppDocumentV1 } from '@/modules/apps/document';
import type { TemplateDemoRecords } from '@/modules/templates/catalog';

export const permintaanBookingDocument: AppDocumentV1 = {
  schemaVersion: 1,
  theme: 'paper',
  collections: [
    {
      key: 'permintaan_booking',
      name: 'Permintaan Booking',
      publicRead: false,
      fields: [
        { key: 'nama', label: 'Nama pemesan', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        { key: 'instansi', label: 'Instansi atau komunitas', type: 'text', required: false },
        {
          key: 'jenis_acara',
          label: 'Jenis sesi',
          type: 'select',
          required: true,
          options: ['Konsultasi privat', 'Workshop', 'Pertemuan komunitas', 'Lainnya'],
        },
        { key: 'tanggal', label: 'Tanggal yang diinginkan', type: 'date', required: true },
        { key: 'jumlah_peserta', label: 'Perkiraan jumlah peserta', type: 'number', required: true },
        {
          key: 'catatan',
          label: 'Catatan tambahan',
          type: 'longText',
          required: false,
          help: 'Sampaikan kebutuhan ruang, peralatan, atau waktu khusus.',
        },
      ],
    },
  ],
  pages: [
    {
      id: '20000000-0000-4000-8000-000000000001',
      path: '',
      title: 'Permintaan Booking',
      width: 'narrow',
      blocks: [
        {
          id: '20000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Atur jadwal konsultasi',
          level: 2,
        },
        {
          id: '20000000-0000-4000-8000-000000000012',
          type: 'text',
          body: 'Isi detail acara atau sesi yang ingin Anda pesan.\nTim kami akan mengonfirmasi ketersediaan jadwal melalui email.',
        },
        {
          id: '20000000-0000-4000-8000-000000000013',
          type: 'callout',
          tone: 'warning',
          title: 'Mohon diperhatikan',
          body: 'Permintaan belum menjadi pemesanan tetap sampai Anda menerima konfirmasi dari kami.',
        },
        {
          id: '20000000-0000-4000-8000-000000000014',
          type: 'form',
          collectionKey: 'permintaan_booking',
          submitLabel: 'Kirim permintaan booking',
          successTitle: 'Permintaan booking terkirim',
          successText:
            'Kami akan memeriksa ketersediaan jadwal dan mengirim konfirmasi ke email Anda.',
          privacyNote: 'Kontak Anda hanya dipakai untuk mengonfirmasi permintaan ini.',
        },
        { id: '20000000-0000-4000-8000-000000000015', type: 'divider' },
        {
          id: '20000000-0000-4000-8000-000000000016',
          type: 'text',
          body: 'Butuh mengubah permintaan? Balas email konfirmasi dari kami.',
        },
      ],
    },
  ],
};

export const permintaanBookingDemoRecords: TemplateDemoRecords = {
  permintaan_booking: [
    {
      id: '20000000-0000-4000-8000-000000000101',
      createdAt: '2026-11-02T08:15:00.000Z',
      data: {
        nama: 'Bima Saputra',
        email: 'bima@contoh.id',
        instansi: 'Komunitas Belajar Utara',
        jenis_acara: 'Workshop',
        tanggal: '2026-12-12',
        jumlah_peserta: 24,
        catatan: 'Membutuhkan proyektor dan ruang diskusi kelompok.',
      },
    },
    {
      id: '20000000-0000-4000-8000-000000000102',
      createdAt: '2026-11-06T11:30:00.000Z',
      data: {
        nama: 'Nadia Putri',
        email: 'nadia@contoh.id',
        instansi: null,
        jenis_acara: 'Konsultasi privat',
        tanggal: '2026-12-18',
        jumlah_peserta: 2,
        catatan: 'Ingin mendiskusikan rencana usaha katering.',
      },
    },
  ],
};
