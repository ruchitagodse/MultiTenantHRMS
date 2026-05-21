import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const optionalCategories = [
  {
    category: 'announcements',
    label: 'Announcements',
    description: 'Tenant-wide messages and broadcasts from admins.'
  },
  {
    category: 'email_delivery',
    label: 'Email delivery',
    description: 'Allow supported notification events to also send email when enabled later.'
  }
] as const;

const mandatoryCategories = [
  {
    category: 'workflow_leave',
    label: 'Leave workflow',
    description: 'Leave submissions, approvals, declines, and next-reviewer updates.'
  }
] as const;

const preferenceCategorySchema = z.enum([
  optionalCategories[0].category,
  optionalCategories[1].category
]);

const upsertNotificationPreferencesSchema = z.object({
  tenantId: z.string().min(1),
  preferences: z.array(
    z.object({
      category: preferenceCategorySchema,
      enabled: z.boolean()
    })
  )
});

const ensureTenantAdmin = (tenantId: string, ctx: TenantScopedSession) => {
  if (ctx.tenantId !== tenantId) {
    throw new ValidationError('Tenant context does not match session');
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for notification preferences');
  }
};

export const listNotificationPreferences = async (
  tenantId: string,
  ctx: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, ctx);

  const storedPreferences = await prisma.notificationPreference.findMany({
    where: {
      tenantId
    }
  });
  const storedByCategory = new Map(
    storedPreferences.map((preference) => [preference.category, preference])
  );

  return {
    mandatory: mandatoryCategories.map((preference) => ({
      ...preference,
      enabled: true,
      locked: true
    })),
    optional: optionalCategories.map((preference) => ({
      ...preference,
      enabled: storedByCategory.get(preference.category)?.enabled ?? true,
      locked: false
    }))
  };
};

export const upsertNotificationPreferences = async (
  input: {
    tenantId: string;
    preferences: Array<{
      category: string;
      enabled: boolean;
    }>;
  },
  ctx: TenantScopedSession
) => {
  const parsedInput = upsertNotificationPreferencesSchema.parse(input);
  ensureTenantAdmin(parsedInput.tenantId, ctx);

  await prisma.$transaction(
    parsedInput.preferences.map((preference) =>
      prisma.notificationPreference.upsert({
        where: {
          tenantId_category: {
            tenantId: parsedInput.tenantId,
            category: preference.category
          }
        },
        update: {
          enabled: preference.enabled
        },
        create: {
          tenantId: parsedInput.tenantId,
          category: preference.category,
          enabled: preference.enabled
        }
      })
    )
  );

  logger.info({
    service: 'notification-preferences',
    auditEvent: true,
    message: 'Notification preferences updated',
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId
  });

  return listNotificationPreferences(parsedInput.tenantId, ctx);
};

export const isTenantEmailDeliveryEnabled = async (tenantId: string) => {
  const preference = await prisma.notificationPreference.findUnique({
    where: {
      tenantId_category: {
        tenantId,
        category: 'email_delivery'
      }
    },
    select: {
      enabled: true
    }
  });

  return preference?.enabled ?? true;
};
