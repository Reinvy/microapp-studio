import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/modules/accounts/auth';

export const runtime = 'nodejs';

const baseHandlers = toNextJsHandler(auth);

const GET_ALLOWED_PATHS = new Set(['/magic-link/verify', '/get-session']);
const POST_ALLOWED_PATHS = new Set(['/sign-out']);

function notFoundResponse(): Response {
  return new Response(null, {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function withNoStore(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function authSubpath(request: Request): string {
  const pathname = new URL(request.url).pathname;
  const withoutBase = pathname.startsWith('/api/auth')
    ? pathname.slice('/api/auth'.length)
    : pathname;
  const normalized = withoutBase.replace(/\/+$/, '');
  return normalized.length > 0 ? normalized : '/';
}

export async function GET(request: Request): Promise<Response> {
  if (!GET_ALLOWED_PATHS.has(authSubpath(request))) {
    return notFoundResponse();
  }
  return withNoStore(await baseHandlers.GET(request));
}

export async function POST(request: Request): Promise<Response> {
  if (!POST_ALLOWED_PATHS.has(authSubpath(request))) {
    return notFoundResponse();
  }
  return withNoStore(await baseHandlers.POST(request));
}
