import { FieldValue } from 'firebase-admin/firestore';
import {
  EmailTemplateCategory,
  EmailTemplateVariant,
  LeaveCancellationSource,
  Prisma
} from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { getFirebaseAdminFirestore } from '@/modules/auth-session/firebase-admin';
import { getFirebaseAdminMessaging } from '@/modules/auth-session/firebase-admin';
import {
  sendConfiguredEmail,
  sendEmailJsTemplate
} from '@/modules/email/emailjs-runtime';
import { isNotificationChannelEnabled } from '@/modules/notification-preferences';
import { getEnv } from '@/shared/config/env';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { measureAsync } from '@/shared/perf/timing';

type NotificationContext = TenantScopedSession | PlatformAdminSession;

const NOTIFICATION_RETENTION_DAYS = 60;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

const listNotificationsSchema = z.object({
  tenantId: z.string().min(1),
  status: z.enum(['all', 'read', 'unread']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE)
});

const notifyEventSchema = z.object({
  tenantId: z.string().min(1),
  eventType: z.string().min(1).max(120),
  actorMembershipId: z.string().min(1).optional().nullable(),
  recipientMembershipIds: z.array(z.string().min(1)).default([]),
  recipientEmployeeIds: z.array(z.string().min(1)).default([]),
  entityType: z.string().min(1).max(80).optional().nullable(),
  entityId: z.string().min(1).max(120).optional().nullable(),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(500),
  actionUrl: z.string().trim().min(1).max(240).optional().nullable(),
  metadata: z.record(z.unknown()).optional().default({}),
  channelOverrides: z
    .object({
      inApp: z.boolean().optional(),
      email: z.boolean().optional()
    })
    .optional()
});

const ensureTenantScope = (tenantId: string, ctx: NotificationContext) => {
  if (ctx.scope !== 'tenant' || ctx.tenantId !== tenantId) {
    throw new NotFoundError('Notification');
  }
};

const getExpiryDate = () => {
  const expiresAt = new Date();
  expiresAt.setUTCDate(expiresAt.getUTCDate() + NOTIFICATION_RETENTION_DAYS);
  return expiresAt;
};

const dedupe = (values: string[]) => Array.from(new Set(values.filter(Boolean)));

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const resolvePreferenceCategoryForEvent = (
  eventType: string
):
  | 'announcements'
  | 'onboarding'
  | 'leave_management'
  | 'attendance'
  | 'helpdesk'
  | 'asset_management'
  | 'payroll'
  | 'hire'
  | null => {
  if (eventType.startsWith('hire.')) {
    return 'hire';
  }

  if (eventType.startsWith('asset.')) {
    return 'asset_management';
  }

  if (eventType.startsWith('attendance.')) {
    return 'attendance';
  }

  if (eventType.startsWith('helpdesk.')) {
    return 'helpdesk';
  }

  if (eventType.startsWith('leave.')) {
    return 'leave_management';
  }

  if (eventType.startsWith('onboarding.')) {
    return 'onboarding';
  }

  if (eventType.startsWith('announcement.')) {
    return 'announcements';
  }

  if (eventType.startsWith('payroll.')) {
    return 'payroll';
  }

  return null;
};

export const resolveChannelsForEvent = async (
  tenantId: string,
  eventType: string
) => {
  const preferenceCategory = resolvePreferenceCategoryForEvent(eventType);

  if (!preferenceCategory) {
    return {
      preferenceCategory: null,
      inApp: true,
      email: false
    };
  }

  const [inApp, email] = await Promise.all([
    isNotificationChannelEnabled(tenantId, preferenceCategory, 'in_app'),
    isNotificationChannelEnabled(tenantId, preferenceCategory, 'email')
  ]);

  return {
    preferenceCategory,
    inApp,
    email
  };
};

const buildGenericNotificationEmailHtml = (input: {
  title: string;
  message: string;
  actionUrl: string | null;
}) => {
  const safeTitle = escapeHtml(input.title);
  const safeMessage = escapeHtml(input.message).replaceAll('\n', '<br />');
  const actionMarkup = input.actionUrl
    ? `<p style="margin:24px 0 0;"><a href="${escapeHtml(input.actionUrl)}" style="display:inline-block;border-radius:9999px;background:#ef4444;color:#ffffff;padding:12px 20px;text-decoration:none;font-weight:600;">Open in SaaS HRMS</a></p>`
    : '';

  return `<div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.6;"><p style="margin:0 0 12px;font-size:20px;font-weight:700;">${safeTitle}</p><p style="margin:0;">${safeMessage}</p>${actionMarkup}</div>`;
};

