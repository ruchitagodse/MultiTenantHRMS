import { Prisma } from '@prisma/client';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { dispatchHireActivityNotification } from '@/modules/hire/hire-notifications.service';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type HireContext = TenantScopedSession | PlatformAdminSession;

type RecordHireActivityInput = {
  tenantId: string;
  entityType: string;
  entityId: string;
  eventType: string;
  metadata?: Prisma.InputJsonValue;
};

type HireAuditInput = {
  tenantId: string;
  action: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
};

const DEFAULT_CURRENCY = 'INR';
const DEFAULT_TIMEZONE = 'Asia/Calcutta';

const moneyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: DEFAULT_CURRENCY,
  maximumFractionDigits: 2
});

const assertValidTimezone = (timezone: string) => {
  try {
    Intl.DateTimeFormat(undefined, {
      timeZone: timezone
    });
  } catch {
    throw new ValidationError('Invalid timezone value');
  }
};

export const ensureHireTenantScope = (tenantId: string, ctx: HireContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Hire resource');
  }
};

export const buildHireTenantWhere = <TWhere extends Record<string, unknown>>(
  tenantId: string,
  where: TWhere = {} as TWhere
) => ({
  ...where,
  tenantId
});

export const buildHireActiveWhere = <TWhere extends Record<string, unknown>>(
  tenantId: string,
  where: TWhere = {} as TWhere
) => ({
  ...buildHireTenantWhere(tenantId, where),
  deletedAt: null
});

export const buildHireSoftDeleteData = (ctx: HireContext) => ({
  deletedAt: new Date(),
  deletedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
});

export const formatInrMoney = (amount: number | string | Prisma.Decimal) => {
  const numericAmount =
    amount instanceof Prisma.Decimal
      ? amount.toNumber()
      : typeof amount === 'string'
        ? Number(amount)
        : amount;

  if (!Number.isFinite(numericAmount)) {
    throw new ValidationError('Money amount must be a finite number');
  }

  return moneyFormatter.format(numericAmount);
};

export const getTenantBusinessDate = (
  date: Date,
  timezone = DEFAULT_TIMEZONE
) => {
  assertValidTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

export const recordHireActivity = async (
  input: RecordHireActivityInput,
  ctx: HireContext
) => {
  ensureHireTenantScope(input.tenantId, ctx);

  const activity = await prisma.hireActivityEvent.create({
    data: {
      tenantId: input.tenantId,
      entityType: input.entityType,
      entityId: input.entityId,
      actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      eventType: input.eventType,
      metadata: input.metadata ?? {}
    }
  });

  void dispatchHireActivityNotification({
    id: activity.id,
    tenantId: activity.tenantId,
    entityType: activity.entityType,
    entityId: activity.entityId,
    actorMembershipId: activity.actorMembershipId,
    eventType: activity.eventType,
    metadata: activity.metadata,
    createdAt: activity.createdAt
  });

  return activity;
};

export const writeHireAudit = async (
  input: HireAuditInput,
  ctx: HireContext
) => {
  try {
    ensureHireTenantScope(input.tenantId, ctx);
    logger.info({
      service: 'hire',
      auditEvent: true,
      action: input.action,
      tenantId: input.tenantId,
      actorUserId: ctx.userId,
      actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      entityType: input.entityType,
      entityId: input.entityId,
      before: input.before,
      after: input.after,
      metadata: input.metadata
    });
  } catch (error) {
    logger.warn(
      {
        service: 'hire',
        auditEvent: true,
        auditWriteFailed: true,
        action: input.action,
        error: error instanceof Error ? error.message : error
      },
      'Hire audit write failed'
    );
  }
};

const ACTIVE_ACCEPTED_ONBOARDING_STATUSES = [
  'initiated',
  'pre_joining',
  'ready_to_join',
  'joined',
  'completed'
] as const;

const ACTIVE_PLACEMENT_STATUSES = ['active', 'converted'] as const;

export const countActiveAcceptedHirePaths = async (
  tenantId: string,
  requisitionId: string,
  currentCandidateRequisitionId?: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) =>
  client.hireCandidateRequisition.count({
    where: {
      tenantId,
      requisitionId,
      ...(currentCandidateRequisitionId
        ? {
            id: {
              not: currentCandidateRequisitionId
            }
          }
        : {}),
      offers: {
        some: {
          status: 'accepted'
        }
      },
      OR: [
        {
          placement: {
            is: {
              status: {
                in: [...ACTIVE_PLACEMENT_STATUSES]
              }
            }
          }
        },
        {
          placement: null,
          OR: [
            {
              onboardingCases: {
                none: {}
              }
            },
            {
              onboardingCases: {
                some: {
                  overallStatus: {
                    in: [...ACTIVE_ACCEPTED_ONBOARDING_STATUSES]
                  }
                }
              }
            }
          ]
        }
      ]
    }
  });

export const syncHireRequisitionPositionsFilled = async (
  tenantId: string,
  requisitionId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) => {
  const filled = await countActiveAcceptedHirePaths(tenantId, requisitionId, undefined, client);

  await client.hireRequisition.updateMany({
    where: {
      id: requisitionId,
      tenantId
    },
    data: {
      positionsFilled: filled
    }
  });

  return filled;
};

export const getHireFoundationStatus = async (
  tenantId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  return {
    module: 'hire',
    status: 'foundation_ready',
    tenantId,
    activityEventsEnabled: true,
    defaultCurrency: DEFAULT_CURRENCY,
    defaultTimezone: DEFAULT_TIMEZONE
  };
};

export const hireFoundationUtils = {
  ACTIVE_PLACEMENT_STATUSES,
  DEFAULT_CURRENCY,
  DEFAULT_TIMEZONE,
  assertValidTimezone,
  buildHireTenantWhere,
  buildHireActiveWhere,
  buildHireSoftDeleteData,
  countActiveAcceptedHirePaths,
  formatInrMoney,
  getTenantBusinessDate,
  syncHireRequisitionPositionsFilled
};
