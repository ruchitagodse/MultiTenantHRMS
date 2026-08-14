import { beforeEach, describe, expect, it, vi } from 'vitest';

/* eslint-disable @typescript-eslint/no-unsafe-assignment -- Vitest mocks are dynamically typed. */

const mocks = vi.hoisted(() => {
  const prisma = {
    auditEvent: {
      findMany: vi.fn()
    },
    user: {
      findMany: vi.fn()
    },
    employee: {
      findMany: vi.fn()
    }
  };

  return { prisma };
});

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

import { listTenantAttendanceAuditEvents } from '@/modules/attendance';

const session = {
  scope: 'tenant' as const,
  userId: 'user_1',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'tenant_admin' as const,
  email: 'admin@example.com',
  displayName: 'Admin User',
  tenantStatus: 'active' as const,
  onboardingCompleted: true,
  onboardingState: 'active' as const,
  onboardingAccessAllowed: true
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listTenantAttendanceAuditEvents', () => {
  it('returns tenant attendance audit rows with normalized business context', async () => {
    mocks.prisma.auditEvent.findMany.mockResolvedValue([
      {
        id: 'audit-1',
        createdAt: new Date('2026-07-10T11:30:00.000Z'),
        action: 'session_update',
        entityType: 'attendance_session',
        entityId: 'session-1',
        summary: 'Attendance session corrected',
        actorUserId: 'user_1',
        actorMembershipId: 'membership_1',
        actorRole: 'tenant_admin',
        correlationId: 'corr-1',
        requestMethod: 'POST',
        requestPath: '/api/tenant/attendance/sessions/session-1',
        ipAddress: '203.0.113.10',
        userAgent: 'Vitest',
        beforeData: { loginAt: '2026-07-10T09:00:00.000Z' },
        afterData: { loginAt: '2026-07-10T09:15:00.000Z' },
        metadata: {
          businessDateKey: '2026-07-10',
          employeeId: 'emp-1',
          sessionId: 'session-1'
        }
      }
    ]);
    mocks.prisma.user.findMany.mockResolvedValue([
      {
        id: 'user_1',
        displayName: 'Admin User',
        email: 'admin@example.com'
      }
    ]);
    mocks.prisma.employee.findMany.mockResolvedValue([
      {
        id: 'emp-1',
        displayName: 'Khizar Shaikh',
        employeeCode: 'EMP-01'
      }
    ]);

    const events = await listTenantAttendanceAuditEvents(session, {
      fromDate: '2026-07-01',
      toDate: '2026-07-31',
      action: 'session_update',
      limit: '50'
    });

    expect(mocks.prisma.auditEvent.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tenantId: 'tenant_1',
        action: 'session_update',
        OR: expect.arrayContaining([
          expect.objectContaining({ module: 'attendance' }),
          expect.objectContaining({ module: 'memberships-users' })
        ]),
        createdAt: {
          gte: new Date('2026-07-01T00:00:00.000Z'),
          lte: new Date('2026-07-31T23:59:59.999Z')
        }
      }),
      orderBy: {
        createdAt: 'desc'
      },
      take: 50
    });

    expect(events).toEqual([
      expect.objectContaining({
        id: 'audit-1',
        action: 'session_update',
        entityType: 'attendance_session',
        businessDateKey: '2026-07-10',
        employeeId: 'emp-1',
        employeeDisplayName: 'Khizar Shaikh',
        employeeCode: 'EMP-01',
        actorDisplayName: 'Admin User',
        sessionId: 'session-1'
      })
    ]);
  });

  it('rejects non-admin tenant sessions', async () => {
    await expect(
      listTenantAttendanceAuditEvents(
        {
          ...session,
          role: 'employee'
        },
        {}
      )
    ).rejects.toThrow('Tenant admin session required for attendance audit logs');
  });

  it('includes employee self-service attendance actions in the tenant audit query', async () => {
    mocks.prisma.auditEvent.findMany.mockResolvedValue([]);

    await listTenantAttendanceAuditEvents(session);

    expect(mocks.prisma.auditEvent.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tenantId: 'tenant_1',
        OR: expect.arrayContaining([
          expect.objectContaining({
            module: 'attendance',
            action: {
              in: expect.arrayContaining([
                'check_in',
                'check_out',
                'break_start',
                'break_end'
              ])
            }
          }),
          expect.objectContaining({
            module: 'memberships-users',
            action: {
              in: expect.arrayContaining([
                'device_access_policy_updated',
                'attendance_device_policy_updated',
                'attendance_device_action_denied'
              ])
            }
          })
        ])
      }),
      orderBy: {
        createdAt: 'desc'
      },
      take: 100
    });
  });

  it('shows device-access events against the affected employee membership', async () => {
    mocks.prisma.auditEvent.findMany.mockResolvedValue([
      {
        id: 'audit-device-1',
        createdAt: new Date('2026-08-14T08:30:00.000Z'),
        action: 'attendance_device_policy_updated',
        entityType: 'membership',
        entityId: 'membership_employee_1',
        summary: 'Membership device access policy updated',
        actorUserId: 'user_1',
        actorMembershipId: 'membership_1',
        actorRole: 'tenant_admin',
        correlationId: 'corr-device-1',
        requestMethod: 'PATCH',
        requestPath: '/api/tenant/memberships/membership_employee_1/device-access',
        ipAddress: '203.0.113.10',
        userAgent: 'Vitest',
        beforeData: { desktopOnlyAttendanceActions: [] },
        afterData: { desktopOnlyAttendanceActions: ['check_in'] },
        metadata: { targetUserId: 'employee_user_1' }
      }
    ]);
    mocks.prisma.user.findMany.mockResolvedValue([
      { id: 'user_1', displayName: 'Admin User', email: 'admin@example.com' }
    ]);
    mocks.prisma.employee.findMany.mockResolvedValue([
      {
        id: 'emp-1',
        membershipId: 'membership_employee_1',
        displayName: 'Employee User',
        employeeCode: 'EMP-01'
      }
    ]);

    const events = await listTenantAttendanceAuditEvents(session, {
      action: 'attendance_device_policy_updated'
    });

    expect(events).toEqual([
      expect.objectContaining({
        action: 'attendance_device_policy_updated',
        entityType: 'membership',
        employeeId: 'emp-1',
        employeeDisplayName: 'Employee User',
        employeeCode: 'EMP-01'
      })
    ]);
  });
});
