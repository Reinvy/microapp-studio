import type { Instrumentation } from 'next';

export async function register(): Promise<void> {
  // Runtime wiring for logging and error reporting; no background workers.
}

function safeRoute(contextRoute: string, requestPath: string): string {
  if (contextRoute && contextRoute.startsWith('/')) return contextRoute;
  const raw = requestPath || '/';
  const pathOnly = raw.split(/[?#]/, 1)[0] ?? '/';
  return pathOnly.startsWith('/') ? pathOnly : '/';
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME === 'edge') return;
  try {
    // Runtime-selected server-only import keeps Node-only logging out of Edge instrumentation.
    const { logRequest, requestMetaFromHeaders } = await import('@/lib/logger');
    const meta = requestMetaFromHeaders(request.headers);
    logRequest({
      requestId: meta.requestId,
      route: safeRoute(context.routePath, request.path),
      method: request.method,
      status: 500,
      durationMs: meta.durationMs,
      err: error,
      event: 'request-error',
    });
  } catch {
    // Instrumentation must not interfere with error boundaries.
  }
};