const serializeNotificationRecipient = (recipient: {
  id: string;
  readAt: Date | null;
  createdAt: Date;
  notification: {
    id: string;
    type: string;
    title: string;
    message: string;
    entityType: string | null;
    entityId: string | null;
    actionUrl: string | null;
    createdAt: Date;
  };
}) => {
  const shouldHideAnnouncementAction =
    recipient.notification.type === 'announcement.scheduled' ||
    recipient.notification.type === 'announcement.expired';

  return {
    id: recipient.notification.id,
    recipientId: recipient.id,
    type: recipient.notification.type,
    title: recipient.notification.title,
    message: recipient.notification.message,
    entityType: recipient.notification.entityType,
    entityId: recipient.notification.entityId,
    actionUrl: shouldHideAnnouncementAction ? null : recipient.notification.actionUrl,
    readAt: recipient.readAt?.toISOString() ?? null,
    createdAt: recipient.notification.createdAt.toISOString()
  };
};

const getCurrentEmployeeId = async (ctx: TenantScopedSession) =>
  (
    await prisma.employee.findFirst({
      where: {
        tenantId: ctx.tenantId,
        membershipId: ctx.membershipId
      },
      select: {
        id: true
      }
    })
  )?.id ?? null;

const publishRealtimeUpdate = async (input: {
  tenantId: string;
  membershipId: string;
  notificationId?: string;
}) => {
  try {
    const unreadCount = await prisma.notificationRecipient.count({
      where: {
        tenantId: input.tenantId,
        membershipId: input.membershipId,
        readAt: null,
        notification: {
          expiresAt: {
            gt: new Date()
          }
        }
      }
    });

    await getFirebaseAdminFirestore()
      .collection('tenants')
      .doc(input.tenantId)
      .collection('notificationRecipients')
      .doc(input.membershipId)
      .collection('events')
      .doc('latest')
      .set(
        {
          notificationId: input.notificationId ?? null,
          unreadCount,
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
  } catch (error) {
    logger.warn({
      service: 'notifications',
      message: 'Firebase notification fanout failed',
      tenantId: input.tenantId,
      membershipId: input.membershipId,
      error: error instanceof Error ? error.message : 'Unknown Firebase error'
    });
  }
};

const PUSH_BATCH_SIZE = 500;
const INVALID_PUSH_TOKEN_ERROR_CODES = new Set([
  'messaging/invalid-registration-token',
  'messaging/registration-token-not-registered'
]);

const chunk = <T,>(values: T[], size: number) => {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }

  return chunks;
};

const toPushData = (metadata: Record<string, unknown>) => {
  const data: Record<string, string> = {};
  Object.entries(metadata).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }

    data[key] = typeof value === 'string' ? value : JSON.stringify(value);
  });

  return data;
};

const resolvePushLink = async (
  tenantId: string,
  actionUrl: string | null,
  deviceOrigin?: string | null
) => {
  const fallbackPath = '/';
  const rawActionUrl = actionUrl?.trim() || fallbackPath;

  try {
    return new URL(rawActionUrl).toString();
  } catch {
    // Relative app URLs are expected in notification records.
  }

  const env = getEnv();
  const baseUrl = new URL(deviceOrigin || env.APP_URL);
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    select: {
      subdomain: true
    }
  });

  if (tenant?.subdomain && !baseUrl.hostname.startsWith(`${tenant.subdomain}.`)) {
    baseUrl.hostname = `${tenant.subdomain}.${baseUrl.hostname}`;
  }

  return new URL(rawActionUrl.startsWith('/') ? rawActionUrl : `/${rawActionUrl}`, baseUrl).toString();
};

const sendPushNotifications = async (input: {
  tenantId: string;
  membershipIds: string[];
  title: string;
  message: string;
  actionUrl: string | null;
  notificationId: string;
  eventType: string;
  metadata: Record<string, unknown>;
}) => {
  const devices = await prisma.pushDevice.findMany({
    where: {
      tenantId: input.tenantId,
      membershipId: {
        in: input.membershipIds
      },
      disabledAt: null
    },
    select: {
      token: true,
      origin: true
    }
  });

  const uniqueDevices = Array.from(
    new Map(
      devices
        .filter((device) => Boolean(device.token))
        .map((device) => [device.token, device])
    ).values()
  );
  if (uniqueDevices.length === 0) {
    return;
  }

  const invalidTokens: string[] = [];
  const batches = chunk(uniqueDevices, PUSH_BATCH_SIZE);

  await Promise.all(
    batches.map(async (batchDevices) => {
      await Promise.all(
        batchDevices.map(async (device) => {
          try {
            const pushLink = await resolvePushLink(
              input.tenantId,
              input.actionUrl,
              device.origin
            );
            const data = {
              tenantId: input.tenantId,
              notificationId: input.notificationId,
              eventType: input.eventType,
              actionUrl: pushLink,
              ...toPushData(input.metadata)
            };

            await getFirebaseAdminMessaging().send({
              token: device.token,
              notification: {
                title: input.title,
                body: input.message
              },
              webpush: {
                fcmOptions: {
                  link: pushLink
                },
                notification: {
                  icon: '/icons/icon-192x192.png'
                }
              },
              data
            });
          } catch (error) {
            const errorCode =
              typeof error === 'object' && error !== null && 'code' in error
                ? String((error as { code?: unknown }).code)
                : '';
            if (INVALID_PUSH_TOKEN_ERROR_CODES.has(errorCode)) {
              invalidTokens.push(device.token);
              return;
            }

            const errorMessage =
              error instanceof Error ? error.message : 'Unknown Firebase push token error';
          logger.warn({
            service: 'notifications',
            message: 'Firebase push notification token send failed',
            tenantId: input.tenantId,
            notificationId: input.notificationId,
            errorCode,
              error: errorMessage
          });
          }
        })
      );
    })
  );

  if (invalidTokens.length > 0) {
    await prisma.pushDevice.updateMany({
      where: {
        token: {
          in: invalidTokens
        }
      },
      data: {
        disabledAt: new Date()
      }
    });
  }
};

