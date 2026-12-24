import { sql } from '@/db/client';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import {
  CSV_NEWLINE,
  csvFilename,
  csvHeader,
  csvLine,
  formatCsvValue,
  isoDateValue,
} from '../csv';
import { getRecordManagementContext } from './data';

export interface CsvExportResult {
  filename: string;
  stream: ReadableStream<Uint8Array>;
}

export interface OpenCsvExportOptions {
  now?: Date;
}

export async function openCsvExport(
  ownerId: string,
  appId: string,
  collectionKey: string,
  options: OpenCsvExportOptions = {},
): Promise<ActionResult<CsvExportResult>> {
  const context = await getRecordManagementContext(ownerId, appId);
  if (!context.ok) return context;
  const collection = context.data.collections.find((item) => item.key === collectionKey);
  if (!collection) return actionFail('NOT_FOUND');

  const exportAppId = context.data.appId;
  const exportKey = collection.key;
  const fields = collection.fields;
  const filename = csvFilename(
    context.data.slug,
    context.data.appId,
    collection.key,
    options.now ?? new Date(),
  );
  const usedLabels = new Set<string>();
  const headers = fields.map((field) => {
    let label = usedLabels.has(field.label) ? `${field.label} (${field.key})` : field.label;
    let suffix = 2;
    while (usedLabels.has(label)) {
      label = `${field.label} (${field.key}) ${suffix}`;
      suffix += 1;
    }
    usedLabels.add(label);
    return label;
  });
  headers.push('created_at');

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      try {
        controller.enqueue(encoder.encode(csvHeader(headers)));
        let chunk = '';
        const cursor = sql<{ data: Record<string, unknown>; created_at: Date | string }[]>`
          SELECT data, created_at
          FROM app_records
          WHERE app_id = ${exportAppId} AND collection_key = ${exportKey}
          ORDER BY created_at ASC, id ASC
        `.cursor(200);

        for await (const batch of cursor) {
          for (const row of batch) {
            const data =
              typeof row.data === 'object' && row.data !== null ? row.data : {};
            const cells = fields.map((field) => formatCsvValue(data[field.key]));
            cells.push(isoDateValue(row.created_at));
            chunk += `${csvLine(cells)}${CSV_NEWLINE}`;
            if (chunk.length >= 65_536) {
              controller.enqueue(encoder.encode(chunk));
              chunk = '';
            }
          }
        }
        if (chunk.length > 0) controller.enqueue(encoder.encode(chunk));
        controller.close();
      } catch (error) {
        getLogger().error({ err: sanitizeError(error), action: 'export-csv' }, 'csv export failed');
        controller.error(new Error('CSV export failed'));
      }
    },
  });

  return actionOk({ filename, stream });
}
