import type { AppDocumentV1 } from '@/modules/apps/document';
import type { TemplateDemoRecords } from '@/modules/templates/catalog';

export const kalenderAcaraDocument: AppDocumentV1 = {
  schemaVersion: 1,
  theme: 'lacquer',
  collections: [
    {
      key: 'acara',
      name: 'Acara',
      publicRead: true,
      fields: [
        { key: 'nama', label: 'Nama acara', type: 'text', required: true },
        { key: 'tanggal', label: 'Tanggal', type: 'date', required: true },
        { key: 'lokasi', label: 'Lokasi', type: 'text', required: true },
        {
          key: 'jenis',
          label: 'Jenis acara',
          type: 'select',
          required: true,
          options: ['Lokakarya', 'Diskusi', 'Pameran', 'Pertunjukan'],
        },
        { key: 'deskripsi', label: 'Deskripsi', type: 'longText', required: false },
        { key: 'biaya', label: 'Biaya masuk (Rupiah)', type: 'number', required: false },
      ],
    },
  ],
  pages: [
    {
      id: '60000000-0000-4000-8000-000000000001',
      path: '',
      title: 'Kalender Acara',
      width: 'wide',
      blocks: [
        {
          id: '60000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Agenda terdekat',
          level: 2,
        },
        {
          id: '60000000-0000-4000-8000-000000000012',
          type: 'text',
          body: 'Jadwal kegiatan komunitas yang terbuka untuk umum.\nPeriksa kembali sebelum berangkat.',
        },
        {
          id: '60000000-0000-4000-8000-000000000013',
          type: 'records',
          collectionKey: 'acara',
          columns: ['nama', 'tanggal', 'lokasi'],
          limit: 10,
          emptyText: 'Belum ada acara terjadwal.',
        },
        {
          id: '60000000-0000-4000-8000-000000000014',
          type: 'callout',
          tone: 'warning',
          title: 'Perubahan jadwal',
          body: 'Jadwal dapat berubah; hubungi penyelenggara untuk memastikan.',
        },
        { id: '60000000-0000-4000-8000-000000000015', type: 'divider' },
        {
          id: '60000000-0000-4000-8000-000000000016',
          type: 'link',
          label: 'Panduan penyelenggara',
          target: { type: 'page', pageId: '60000000-0000-4000-8000-000000000002' },
        },
      ],
    },
    {
      id: '60000000-0000-4000-8000-000000000002',
      path: 'panduan',
      title: 'Panduan Penyelenggara',
      width: 'narrow',
      blocks: [
        {
          id: '60000000-0000-4000-8000-000000000021',
          type: 'heading',
          text: 'Cara menambah acara',
          level: 2,
        },
        {
          id: '60000000-0000-4000-8000-000000000022',
          type: 'text',
          body: 'Cantumkan nama acara, tanggal, lokasi, jenis, dan biaya masuk.\nPastikan tanggal menggunakan format yang benar.',
        },
        {
          id: '60000000-0000-4000-8000-000000000023',
          type: 'link',
          label: 'Kembali ke kalender',
          target: { type: 'page', pageId: '60000000-0000-4000-8000-000000000001' },
        },
      ],
    },
  ],
};

export const kalenderAcaraDemoRecords: TemplateDemoRecords = {
  acara: [
    {
      id: '60000000-0000-4000-8000-000000000101',
      createdAt: '2026-11-01T07:00:00.000Z',
      data: {
        nama: 'Lokakarya Menulis Cerita Pendek',
        tanggal: '2026-12-13',
        lokasi: 'Perpustakaan Kota, Lantai 2',
        jenis: 'Lokakarya',
        deskripsi: 'Sesi praktik menulis dan umpan balik kelompok untuk pemula.',
        biaya: 0,
      },
    },
    {
      id: '60000000-0000-4000-8000-000000000102',
      createdAt: '2026-11-04T09:20:00.000Z',
      data: {
        nama: 'Diskusi Terbuka Ekonomi Lokal',
        tanggal: '2026-12-17',
        lokasi: 'Balai Warga Sukamaju',
        jenis: 'Diskusi',
        deskripsi: 'Diskusi santai tentang peluang usaha kecil di lingkungan sekitar.',
        biaya: 0,
      },
    },
    {
      id: '60000000-0000-4000-8000-000000000103',
      createdAt: '2026-11-12T11:45:00.000Z',
      data: {
        nama: 'Pameran Karya Pelajar',
        tanggal: '2027-01-10',
        lokasi: 'Galeri Taman Budaya',
        jenis: 'Pameran',
        deskripsi: 'Pameran lukisan, fotografi, dan karya desain pelajar.',
        biaya: 15000,
      },
    },
  ],
};