const publishPushUpdate = async (input: {
  tenantId: string;
  membershipIds: string[];
  title: string;
  message: string;
  actionUrl: string | null;
  notificationId: string;
  eventType: string;
  metadata: Record<string, unknown>;
}) => {
  if (input.eventType === 'announcement.scheduled' || input.eventType === 'announcement.expired') {
    return;
  }

  try {
    await sendPushNotifications(input);
  } catch (error) {
    logger.warn({
      service: 'notifications',
      message: 'Firebase push notification fanout failed',
      tenantId: input.tenantId,
      notificationId: input.notificationId,
      error: error instanceof Error ? error.message : 'Unknown Firebase push error'
    });
  }
};

export const listNotificationsForRecipient = async (
  input: z.input<typeof listNotificationsSchema>,
  ctx: NotificationContext
) => {
  const session = ctx.scope === 'tenant' ? ctx : null;
  if (!session) {
    throw new ForbiddenError('Tenant session required for notifications');
  }

  const parsedInput = listNotificationsSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, session);

  const where = {
    tenantId: parsedInput.tenantId,
    membershipId: session.membershipId,
    ...(parsedInput.status === 'read'
      ? { readAt: { not: null } }
      : parsedInput.status === 'unread'
        ? { readAt: null }
        : {}),
    notification: {
      expiresAt: {
        gt: new Date()
      }
    }
  };
  const skip = (parsedInput.page - 1) * parsedInput.pageSize;
  const [recipients, total, unreadCount] = await Promise.all([
    measureAsync(
      'notifications.service.list.recipients',
      () =>
        prisma.notificationRecipient.findMany({
          where,
          include: {
            notification: true
          },
          orderBy: [{ notification: { createdAt: 'desc' } }, { createdAt: 'desc' }],
          skip,
          take: parsedInput.pageSize
        }),
      {
        tenantId: parsedInput.tenantId,
        membershipId: session.membershipId,
        page: parsedInput.page,
        pageSize: parsedInput.pageSize,
        status: parsedInput.status
      }
    ),
    measureAsync(
      'notifications.service.list.total',
      () => prisma.notificationRecipient.count({ where }),
      {
        tenantId: parsedInput.tenantId,
        membershipId: session.membershipId,
        status: parsedInput.status
      }
    ),
    measureAsync(
      'notifications.service.list.unread',
      () => getUnreadNotificationCount(parsedInput.tenantId, session),
      {
        tenantId: parsedInput.tenantId,
        membershipId: session.membershipId
      }
    )
  ]);

  return {
    notifications: recipients.map(serializeNotificationRecipient),
    unreadCount,
    pagination: {
      page: parsedInput.page,
      pageSize: parsedInput.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / parsedInput.pageSize))
    }
  };
};

export const getUnreadNotificationCount = async (
  tenantId: string,
  ctx: TenantScopedSession
) => {
  ensureTenantScope(tenantId, ctx);

  return prisma.notificationRecipient.count({
    where: {
      tenantId,
      membershipId: ctx.membershipId,
      readAt: null,
      notification: {
        expiresAt: {
          gt: new Date()
        }
      }
    }
  });
};

export const markNotificationRead = async (
  notificationId: string,
  tenantId: string,
  ctx: TenantScopedSession
) => {
  ensureTenantScope(tenantId, ctx);

  const recipient = await prisma.notificationRecipient.findFirst({
    where: {
      tenantId,
      membershipId: ctx.membershipId,
      notificationId
    },
    include: {
      notification: true
    }
  });

  if (!recipient) {
    throw new NotFoundError('Notification', notificationId);
  }

  const updatedRecipient = await prisma.notificationRecipient.update({
    where: {
      id: recipient.id
    },
    data: {
      readAt: recipient.readAt ?? new Date()
    },
    include: {
      notification: true
    }
  });

  await publishRealtimeUpdate({ tenantId, membershipId: ctx.membershipId });

  return serializeNotificationRecipient(updatedRecipient);
};

export const markAllNotificationsRead = async (
  tenantId: string,
  ctx: TenantScopedSession
) => {
  ensureTenantScope(tenantId, ctx);

  await prisma.notificationRecipient.updateMany({
    where: {
      tenantId,
      membershipId: ctx.membershipId,
      readAt: null
    },
    data: {
      readAt: new Date()
    }
  });

  await publishRealtimeUpdate({ tenantId, membershipId: ctx.membershipId });

  return {
    unreadCount: 0
  };
};

