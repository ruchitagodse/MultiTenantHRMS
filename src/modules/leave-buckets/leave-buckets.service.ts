import {
  LeaveBucketCreditFrequency,
  LeaveBucketCreditTiming,
  LeaveBucketStatus,
  Prisma,
  type Prisma as PrismaNamespace
} from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';

type LeaveBucketContext = TenantScopedSession | PlatformAdminSession;
type DbClient = PrismaNamespace.TransactionClient | typeof prisma;

const DEFAULT_BUCKET_CODE = 'PAID';
const DEFAULT_BUCKET_NAME = 'Paid Leave';

const decimalNumberSchema = z.number().finite().min(0, 'Value must be zero or greater');
const optionalDecimalNumberSchema = decimalNumberSchema.nullable();

const leaveBucketSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Bucket name must be at least 2 characters')
    .max(80, 'Bucket name must be 80 characters or fewer'),
  code: z
    .string()
    .trim()
    .min(2, 'Bucket code must be at least 2 characters')
    .max(16, 'Bucket code must be 16 characters or fewer'),
  status: z.nativeEnum(LeaveBucketStatus).default(LeaveBucketStatus.active),
  creditFrequency: z
    .nativeEnum(LeaveBucketCreditFrequency)
    .default(LeaveBucketCreditFrequency.none),
  creditTiming: z
    .nativeEnum(LeaveBucketCreditTiming)
    .default(LeaveBucketCreditTiming.period_start),
  creditCount: decimalNumberSchema.max(365),
  carryForwardEnabled: z.boolean(),
  carryForwardLimit: optionalDecimalNumberSchema,
  yearlyBalanceCap: optionalDecimalNumberSchema
});

const updateLeaveBucketSchema = leaveBucketSchema
  .omit({ tenantId: true })
  .partial()
  .extend({
    bucketId: z.string().min(1),
    tenantId: z.string().min(1)
  });

const ensureTenantScope = (
  tenantId: string,
  ctx: LeaveBucketContext
) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Leave bucket');
  }
};

const ensureTenantAdmin = (ctx: LeaveBucketContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for leave buckets');
  }
};

const normalizeCode = (value: string) => value.trim().toUpperCase();

const isPrismaUniqueConstraintError = (
  error: unknown
): error is Prisma.PrismaClientKnownRequestError =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

const formatLeaveBucket = (bucket: {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  status: LeaveBucketStatus;
  creditFrequency: LeaveBucketCreditFrequency;
  creditTiming: LeaveBucketCreditTiming;
  creditCount: { toNumber(): number };
  carryForwardEnabled: boolean;
  carryForwardLimit: { toNumber(): number } | null;
  yearlyBalanceCap: { toNumber(): number } | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: bucket.id,
  tenantId: bucket.tenantId,
  name: bucket.name,
  code: bucket.code,
  status: bucket.status,
  creditFrequency: bucket.creditFrequency,
  creditTiming: bucket.creditTiming,
  creditCount: bucket.creditCount.toNumber(),
  carryForwardEnabled: bucket.carryForwardEnabled,
  carryForwardLimit: bucket.carryForwardLimit?.toNumber() ?? null,
  yearlyBalanceCap: bucket.yearlyBalanceCap?.toNumber() ?? null,
  isDefault: bucket.isDefault,
  createdAt: bucket.createdAt.toISOString(),
  updatedAt: bucket.updatedAt.toISOString()
});

const assertCarryForwardConsistency = (
  carryForwardEnabled: boolean,
  carryForwardLimit: number | null
) => {
  if (!carryForwardEnabled && carryForwardLimit !== null) {
    throw new ValidationError('Carry forward limit must be empty when carry forward is disabled');
  }
};

const assertUniqueLeaveBucket = async ({
  db,
  tenantId,
  name,
  code,
  bucketId
}: {
  db: DbClient;
  tenantId: string;
  name: string;
  code: string;
  bucketId?: string;
}) => {
  const existing = await db.leaveBucket.findFirst({
    where: {
      tenantId,
      id: bucketId ? { not: bucketId } : undefined,
      OR: [
        {
          name: {
            equals: name,
            mode: 'insensitive'
          }
        },
        {
          code: {
            equals: code,
            mode: 'insensitive'
          }
        }
      ]
    }
  });

  if (!existing) {
    return;
  }

  if (existing.name.toLowerCase() === name.toLowerCase()) {
    throw new ConflictError('Leave bucket name already exists for this tenant');
  }

  throw new ConflictError('Leave bucket code already exists for this tenant');
};

