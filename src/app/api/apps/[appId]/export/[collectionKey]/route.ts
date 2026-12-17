import { actionErrorMessage } from '@/lib/action-copy';
import { copy } from '@/lib/copy';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { openCsvExport } from '@/modules/records/server/export';

export const dynamic = 'force-dynamic';

interface ExportRouteContext {
  params: Promise<{ appId: string; collectionKey: string }>;
}

export async function GET(_request: Request, context: ExportRouteContext): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: copy.errors.action.UNAUTHENTICATED },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const { appId, collectionKey } = await context.params;
  const result = await openCsvExport(user.id, appId, collectionKey);
  if (!result.ok) {
    return Response.json(
      {
        error:
          result.code === 'NOT_FOUND'
            ? copy.errors.action.NOT_FOUND
            : actionErrorMessage(result.code),
      },
      {
        status: result.code === 'NOT_FOUND' ? 404 : 500,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  return new Response(result.data.stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${result.data.filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
