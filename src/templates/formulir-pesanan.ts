import type { AppDocumentV1 } from '@/modules/apps/document';
import type { TemplateDemoRecords } from '@/modules/templates/catalog';

export const formulirPesananDocument: AppDocumentV1 = {
  schemaVersion: 1,
  theme: 'moss',
  collections: [
    {
      key: 'pesanan',
      name: 'Pesanan',
      publicRead: false,
      fields: [
        { key: 'nama', label: 'Nama penerima', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        { key: 'telepon', label: 'Nomor telepon', type: 'text', required: true },
        {
          key: 'produk',
          label: 'Produk',
          type: 'select',
          required: true,
          options: ['Paket Kopi Nusantara', 'Paket Teh Pilihan', 'Paket Camilan Rumahan'],
        },
        { key: 'jumlah', label: 'Jumlah paket', type: 'number', required: true },
        { key: 'tanggal_kirim', label: 'Tanggal pengiriman diinginkan', type: 'date', required: true },
        { key: 'alamat', label: 'Alamat pengiriman', type: 'longText', required: true },
      ],
    },
  ],
  pages: [
    {
      id: '30000000-0000-4000-8000-000000000001',
      path: '',
      title: 'Formulir Pesanan',
      width: 'narrow',
      blocks: [
        {
          id: '30000000-0000-4000-8000-000000000011',
          type: 'heading',
          text: 'Lengkapi pesanan Anda',
          level: 2,
        },
        {
          id: '30000000-0000-4000-8000-000000000012',
          type: 'text',
          body: 'Setelah formulir dikirim, kami akan mengirimkan rincian total dan instruksi pembayaran.\nPesanan diproses setelah konfirmasi diterima.',
        },
        {
          id: '30000000-0000-4000-8000-000000000013',
          type: 'callout',
          tone: 'note',
          title: 'Pengiriman',
          body: 'Pengiriman tersedia untuk wilayah dalam negeri.',
        },
        {
          id: '30000000-0000-4000-8000-000000000014',
          type: 'form',
          collectionKey: 'pesanan',
          submitLabel: 'Kirim pesanan',
          successTitle: 'Pesanan sudah kami terima',
          successText:
            'Kami akan mengonfirmasi ketersediaan stok dan mengirim rincian pembayaran melalui email.',
          privacyNote: 'Alamat dan kontak hanya digunakan untuk memproses pesanan.',
        },
        { id: '30000000-0000-4000-8000-000000000015', type: 'divider' },
        {
          id: '30000000-0000-4000-8000-000000000016',
          type: 'text',
          body: 'Untuk pesanan dalam jumlah besar, tuliskan kebutuhan Anda di kolom alamat atau hubungi kami.',
        },
      ],
    },
  ],
};

export const formulirPesananDemoRecords: TemplateDemoRecords = {
  pesanan: [
    {
      id: '30000000-0000-4000-8000-000000000101',
      createdAt: '2026-11-04T10:05:00.000Z',
      data: {
        nama: 'Ayu Kartika',
        email: 'ayu@contoh.id',
        telepon: '0813-2222-4444',
        produk: 'Paket Kopi Nusantara',
        jumlah: 2,
        tanggal_kirim: '2026-12-05',
        alamat: 'Jl. Melati No. 12, Bandung, Jawa Barat',
      },
    },
    {
      id: '30000000-0000-4000-8000-000000000102',
      createdAt: '2026-11-07T16:25:00.000Z',
      data: {
        nama: 'Hendra Wijaya',
        email: 'hendra@contoh.id',
        telepon: '0856-7788-9900',
        produk: 'Paket Teh Pilihan',
        jumlah: 4,
        tanggal_kirim: '2026-12-10',
        alamat: 'Jl. Kenanga No. 8, Surabaya, Jawa Timur',
      },
    },
  ],
};
