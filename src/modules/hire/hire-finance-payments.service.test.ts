import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError, ValidationError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    tenant: {
      findMany: vi.fn()
    },
    hireInvoice: {
      findFirst: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn()
    },
    hirePayment: {
      create: vi.fn()
    },
    hireCreditNote: {
      create: vi.fn()
    },
    hirePaymentMode: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    },
    hireActivityEvent: {
      findMany: vi.fn()
    },
    notification: {
      findFirst: vi.fn()
    },
    membership: {
      findMany: vi.fn()
    },
    moduleRoleAssignment: {
      findMany: vi.fn()
    },
    hireClient: {
      findFirst: vi.fn()
    },
    $transaction: vi.fn()
  },
  resolveHireCapabilities: vi.fn(),
  assertHireCapability: vi.fn(),
  ensureHireTenantScope: vi.fn(),
  recordHireActivity: vi.fn(),
  writeHireAudit: vi.fn(),
  notifyEvent: vi.fn(),
  resolveHireNotificationSettingsForTenant: vi.fn(),
  logger: {
    warn: vi.fn(),
    info: vi.fn()
  }
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/hire/hire-authorization.service', () => ({
  resolveHireCapabilities: mocks.resolveHireCapabilities,
  assertHireCapability: mocks.assertHireCapability
}));

vi.mock('@/modules/hire/hire-foundation.service', () => ({
  ensureHireTenantScope: mocks.ensureHireTenantScope,
  recordHireActivity: mocks.recordHireActivity,
  writeHireAudit: mocks.writeHireAudit
}));

vi.mock('@/modules/notifications', () => ({
  notifyEvent: mocks.notifyEvent
}));

vi.mock('@/modules/tenant-settings', () => ({
  resolveHireNotificationSettingsForTenant: mocks.resolveHireNotificationSettingsForTenant
}));

vi.mock('@/shared/logging/logger', () => ({
  logger: mocks.logger
}));

const {
  recordHirePayment,
  issueHireCreditNote,
  runHireInvoiceDueAlerts,
  runHireInvoiceOverdueEscalation,
  runHireFinanceNotificationJob
} = await import('@/modules/hire/hire-finance.service');

const tenantContext: TenantScopedSession = {
  scope: 'tenant',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'employee',
  userId: 'user_1',
  email: 'finance@example.com',
  displayName: 'Finance User',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: true
};

const baseInvoice = {
  id: 'invoice_1',
  tenantId: 'tenant_1',
  clientId: 'client_1',
  invoiceNumber: 'HIR-2026-00002',
  invoiceDate: new Date('2026-07-14T00:00:00.000Z'),
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  subtotalInr: '100000',
  cgstInr: '0',
  sgstInr: '0',
  igstInr: '18000',
  tdsAmountInr: '0',
  totalInr: '118000',
  balanceInr: '118000',
  gstSplitKind: 'igst',
  tdsSection: null,
  status: 'dispatched',
  createdByMembershipId: 'membership_2',
  approvedByMembershipId: 'membership_9',
  dispatchedAt: new Date('2026-07-15T00:00:00.000Z'),
  client: {
    id: 'client_1',
    name: 'Flow Client',
    code: 'FLOW'
  },
  createdBy: null,
  approvedBy: null,
  lines: [],
  payments: [],
  creditNotes: []
};

