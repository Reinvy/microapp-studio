import { describe, expect, it } from 'vitest';
import {
  CSV_BOM,
  buildCsv,
  csvFilename,
  escapeCsvCell,
  formatCsvValue,
  isoDateValue,
} from '@/modules/records/csv';

describe('CSV escaping and formatting', () => {
  it('quotes commas, quotes, CR and LF according to RFC 4180 and doubles quotes', () => {
    expect(escapeCsvCell('Budi')).toBe('Budi');
    expect(escapeCsvCell('Budi, Santoso')).toBe('"Budi, Santoso"');
    expect(escapeCsvCell('Kata "kutip"')).toBe('"Kata ""kutip"""');
    expect(escapeCsvCell('baris satu\nbaris dua')).toBe('"baris satu\nbaris dua"');
    expect(escapeCsvCell('baris satu\rbaris dua')).toBe('"baris satu\rbaris dua"');
    expect(escapeCsvCell('')).toBe('');
  });

  it('prefixes spreadsheet formula cells with an apostrophe including + - @ tab and CR', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('+62812')).toBe("'+62812");
    expect(escapeCsvCell('-5')).toBe("'-5");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell('\t=cmd')).toBe("'\t=cmd");
    expect(escapeCsvCell('\r=cmd')).toBe('"\'\\r=cmd"'.replace('\\r', '\r'));
    expect(escapeCsvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(escapeCsvCell('biasa')).toBe('biasa');
  });

  it('formats primitive values and ISO timestamps', () => {
    expect(formatCsvValue(null)).toBe('');
    expect(formatCsvValue(undefined)).toBe('');
    expect(formatCsvValue(true)).toBe('true');
    expect(formatCsvValue(false)).toBe('false');
    expect(formatCsvValue(42)).toBe('42');
    expect(formatCsvValue({ a: 1 })).toBe('{"a":1}');
    expect(isoDateValue(new Date('2026-03-01T10:00:00.000Z'))).toBe('2026-03-01T10:00:00.000Z');
    expect(isoDateValue('2026-03-01T10:00:00.000Z')).toBe('2026-03-01T10:00:00.000Z');
  });

  it('builds a UTF-8 BOM CSV with CRLF line endings and sanitized cells', () => {
    const csv = buildCsv(
      ['Nama', 'Catatan', 'created_at'],
      [
        ['Budi', 'Halo, dunia', '2026-03-01T10:00:00.000Z'],
        ['=2+2', 'Baris "dua"', '2026-03-01T11:00:00.000Z'],
      ],
    );
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv).toBe(
      '\uFEFFNama,Catatan,created_at\r\n' +
        'Budi,"Halo, dunia",2026-03-01T10:00:00.000Z\r\n' +
        "'=2+2,\"Baris \"\"dua\"\"\",2026-03-01T11:00:00.000Z\r\n",
    );
    expect(csv.slice().replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('builds export filenames using slug or app id and UTC date', () => {
    const now = new Date('2026-12-17T23:59:00.000Z');
    expect(csvFilename('intake-klien-demo', 'app-uuid', 'intake_klien', now)).toBe(
      'intake-klien-demo-intake_klien-20261217.csv',
    );
    expect(csvFilename(null, 'app-uuid', 'tamu', now)).toBe('app-uuid-tamu-20261217.csv');
    expect(csvFilename('', 'app-uuid', 'tamu', new Date('2026-01-02T00:00:00.000Z'))).toBe(
      'app-uuid-tamu-20260102.csv',
    );
  });
});
