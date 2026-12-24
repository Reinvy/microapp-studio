export const CSV_BOM = '\uFEFF';
export const CSV_NEWLINE = '\r\n';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function formatCsvValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return '';
  }
}

export function escapeCsvCell(value: unknown): string {
  const raw = typeof value === 'string' ? value : formatCsvValue(value);
  const neutralized = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function csvLine(cells: readonly unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export function csvHeader(headers: readonly string[]): string {
  return `${CSV_BOM}${csvLine(headers)}${CSV_NEWLINE}`;
}

export function buildCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  let output = csvHeader(headers);
  for (const row of rows) output += `${csvLine(row)}${CSV_NEWLINE}`;
  return output;
}

export function csvFilename(
  slug: string | null | undefined,
  appId: string,
  collectionKey: string,
  now: Date = new Date(),
): string {
  const prefix = slug && slug.length > 0 ? slug : appId;
  const year = String(now.getUTCFullYear()).padStart(4, '0');
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `${prefix}-${collectionKey}-${year}${month}${day}.csv`;
}

export function isoDateValue(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}
