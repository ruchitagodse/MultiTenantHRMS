import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError } from '@/shared/errors';

const registerPushDeviceSchema = z.object({
  tenantId: z.string().min(1),
  token: z.string().min(20),
  platform: z.string().trim().max(80).optional().nullable(),
  origin: z.string().url().max(240).optional().nullable(),
  userAgent: z.string().trim().max(500).optional().nullable()
});

const ensureTenantScope = (tenantId: string, ctx: TenantScopedSession) => {
  if (ctx.tenantId !== tenantId) {
    throw new ForbiddenError('Tenant session does not match push device tenant');
  }
};

export const registerPushDevice = async (
  input: z.input<typeof registerPushDeviceSchema>,
  ctx: TenantScopedSession
) => {
  const parsedInput = registerPushDeviceSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      membershipId: ctx.membershipId
    },
    select: {
      id: true
    }
  });

  return prisma.pushDevice.upsert({
    where: {
      token: parsedInput.token
    },
    create: {
      tenantId: parsedInput.tenantId,
      membershipId: ctx.membershipId,
      employeeId: employee?.id ?? null,
      token: parsedInput.token,
      platform: parsedInput.platform ?? null,
      origin: parsedInput.origin ?? null,
      userAgent: parsedInput.userAgent ?? null,
      disabledAt: null,
      lastSeenAt: new Date()
    },
    update: {
      tenantId: parsedInput.tenantId,
      membershipId: ctx.membershipId,
      employeeId: employee?.id ?? null,
      platform: parsedInput.platform ?? null,
      origin: parsedInput.origin ?? null,
      userAgent: parsedInput.userAgent ?? null,
      disabledAt: null,
      lastSeenAt: new Date()
    },
    select: {
      id: true,
      lastSeenAt: true
    }
  });
};

export const getPushDeviceStatus = async (
  input: z.input<typeof registerPushDeviceSchema>,
  ctx: TenantScopedSession
) => {
  const parsedInput = registerPushDeviceSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const device = await prisma.pushDevice.findUnique({
    where: {
      token: parsedInput.token
    },
    select: {
      id: true,
      tenantId: true,
      membershipId: true,
      disabledAt: true,
      lastSeenAt: true
    }
  });

  const enabled = Boolean(
    device &&
      device.tenantId === parsedInput.tenantId &&
      device.membershipId === ctx.membershipId &&
      !device.disabledAt
  );

  return {
    enabled,
    lastSeenAt: enabled ? device?.lastSeenAt ?? null : null
  };
};

export const disablePushDevice = async (
  input: z.input<typeof registerPushDeviceSchema>,
  ctx: TenantScopedSession
) => {
  const parsedInput = registerPushDeviceSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  await prisma.pushDevice.updateMany({
    where: {
      tenantId: parsedInput.tenantId,
      membershipId: ctx.membershipId,
      token: parsedInput.token,
      disabledAt: null
    },
    data: {
      disabledAt: new Date()
    }
  });

  return {
    enabled: false,
    lastSeenAt: null
  };
};
