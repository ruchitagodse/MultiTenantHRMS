import { describe, expect, it, vi } from 'vitest';

/* eslint-disable @typescript-eslint/no-unsafe-assignment -- Vitest mocks are dynamically typed. */
import {
  sanitizeAuditValue,
  writeAuditEvent,
  type AuditWriterClient
} from '@/shared/audit/audit-writer';
import { runWithRequestContext } from '@/shared/request/request-context';

describe('audit-writer', () => {
  it('removes sensitive keys recursively from audit payloads', () => {
    expect(
      sanitizeAuditValue({
        visible: 'ok',
        authorization: 'bearer secret',
        nested: {
          refreshToken: 'refresh-secret',
          details: {
            password: 'never-store-this',
            note: 'kept'
          }
        }
      })
    ).toEqual({
      visible: 'ok',
      nested: {
        details: {
          note: 'kept'
        }
      }
    });
  });

  it('writes audit rows with the active request context and sanitized payloads', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const client = {
      auditEvent: {
        create
      }
    } as unknown as AuditWriterClient;

    await runWithRequestContext(
      {
        correlationId: 'corr-123',
        requestMethod: 'POST',
        requestPath: '/api/tenant/attendance/login',
        ipAddress: '203.0.113.10',
        userAgent: 'Vitest'
      },
      async () => {
        await writeAuditEvent(client, {
          tenantId: 'tenant-1',
          module: 'attendance',
          action: 'check_in',
          entityType: 'attendance_session',
          entityId: 'session-1',
          summary: 'Attendance checked in',
          actor: {
            userId: 'user-1',
            membershipId: 'membership-1',
            role: 'employee'
          },
          beforeData: {
            authorization: 'secret'
          },
          afterData: {
            loginAt: '2026-07-10T10:00:00.000Z',
            nested: {
              refreshToken: 'secret-token'
            }
          },
          metadata: {
            accessToken: 'secret-token',
            businessDateKey: '2026-07-10'
          }
        });
      }
    );

    expect(create).toHaveBeenCalledTimes(1);

    const query: unknown = create.mock.calls[0]?.[0];
    expect(query).toMatchObject({
      data: expect.objectContaining({
        tenantId: 'tenant-1',
        module: 'attendance',
        action: 'check_in',
        entityType: 'attendance_session',
        entityId: 'session-1',
        summary: 'Attendance checked in',
        actorUserId: 'user-1',
        actorMembershipId: 'membership-1',
        actorRole: 'employee',
        correlationId: 'corr-123',
        requestMethod: 'POST',
        requestPath: '/api/tenant/attendance/login',
        ipAddress: '203.0.113.10',
        userAgent: 'Vitest'
      })
    });

    const data = (query as { data: Record<string, unknown> }).data;
    expect(JSON.stringify(data.beforeData)).not.toContain('authorization');
    expect(JSON.stringify(data.afterData)).not.toContain('refreshToken');
    expect(JSON.stringify(data.metadata)).not.toContain('accessToken');
  });
});