export const notifyEvent = async (
  input: z.input<typeof notifyEventSchema>,
  ctx?: NotificationContext
) => {
  void ctx;
  const parsedInput = notifyEventSchema.parse(input);
  const channels = await resolveChannelsForEvent(parsedInput.tenantId, parsedInput.eventType);
  const preferenceCategory = channels.preferenceCategory;
  const inAppEnabled =
    parsedInput.channelOverrides?.inApp === undefined
      ? channels.inApp
      : channels.inApp && parsedInput.channelOverrides.inApp;
  const emailEnabled =
    parsedInput.channelOverrides?.email === undefined
      ? channels.email
      : channels.email && parsedInput.channelOverrides.email;

  if (!inAppEnabled && !emailEnabled) {
    return null;
  }

  const employeeRecipients = parsedInput.recipientEmployeeIds.length
    ? await prisma.employee.findMany({
        where: {
          tenantId: parsedInput.tenantId,
          id: {
            in: parsedInput.recipientEmployeeIds
          },
          membershipId: {
            not: null
          }
        },
        select: {
          id: true,
          membershipId: true
        }
      })
    : [];

  const recipientMembershipIds = dedupe([
    ...parsedInput.recipientMembershipIds,
    ...employeeRecipients.map((employee) => employee.membershipId).filter(Boolean)
  ] as string[]);

  if (recipientMembershipIds.length === 0) {
    return null;
  }

  const memberships = await prisma.membership.findMany({
    where: {
      tenantId: parsedInput.tenantId,
      id: {
        in: recipientMembershipIds
      },
      status: 'active'
    },
    include: {
      user: {
        select: {
          email: true,
          displayName: true
        }
      },
      employee: {
        select: {
          id: true
        }
      }
    }
  });

  if (memberships.length === 0) {
    return null;
  }

  let notification: Awaited<ReturnType<typeof prisma.notification.create>> | null = null;

  if (inAppEnabled) {
    const channelRecord = {
      inApp: true,
      email: emailEnabled,
      metadata: parsedInput.metadata
    } as Prisma.InputJsonObject;

    notification = await prisma.notification.create({
      data: {
        tenantId: parsedInput.tenantId,
        type: parsedInput.eventType,
        title: parsedInput.title.trim(),
        message: parsedInput.message.trim(),
        entityType: parsedInput.entityType ?? null,
        entityId: parsedInput.entityId ?? null,
        actionUrl: parsedInput.actionUrl ?? null,
        channelRecord,
        expiresAt: getExpiryDate(),
        recipients: {
          create: memberships.map((membership) => ({
            tenantId: parsedInput.tenantId,
            membershipId: membership.id,
            employeeId: membership.employee?.id ?? null
          }))
        }
      },
      include: {
        recipients: true
      }
    });
    const inAppNotification = notification;

    const recipients = await prisma.notificationRecipient.findMany({
      where: {
        notificationId: inAppNotification.id
      },
      select: {
        membershipId: true
      }
    });

    await Promise.all(
      recipients.map((recipient) =>
        publishRealtimeUpdate({
          tenantId: parsedInput.tenantId,
          membershipId: recipient.membershipId,
          notificationId: inAppNotification.id
        })
      )
    );

    await publishPushUpdate({
      tenantId: parsedInput.tenantId,
      membershipIds: recipients.map((recipient) => recipient.membershipId),
      title: inAppNotification.title,
      message: inAppNotification.message,
      actionUrl: inAppNotification.actionUrl,
      notificationId: inAppNotification.id,
      eventType: inAppNotification.type,
      metadata: parsedInput.metadata
    });
  }

  if (emailEnabled && preferenceCategory) {
    const recipientEmails = dedupe(
      memberships.map((membership) => membership.user.email?.trim() ?? '')
    );

    if (recipientEmails.length > 0) {
      try {
        const actionUrl = parsedInput.actionUrl
          ? await resolvePushLink(parsedInput.tenantId, parsedInput.actionUrl, null)
          : null;
        const bodyFallbackHtml = buildGenericNotificationEmailHtml({
          title: parsedInput.title.trim(),
          message: parsedInput.message.trim(),
          actionUrl
        });

        const emailResults = await Promise.allSettled(
          recipientEmails.map((toEmail) =>
            sendEmailJsTemplate({
              toEmail,
              subject: parsedInput.title.trim(),
              bodyHtml: bodyFallbackHtml
            })
          )
        );

        logger.info({
          service: 'notifications',
          message: 'Generic notification email delivery attempted',
          tenantId: parsedInput.tenantId,
          eventType: parsedInput.eventType,
          category: preferenceCategory,
          recipientCount: recipientEmails.length,
          deliveredCount: emailResults.filter(
            (result) => result.status === 'fulfilled' && result.value.status === 'sent'
          ).length,
          failedCount: emailResults.filter(
            (result) => result.status === 'rejected' || result.value.status !== 'sent'
          ).length,
          notificationId: notification?.id ?? null
        });
      } catch (error) {
        logger.warn({
          service: 'notifications',
          message: 'Generic notification email delivery failed',
          tenantId: parsedInput.tenantId,
          eventType: parsedInput.eventType,
          category: preferenceCategory,
          notificationId: notification?.id ?? null,
          error: error instanceof Error ? error.message : 'Unknown email error'
        });
      }
    }
  }

  return notification;
};

