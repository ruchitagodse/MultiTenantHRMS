import type {
  DeviceAccessPolicy,
  MembershipRole,
  MembershipStatus,
  PlatformAdminStatus,
  TenantStatus
} from '@prisma/client';
import type { AppSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { getRedis } from '@/shared/redis/redis';
import { writeAuditEvent } from '@/shared/audit/audit-writer';

type MembershipAccessState = {
  membershipId: string;
  tenantId: string;
  role: MembershipRole;
  status: MembershipStatus;
  deviceAccessPolicy?: DeviceAccessPolicy;
};

type TenantAccessState = {
  tenantId: string;
  status: TenantStatus;
};

type PlatformAdminAccessState = {
  userId: string;
  status: PlatformAdminStatus;
};

const MEMBERSHIP_ACCESS_KEY_PREFIX = 'auth:membership-access:';
const TENANT_ACCESS_KEY_PREFIX = 'auth:tenant-access:';
const PLATFORM_ADMIN_ACCESS_KEY_PREFIX = 'auth:platform-admin-access:';
const ACCESS_STATE_TTL_SECONDS = 60 * 60 * 24 * 7;
const DEVICE_SESSION_DENIAL_AUDIT_TTL_SECONDS = 5 * 60;

const getMembershipAccessKey = (membershipId: string) =>
  `${MEMBERSHIP_ACCESS_KEY_PREFIX}${membershipId}`;

const getTenantAccessKey = (tenantId: string) =>
  `${TENANT_ACCESS_KEY_PREFIX}${tenantId}`;

const getPlatformAdminAccessKey = (userId: string) =>
  `${PLATFORM_ADMIN_ACCESS_KEY_PREFIX}${userId}`;

const readCachedJson = async <T>(key: string): Promise<T | null> => {
  try {
    const redis = getRedis();
    const cached = await redis.get(key);

    if (!cached) {
      return null;
    }

    return JSON.parse(cached) as T;
  } catch {
    return null;
  }
};

const writeCachedJson = async (key: string, value: unknown) => {
  try {
    const redis = getRedis();
    await redis.set(key, JSON.stringify(value), 'EX', ACCESS_STATE_TTL_SECONDS);
  } catch {
    // Access-state cache failures must not become the source of truth.
  }
};

const deleteCachedKey = async (key: string) => {
  try {
    const redis = getRedis();
    await redis.del(key);
  } catch {
    // Cache eviction failures should not block request handling.
  }
};

const loadMembershipAccessStateFromDb = async (
  membershipId: string
): Promise<MembershipAccessState | null> => {
  const membership = await prisma.membership.findUnique({
    where: {
      id: membershipId
    },
    select: {
      id: true,
      tenantId: true,
      role: true,
      status: true,
      deviceAccessPolicy: true
    }
  });

  if (!membership) {
    await deleteCachedKey(getMembershipAccessKey(membershipId));
    return null;
  }

  const state: MembershipAccessState = {
    membershipId: membership.id,
    tenantId: membership.tenantId,
    role: membership.role,
    status: membership.status,
    deviceAccessPolicy: membership.deviceAccessPolicy
  };

  await writeMembershipAccessState(state);

  return state;
};

const loadTenantAccessStateFromDb = async (
  tenantId: string
): Promise<TenantAccessState | null> => {
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    select: {
      id: true,
      status: true
    }
  });

  if (!tenant) {
    await deleteCachedKey(getTenantAccessKey(tenantId));
    return null;
  }

  const state: TenantAccessState = {
    tenantId: tenant.id,
    status: tenant.status
  };

  await writeTenantAccessState(state);

  return state;
};

const loadPlatformAdminAccessStateFromDb = async (
  userId: string
): Promise<PlatformAdminAccessState | null> => {
  const platformAdmin = await prisma.platformAdmin.findUnique({
    where: {
      userId
    },
    select: {
      userId: true,
      status: true
    }
  });

  if (!platformAdmin) {
    await deleteCachedKey(getPlatformAdminAccessKey(userId));
    return null;
  }

  const state: PlatformAdminAccessState = {
    userId: platformAdmin.userId,
    status: platformAdmin.status
  };

  await writePlatformAdminAccessState(state);

  return state;
};

const getMembershipAccessState = async (membershipId: string) =>
  (await readCachedJson<MembershipAccessState>(getMembershipAccessKey(membershipId))) ??
  loadMembershipAccessStateFromDb(membershipId);

const getTenantAccessState = async (tenantId: string) =>
  (await readCachedJson<TenantAccessState>(getTenantAccessKey(tenantId))) ??
  loadTenantAccessStateFromDb(tenantId);

const getPlatformAdminAccessState = async (userId: string) =>
  (await readCachedJson<PlatformAdminAccessState>(getPlatformAdminAccessKey(userId))) ??
  loadPlatformAdminAccessStateFromDb(userId);

