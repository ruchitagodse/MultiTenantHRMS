import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSessionFromRequest, getClearedSessionCookie } from '@/modules/auth-session/request';
import { getSessionCookieName } from '@/modules/auth-session/session-cookie';
import { resolveTenantByHost } from '@/modules/tenant-resolution';
import {
  isPlatformAdminPath,
  isPublicPath
} from '@/modules/tenant-resolution/route-config';

const TENANT_PROTECTED_PREFIXES = ['/admin', '/employee', '/app'];

const isTenantProtectedPath = (pathname: string) =>
  TENANT_PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

const addTenantHeaders = (
  response: NextResponse,
  tenant: Awaited<ReturnType<typeof resolveTenantByHost>> | null
) => {
  if (!tenant) {
    return response;
  }

  response.headers.set('x-tenant-id', tenant.tenantId);
  response.headers.set('x-tenant-slug', tenant.slug);
  response.headers.set('x-tenant-subdomain', tenant.subdomain);

  return response;
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (isPlatformAdminPath(pathname)) {
    const session = await getCurrentSessionFromRequest(request);

    if (!session) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    if (session.scope !== 'platform') {
      const response = NextResponse.redirect(new URL('/', request.url));
      response.cookies.set(getClearedSessionCookie());
      return response;
    }

    return NextResponse.next();
  }

  const tenant = await resolveTenantByHost(
    request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? ''
  );

  if (isTenantProtectedPath(pathname)) {
    if (!tenant) {
      return new NextResponse('Not Found', {
        status: 404
      });
    }

    const session = await getCurrentSessionFromRequest(request);

    if (!session) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    if (session.scope !== 'tenant' || session.tenantId !== tenant.tenantId) {
      const response = NextResponse.redirect(new URL('/', request.url));
      if (request.cookies.get(getSessionCookieName())) {
        response.cookies.set(getClearedSessionCookie());
      }
      return response;
    }

    if (tenant.status === 'draft') {
      const isDraftOnboardingPath = pathname.startsWith('/app');

      if (
        !isDraftOnboardingPath ||
        session.role !== 'tenant_admin' ||
        !session.onboardingAccessAllowed
      ) {
        return new NextResponse('Not Found', {
          status: 404
        });
      }

      return addTenantHeaders(NextResponse.next(), tenant);
    }

    if (tenant.status !== 'active') {
      return new NextResponse('Not Found', {
        status: 404
      });
    }

    return addTenantHeaders(NextResponse.next(), tenant);
  }

  return addTenantHeaders(NextResponse.next(), tenant);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