const createDefaultBucketInput = async (db: DbClient, tenantId: string) => {
  const policy = await db.leavePolicySettings.findUnique({
    where: {
      tenantId
    }
  });

  return {
    tenantId,
    name: DEFAULT_BUCKET_NAME,
    code: DEFAULT_BUCKET_CODE,
    status: LeaveBucketStatus.active,
    creditFrequency:
      policy?.accrualEnabled === false
        ? LeaveBucketCreditFrequency.none
        : LeaveBucketCreditFrequency.monthly,
    creditTiming: LeaveBucketCreditTiming.period_start,
    creditCount: policy?.paidLeavesPerMonth ?? 2,
    carryForwardEnabled: policy?.carryForwardEnabled ?? false,
    carryForwardLimit: policy?.carryForwardLimit ?? null,
    yearlyBalanceCap: policy?.yearlyBalanceCap ?? null,
    isDefault: true
  } satisfies PrismaNamespace.LeaveBucketUncheckedCreateInput;
};

const maybeSyncDefaultBucket = async (
  db: DbClient,
  tenantId: string,
  bucket: {
    id: string;
    tenantId: string;
    name: string;
    code: string;
    status: LeaveBucketStatus;
    creditFrequency: LeaveBucketCreditFrequency;
    creditTiming: LeaveBucketCreditTiming;
    carryForwardEnabled: boolean;
    carryForwardLimit: PrismaNamespace.Decimal | { toNumber(): number } | null;
    yearlyBalanceCap: PrismaNamespace.Decimal | { toNumber(): number } | null;
    creditCount: PrismaNamespace.Decimal | { toNumber(): number };
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
  }
) => {
  const totalBuckets = await db.leaveBucket.count({
    where: {
      tenantId
    }
  });

  if (!bucket.isDefault || totalBuckets > 1) {
    return bucket;
  }

  const policy = await db.leavePolicySettings.findUnique({
    where: {
      tenantId
    }
  });

  if (!policy) {
    return bucket;
  }

  const nextCreditFrequency =
    !policy.accrualEnabled
      ? LeaveBucketCreditFrequency.none
      : LeaveBucketCreditFrequency.monthly;
  const nextCreditCount = policy.paidLeavesPerMonth.toNumber();
  const nextCarryForwardLimit = policy.carryForwardLimit?.toNumber() ?? null;
  const nextYearlyBalanceCap = policy.yearlyBalanceCap?.toNumber() ?? null;

  if (
    bucket.creditFrequency === nextCreditFrequency &&
    bucket.creditTiming === LeaveBucketCreditTiming.period_start &&
    bucket.creditCount.toNumber() === nextCreditCount &&
    bucket.carryForwardEnabled === policy.carryForwardEnabled &&
    (bucket.carryForwardLimit?.toNumber() ?? null) === nextCarryForwardLimit &&
    (bucket.yearlyBalanceCap?.toNumber() ?? null) === nextYearlyBalanceCap
  ) {
    return bucket;
  }

  return db.leaveBucket.update({
    where: {
      id: bucket.id
    },
    data: {
      creditFrequency: nextCreditFrequency,
      creditTiming: LeaveBucketCreditTiming.period_start,
      creditCount: nextCreditCount,
      carryForwardEnabled: policy.carryForwardEnabled,
      carryForwardLimit: policy.carryForwardEnabled ? nextCarryForwardLimit : null,
      yearlyBalanceCap: nextYearlyBalanceCap
    }
  });
};