export const writeMembershipAccessState = async (
  state: MembershipAccessState
) => {
  let deviceAccessPolicy = state.deviceAccessPolicy;

  if (!deviceAccessPolicy) {
    try {
      const membership = await prisma.membership.findUnique({
        where: { id: state.membershipId },
        select: { deviceAccessPolicy: true }
      });
      deviceAccessPolicy = membership?.deviceAccessPolicy ?? 'computer_only';
    } catch {
      deviceAccessPolicy = 'computer_only';
    }
  }

  return writeCachedJson(getMembershipAccessKey(state.membershipId), {
    ...state,
    deviceAccessPolicy
  });
};

export const writeTenantAccessState = async (state: TenantAccessState) =>
  writeCachedJson(getTenantAccessKey(state.tenantId), state);

export const writePlatformAdminAccessState = async (
  state: PlatformAdminAccessState
) => writeCachedJson(getPlatformAdminAccessKey(state.userId), state);

const isTenantSessionCurrent = (
  session: Extract<AppSession, { scope: 'tenant' }>,
  membershipState: MembershipAccessState | null,
  tenantState: TenantAccessState | null
) => {
  const baseAccessCurrent = Boolean(
    membershipState &&
      tenantState &&
      membershipState.status === 'active' &&
      membershipState.tenantId === session.tenantId &&
      membershipState.role === session.role &&
      tenantState.status === session.tenantStatus
  );

  if (!baseAccessCurrent || !membershipState) {
    return false;
  }

  return (
    (membershipState.deviceAccessPolicy ?? 'any_device') !== 'computer_only' ||
    session.deviceClass === 'computer'
  );
};

const isTenantSessionDeniedByDevicePolicy = (
  session: Extract<AppSession, { scope: 'tenant' }>,
  membershipState: MembershipAccessState | null,
  tenantState: TenantAccessState | null
) => Boolean(
  membershipState &&
    tenantState &&
    membershipState.status === 'active' &&
    membershipState.tenantId === session.tenantId &&
    membershipState.role === session.role &&
    tenantState.status === session.tenantStatus &&
    (membershipState.deviceAccessPolicy ?? 'any_device') === 'computer_only' &&
    session.deviceClass !== 'computer'
);

const writeRestrictedDeviceSessionAudit = async (
  session: Extract<AppSession, { scope: 'tenant' }>
) => {
  const auditClaimKey = [
    'auth:device-session-denial-audit',
    session.membershipId,
    session.userId,
    session.deviceClass ?? 'unknown'
  ].join(':');

  try {
    const redis = getRedis();
    const claimed = await redis.set(
      auditClaimKey,
      '1',
      'EX',
      DEVICE_SESSION_DENIAL_AUDIT_TTL_SECONDS,
      'NX'
    );

    if (claimed !== 'OK') {
      return;
    }
  } catch {
    // Continue with the audit write when Redis is unavailable.
  }

  await writeAuditEvent(prisma, {
    tenantId: session.tenantId,
    module: 'memberships-users',
    action: 'device_restricted_session_denied',
    entityType: 'membership',
    entityId: session.membershipId,
    summary: 'Existing restricted-device session was denied',
    actor: {
      userId: session.userId,
      membershipId: session.membershipId,
      role: session.role
    },
    metadata: {
      deviceClass: session.deviceClass ?? 'unknown',
      classifierVersion: session.deviceClassifierVersion ?? null,
      classificationReasons: session.deviceClassificationReasons ?? []
    }
  }).catch(() => {
    // Audit failures must not restore access to a restricted session.
  });
};

const isPlatformSessionCurrent = (
  session: Extract<AppSession, { scope: 'platform' }>,
  platformAdminState: PlatformAdminAccessState | null
) => Boolean(platformAdminState && platformAdminState.status === 'active');

export const revalidateSessionAccess = async (
  session: AppSession
): Promise<AppSession | null> => {
  if (session.scope === 'platform') {
    const platformAdminState = await getPlatformAdminAccessState(session.userId);

    return isPlatformSessionCurrent(session, platformAdminState) ? session : null;
  }

  const [membershipState, tenantState] = await Promise.all([
    getMembershipAccessState(session.membershipId),
    getTenantAccessState(session.tenantId)
  ]);

  if (isTenantSessionCurrent(session, membershipState, tenantState)) {
    return session;
  }

  if (isTenantSessionDeniedByDevicePolicy(session, membershipState, tenantState)) {
    await writeRestrictedDeviceSessionAudit(session);
  }

  return null;
};

export const sessionAccessStateUtils = {
  isPlatformSessionCurrent,
  isTenantSessionCurrent,
  isTenantSessionDeniedByDevicePolicy
};
