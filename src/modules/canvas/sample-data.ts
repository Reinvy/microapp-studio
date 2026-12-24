import type { Collection, Field } from '@/modules/apps/document';

const SAMPLE_TEXTS = [
  'Budi Santoso',
  'Studio Karya',
  'Sinta Maharani',
  'Kopi Pagi',
  'Raka Pratama',
  'Nusa Kreatif',
];

export function sampleValueForField(field: Field, index: number): string | number | boolean | null {
  if (field.type === 'email') return `contoh${index + 1}@example.test`;
  if (field.type === 'number') return (index + 1) * 3 + 12;
  if (field.type === 'checkbox') return index % 2 === 0;
  if (field.type === 'select') return field.options?.[index % (field.options?.length || 1)] ?? '';
  if (field.type === 'date') return `2026-0${(index % 8) + 1}-15`;
  if (field.type === 'longText') {
    const bodies = [
      'Kolaborasi proyek desain dan pengembangan web company profile.',
      'Pemesanan paket katering mingguan untuk kantor cabang.',
      'Konsultasi strategi branding untuk produk baru.',
    ];
    return bodies[index % bodies.length] ?? 'Contoh catatan proyek.';
  }
  return SAMPLE_TEXTS[index % SAMPLE_TEXTS.length] ?? 'Contoh nama';
}

/** Deterministic in-browser sample rows for canvas preview. Never persisted. */
export function sampleRecordsForCollection(
  collection: Collection,
  count = 6,
): Array<{ id: string; data: Record<string, unknown> }> {
  const limit = Math.max(1, Math.min(50, count));
  return Array.from({ length: limit }, (_, index) => {
    const data: Record<string, unknown> = {};
    for (const field of collection.fields) {
      data[field.key] = sampleValueForField(field, index);
    }
    return { id: `sample-${collection.key}-${index + 1}`, data };
  });
}
