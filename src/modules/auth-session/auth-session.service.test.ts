import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionFromIdentity } from '@/modules/auth-session';

const mocks = vi.hoisted(() => {
  const verifyIdToken = vi.fn();

  const prisma = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn()
    },
    membership: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      upsert: vi.fn()
    },
    tenant: {
      findUnique: vi.fn()
    },
    employee: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    tenantOnboardingInvite: {
      update: vi.fn()
    },
    platformAdmin: {
      findUnique: vi.fn()
    }
  };

  return {
    verifyIdToken,
    prisma
  };
});

vi.mock('@/modules/auth-session/firebase-admin', () => ({
  getFirebaseAdminAuth: () => ({
    verifyIdToken: mocks.verifyIdToken
  })
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/auth-session/session-access-state', () => ({
  revalidateSessionAccess: vi.fn(),
  writeMembershipAccessState: vi.fn(async () => undefined),
  writePlatformAdminAccessState: vi.fn(async () => undefined),
  writeTenantAccessState: vi.fn(async () => undefined)
}));

vi.mock('@/shared/audit/audit-writer', () => ({
  writeAuditEvent: vi.fn(async () => undefined)
}));

const computerDevice = {
  deviceClass: 'computer' as const,
  version: 1,
  reasons: ['computer_platform_and_screen']
};

describe('createSessionFromIdentity provider enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.prisma.user.findUnique.mockResolvedValue({
      id: 'user_1',
      firebaseUid: 'firebase_uid_1',
      email: 'admin@example.com',
      displayName: 'Admin User'
    });
  });

  it('rejects unsupported platform providers before any access lookup', async () => {
    mocks.verifyIdToken.mockResolvedValueOnce({
      uid: 'firebase_uid_1',
      email: 'admin@example.com',
      name: 'Admin User',
      firebase: {
        sign_in_provider: 'google.com'
      }
    });

    await expect(
      createSessionFromIdentity({
        routeScope: 'platform',
        idToken: 'token_1'
      })
    ).rejects.toThrow('Platform admin access requires password sign-in');

    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(mocks.prisma.platformAdmin.findUnique).not.toHaveBeenCalled();
  });

  it('rejects unknown tenant providers before membership lookup', async () => {
    mocks.verifyIdToken.mockResolvedValueOnce({
      uid: 'firebase_uid_1',
      email: 'employee@example.com',
      name: 'Employee User',
      firebase: {
        sign_in_provider: 'github.com'
      }
    });

    await expect(
      createSessionFromIdentity({
        routeScope: 'tenant',
        idToken: 'token_2',
        tenantId: 'tenant_1',
        deviceClassification: computerDevice
      })
    ).rejects.toThrow('Unsupported tenant sign-in provider');

    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(mocks.prisma.membership.findUnique).not.toHaveBeenCalled();
  });

  it('allows password platform sessions for active platform admins', async () => {
    mocks.verifyIdToken.mockResolvedValueOnce({
      uid: 'firebase_uid_1',
      email: 'admin@example.com',
      name: 'Admin User',
      firebase: {
        sign_in_provider: 'password'
      }
    });
    mocks.prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user_1',
        firebaseUid: 'firebase_uid_1',
        email: 'admin@example.com',
        displayName: 'Admin User'
      })
      .mockResolvedValueOnce({
        id: 'user_1',
        firebaseUid: 'firebase_uid_1',
        email: 'admin@example.com',
        displayName: 'Admin User',
        platformAdmin: {
          status: 'active'
        }
      });
    mocks.prisma.platformAdmin.findUnique.mockResolvedValueOnce({
      userId: 'user_1',
      status: 'active'
    });

    await expect(
      createSessionFromIdentity({
        routeScope: 'platform',
        idToken: 'token_3'
      })
    ).resolves.toMatchObject({
      scope: 'platform',
      userId: 'user_1',
      role: 'platform_admin',
      email: 'admin@example.com',
      displayName: 'Admin User'
    });
  });

  it('allows supported tenant providers when the membership is active', async () => {
    mocks.verifyIdToken.mockResolvedValueOnce({
      uid: 'firebase_uid_1',
      email: 'employee@example.com',
      name: 'Employee User',
      firebase: {
        sign_in_provider: 'google.com'
      }
    });
    mocks.prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user_1',
      firebaseUid: 'firebase_uid_1',
      email: 'employee@example.com',
      displayName: 'Employee User'
    });
    mocks.prisma.membership.findFirst.mockResolvedValueOnce({
      id: 'membership_1',
      tenantId: 'tenant_1',
      userId: 'user_1',
      role: 'employee',
      status: 'active',
      deviceAccessPolicy: 'any_device',
      tenant: {
        id: 'tenant_1',
        status: 'active',
        settings: {
          onboardingCompleted: true
        },
        onboardingInvite: null
      }
    });
    mocks.prisma.employee.findFirst.mockResolvedValueOnce(null);

    await expect(
      createSessionFromIdentity({
        routeScope: 'tenant',
        idToken: 'token_4',
        tenantId: 'tenant_1',
        deviceClassification: computerDevice
      })
    ).resolves.toMatchObject({
      scope: 'tenant',
      userId: 'user_1',
      tenantId: 'tenant_1',
      membershipId: 'membership_1',
      role: 'employee',
      email: 'employee@example.com',
      displayName: 'Employee User'
    });
  });

  it('rejects a phone login for a computer-only membership', async () => {
    mocks.verifyIdToken.mockResolvedValueOnce({
      uid: 'firebase_uid_1',
      email: 'employee@example.com',
      name: 'Employee User',
      firebase: { sign_in_provider: 'google.com' }
    });
    mocks.prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user_1',
      firebaseUid: 'firebase_uid_1',
      email: 'employee@example.com',
      displayName: 'Employee User'
    });
    mocks.prisma.membership.findFirst.mockResolvedValueOnce({
      id: 'membership_1',
      tenantId: 'tenant_1',
      userId: 'user_1',
      role: 'employee',
      status: 'active',
      deviceAccessPolicy: 'computer_only',
      tenant: {
        id: 'tenant_1',
        status: 'active',
        settings: { onboardingCompleted: true },
        onboardingInvite: null
      }
    });

    await expect(
      createSessionFromIdentity({
        routeScope: 'tenant',
        idToken: 'token_5',
        tenantId: 'tenant_1',
        deviceClassification: {
          deviceClass: 'phone',
          version: 1,
          reasons: ['mobile_header']
        }
      })
    ).rejects.toMatchObject({
      errorCode: 'DEVICE_NOT_ALLOWED'
    });
  });
});