type AssetLifecycleNotificationEventType = 'allocated' | 'replaced' | 'returned';

type AssetLifecycleNotificationAsset = {
  id: string;
  assetName: string;
  assetCode: string | null;
};

type NotifyEmployeeAssetLifecycleInput = {
  tenantId: string;
  employeeId: string;
  actorMembershipId: string | null;
  eventType: AssetLifecycleNotificationEventType;
  asset: AssetLifecycleNotificationAsset;
  replacementAsset?: AssetLifecycleNotificationAsset | null;
  actionUrl?: string | null;
  metadata?: Record<string, unknown>;
};

type AssetLifecycleNotificationContent = {
  notificationEventType: `asset.${AssetLifecycleNotificationEventType}`;
  title: string;
  message: string;
  subjectFallback: string;
  bodyFallbackHtml: string;
  bodyPlainText: string;
  templateData: Record<string, string | number | null | undefined>;
};

const formatAssetLabel = (asset: AssetLifecycleNotificationAsset) =>
  asset.assetCode ? `${asset.assetName} (${asset.assetCode})` : asset.assetName;

const buildAssetLifecycleNotificationContent = (
  input: NotifyEmployeeAssetLifecycleInput,
  employee: {
    displayName: string;
  }
): AssetLifecycleNotificationContent => {
  const assetLabel = formatAssetLabel(input.asset);
  const replacementLabel = input.replacementAsset
    ? formatAssetLabel(input.replacementAsset)
    : null;
  const actionUrl = input.actionUrl ?? '/ess/profile?tab=assets';
  const lifecycleCopyByEvent: Record<
    AssetLifecycleNotificationEventType,
    {
      title: string;
      subjectFallback: string;
      message: string;
      bodyFallbackHtml: string;
      bodyPlainText: string;
    }
  > = {
    allocated: {
      title: 'Asset allocated',
      subjectFallback: `${input.asset.assetName} has been allocated`,
      message: `Your asset ${assetLabel} has been allocated to you.`,
      bodyFallbackHtml: `<p>Your asset <strong>${assetLabel}</strong> has been allocated to you.</p><p><a href="${actionUrl}">View your assets</a></p>`,
      bodyPlainText: `Your asset ${assetLabel} has been allocated to you. View your assets: ${actionUrl}`
    },
    replaced: {
      title: 'Asset replaced',
      subjectFallback: `${input.asset.assetName} has been replaced`,
      message: replacementLabel
        ? `Your asset ${assetLabel} has been replaced with ${replacementLabel}.`
        : `Your asset ${assetLabel} has been replaced.`,
      bodyFallbackHtml: replacementLabel
        ? `<p>Your asset <strong>${assetLabel}</strong> has been replaced with <strong>${replacementLabel}</strong>.</p><p><a href="${actionUrl}">View your assets</a></p>`
        : `<p>Your asset <strong>${assetLabel}</strong> has been replaced.</p><p><a href="${actionUrl}">View your assets</a></p>`,
      bodyPlainText: replacementLabel
        ? `Your asset ${assetLabel} has been replaced with ${replacementLabel}. View your assets: ${actionUrl}`
        : `Your asset ${assetLabel} has been replaced. View your assets: ${actionUrl}`
    },
    returned: {
      title: 'Asset returned',
      subjectFallback: `${input.asset.assetName} has been returned`,
      message: `Your asset ${assetLabel} has been returned.`,
      bodyFallbackHtml: `<p>Your asset <strong>${assetLabel}</strong> has been returned.</p><p><a href="${actionUrl}">View your assets</a></p>`,
      bodyPlainText: `Your asset ${assetLabel} has been returned. View your assets: ${actionUrl}`
    }
  };

  const content = (() => {
    switch (input.eventType) {
      case 'allocated':
        return lifecycleCopyByEvent.allocated;
      case 'replaced':
        return lifecycleCopyByEvent.replaced;
      case 'returned':
        return lifecycleCopyByEvent.returned;
      default:
        throw new Error('Unsupported asset lifecycle event');
    }
  })();

  return {
    notificationEventType: `asset.${input.eventType}`,
    title: content.title,
    message: content.message,
    subjectFallback: content.subjectFallback,
    bodyFallbackHtml: content.bodyFallbackHtml,
    bodyPlainText: content.bodyPlainText,
    templateData: {
      employee_name: employee.displayName,
      asset_name: input.asset.assetName,
      asset_code: input.asset.assetCode ?? '',
      asset_label: assetLabel,
      action_url: actionUrl,
      lifecycle_copy: content.message,
      asset_action_label: content.title.toLowerCase(),
      replacement_asset_name: input.replacementAsset?.assetName ?? '',
      replacement_asset_code: input.replacementAsset?.assetCode ?? '',
      replacement_asset_label: replacementLabel ?? '',
      ...input.metadata
    }
  };
};

