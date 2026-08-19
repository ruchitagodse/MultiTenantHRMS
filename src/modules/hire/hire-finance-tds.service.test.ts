import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { createHireInvoiceFromFeeEvents } from '@/modules/hire/hire-finance.service';

const mocks = vi.hoisted(() => ({
  prisma: {
    hireFeeEvent: {
      findMany: vi.fn(),
      updateMany: vi.fn()
    },
    hireClient: {
      findFirst: vi.fn()
    },
    hireTaxConfig: {
      findFirst: vi.fn()
    },
    hireInvoice: {
      findMany: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn()
    },
    $transaction: vi.fn()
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

const baseClient = {
  id: 'client_1',
  name: 'TDS Client',
  code: 'TDS',
  billingConfig: {
    paymentTermsDays: 30,
    gstin: '27AAAAA9999A1Z5' // Valid GSTIN containing PAN 'AAAAA9999A'
  },
  locations: [
    {
      city: {
        state: 'Maharashtra'
      }
    }
  ]
};

const baseTaxConfig = {
  id: 'tax_config_1',
  state: 'Maharashtra',
  gstRate: new Prisma.Decimal(18),
  gstSplitKind: 'cgst_sgst',
  tdsSection: '194J',
  tdsRate: new Prisma.Decimal(10)
};

const baseFeeEvent = {
  id: 'fee_1',
  tenantId: 'tenant_1',
  clientId: 'client_1',
  computedAmountInr: new Prisma.Decimal(40000),
  status: 'pending',
  sourceTrigger: 'joining',
  invoiceLines: [],
  placement: {
    candidateRequisition: {
      candidate: {
        fullName: 'John Doe'
      },
      requisition: {
        requisitionCode: 'REQ-001',
        positionTitle: 'Software Engineer'
      }
    }
  }
};

describe('hire finance TDS calculations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({ canRunHireFinance: true, roles: [], isTenantAdmin: false });
    mocks.prisma.$transaction.mockImplementation(async (callback) => callback(mocks.prisma));
    
    // Set default mocks
    mocks.prisma.hireClient.findFirst.mockResolvedValue(baseClient);
    mocks.prisma.hireTaxConfig.findFirst.mockResolvedValue(baseTaxConfig);
    mocks.prisma.hireInvoice.count.mockResolvedValue(0);
    mocks.prisma.hireInvoice.create.mockImplementation(async ({ data }) => ({
      id: 'invoice_new',
      invoiceNumber: 'HIR-2026-00001',
      pdfRef: 'tenants/tenant_1/hire/invoices/HIR-2026-00001.pdf',
      ...data
    }));
  });

  it('calculates TDS at normal rate (10%) when valid PAN is present and subtotal is above threshold (₹30k)', async () => {
    mocks.prisma.hireFeeEvent.findMany.mockResolvedValueOnce([
      { ...baseFeeEvent, computedAmountInr: new Prisma.Decimal(40000) }
    ]);
    mocks.prisma.hireInvoice.findMany.mockResolvedValueOnce([]); // No past invoices

    const result = await createHireInvoiceFromFeeEvents(
      'tenant_1',
      { feeEventIds: ['fee_1'] },
      tenantContext
    );

    expect(mocks.prisma.hireInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subtotalInr: new Prisma.Decimal(40000),
          tdsAmountInr: new Prisma.Decimal(4000), // 10% of 40k
          totalInr: new Prisma.Decimal(43200) // 40k + 7.2k (18% GST) - 4k (TDS)
        })
      })
    );
    expect(result.invoice.tdsAmountInr.toString()).toBe('4000');
  });

  it('applies fallback TDS rate of 20% when PAN is missing or invalid', async () => {
    // Client has no GSTIN (hence no PAN)
    mocks.prisma.hireClient.findFirst.mockResolvedValueOnce({
      ...baseClient,
      billingConfig: {
        paymentTermsDays: 30,
        gstin: null
      }
    });
    mocks.prisma.hireFeeEvent.findMany.mockResolvedValueOnce([
      { ...baseFeeEvent, computedAmountInr: new Prisma.Decimal(40000) }
    ]);
    mocks.prisma.hireInvoice.findMany.mockResolvedValueOnce([]);

    const result = await createHireInvoiceFromFeeEvents(
      'tenant_1',
      { feeEventIds: ['fee_1'] },
      tenantContext
    );

    expect(mocks.prisma.hireInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subtotalInr: new Prisma.Decimal(40000),
          tdsAmountInr: new Prisma.Decimal(8000), // 20% of 40k
          totalInr: new Prisma.Decimal(39200) // 40k + 7.2k (18% GST) - 8k (TDS)
        })
      })
    );
    expect(result.invoice.tdsAmountInr.toString()).toBe('8000');
  });

  it('deducts 0% TDS when cumulative subtotal is below threshold (₹30k)', async () => {
    mocks.prisma.hireFeeEvent.findMany.mockResolvedValueOnce([
      { ...baseFeeEvent, computedAmountInr: new Prisma.Decimal(25000) } // Below ₹30k
    ]);
    mocks.prisma.hireInvoice.findMany.mockResolvedValueOnce([]);

    const result = await createHireInvoiceFromFeeEvents(
      'tenant_1',
      { feeEventIds: ['fee_1'] },
      tenantContext
    );

    expect(mocks.prisma.hireInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subtotalInr: new Prisma.Decimal(25000),
          tdsAmountInr: new Prisma.Decimal(0) // 0% TDS
        })
      })
    );
    expect(result.invoice.tdsAmountInr.toString()).toBe('0');
  });

  it('calculates TDS retrospectively once cumulative threshold is reached', async () => {
    // Current invoice is ₹15,000, but past invoice was ₹20,000 (total ₹35,000)
    mocks.prisma.hireFeeEvent.findMany.mockResolvedValueOnce([
      { ...baseFeeEvent, computedAmountInr: new Prisma.Decimal(15000) }
    ]);
    
    // Past invoice in same financial year had no TDS deducted (since ₹20k was below ₹30k)
    mocks.prisma.hireInvoice.findMany.mockResolvedValueOnce([
      {
        id: 'invoice_past',
        subtotalInr: new Prisma.Decimal(20000),
        tdsAmountInr: new Prisma.Decimal(0),
        invoiceDate: new Date('2026-05-10T00:00:00.000Z')
      }
    ]);

    const result = await createHireInvoiceFromFeeEvents(
      'tenant_1',
      { feeEventIds: ['fee_1'] },
      tenantContext
    );

    // Cumulative subtotal = 20k + 15k = 35k (exceeds 30k)
    // Cumulative TDS = 35k * 10% = 3500
    // Past TDS deducted = 0
    // Current invoice TDS = 3500 - 0 = 3500
    expect(mocks.prisma.hireInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subtotalInr: new Prisma.Decimal(15000),
          tdsAmountInr: new Prisma.Decimal(3500)
        })
      })
    );
    expect(result.invoice.tdsAmountInr.toString()).toBe('3500');
  });
});
