import type { AppDocumentV1 } from '@/modules/apps/document';
import type { TemplateDemoRecords } from '@/modules/templates/catalog';

export const direktoriVendorDocument: AppDocumentV1 = {
  schemaVersion: 1,
  theme: 'moss',
  collections: [
    {
      key: 'vendor',
      name: 'Vendor',
      publicRead: true,
      fields: [
        { key: 'nama', label: 'Nama vendor', type: 'text', required: true },
        {
          key: 'kategori',
          label: 'Kategori',
          type: 'select',
          required: true,
          options: ['Katering', 'Dekorasi', 'Fotografi', 'Musik', 'Venue'],
        },
        { key: 'kontak', label: 'Email kontak', type: 'email', required: true },
        { key: 'telepon', label: 'Telepon', type: 'text', required: false },
        { key: 'kota', label: 'Kota', type: 'text', required: true },
        {
          key: 'deskripsi',
          label: 'Deskripsi singkat',
          type: 'longText',
          required: false,
          help: 'Jelaskan layanan utama dan area cakupan.',
        },
      ],
    },
  ],
  pages: [
    {
      id: '50000000-0000-4000-8000-000000000001',
      path: '',
      title: 'Direktori Vendor',
      width: 'wide',
      blocks: [
        {
          id: '50000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Vendor terdaftar',
          level: 2,
        },
        {
          id: '50000000-0000-4000-8000-000000000012',
          type: 'text',
          body: 'Temukan mitra terpercaya untuk kebutuhan acara dan operasional Anda.',
        },
        {
          id: '50000000-0000-4000-8000-000000000013',
          type: 'callout',
          tone: 'note',
          title: 'Data contoh',
          body: 'Daftar ini berisi contoh vendor untuk mendemonstrasikan blok rekaman.',
        },
        {
          id: '50000000-0000-4000-8000-000000000014',
          type: 'records',
          collectionKey: 'vendor',
          columns: ['nama', 'kategori', 'kota'],
          limit: 10,
          emptyText: 'Belum ada vendor yang terdaftar.',
        },
        { id: '50000000-0000-4000-8000-000000000015', type: 'divider' },
        {
          id: '50000000-0000-4000-8000-000000000016',
          type: 'text',
          body: 'Ingin masuk dalam daftar? Hubungi pengelola direktori.',
        },
        {
          id: '50000000-0000-4000-8000-000000000017',
          type: 'link',
          label: 'Cara menambah data',
          target: { type: 'page', pageId: '50000000-0000-4000-8000-000000000002' },
        },
      ],
    },
    {
      id: '50000000-0000-4000-8000-000000000002',
      path: 'tambah-data',
      title: 'Tambah Data Vendor',
      width: 'narrow',
      blocks: [
        {
          id: '50000000-0000-4000-8000-000000000021',
          type: 'heading',
          text: 'Menjaga direktori tetap rapi',
          level: 2,
        },
        {
          id: '50000000-0000-4000-8000-000000000022',
          type: 'text',
          body: 'Setiap vendor memiliki nama, kategori, kontak, dan kota.\nPengelola dapat memperbarui daftar kapan saja.',
        },
        {
          id: '50000000-0000-4000-8000-000000000023',
          type: 'callout',
          tone: 'note',
          title: 'Kontak publik',
          body: 'Email kontak vendor akan terlihat oleh pengunjung direktori.',
        },
        {
          id: '50000000-0000-4000-8000-000000000024',
          type: 'link',
          label: 'Kembali ke direktori',
          target: { type: 'page', pageId: '50000000-0000-4000-8000-000000000001' },
        },
      ],
    },
  ],
};

export const direktoriVendorDemoRecords: TemplateDemoRecords = {
  vendor: [
    {
      id: '50000000-0000-4000-8000-000000000101',
      createdAt: '2026-10-21T09:00:00.000Z',
      data: {
        nama: 'Dapur Sedap Nusantara',
        kategori: 'Katering',
        kontak: 'pesan@dapursedap.contoh',
        telepon: '0812-9000-1111',
        kota: 'Bandung',
        deskripsi: 'Katering prasmanan dan kotak makan untuk acara keluarga dan kantor.',
      },
    },
    {
      id: '50000000-0000-4000-8000-000000000102',
      createdAt: '2026-10-22T10:30:00.000Z',
      data: {
        nama: 'Lensa Utara',
        kategori: 'Fotografi',
        kontak: 'halo@lensautara.contoh',
        telepon: null,
        kota: 'Yogyakarta',
        deskripsi: 'Dokumentasi acara, potret tim, dan foto produk.',
      },
    },
    {
      id: '50000000-0000-4000-8000-000000000103',
      createdAt: '2026-10-24T13:15:00.000Z',
      data: {
        nama: 'Aula Kenari',
        kategori: 'Venue',
        kontak: 'booking@aulakenari.contoh',
        telepon: '0821-5555-7777',
        kota: 'Semarang',
        deskripsi: 'Ruang serbaguna berkapasitas 120 tamu dengan halaman parkir.',
      },
    },
    {
      id: '50000000-0000-4000-8000-000000000104',
      createdAt: '2026-10-27T08:50:00.000Z',
      data: {
        nama: 'Rias Ayu',
        kategori: 'Dekorasi',
        kontak: 'studio@riasayu.contoh',
        telepon: '0857-3333-2222',
        kota: 'Jakarta',
        deskripsi: 'Dekorasi meja, bunga kering, dan penataan panggung skala intim.',
      },
    },
  ],
};