export const notifyEmployeeAssetLifecycle = async (
  input: NotifyEmployeeAssetLifecycleInput
) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: input.tenantId,
      id: input.employeeId
    },
    select: {
      id: true,
      displayName: true,
      email: true,
      membershipId: true
    }
  });

  if (!employee) {
    return null;
  }

  const content = buildAssetLifecycleNotificationContent(input, employee);
  const inAppNotification = employee.membershipId
    ? await notifyEvent({
        tenantId: input.tenantId,
        eventType: content.notificationEventType,
        actorMembershipId: input.actorMembershipId,
        recipientMembershipIds: [employee.membershipId],
        recipientEmployeeIds: [employee.id],
        entityType: 'employee_asset_allocation',
        entityId: input.asset.id,
        title: content.title,
        message: content.message,
        actionUrl: content.templateData.action_url as string,
        metadata: {
          employeeId: employee.id,
          assetId: input.asset.id,
          assetName: input.asset.assetName,
          assetCode: input.asset.assetCode,
          replacementAssetId: input.replacementAsset?.id ?? null,
          replacementAssetName: input.replacementAsset?.assetName ?? null,
          replacementAssetCode: input.replacementAsset?.assetCode ?? null,
          ...input.metadata
        }
      })
    : null;

  const channels = await resolveChannelsForEvent(
    input.tenantId,
    content.notificationEventType
  );
  const emailDelivery =
    channels.email && employee.email
      ? await sendConfiguredEmail({
          tenantId: input.tenantId,
          category: 'asset_management' as EmailTemplateCategory,
          variant:
            input.eventType === 'allocated'
              ? ('allocated' as EmailTemplateVariant)
              : input.eventType === 'replaced'
                ? ('replaced' as EmailTemplateVariant)
                : ('returned' as EmailTemplateVariant),
          toEmail: employee.email,
          subjectFallback: content.subjectFallback,
          bodyFallbackHtml: content.bodyFallbackHtml,
          bodyPlainText: content.bodyPlainText,
          templateData: content.templateData
        })
      : null;

  return {
    notification: inAppNotification,
    email: emailDelivery
  };
};

export const cleanupExpiredNotifications = async () => {
  const deleted = await prisma.notification.deleteMany({
    where: {
      expiresAt: {
        lt: new Date()
      }
    }
  });

  logger.info({
    service: 'notifications',
    auditEvent: true,
    message: 'Notification retention cleanup completed',
    deletedCount: deleted.count
  });

  return deleted;
};

export const notifyLeaveSubmitted = async (input: {
  tenantId: string;
  leaveRequestId: string;
  actorMembershipId: string;
}) => {
  const leaveRequest = await prisma.leaveRequest.findFirst({
    where: {
      id: input.leaveRequestId,
      tenantId: input.tenantId
    },
    include: {
      employee: {
        select: {
          displayName: true,
          manager: {
            select: {
              membershipId: true
            }
          }
        }
      }
    }
  });

  if (!leaveRequest) {
    return null;
  }

  const tenantAdmins = await prisma.membership.findMany({
    where: {
      tenantId: input.tenantId,
      role: 'tenant_admin',
      status: 'active'
    },
    select: {
      id: true
    }
  });

  const recipientMembershipIds = dedupe([
    ...tenantAdmins.map((membership) => membership.id),
    leaveRequest.employee.manager?.membershipId ?? ''
  ]);

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'leave.request.submitted',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds,
    entityType: 'leave_request',
    entityId: leaveRequest.id,
    title: 'Leave request submitted',
    message: `${leaveRequest.employee.displayName} submitted a ${leaveRequest.leaveType} leave request.`,
    actionUrl: `/leave?view=approvals&leaveRequestId=${encodeURIComponent(leaveRequest.id)}`,
    metadata: {
      leaveRequestId: leaveRequest.id,
      employeeId: leaveRequest.employeeId,
      startDate: leaveRequest.startDate.toISOString(),
      endDate: leaveRequest.endDate.toISOString()
    }
  });
};

