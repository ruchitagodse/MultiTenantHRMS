import type { NextRequest } from 'next/server';
import type { RequestTenantContext } from '@/shared/request/request-context';
import {
  assertTenantAccess,
  resolveTenantByHost
} from '@/modules/tenant-resolution/tenant-resolution.service';
import { isPlatformAdminPath, shouldBypassTenantResolution } from '@/modules/tenant-resolution/route-config';

const getHostHeader = (request: Pick<NextRequest, 'headers'>) =>
  request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';

export const getTenantContextFromRequest = async (
  request: Pick<NextRequest, 'headers' | 'nextUrl'>,
  options?: {
    allowDraft?: boolean;
  }
): Promise<RequestTenantContext | null> => {
  if (shouldBypassTenantResolution(request.nextUrl.pathname)) {
    return null;
  }

  const resolvedTenant = await resolveTenantByHost(getHostHeader(request));

  if (options?.allowDraft) {
    return resolvedTenant;
  }

  return assertTenantAccess(resolvedTenant);
};

export const shouldEnforceTenantResolution = (
  pathname: string,
  allowPlatformBypass = true
) => {
  if (allowPlatformBypass && isPlatformAdminPath(pathname)) {
    return false;
  }

  return !shouldBypassTenantResolution(pathname);
};
