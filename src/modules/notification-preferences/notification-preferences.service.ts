import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const preferenceCategories = [
  {
    category: 'announcements',
    label: 'Announcements',
    description: 'Tenant-wide messages and broadcasts from admins.'
  },
  {
    category: 'onboarding',
    label: 'Onboarding',
    description: 'Onboarding journey updates and lifecycle notices.'
  },
  {
    category: 'leave_management',
    label: 'Leave management',
    description: 'Leave submissions, approvals, declines, and next-reviewer updates.'
  },
  {
    category: 'helpdesk',
    label: 'Helpdesk',
    description: 'Ticket creation, replies, status, priority, and closure updates.'
  }
] as const;

const channelSchema = z.enum(['in_app', 'email']);

const preferenceCategorySchema = z.enum([
  preferenceCategories[0].category,
  preferenceCategories[1].category,
  preferenceCategories[2].category,
  preferenceCategories[3].category
]);

const upsertNotificationPreferencesSchema = z.object({
  tenantId: z.string().min(1),
  preferences: z.array(
    z.object({
      category: preferenceCategorySchema,
      inAppEnabled: z.boolean(),
      emailEnabled: z.boolean()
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

  return preferenceCategories.map((preference) => ({
    ...preference,
    inAppEnabled: storedByCategory.get(preference.category)?.inAppEnabled ?? true,
    emailEnabled: storedByCategory.get(preference.category)?.emailEnabled ?? true
  }));
};

export const upsertNotificationPreferences = async (
  input: {
    tenantId: string;
    preferences: Array<{
      category: string;
      inAppEnabled: boolean;
      emailEnabled: boolean;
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
          inAppEnabled: preference.inAppEnabled,
          emailEnabled: preference.emailEnabled
        },
        create: {
          tenantId: parsedInput.tenantId,
          category: preference.category,
          inAppEnabled: preference.inAppEnabled,
          emailEnabled: preference.emailEnabled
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

export const isNotificationChannelEnabled = async (
  tenantId: string,
  category: z.infer<typeof preferenceCategorySchema>,
  channel: z.infer<typeof channelSchema>
) => {
  const preference = await prisma.notificationPreference.findUnique({
    where: {
      tenantId_category: {
        tenantId,
        category
      }
    },
    select: {
      inAppEnabled: true,
      emailEnabled: true
    }
  });

  if (!preference) {
    return true;
  }

  return channel === 'in_app' ? preference.inAppEnabled : preference.emailEnabled;
};

export const resolveNotificationChannels = async (
  tenantId: string,
  category: z.infer<typeof preferenceCategorySchema>
) => ({
  inAppEnabled: await isNotificationChannelEnabled(tenantId, category, 'in_app'),
  emailEnabled: await isNotificationChannelEnabled(tenantId, category, 'email')
});