export const notifyLeaveReviewed = async (input: {
  tenantId: string;
  leaveRequestId: string;
  actorMembershipId: string | null;
  reviewerRole: 'manager' | 'tenant_admin';
}) => {
  const leaveRequest = await prisma.leaveRequest.findFirst({
    where: {
      id: input.leaveRequestId,
      tenantId: input.tenantId
    },
    include: {
      employee: {
        select: {
          displayName: true,
          membershipId: true
        }
      }
    }
  });

  if (!leaveRequest || !leaveRequest.employee.membershipId) {
    return null;
  }

  const recipientMembershipIds = [leaveRequest.employee.membershipId];

  if (
    input.reviewerRole === 'manager' &&
    leaveRequest.status === 'pending' &&
    leaveRequest.hrApprovalStatus === 'pending'
  ) {
    const tenantAdmins = await prisma.membership.findMany({
      where: {
        tenantId: input.tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        id: true
      }
    });
    recipientMembershipIds.push(...tenantAdmins.map((membership) => membership.id));
  }

  const reviewLabel =
    leaveRequest.status === 'approved'
      ? 'approved'
      : leaveRequest.status === 'declined'
        ? 'declined'
        : 'reviewed';

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'leave.request.reviewed',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: dedupe(recipientMembershipIds),
    entityType: 'leave_request',
    entityId: leaveRequest.id,
    title: 'Leave request updated',
    message: `Your ${leaveRequest.leaveType} leave request was ${reviewLabel}.`,
    actionUrl: `/leave?view=request&leaveRequestId=${encodeURIComponent(leaveRequest.id)}`,
    metadata: {
      leaveRequestId: leaveRequest.id,
      employeeId: leaveRequest.employeeId,
      reviewerRole: input.reviewerRole,
      status: leaveRequest.status,
      managerApprovalStatus: leaveRequest.managerApprovalStatus,
      hrApprovalStatus: leaveRequest.hrApprovalStatus
    }
  });
};

export const notifyLeaveCancelled = async (input: {
  tenantId: string;
  leaveRequestId: string;
  actorMembershipId: string;
  cancelSource: LeaveCancellationSource;
}) => {
  const leaveRequest = await prisma.leaveRequest.findFirst({
    where: {
      id: input.leaveRequestId,
      tenantId: input.tenantId
    },
    include: {
      employee: {
        select: {
          displayName: true,
          membershipId: true,
          manager: {
            select: {
              membershipId: true
            }
          }
        }
      }
    }
  });

  if (!leaveRequest) {
    return null;
  }

  if (input.cancelSource === LeaveCancellationSource.employee) {
    const tenantAdmins = await prisma.membership.findMany({
      where: {
        tenantId: input.tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        id: true
      }
    });

    const recipientMembershipIds = dedupe([
      ...tenantAdmins.map((membership) => membership.id),
      leaveRequest.employee.manager?.membershipId ?? ''
    ]);

    return notifyEvent({
      tenantId: input.tenantId,
      eventType: 'leave.request.cancelled',
      actorMembershipId: input.actorMembershipId,
      recipientMembershipIds,
      entityType: 'leave_request',
      entityId: leaveRequest.id,
      title: 'Leave request cancelled',
      message: `${leaveRequest.employee.displayName} cancelled a ${leaveRequest.leaveType} leave request.`,
      actionUrl: `/leave?view=approvals&leaveRequestId=${encodeURIComponent(leaveRequest.id)}`,
      metadata: {
        leaveRequestId: leaveRequest.id,
        employeeId: leaveRequest.employeeId,
        cancelSource: input.cancelSource
      }
    });
  }

  if (!leaveRequest.employee.membershipId) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'leave.request.cancelled',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: [leaveRequest.employee.membershipId],
    entityType: 'leave_request',
    entityId: leaveRequest.id,
    title: 'Leave request cancelled',
    message: `Your ${leaveRequest.leaveType} leave request was cancelled.`,
    actionUrl: `/leave?view=request&leaveRequestId=${encodeURIComponent(leaveRequest.id)}`,
    metadata: {
      leaveRequestId: leaveRequest.id,
      employeeId: leaveRequest.employeeId,
      cancelSource: input.cancelSource
    }
  });
};

const resolveHelpdeskRecipients = async (
  tenantId: string,
  ticketId: string,
  excludeMembershipId?: string | null
) => {
  const [ticket, tenantAdmins] = await Promise.all([
    prisma.helpdeskTicket.findFirst({
      where: {
        id: ticketId,
        tenantId
      },
      select: {
        id: true,
        createdByMembershipId: true,
        lineManagerMembershipId: true
      }
    }),
    prisma.membership.findMany({
      where: {
        tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        id: true
      }
    })
  ]);

  if (!ticket) {
    return null;
  }

  const recipientMembershipIds = dedupe([
      ...tenantAdmins.map((membership) => membership.id),
      ticket.createdByMembershipId,
      ticket.lineManagerMembershipId ?? ''
  ]).filter((membershipId) => membershipId !== excludeMembershipId);

  return {
    ticket,
    recipientMembershipIds
  };
};

const getHelpdeskActorName = async (tenantId: string, actorMembershipId: string) => {
  const actor = await prisma.membership.findFirst({
    where: {
      id: actorMembershipId,
      tenantId
    },
    include: {
      user: {
        select: {
          displayName: true
        }
      },
      employee: {
        select: {
          displayName: true
        }
      }
    }
  });

  return actor?.employee?.displayName || actor?.user.displayName || 'Someone';
};

const getHelpdeskActionUrl = (ticketId: string) =>
  `/helpdesk?ticketId=${encodeURIComponent(ticketId)}`;

