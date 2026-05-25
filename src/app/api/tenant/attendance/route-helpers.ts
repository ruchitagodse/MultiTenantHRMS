import type { NextRequest } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';

export const requireTenantAttendanceSession = async (
  request: NextRequest,
  options?: {
    allowDraft?: boolean;
  }
) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request, options);

  if (!tenant) {
    throw new ValidationError('Tenant context is required');
  }

  if (tenant.tenantId !== session.tenantId) {
    throw new ValidationError('Tenant session does not match the current tenant context');
  }

  return {
    session,
    tenant
  };
};