describe('hire finance payments and credits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({ canRunHireFinance: true, roles: [], isTenantAdmin: false });
    mocks.resolveHireNotificationSettingsForTenant.mockResolvedValue({
      firstSubmissionSlaDays: 4,
      firstSubmissionEscalationDays: 8,
      offerExpiryReminderDays: [7, 3, 1],
      joiningReminderDays: [7, 3, 1],
      contractEndReminderDays: [45, 15],
      conversionWindowReminderDays: [30],
      invoiceOverdueEscalationDays: 30
    });
    mocks.prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant_1' }]);
    mocks.prisma.hireInvoice.findFirst.mockResolvedValue({ ...baseInvoice });
    mocks.prisma.hirePaymentMode.findFirst.mockResolvedValue({
      id: 'mode_1',
      mode: 'NEFT'
    });
    mocks.prisma.hireActivityEvent.findMany.mockResolvedValue([]);
    mocks.prisma.notification.findFirst.mockResolvedValue(null);
    mocks.prisma.membership.findMany.mockResolvedValue([{ id: 'tenant_admin_1' }]);
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([{ membershipId: 'finance_1' }]);
    mocks.prisma.hireClient.findFirst.mockResolvedValue({ accountOwnerMembershipId: 'owner_1' });
    mocks.notifyEvent.mockResolvedValue({ id: 'notification_1' });
    mocks.prisma.$transaction.mockImplementation(async (callback: (tx: typeof mocks.prisma) => unknown) =>
      callback(mocks.prisma as unknown as typeof mocks.prisma)
    );
    mocks.prisma.hireInvoice.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...baseInvoice,
      ...data
    }));
  });

  it('records a partial payment and moves invoice to partially paid', async () => {
    const result = await recordHirePayment(
      'tenant_1',
      'invoice_1',
      {
        paymentModeId: 'mode_1',
        amountInr: 18000,
        paymentDate: '2026-07-20'
      },
      tenantContext
    );

    expect(mocks.prisma.hirePayment.create).toHaveBeenCalled();
    expect(mocks.prisma.hireInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          balanceInr: expect.anything(),
          status: 'partially_paid'
        })
      })
    );
    expect(result.invoice.status).toBe('partially_paid');
  });

  it('blocks payment recording when the same actor already handled invoice lifecycle', async () => {
    mocks.prisma.hireActivityEvent.findMany.mockResolvedValueOnce([
      {
        eventType: 'hire_invoice_dispatched',
        actorMembershipId: tenantContext.membershipId,
        metadata: {},
        createdAt: new Date('2026-07-16T00:00:00.000Z')
      }
    ]);

    await expect(
      recordHirePayment(
        'tenant_1',
        'invoice_1',
        {
          paymentModeId: 'mode_1',
          amountInr: 1000,
          paymentDate: '2026-07-20'
        },
        tenantContext
      )
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects overpayments beyond the invoice balance', async () => {
    await expect(
      recordHirePayment(
        'tenant_1',
        'invoice_1',
        {
          paymentModeId: 'mode_1',
          amountInr: 118001,
          paymentDate: '2026-07-20'
        },
        tenantContext
      )
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('blocks payments on draft invoices', async () => {
    mocks.prisma.hireInvoice.findFirst.mockResolvedValueOnce({
      ...baseInvoice,
      status: 'draft'
    });

    await expect(
      recordHirePayment(
        'tenant_1',
        'invoice_1',
        {
          paymentModeId: 'mode_1',
          amountInr: 1000,
          paymentDate: '2026-07-20'
        },
        tenantContext
      )
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('issues a credit note and marks the invoice credit-note-issued when balance remains', async () => {
    const result = await issueHireCreditNote(
      'tenant_1',
      'invoice_1',
      {
        amountInr: 5000,
        reason: 'Rate adjustment'
      },
      tenantContext
    );

    expect(mocks.prisma.hireCreditNote.create).toHaveBeenCalled();
    expect(mocks.prisma.hireInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'credit_note_issued'
        })
      })
    );
    expect(result.invoice.status).toBe('credit_note_issued');
  });

  it('sends due alerts once for invoices due today', async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    mocks.prisma.hireInvoice.findMany.mockResolvedValueOnce([
      {
        id: 'invoice_1',
        invoiceNumber: 'HIR-2026-00002',
        clientId: 'client_1',
        dueDate: today,
        balanceInr: { toString: () => '15000' },
        client: {
          name: 'Flow Client',
          code: 'FLOW'
        }
      }
    ]);

    const result = await runHireInvoiceDueAlerts('tenant_1', tenantContext);

    expect(mocks.notifyEvent).toHaveBeenCalled();
    expect(result.summary.notified).toBe(1);
  });

  it('sends overdue escalation once for invoices at +30 days', async () => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setHours(0, 0, 0, 0);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    mocks.prisma.hireInvoice.findMany.mockResolvedValueOnce([
      {
        id: 'invoice_1',
        invoiceNumber: 'HIR-2026-00002',
        clientId: 'client_1',
        dueDate: thirtyDaysAgo,
        balanceInr: { toString: () => '15000' },
        client: {
          name: 'Flow Client',
          code: 'FLOW'
        }
      }
    ]);

    const result = await runHireInvoiceOverdueEscalation('tenant_1', tenantContext);

    expect(mocks.notifyEvent).toHaveBeenCalled();
    expect(result.summary.notified).toBe(1);
  });

  it('runs the finance notification job across active tenants', async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    mocks.prisma.tenant.findMany.mockResolvedValueOnce([
      { id: 'tenant_1' },
      { id: 'tenant_2' }
    ]);
    mocks.prisma.hireInvoice.findMany
      .mockResolvedValueOnce([
        {
          id: 'invoice_due_1',
          invoiceNumber: 'HIR-2026-00010',
          clientId: 'client_1',
          dueDate: today,
          balanceInr: { toString: () => '12000' },
          client: {
            name: 'Flow Client',
            code: 'FLOW'
          }
        }
      ])
      .mockResolvedValueOnce([
        {
          id: 'invoice_overdue_1',
          invoiceNumber: 'HIR-2026-00011',
          clientId: 'client_1',
          dueDate: thirtyDaysAgo,
          balanceInr: { toString: () => '5000' },
          client: {
            name: 'Flow Client',
            code: 'FLOW'
          }
        }
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await runHireFinanceNotificationJob();

    expect(mocks.prisma.tenant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'active'
        }
      })
    );
    expect(result.processedTenants).toBe(2);
    expect(result.summary).toEqual({
      dueNotified: 1,
      dueSkippedExisting: 0,
      overdueNotified: 1,
      overdueSkippedExisting: 0
    });
    expect(result.results).toHaveLength(2);
  });
});
