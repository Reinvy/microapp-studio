import { randomUUID } from 'node:crypto';
import { sql } from '@/db/client';
import { logRequest, requestMetaFromHeaders } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export async function GET(request?: Request): Promise<Response> {
  const startedAt = Date.now();
  const initialMeta = request ? requestMetaFromHeaders(request.headers, startedAt) : null;
  const requestId =
    initialMeta && initialMeta.requestId !== 'unknown' ? initialMeta.requestId : randomUUID();
  const method = request?.method ?? 'GET';
  const rawStart = request?.headers.get('x-request-start');
  const parsedStart = rawStart ? Number(rawStart) : Number.NaN;
  const wallStart = Number.isFinite(parsedStart) && parsedStart > 0 ? parsedStart : startedAt;
  const elapsed = (): number => Math.max(0, Date.now() - wallStart);

  try {
    await sql`select 1`;
    logRequest({
      requestId,
      route: '/api/health',
      method,
      status: 200,
      durationMs: elapsed(),
      event: 'health-check',
    });
    const body = JSON.stringify({ status: 'ok', database: 'ok' });
    const headers: Record<string, string> = {
      ...NO_STORE,
      'X-Request-Id': requestId,
    };
    return new Response(body, {
      status: 200,
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (error) {
    logRequest({
      requestId,
      route: '/api/health',
      method,
      status: 503,
      durationMs: elapsed(),
      err: error,
      event: 'health-check',
    });
    const body = JSON.stringify({ status: 'error' });
    const headers: Record<string, string> = {
      ...NO_STORE,
      'X-Request-Id': requestId,
    };
    return new Response(body, {
      status: 503,
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
}
