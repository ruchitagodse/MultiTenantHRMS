import type { NextRequest } from 'next/server';
import type { AttendanceDeviceAction } from '@prisma/client';
import { z } from 'zod';
import { runWithRequestContext, getRequestContext } from '@/shared/request/request-context';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getMembershipDesktopOnlyAttendanceActions } from '@/modules/auth-session/session-access-state';
import { classifyDevice } from '@/modules/auth-session/device-classification';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { DeviceNotAllowedError, ValidationError } from '@/shared/errors';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { prisma } from '@/shared/db/prisma';

const clientDeviceSignalsSchema = z.object({
  screenWidth: z.number().positive().max(20000).nullable().optional(),
  screenHeight: z.number().positive().max(20000).nullable().optional(),
  devicePixelRatio: z.number().positive().max(20).nullable().optional(),
  maxTouchPoints: z.number().int().min(0).max(100).nullable().optional(),
  orientation: z.string().trim().max(80).nullable().optional(),
  platform: z.string().trim().max(160).nullable().optional()
}).optional();

const attendanceDeviceErrorMessages: Record<AttendanceDeviceAction, string> = {
  check_in: 'You must Login in from a laptop or desktop computer.',
  check_out: 'You must Login out from a laptop or desktop computer.',
  break_start: 'You must start your break from a laptop or desktop computer.',
  break_end: 'You must end your break from a laptop or desktop computer.'
};

export const withTenantAttendanceRequestContext = async <T>(
  request: NextRequest,
  handler: () => Promise<T>
) =>
  runWithRequestContext(
    getRequestContext(request, {
      requestMethod: request.method,
      requestPath: request.nextUrl.pathname
    }),
    handler
  );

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

export const enforceAttendanceDevicePolicy = async ({
  request,
  session,
  action,
  deviceSignals
}: {
  request: NextRequest;
  session: Awaited<ReturnType<typeof requireTenantAttendanceSession>>['session'];
  action: AttendanceDeviceAction;
  deviceSignals?: unknown;
}) => {
  const restrictedActions = await getMembershipDesktopOnlyAttendanceActions(
    session.membershipId
  );

  if (!restrictedActions.includes(action)) {
    return;
  }

  const classification = classifyDevice(
    request.headers,
    clientDeviceSignalsSchema.parse(deviceSignals)
  );

  if (classification.deviceClass === 'computer') {
    return;
  }

  await writeAuditEvent(prisma, {
    tenantId: session.tenantId,
    module: 'memberships-users',
    action: 'attendance_device_action_denied',
    entityType: 'membership',
    entityId: session.membershipId,
    summary: 'Computer-only attendance action was denied',
    actor: {
      userId: session.userId,
      membershipId: session.membershipId,
      role: session.role
    },
    metadata: {
      attendanceAction: action,
      deviceClass: classification.deviceClass,
      classifierVersion: classification.version,
      classificationReasons: classification.reasons
    }
  }).catch(() => {
    // Audit failures must not allow a restricted attendance action.
  });

  throw new DeviceNotAllowedError(
    attendanceDeviceErrorMessages[action],
    {
      attendanceAction: action,
      deviceClass: classification.deviceClass,
      classificationReasons: classification.reasons
    }
  );
};
