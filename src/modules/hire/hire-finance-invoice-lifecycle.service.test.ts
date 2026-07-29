import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    hireInvoice: {
      findFirst: vi.fn(),
      update: vi.fn()
    }
  },
  resolveHireCapabilities: vi.fn(),
  assertHireCapability: vi.fn(),
  ensureHireTenantScope: vi.fn(),
  recordHireActivity: vi.fn(),
  writeHireAudit: vi.fn()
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

const { approveHireInvoice, dispatchHireInvoice } = await import('@/modules/hire/hire-finance.service');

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
  invoiceNumber: 'HIR-2026-00001',
  invoiceDate: new Date('2026-07-14T00:00:00.000Z'),
  dueDate: new Date('2026-08-13T00:00:00.000Z'),
  subtotalInr: '50000',
  cgstInr: '0',
  sgstInr: '0',
  igstInr: '9000',
  tdsAmountInr: '5000',
  totalInr: '54000',
  balanceInr: '54000',
  gstSplitKind: 'igst',
  tdsSection: '194J',
  status: 'draft',
  createdByMembershipId: 'membership_2',
  approvedByMembershipId: null,
  dispatchedAt: null,
  client: {
    id: 'client_1',
    name: 'Flow Client',
    code: 'FLOW'
  },
  createdBy: null,
  approvedBy: null,
  lines: []
};

describe('hire finance invoice lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({ canRunHireFinance: true, roles: [], isTenantAdmin: false });
    mocks.prisma.hireInvoice.findFirst.mockResolvedValue({ ...baseInvoice });
    mocks.prisma.hireInvoice.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...baseInvoice,
      ...data
    }));
  });

  it('blocks the invoice creator from approving their own invoice', async () => {
    mocks.prisma.hireInvoice.findFirst.mockResolvedValueOnce({
      ...baseInvoice,
      createdByMembershipId: tenantContext.membershipId
    });

    await expect(
      approveHireInvoice('tenant_1', 'invoice_1', {}, tenantContext)
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('approves a draft invoice for a different actor', async () => {
    const result = await approveHireInvoice('tenant_1', 'invoice_1', {}, tenantContext);

    expect(mocks.prisma.hireInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'invoice_1' },
        data: expect.objectContaining({
          status: 'approved',
          approvedByMembershipId: tenantContext.membershipId
        })
      })
    );
    expect(result.invoice.status).toBe('approved');
  });

  it('blocks dispatch until invoice is approved', async () => {
    mocks.prisma.hireInvoice.findFirst.mockResolvedValueOnce({
      ...baseInvoice,
      status: 'draft'
    });

    await expect(
      dispatchHireInvoice('tenant_1', 'invoice_1', {}, tenantContext)
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('dispatches an approved invoice', async () => {
    mocks.prisma.hireInvoice.findFirst.mockResolvedValueOnce({
      ...baseInvoice,
      status: 'approved',
      approvedByMembershipId: 'membership_9'
    });
    mocks.prisma.hireInvoice.update.mockImplementationOnce(async ({ data }: { data: Record<string, unknown> }) => ({
      ...baseInvoice,
      status: 'dispatched',
      approvedByMembershipId: 'membership_9',
      dispatchedAt: data.dispatchedAt as Date
    }));

    const result = await dispatchHireInvoice('tenant_1', 'invoice_1', {}, tenantContext);

    expect(mocks.prisma.hireInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'invoice_1' },
        data: expect.objectContaining({
          status: 'dispatched'
        })
      })
    );
    expect(result.invoice.status).toBe('dispatched');
    expect(result.invoice.dispatchedAt).toBeInstanceOf(Date);
  });
});