export const ensureTenantLeaveBuckets = async (
  db: DbClient,
  tenantId: string
) => {
  let defaultBucket =
    (await db.leaveBucket.findFirst({
      where: {
        tenantId,
        isDefault: true
      }
    })) ??
    (await db.leaveBucket.findFirst({
      where: {
        tenantId,
        code: DEFAULT_BUCKET_CODE
      }
    })) ??
    (await db.leaveBucket.findFirst({
      where: {
        tenantId,
        name: {
          equals: DEFAULT_BUCKET_NAME,
          mode: 'insensitive'
        }
      }
    }));

  if (!defaultBucket) {
    try {
      defaultBucket = await db.leaveBucket.create({
        data: await createDefaultBucketInput(db, tenantId)
      });
    } catch (error) {
      if (!isPrismaUniqueConstraintError(error)) {
        throw error;
      }

      defaultBucket =
        (await db.leaveBucket.findFirst({
          where: {
            tenantId,
            isDefault: true
          }
        })) ??
        (await db.leaveBucket.findFirst({
          where: {
            tenantId,
            OR: [
              {
                code: DEFAULT_BUCKET_CODE
              },
              {
                name: {
                  equals: DEFAULT_BUCKET_NAME,
                  mode: 'insensitive'
                }
              }
            ]
          }
        }));
    }
  } else if (!defaultBucket.isDefault) {
    defaultBucket = await db.leaveBucket.update({
      where: {
        id: defaultBucket.id
      },
      data: {
        isDefault: true
      }
    });
  }

  if (!defaultBucket) {
    throw new ValidationError('Unable to create default leave bucket');
  }

  const ensuredDefaultBucket = await maybeSyncDefaultBucket(db, tenantId, defaultBucket);

  await db.leaveType.updateMany({
    where: {
      tenantId,
      bucketId: null,
      isPaid: true,
      countsTowardBalance: true
    },
    data: {
      bucketId: ensuredDefaultBucket.id
    }
  });

  const buckets = await db.leaveBucket.findMany({
    where: {
      tenantId
    },
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }]
  });

  return {
    defaultBucket: ensuredDefaultBucket,
    buckets
  };
};

export const ensureEmployeeLeaveBucketHistory = async (
  db: DbClient,
  tenantId: string,
  employeeId: string
) => {
  const { defaultBucket } = await ensureTenantLeaveBuckets(db, tenantId);

  await Promise.all([
    db.leaveBalanceSnapshot.updateMany({
      where: {
        tenantId,
        employeeId,
        bucketId: null
      },
      data: {
        bucketId: defaultBucket.id
      }
    }),
    db.leaveBalanceLedger.updateMany({
      where: {
        tenantId,
        employeeId,
        bucketId: null
      },
      data: {
        bucketId: defaultBucket.id
      }
    }),
    db.leaveRequestAllocation.updateMany({
      where: {
        tenantId,
        employeeId,
        bucketId: null
      },
      data: {
        bucketId: defaultBucket.id
      }
    }),
    db.leaveAccrualRun.updateMany({
      where: {
        tenantId,
        employeeId,
        bucketId: null
      },
      data: {
        bucketId: defaultBucket.id
      }
    })
  ]);

  return defaultBucket;
};

export const listLeaveBuckets = async (
  tenantId: string,
  ctx: LeaveBucketContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const { buckets } = await ensureTenantLeaveBuckets(prisma, tenantId);
  return buckets.map((bucket) =>
    formatLeaveBucket(bucket as Parameters<typeof formatLeaveBucket>[0])
  );
};

export const createLeaveBucket = async (
  input: z.input<typeof leaveBucketSchema>,
  ctx: LeaveBucketContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = leaveBucketSchema.parse(input);
  const normalizedCode = normalizeCode(parsedInput.code);

  assertCarryForwardConsistency(
    parsedInput.carryForwardEnabled,
    parsedInput.carryForwardLimit
  );
  await assertUniqueLeaveBucket({
    db: prisma,
    tenantId: parsedInput.tenantId,
    name: parsedInput.name,
    code: normalizedCode
  });

  const leaveBucket = await prisma.leaveBucket.create({
    data: {
      tenantId: parsedInput.tenantId,
      name: parsedInput.name,
      code: normalizedCode,
      status: parsedInput.status,
      creditFrequency: parsedInput.creditFrequency,
      creditTiming: parsedInput.creditTiming,
      creditCount: parsedInput.creditCount,
      carryForwardEnabled: parsedInput.carryForwardEnabled,
      carryForwardLimit: parsedInput.carryForwardEnabled
        ? parsedInput.carryForwardLimit
        : null,
      yearlyBalanceCap: parsedInput.yearlyBalanceCap
    }
  });

  return formatLeaveBucket(leaveBucket as Parameters<typeof formatLeaveBucket>[0]);
};

