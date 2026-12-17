import type { AppDocumentV1 } from '@/modules/apps/document';
import { intakeKlienDocument, intakeKlienDemoRecords } from '@/templates/intake-klien';
import { permintaanBookingDocument, permintaanBookingDemoRecords } from '@/templates/permintaan-booking';
import { formulirPesananDocument, formulirPesananDemoRecords } from '@/templates/formulir-pesanan';
import { surveiUmpanBalikDocument, surveiUmpanBalikDemoRecords } from '@/templates/survei-umpan-balik';
import { direktoriVendorDocument, direktoriVendorDemoRecords } from '@/templates/direktori-vendor';
import { kalenderAcaraDocument, kalenderAcaraDemoRecords } from '@/templates/kalender-acara';

export const TEMPLATE_SLUGS = [
  'intake-klien',
  'permintaan-booking',
  'formulir-pesanan',
  'survei-umpan-balik',
  'direktori-vendor',
  'kalender-acara',
] as const;

export type TemplateSlug = (typeof TEMPLATE_SLUGS)[number];

export interface TemplateDemoRecord {
  id: string;
  createdAt: string;
  data: Record<string, string | number | boolean | null>;
}

export type TemplateDemoRecords = Record<string, readonly TemplateDemoRecord[]>;

export interface TemplateDefinition {
  slug: TemplateSlug;
  name: string;
  category: string;
  description: string;
  document: AppDocumentV1;
  demoRecords: TemplateDemoRecords;
}

export const templateCatalog: readonly TemplateDefinition[] = [
  {
    slug: 'intake-klien',
    name: 'Intake Klien',
    category: 'Formulir',
    description:
      'Kumpulkan kebutuhan calon klien dengan rapi: kontak, jenis layanan, perkiraan anggaran, dan catatan proyek.',
    document: intakeKlienDocument,
    demoRecords: intakeKlienDemoRecords,
  },
  {
    slug: 'permintaan-booking',
    name: 'Permintaan Booking',
    category: 'Formulir',
    description:
      'Terima permintaan jadwal konsultasi, workshop, atau pertemuan komunitas beserta jumlah peserta dan catatan.',
    document: permintaanBookingDocument,
    demoRecords: permintaanBookingDemoRecords,
  },
  {
    slug: 'formulir-pesanan',
    name: 'Formulir Pesanan',
    category: 'Formulir',
    description:
      'Catat pesanan produk, jumlah paket, alamat pengiriman, dan tanggal yang diinginkan dalam satu alur ringkas.',
    document: formulirPesananDocument,
    demoRecords: formulirPesananDemoRecords,
  },
  {
    slug: 'survei-umpan-balik',
    name: 'Survei Umpan Balik',
    category: 'Formulir',
    description:
      'Kumpulkan penilaian layanan, kecepatan, dan saran perbaikan tanpa mewajibkan identitas pengisi.',
    document: surveiUmpanBalikDocument,
    demoRecords: surveiUmpanBalikDemoRecords,
  },
  {
    slug: 'direktori-vendor',
    name: 'Direktori Vendor',
    category: 'Direktori',
    description:
      'Tampilkan daftar vendor dengan kategori, kota, dan kontak dalam tabel desktop serta kartu yang mudah dibaca di ponsel.',
    document: direktoriVendorDocument,
    demoRecords: direktoriVendorDemoRecords,
  },
  {
    slug: 'kalender-acara',
    name: 'Kalender Acara',
    category: 'Kalender',
    description:
      'Bagikan agenda kegiatan komunitas lengkap dengan tanggal, lokasi, jenis acara, dan biaya masuk.',
    document: kalenderAcaraDocument,
    demoRecords: kalenderAcaraDemoRecords,
  },
];

export function getTemplate(slug: string): TemplateDefinition | undefined {
  return templateCatalog.find((template) => template.slug === slug);
}

export function isTemplateSlug(slug: string): slug is TemplateSlug {
  return (TEMPLATE_SLUGS as readonly string[]).includes(slug);
}
