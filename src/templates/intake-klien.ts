import type { AppDocumentV1 } from '@/modules/apps/document';
import type { TemplateDemoRecords } from '@/modules/templates/catalog';

export const intakeKlienDocument: AppDocumentV1 = {
  schemaVersion: 1,
  theme: 'paper',
  collections: [
    {
      key: 'intake_klien',
      name: 'Intake Klien',
      publicRead: false,
      fields: [
        { key: 'nama', label: 'Nama lengkap', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        {
          key: 'telepon',
          label: 'Nomor telepon',
          type: 'text',
          required: false,
          help: 'Boleh kosong jika lebih nyaman dihubungi lewat email.',
        },
        {
          key: 'jenis_layanan',
          label: 'Jenis layanan',
          type: 'select',
          required: true,
          options: ['Situs web', 'Identitas visual', 'Kampanye', 'Lainnya'],
        },
        {
          key: 'anggaran',
          label: 'Perkiraan anggaran',
          type: 'select',
          required: false,
          options: ['Di bawah Rp10 juta', 'Rp10–30 juta', 'Rp30–75 juta', 'Belum ditentukan'],
        },
        { key: 'tanggal_mulai', label: 'Target mulai', type: 'date', required: false },
        {
          key: 'catatan',
          label: 'Ceritakan kebutuhan Anda',
          type: 'longText',
          required: false,
          help: 'Sertakan tujuan, tenggat, dan hal penting lainnya.',
        },
      ],
    },
  ],
  pages: [
    {
      id: '10000000-0000-4000-8000-000000000001',
      path: '',
      title: 'Intake Klien',
      width: 'narrow',
      blocks: [
        {
          id: '10000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Ceritakan kebutuhan Anda',
          level: 2,
        },
        {
          id: '10000000-0000-4000-8000-000000000012',
          type: 'text',
          body: 'Isi formulir singkat ini agar tim kami dapat memahami kebutuhan proyek Anda.\nKami akan menghubungi Anda kembali melalui email atau telepon.',
        },
        {
          id: '10000000-0000-4000-8000-000000000013',
          type: 'callout',
          tone: 'note',
          title: 'Waktu respons',
          body: 'Kami biasanya membalas dalam 1–2 hari kerja.',
        },
        {
          id: '10000000-0000-4000-8000-000000000014',
          type: 'form',
          collectionKey: 'intake_klien',
          submitLabel: 'Kirim permintaan',
          successTitle: 'Permintaan Anda sudah kami terima',
          successText:
            'Terima kasih telah mengisi intake klien. Tim kami akan menghubungi Anda dalam 1–2 hari kerja.',
          privacyNote: 'Data yang Anda kirim hanya digunakan untuk menindaklanjuti permintaan ini.',
        },
        { id: '10000000-0000-4000-8000-000000000015', type: 'divider' },
        {
          id: '10000000-0000-4000-8000-000000000016',
          type: 'link',
          label: 'Apa yang terjadi setelah ini?',
          target: { type: 'page', pageId: '10000000-0000-4000-8000-000000000002' },
        },
      ],
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      path: 'langkah-berikutnya',
      title: 'Langkah Berikutnya',
      width: 'narrow',
      blocks: [
        {
          id: '10000000-0000-4000-8000-000000000021',
          type: 'heading',
          text: 'Setelah formulir dikirim',
          level: 2,
        },
        {
          id: '10000000-0000-4000-8000-000000000022',
          type: 'text',
          body: 'Kami akan meninjau kebutuhan Anda, lalu mengirimkan undangan diskusi singkat.\nAnda dapat kembali ke halaman awal kapan saja.',
        },
        {
          id: '10000000-0000-4000-8000-000000000023',
          type: 'callout',
          tone: 'success',
          title: 'Terima kasih',
          body: 'Kami menghargai waktu Anda melengkapi informasi ini.',
        },
        {
          id: '10000000-0000-4000-8000-000000000024',
          type: 'link',
          label: 'Kembali ke formulir',
          target: { type: 'page', pageId: '10000000-0000-4000-8000-000000000001' },
        },
      ],
    },
  ],
};

export const intakeKlienDemoRecords: TemplateDemoRecords = {
  intake_klien: [
    {
      id: '10000000-0000-4000-8000-000000000101',
      createdAt: '2026-11-03T09:15:00.000Z',
      data: {
        nama: 'Dewi Lestari',
        email: 'dewi@contoh.id',
        telepon: '0812-3456-7890',
        jenis_layanan: 'Situs web',
        anggaran: 'Rp10–30 juta',
        tanggal_mulai: '2027-01-15',
        catatan: 'Butuh situs portofolio untuk studio arsitektur.',
      },
    },
    {
      id: '10000000-0000-4000-8000-000000000102',
      createdAt: '2026-11-05T13:40:00.000Z',
      data: {
        nama: 'Raka Pratama',
        email: 'raka@contoh.id',
        telepon: null,
        jenis_layanan: 'Identitas visual',
        anggaran: 'Di bawah Rp10 juta',
        tanggal_mulai: '2026-12-01',
        catatan: 'Perlu logo dan panduan warna untuk kafe kecil.',
      },
    },
    {
      id: '10000000-0000-4000-8000-000000000103',
      createdAt: '2026-11-08T07:20:00.000Z',
      data: {
        nama: 'Sari Wulandari',
        email: 'sari@contoh.id',
        telepon: '0857-1122-3344',
        jenis_layanan: 'Kampanye',
        anggaran: 'Belum ditentukan',
        tanggal_mulai: null,
        catatan: 'Rencana kampanye peluncuran produk lokal.',
      },
    },
  ],
};
