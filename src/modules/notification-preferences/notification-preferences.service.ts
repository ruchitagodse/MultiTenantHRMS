import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const preferenceCategories = [
  {
    category: 'announcements',
    label: 'Announcements',
    description: 'Tenant-wide messages and broadcasts from admins.',
    emailSupported: false,
    inAppDefaultEnabled: true
  },
  {
    category: 'onboarding',
    label: 'Onboarding',
    description: 'Onboarding journey updates and lifecycle notices.',
    emailSupported: true,
    inAppDefaultEnabled: true
  },
  {
    category: 'leave_management',
    label: 'Leave management',
    description: 'Leave submissions, approvals, declines, and next-reviewer updates.',
    emailSupported: true,
    inAppDefaultEnabled: true
  },
  {
    category: 'attendance',
    label: 'Attendance',
    description: 'Attendance reminders, break alerts, and checkout follow-ups.',
    emailSupported: false,
    inAppDefaultEnabled: true
  },
  {
    category: 'helpdesk',
    label: 'Helpdesk',
    description: 'Ticket creation, replies, status, priority, and closure updates.',
    emailSupported: true,
    inAppDefaultEnabled: true
  },
  {
    category: 'asset_management',
    label: 'Asset management',
    description: 'Asset allocations, replacements, and returns for employees.',
    emailSupported: true,
    inAppDefaultEnabled: true
  },
  {
    category: 'payroll',
    label: 'Payroll',
    description: 'In-app notices when finalized payslips become available to employees.',
    emailSupported: false,
    inAppDefaultEnabled: false
  },
  {
    category: 'hire',
    label: 'Hire',
    description: 'Recruitment, onboarding, contract, conversion, and finance workflow notifications.',
    emailSupported: true,
    inAppDefaultEnabled: true
  }
] as const;

const preferenceCategorySchema = z.enum([
  preferenceCategories[0].category,
  preferenceCategories[1].category,
  preferenceCategories[2].category,
  preferenceCategories[3].category,
  preferenceCategories[4].category,
  preferenceCategories[5].category,
  preferenceCategories[6].category,
  preferenceCategories[7].category
]);
type NotificationChannel = 'in_app' | 'email';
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

const isEmailSupportedForCategory = (
  category: z.infer<typeof preferenceCategorySchema>
) =>
  preferenceCategories.find((preference) => preference.category === category)
    ?.emailSupported ?? true;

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
    inAppEnabled:
      storedByCategory.get(preference.category)?.inAppEnabled ?? preference.inAppDefaultEnabled ?? true,
    emailEnabled: preference.emailSupported
      ? (storedByCategory.get(preference.category)?.emailEnabled ?? true)
      : false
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
  const normalizedPreferences = parsedInput.preferences.map((preference) => ({
    ...preference,
    emailEnabled: isEmailSupportedForCategory(preference.category)
      ? preference.emailEnabled
      : false
  }));

  await prisma.$transaction(
    normalizedPreferences.map((preference) =>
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
  channel: NotificationChannel
) => {
  if (channel === 'email' && !isEmailSupportedForCategory(category)) {
    return false;
  }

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
    return channel === 'in_app' ? true : isEmailSupportedForCategory(category);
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