export const notifyHelpdeskTicketCreated = async (input: {
  tenantId: string;
  ticketId: string;
  actorMembershipId: string;
}) => {
  const recipients = await resolveHelpdeskRecipients(
    input.tenantId,
    input.ticketId,
    input.actorMembershipId
  );
  if (!recipients) {
    return null;
  }

  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: input.ticketId,
      tenantId: input.tenantId
    },
    include: {
      createdByMembership: {
        include: {
          user: {
            select: {
              displayName: true
            }
          }
        }
      }
    }
  });

  if (!ticket) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'helpdesk.ticket.created',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: recipients.recipientMembershipIds,
    entityType: 'helpdesk_ticket',
    entityId: input.ticketId,
    title: 'Helpdesk ticket created',
    message: `${ticket.createdByMembership.user.displayName} created ticket ${ticket.ticketNumber}.`,
    actionUrl: getHelpdeskActionUrl(input.ticketId),
    metadata: {
      ticketId: input.ticketId,
      ticketNumber: ticket.ticketNumber
    }
  });
};

export const notifyHelpdeskTicketReplied = async (input: {
  tenantId: string;
  ticketId: string;
  actorMembershipId: string;
}) => {
  const recipients = await resolveHelpdeskRecipients(
    input.tenantId,
    input.ticketId,
    input.actorMembershipId
  );
  if (!recipients) {
    return null;
  }

  const [ticket, actorName] = await Promise.all([
    prisma.helpdeskTicket.findFirst({
      where: {
        id: input.ticketId,
        tenantId: input.tenantId
      },
      select: {
        ticketNumber: true
      }
    }),
    getHelpdeskActorName(input.tenantId, input.actorMembershipId)
  ]);

  if (!ticket) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'helpdesk.ticket.reply_added',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: recipients.recipientMembershipIds,
    entityType: 'helpdesk_ticket',
    entityId: input.ticketId,
    title: `${actorName} replied`,
    message: `New reply on ticket ${ticket.ticketNumber}.`,
    actionUrl: getHelpdeskActionUrl(input.ticketId),
    metadata: {
      ticketId: input.ticketId,
      ticketNumber: ticket.ticketNumber,
      actorName
    }
  });
};

export const notifyHelpdeskTicketStatusChanged = async (input: {
  tenantId: string;
  ticketId: string;
  actorMembershipId: string;
}) => {
  const recipients = await resolveHelpdeskRecipients(
    input.tenantId,
    input.ticketId,
    input.actorMembershipId
  );
  if (!recipients) {
    return null;
  }

  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: input.ticketId,
      tenantId: input.tenantId
    },
    select: {
      ticketNumber: true,
      status: true
    }
  });

  if (!ticket) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'helpdesk.ticket.status_changed',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: recipients.recipientMembershipIds,
    entityType: 'helpdesk_ticket',
    entityId: input.ticketId,
    title: 'Helpdesk status changed',
    message: `Ticket ${ticket.ticketNumber} moved to ${ticket.status}.`,
    actionUrl: getHelpdeskActionUrl(input.ticketId),
    metadata: {
      ticketId: input.ticketId,
      ticketNumber: ticket.ticketNumber,
      status: ticket.status
    }
  });
};

export const notifyHelpdeskTicketPriorityChanged = async (input: {
  tenantId: string;
  ticketId: string;
  actorMembershipId: string;
}) => {
  const recipients = await resolveHelpdeskRecipients(
    input.tenantId,
    input.ticketId,
    input.actorMembershipId
  );
  if (!recipients) {
    return null;
  }

  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: input.ticketId,
      tenantId: input.tenantId
    },
    select: {
      ticketNumber: true,
      priority: true
    }
  });

  if (!ticket) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'helpdesk.ticket.priority_changed',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: recipients.recipientMembershipIds,
    entityType: 'helpdesk_ticket',
    entityId: input.ticketId,
    title: 'Helpdesk priority changed',
    message: `Ticket ${ticket.ticketNumber} priority is now ${ticket.priority}.`,
    actionUrl: getHelpdeskActionUrl(input.ticketId),
    metadata: {
      ticketId: input.ticketId,
      ticketNumber: ticket.ticketNumber,
      priority: ticket.priority
    }
  });
};

export const notifyHelpdeskTicketClosed = async (input: {
  tenantId: string;
  ticketId: string;
  actorMembershipId: string;
}) => {
  const recipients = await resolveHelpdeskRecipients(
    input.tenantId,
    input.ticketId,
    input.actorMembershipId
  );
  if (!recipients) {
    return null;
  }

  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: input.ticketId,
      tenantId: input.tenantId
    },
    select: {
      ticketNumber: true
    }
  });

  if (!ticket) {
    return null;
  }

  return notifyEvent({
    tenantId: input.tenantId,
    eventType: 'helpdesk.ticket.closed',
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: recipients.recipientMembershipIds,
    entityType: 'helpdesk_ticket',
    entityId: input.ticketId,
    title: 'Helpdesk ticket closed',
    message: `Ticket ${ticket.ticketNumber} was closed.`,
    actionUrl: getHelpdeskActionUrl(input.ticketId),
    metadata: {
      ticketId: input.ticketId,
      ticketNumber: ticket.ticketNumber
    }
  });
};

export const notificationUtils = {
  getCurrentEmployeeId,
  NOTIFICATION_RETENTION_DAYS
};
