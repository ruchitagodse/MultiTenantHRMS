import { NextRequest, NextResponse } from 'next/server';
import {
  buildClearedSessionCookie,
  getSessionCookieName,
  parseSessionCookie
} from '@/modules/auth-session/session-cookie';
import {
  isPlatformAdminPath,
  isPublicPath
} from '@/modules/tenant-resolution/route-config';
import {
  CORRELATION_ID_HEADER,
  resolveCorrelationId
} from '@/shared/request/request-context';

const TENANT_PROTECTED_PREFIXES = [
  '/admin',
  '/employee',
  '/app',
  '/ess',
  '/helpdesk',
  '/leave'
];
const SHARED_APP_PATHS = new Set(['/app/notifications']);

const isTenantProtectedPath = (pathname: string) =>
  TENANT_PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

const getCurrentSessionFromRequest = async (
  request: Pick<NextRequest, 'cookies'>
) => {
  const rawCookie = request.cookies.get(getSessionCookieName())?.value;

  if (!rawCookie) {
    return null;
  }

  try {
    return await parseSessionCookie(rawCookie);
  } catch {
    return null;
  }
};

const getClearedSessionCookie = () => buildClearedSessionCookie();

const normalizeHostname = (hostname: string) =>
  hostname.trim().toLowerCase().replace(/:\d+$/, '');

const hasTenantSubdomain = (hostname: string) => {
  const normalizedHost = normalizeHostname(hostname);

  if (!normalizedHost || normalizedHost === 'localhost' || normalizedHost === '127.0.0.1') {
    return false;
  }

  if (normalizedHost.endsWith('.localhost')) {
    const labels = normalizedHost.split('.');
    return labels.length === 2 && labels[0].length > 0;
  }

  const baseDomain = (
    process.env.APP_BASE_DOMAIN ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000")
  )
    .trim()
    .toLowerCase();
  if (!baseDomain || normalizedHost === baseDomain) {
    return false;
  }

  return normalizedHost.endsWith(`.${baseDomain}`);
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const correlationId = resolveCorrelationId(request.headers);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CORRELATION_ID_HEADER, correlationId);
  requestHeaders.set('x-request-id', correlationId);
  requestHeaders.set(
    'x-current-path',
    `${request.nextUrl.pathname}${request.nextUrl.search}`
  );

  const withCorrelationId = (response: NextResponse) => {
    response.headers.set(CORRELATION_ID_HEADER, correlationId);
    response.headers.set('x-request-id', correlationId);
    return response;
  };

  if (isPublicPath(pathname)) {
    return withCorrelationId(
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  if (isPlatformAdminPath(pathname)) {
    const session = await getCurrentSessionFromRequest(request);

    if (!session) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/';
      loginUrl.search = '';
      loginUrl.searchParams.set(
        'returnTo',
        `${request.nextUrl.pathname}${request.nextUrl.search}`
      );
      const response = NextResponse.redirect(loginUrl);
      if (request.cookies.get(getSessionCookieName())) {
        response.cookies.set(getClearedSessionCookie());
      }
      return withCorrelationId(response);
    }

    if (session.scope !== 'platform') {
      const response = NextResponse.redirect(new URL('/', request.url));
      response.cookies.set(getClearedSessionCookie());
      return withCorrelationId(response);
    }

    return withCorrelationId(
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  if (isTenantProtectedPath(pathname)) {
    const hostname =
      request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';

    if (!hasTenantSubdomain(hostname)) {
      return withCorrelationId(
        new NextResponse('Not Found', {
          status: 404
        })
      );
    }

    const session = await getCurrentSessionFromRequest(request);

    if (!session) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/';
      loginUrl.search = '';
      loginUrl.searchParams.set(
        'returnTo',
        `${request.nextUrl.pathname}${request.nextUrl.search}`
      );
      const response = NextResponse.redirect(loginUrl);
      if (request.cookies.get(getSessionCookieName())) {
        response.cookies.set(getClearedSessionCookie());
      }
      return withCorrelationId(response);
    }

    if (session.scope !== 'tenant') {
      const response = NextResponse.redirect(new URL('/', request.url));
      if (request.cookies.get(getSessionCookieName())) {
        response.cookies.set(getClearedSessionCookie());
      }
      return withCorrelationId(response);
    }

    if (SHARED_APP_PATHS.has(pathname) && session.role === 'employee') {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = '/ess/notifications';
      return withCorrelationId(
        NextResponse.rewrite(rewriteUrl, {
          request: { headers: requestHeaders }
        })
      );
    }

    return withCorrelationId(
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  return withCorrelationId(
    NextResponse.next({ request: { headers: requestHeaders } })
  );
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
