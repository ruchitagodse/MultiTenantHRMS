/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/require-await */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendConfiguredEmail } from '@/modules/email/emailjs-runtime';
import { isNotificationChannelEnabled } from '@/modules/notification-preferences';
import { notifyEmployeeAssetLifecycle } from '@/modules/notifications';

const mocks = vi.hoisted(() => {
  const latestDoc = {
    set: vi.fn()
  };

  const eventsCollection = {
    doc: vi.fn(() => latestDoc)
  };

  const recipientDoc = {
    collection: vi.fn(() => eventsCollection)
  };

  const notificationRecipientsCollection = {
    doc: vi.fn(() => recipientDoc)
  };

  const tenantDoc = {
    collection: vi.fn(() => notificationRecipientsCollection)
  };

  const firestore = {
    collection: vi.fn(() => ({
      doc: vi.fn(() => tenantDoc)
    }))
  };

  const prisma = {
    employee: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    },
    membership: {
      findMany: vi.fn()
    },
    notification: {
      create: vi.fn()
    },
    notificationRecipient: {
      count: vi.fn(),
      findMany: vi.fn()
    }
  };

  return {
    firestore,
    prisma
  };
});

vi.mock('@/modules/auth-session/firebase-admin', () => ({
  getFirebaseAdminFirestore: () => mocks.firestore
}));

vi.mock('@/modules/email/emailjs-runtime', () => ({
  sendConfiguredEmail: vi.fn(async () => ({ status: 'sent', provider: 'emailjs' }))
}));

vi.mock('@/modules/notification-preferences', () => ({
  isNotificationChannelEnabled: vi.fn(async () => true)
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/shared/logging/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn()
  }
}));

vi.mock('@/shared/perf/timing', () => ({
  measureAsync: vi.fn(async (_label: string, fn: () => Promise<unknown>) => fn())
}));

const mockSendConfiguredEmail = vi.mocked(sendConfiguredEmail);
const mockIsNotificationChannelEnabled = vi.mocked(isNotificationChannelEnabled);
const notificationPrisma = mocks.prisma;

const employeeRecord = {
  id: 'employee_1',
  displayName: 'Ada Lovelace',
  email: 'ada@example.com',
  membershipId: 'membership_1'
};

const assetRecord = {
  id: 'asset_1',
  assetName: 'MacBook Pro',
  assetCode: 'LAP-001'
};

const replacementAssetRecord = {
  id: 'asset_2',
  assetName: 'Dell Latitude',
  assetCode: 'LAP-002'
};

const resetCommonMocks = () => {
  vi.clearAllMocks();

  notificationPrisma.employee.findFirst.mockResolvedValue(employeeRecord);
  notificationPrisma.employee.findMany.mockResolvedValue([
    {
      id: employeeRecord.id,
      membershipId: employeeRecord.membershipId
    }
  ]);
  notificationPrisma.membership.findMany.mockResolvedValue([
    {
      id: employeeRecord.membershipId,
      employee: {
        id: employeeRecord.id
      }
    }
  ]);
  notificationPrisma.notification.create.mockResolvedValue({
    id: 'notification_1',
    recipients: []
  });
  notificationPrisma.notificationRecipient.count.mockResolvedValue(1);
  notificationPrisma.notificationRecipient.findMany.mockResolvedValue([
    {
      membershipId: employeeRecord.membershipId
    }
  ]);
  mockIsNotificationChannelEnabled.mockImplementation(async (_tenantId, _category, channel) => {
    if (channel === 'in_app') {
      return true;
    }

    return true;
  });
};

const expectLifecycleNotification = (
  notificationType: string,
  title: string,
  variant: 'allocated' | 'replaced' | 'returned'
) => {
  expect(notificationPrisma.notification.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        type: notificationType,
        title,
        message: expect.stringContaining('MacBook Pro')
      })
    })
  );

  expect(mockSendConfiguredEmail).toHaveBeenCalledWith(
    expect.objectContaining({
      tenantId: 'tenant_1',
      category: 'asset_management',
      variant,
      toEmail: employeeRecord.email,
      templateData: expect.objectContaining({
        employee_name: employeeRecord.displayName,
        asset_name: assetRecord.assetName,
        asset_code: assetRecord.assetCode,
        action_url: '/ess/profile?tab=assets'
      })
    })
  );
};

describe('notifyEmployeeAssetLifecycle', () => {
  beforeEach(() => {
    resetCommonMocks();
  });

  it('creates the allocated lifecycle notification and email payload', async () => {
    await notifyEmployeeAssetLifecycle({
      tenantId: 'tenant_1',
      employeeId: employeeRecord.id,
      actorMembershipId: 'membership_actor',
      eventType: 'allocated',
      asset: assetRecord
    });

    expectLifecycleNotification(
      'asset.allocated',
      'Asset allocated',
      'allocated'
    );
  });

  it('creates the replaced lifecycle notification and email payload', async () => {
    await notifyEmployeeAssetLifecycle({
      tenantId: 'tenant_1',
      employeeId: employeeRecord.id,
      actorMembershipId: 'membership_actor',
      eventType: 'replaced',
      asset: assetRecord,
      replacementAsset: replacementAssetRecord
    });

    expect(notificationPrisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'asset.replaced',
          title: 'Asset replaced',
          message: expect.stringContaining('Dell Latitude')
        })
      })
    );
    expectLifecycleNotification(
      'asset.replaced',
      'Asset replaced',
      'replaced'
    );
  });

  it('creates the returned lifecycle notification and email payload', async () => {
    await notifyEmployeeAssetLifecycle({
      tenantId: 'tenant_1',
      employeeId: employeeRecord.id,
      actorMembershipId: 'membership_actor',
      eventType: 'returned',
      asset: assetRecord
    });

    expectLifecycleNotification(
      'asset.returned',
      'Asset returned',
      'returned'
    );
  });

  it('skips in-app delivery when the asset management in-app channel is disabled', async () => {
    mockIsNotificationChannelEnabled.mockImplementation(async (_tenantId, _category, channel) => {
      if (channel === 'in_app') {
        return false;
      }

      return true;
    });

    await notifyEmployeeAssetLifecycle({
      tenantId: 'tenant_1',
      employeeId: employeeRecord.id,
      actorMembershipId: 'membership_actor',
      eventType: 'allocated',
      asset: assetRecord
    });

    expect(notificationPrisma.notification.create).not.toHaveBeenCalled();
    expect(mockSendConfiguredEmail).toHaveBeenCalledTimes(1);
  });

  it('skips email delivery when the asset management email channel is disabled', async () => {
    mockIsNotificationChannelEnabled.mockImplementation(async (_tenantId, _category, channel) => {
      if (channel === 'email') {
        return false;
      }

      return true;
    });

    await notifyEmployeeAssetLifecycle({
      tenantId: 'tenant_1',
      employeeId: employeeRecord.id,
      actorMembershipId: 'membership_actor',
      eventType: 'returned',
      asset: assetRecord
    });

    expect(notificationPrisma.notification.create).toHaveBeenCalledTimes(1);
    expect(mockSendConfiguredEmail).not.toHaveBeenCalled();
  });
});