export const updateLeaveBucket = async (
  input: z.input<typeof updateLeaveBucketSchema>,
  ctx: LeaveBucketContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updateLeaveBucketSchema.parse(input);

  const existingBucket = await prisma.leaveBucket.findFirst({
    where: {
      id: parsedInput.bucketId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!existingBucket) {
    throw new NotFoundError('Leave bucket', parsedInput.bucketId);
  }

  const nextName = parsedInput.name ?? existingBucket.name;
  const nextCode =
    parsedInput.code === undefined
      ? existingBucket.code
      : normalizeCode(parsedInput.code);
  const nextStatus = parsedInput.status ?? existingBucket.status;
  const nextCreditFrequency =
    parsedInput.creditFrequency ?? existingBucket.creditFrequency;
  const nextCarryForwardEnabled =
    parsedInput.carryForwardEnabled ?? existingBucket.carryForwardEnabled;
  const nextCarryForwardLimit =
    parsedInput.carryForwardLimit === undefined
      ? existingBucket.carryForwardLimit?.toNumber() ?? null
      : parsedInput.carryForwardLimit;

  assertCarryForwardConsistency(nextCarryForwardEnabled, nextCarryForwardLimit);

  if (
    existingBucket.isDefault &&
    (nextStatus !== LeaveBucketStatus.active ||
      nextCreditFrequency === LeaveBucketCreditFrequency.none)
  ) {
    throw new ValidationError('The default leave bucket must remain active and accrual-enabled');
  }

  await assertUniqueLeaveBucket({
    db: prisma,
    tenantId: parsedInput.tenantId,
    name: nextName,
    code: nextCode,
    bucketId: existingBucket.id
  });

  const updatedBucket = await prisma.leaveBucket.update({
    where: {
      id: existingBucket.id
    },
    data: {
      name: nextName,
      code: nextCode,
      status: nextStatus,
      creditFrequency: nextCreditFrequency,
      creditTiming: parsedInput.creditTiming ?? existingBucket.creditTiming,
      creditCount: parsedInput.creditCount ?? existingBucket.creditCount,
      carryForwardEnabled: nextCarryForwardEnabled,
      carryForwardLimit: nextCarryForwardEnabled ? nextCarryForwardLimit : null,
      yearlyBalanceCap:
        parsedInput.yearlyBalanceCap === undefined
          ? existingBucket.yearlyBalanceCap
          : parsedInput.yearlyBalanceCap
    }
  });

  return formatLeaveBucket(updatedBucket as Parameters<typeof formatLeaveBucket>[0]);
};

export const setDefaultLeaveBucket = async (
  tenantId: string,
  bucketId: string,
  ctx: LeaveBucketContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const bucket = await prisma.leaveBucket.findFirst({
    where: {
      tenantId,
      id: bucketId
    }
  });

  if (!bucket) {
    throw new NotFoundError('Leave bucket', bucketId);
  }

  if (bucket.status !== LeaveBucketStatus.active) {
    throw new ValidationError('Only active leave buckets can be made default');
  }

  if (bucket.creditFrequency === LeaveBucketCreditFrequency.none) {
    throw new ValidationError('A bucket with accrual frequency none cannot be made default');
  }

  const defaultBucket = await prisma.$transaction(async (tx) => {
    await tx.leaveBucket.updateMany({
      where: {
        tenantId,
        isDefault: true,
        id: { not: bucketId }
      },
      data: {
        isDefault: false
      }
    });

    return tx.leaveBucket.update({
      where: {
        id: bucketId
      },
      data: {
        isDefault: true
      }
    });
  });

  return formatLeaveBucket(defaultBucket as Parameters<typeof formatLeaveBucket>[0]);
};

export const getLeaveBucketById = async (
  db: DbClient,
  tenantId: string,
  bucketId: string
) => {
  const { buckets } = await ensureTenantLeaveBuckets(db, tenantId);
  const bucket = buckets.find((entry) => entry.id === bucketId) ?? null;

  if (!bucket) {
    throw new NotFoundError('Leave bucket', bucketId);
  }

  return bucket;
};

export const leaveBucketUtils = {
  DEFAULT_BUCKET_CODE,
  DEFAULT_BUCKET_NAME
};
