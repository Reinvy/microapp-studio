import { sql } from '@/db/client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export async function GET(): Promise<Response> {
  try {
    await sql`select 1`;
    return Response.json({ status: 'ok', database: 'ok' }, { status: 200, headers: NO_STORE });
  } catch (error) {
    console.error('health check database failure', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return Response.json({ status: 'error' }, { status: 503, headers: NO_STORE });
  }
}
