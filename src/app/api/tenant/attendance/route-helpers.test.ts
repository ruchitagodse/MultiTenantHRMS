import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getRestrictedActions: vi.fn(),
  classifyDevice: vi.fn(),
  writeAuditEvent: vi.fn(async () => undefined)
}));

vi.mock('@/modules/auth-session', () => ({
  assertTenantSession: vi.fn(),
  getCurrentSessionFromRequest: vi.fn()
}));

vi.mock('@/modules/auth-session/session-access-state', () => ({
  getMembershipDesktopOnlyAttendanceActions: mocks.getRestrictedActions
}));

vi.mock('@/modules/auth-session/device-classification', () => ({
  classifyDevice: mocks.classifyDevice
}));

vi.mock('@/modules/tenant-resolution', () => ({
  getTenantContextFromRequest: vi.fn()
}));

vi.mock('@/shared/audit/audit-writer', () => ({
  writeAuditEvent: mocks.writeAuditEvent
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: {}
}));

import { enforceAttendanceDevicePolicy } from './route-helpers';

const session = {
  scope: 'tenant' as const,
  userId: 'user_1',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'employee' as const,
  email: 'employee@example.com',
  displayName: 'Employee User',
  tenantStatus: 'active' as const,
  onboardingCompleted: true,
  onboardingState: 'active' as const,
  onboardingAccessAllowed: false
};

const request = {
  headers: new Headers({
    'user-agent': 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"'
  })
} as NextRequest;

describe('enforceAttendanceDevicePolicy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows an attendance action that is not restricted', async () => {
    mocks.getRestrictedActions.mockResolvedValue(['check_in']);

    await expect(
      enforceAttendanceDevicePolicy({
        request,
        session,
        action: 'break_start'
      })
    ).resolves.toBeUndefined();

    expect(mocks.classifyDevice).not.toHaveBeenCalled();
  });

  it('allows a restricted action from a computer', async () => {
    mocks.getRestrictedActions.mockResolvedValue(['break_start']);
    mocks.classifyDevice.mockReturnValue({
      deviceClass: 'computer',
      version: 2,
      reasons: ['explicit_computer_platform']
    });

    await expect(
      enforceAttendanceDevicePolicy({
        request,
        session,
        action: 'break_start',
        deviceSignals: { screenWidth: 1280, screenHeight: 720 }
      })
    ).resolves.toBeUndefined();

    expect(mocks.writeAuditEvent).not.toHaveBeenCalled();
  });

  it('denies and audits a restricted action from a phone', async () => {
    mocks.getRestrictedActions.mockResolvedValue(['break_start']);
    mocks.classifyDevice.mockReturnValue({
      deviceClass: 'phone',
      version: 2,
      reasons: ['mobile_header']
    });

    await expect(
      enforceAttendanceDevicePolicy({
        request,
        session,
        action: 'break_start',
        deviceSignals: { screenWidth: 412, screenHeight: 915, maxTouchPoints: 5 }
      })
    ).rejects.toMatchObject({
      message: 'You must start your break from a laptop or desktop computer.',
      errorCode: 'DEVICE_NOT_ALLOWED',
      context: expect.objectContaining({ attendanceAction: 'break_start' })
    });

    expect(mocks.writeAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'attendance_device_action_denied',
        entityId: 'membership_1',
        metadata: expect.objectContaining({
          attendanceAction: 'break_start',
          deviceClass: 'phone'
        })
      })
    );
  });
});
