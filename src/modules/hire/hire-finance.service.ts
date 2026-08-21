import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  assertHireCapability,
  resolveHireCapabilities
} from '@/modules/hire/hire-authorization.service';
import {
  ensureHireTenantScope,
  recordHireActivity,
  writeHireAudit
} from '@/modules/hire/hire-foundation.service';
import { notifyEvent } from '@/modules/notifications';
import { sendEmailJsTemplate } from '@/modules/email/emailjs-runtime';
import { resolveHireNotificationSettingsForTenant } from '@/modules/tenant-settings';
import { prisma } from '@/shared/db/prisma';
import { getEnv } from '@/shared/config/env';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type HireContext = TenantScopedSession | PlatformAdminSession;

const INTERNAL_HIRE_FINANCE_SCHEDULER_CONTEXT: PlatformAdminSession = {
  scope: 'platform',
  userId: 'internal-hire-finance-scheduler',
  role: 'platform_admin',
  email: 'scheduler@internal.local',
  displayName: 'Internal Hire Finance Scheduler'
};

const createInvoiceSchema = z.object({
  feeEventIds: z.array(z.string().trim().min(1)).min(1, 'At least one fee event is required')
});

const updateInvoiceLineSchema = z.object({
  workStartDate: z.coerce.date().optional().nullable(),
  workEndDate: z.coerce.date().optional().nullable(),
  workingDays: z.coerce.number().min(0).max(366).optional().nullable()
}).superRefine((value, context) => {
  if (value.workStartDate && value.workEndDate && value.workEndDate < value.workStartDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['workEndDate'], message: 'Work end date cannot be earlier than work start date' });
  }
});

const invoiceActionSchema = z.object({
  remarks: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  origin: z.string().optional().nullable()
});

const recordPaymentSchema = z.object({
  paymentModeId: z.string().trim().min(1, 'Payment mode is required'),
  amountInr: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentDate: z.coerce.date(),
  reference: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  tdsWithheldInr: z.coerce.number().min(0).max(999999999).optional().default(0),
  remarks: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null))
});

const creditNoteSchema = z.object({
  amountInr: z.coerce.number().positive('Credit note amount must be greater than zero'),
  reason: z.string().trim().min(1, 'Credit note reason is required').max(500),
  remarks: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null))
});

const runBillingCycleSchema = z.object({
  asOfDate: z.coerce.date().optional()
});

const ensureFinanceAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canRunHireFinance');
};

const toDecimal = (value: Prisma.Decimal | string | number) =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);

const decimalZero = new Prisma.Decimal(0);

const formatInrAmount = (value: string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(value));

const startOfDay = (value: Date) => {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
};

const startOfMonth = (value: Date) => new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1));

const endOfMonth = (value: Date) => new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0));

const minDate = (left: Date, right: Date) => (left <= right ? left : right);

const maxDate = (left: Date, right: Date) => (left >= right ? left : right);

const daysInclusive = (start: Date, end: Date) =>
  Math.floor((startOfDay(end).getTime() - startOfDay(start).getTime()) / (1000 * 60 * 60 * 24)) + 1;

const addDays = (value: Date, days: number) => {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
};

const buildInvoiceNumber = async (
  tenantId: string,
  invoiceDate: Date,
  client: Prisma.TransactionClient | typeof prisma = prisma
) => {
  const year = invoiceDate.getFullYear();
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const count = await client.hireInvoice.count({
    where: {
      tenantId,
      invoiceDate: {
        gte: start,
        lt: end
      }
    }
  });

  return `HIR-${year}-${String(count + 1).padStart(5, '0')}`;
};

const findTaxConfigForClient = async (
  tenantId: string,
  clientId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) => {
  const hireClient = await client.hireClient.findFirst({
    where: {
      tenantId,
      id: clientId
    },
    select: {
      id: true,
      billingConfig: {
        select: {
          paymentTermsDays: true,
          gstin: true
        }
      },
      locations: {
        where: {
          status: 'active'
        },
        orderBy: {
          createdAt: 'asc'
        },
        select: {
          city: {
            select: {
              state: true
            }
          }
        }
      }
    }
  });

  if (!hireClient) {
    throw new NotFoundError('Hire client', clientId);
  }

  const state = hireClient.locations.find((location) => location.city?.state)?.city?.state ?? null;
  const taxConfig = state
    ? await client.hireTaxConfig.findFirst({
        where: {
          tenantId,
          state,
          status: 'active'
        },
        select: {
          id: true,
          state: true,
          gstRate: true,
          gstSplitKind: true,
          tdsSection: true,
          tdsRate: true
        }
      })
    : null;

  return {
    paymentTermsDays: hireClient.billingConfig?.paymentTermsDays ?? 30,
    gstin: hireClient.billingConfig?.gstin ?? null,
    state,
    taxConfig
  };
};

const buildInvoiceLineDescription = (
  feeEvent: {
    sourceTrigger: string;
    placement: {
      candidateRequisition: {
        candidate: { fullName: string };
        requisition: { requisitionCode: string; positionTitle: string };
      };
    };
    conversionEvent?: {
      id: string;
    } | null;
  }
) => {
  const candidateName = feeEvent.placement.candidateRequisition.candidate.fullName;
  const requisitionCode = feeEvent.placement.candidateRequisition.requisition.requisitionCode;
  const positionTitle = feeEvent.placement.candidateRequisition.requisition.positionTitle;

  if (feeEvent.sourceTrigger === 'conversion') {
    return `Conversion fee for ${candidateName} / ${requisitionCode} / ${positionTitle}`;
  }

  return `${feeEvent.sourceTrigger.replace(/_/g, ' ')} fee for ${candidateName} / ${requisitionCode}`;
};

type ResolvedBillingConfig = {
  clientId: string;
  commercialModel: string;
  rateBasis: string | null;
  rateValue: Prisma.Decimal | null;
  paymentTermsDays: number;
  replacementGuaranteeDays: number | null;
  overheadPercent: Prisma.Decimal | null;
  billingGstin: string | null;
  conversionFeeEligible: boolean;
  conversionWindowBasis: string | null;
  conversionWindowDays: number | null;
  conversionFeeBasis: string | null;
  conversionFeeValue: Prisma.Decimal | null;
};

const getActiveFeeTypeOrThrow = async (
  tenantId: string,
  calcRuleRef: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) => {
  const feeType = await client.hireFeeType.findFirst({
    where: {
      tenantId,
      calcRuleRef,
      status: 'active'
    },
    select: {
      id: true,
      type: true,
      calcRuleRef: true
    }
  });

  if (!feeType) {
    throw new ValidationError(
      `Active ${calcRuleRef.replace(/_/g, ' ')} fee type master is required before finance can proceed`
    );
  }

  return feeType;
};

const resolveRateAmountOrThrow = (
  config: Pick<ResolvedBillingConfig, 'rateBasis' | 'rateValue'>,
  annualCtc: Prisma.Decimal | null,
  label: string
) => {
  if (!config.rateBasis) {
    throw new ValidationError(`${label} rate basis is not configured`);
  }

  if (config.rateValue === null) {
    throw new ValidationError(`${label} rate value is not configured`);
  }

  if (config.rateBasis === 'percent_annual_ctc') {
    if (annualCtc === null) {
      throw new ValidationError(`${label} annual CTC is required for percentage billing`);
    }

    return annualCtc.mul(config.rateValue).div(100);
  }

  return config.rateValue;
};

const resolveOfferAnnualCtcForBilling = (offer: {
  candidateAnnualCtcInr: Prisma.Decimal | null;
  candidateCompMonthlyInr?: Prisma.Decimal | null;
} | null | undefined) => {
  if (!offer) {
    return null;
  }

  if (offer.candidateAnnualCtcInr !== null) {
    return offer.candidateAnnualCtcInr;
  }

  if (offer.candidateCompMonthlyInr !== null && offer.candidateCompMonthlyInr !== undefined) {
    return offer.candidateCompMonthlyInr.mul(12);
  }

  return null;
};

const isRecurringMarginRateBasis = (rateBasis: string | null | undefined) =>
  rateBasis === 'monthly_margin' || rateBasis === 'margin';

const computeMonthlyMarginAmount = ({
  clientBillingRateMonthlyInr,
  candidateCostMonthlyInr,
  overheadPercent,
  activeDays,
  daysInPeriod
}: {
  clientBillingRateMonthlyInr: Prisma.Decimal | null;
  candidateCostMonthlyInr: Prisma.Decimal | null;
  overheadPercent: Prisma.Decimal | null;
  activeDays: number;
  daysInPeriod: number;
}) => {
  if (clientBillingRateMonthlyInr === null || candidateCostMonthlyInr === null) {
    throw new ValidationError('Client billing rate and candidate cost are required for margin billing');
  }

  let monthlyAmount = clientBillingRateMonthlyInr.lte(candidateCostMonthlyInr)
    ? clientBillingRateMonthlyInr
    : clientBillingRateMonthlyInr.minus(candidateCostMonthlyInr);

  if (overheadPercent && !overheadPercent.equals(decimalZero)) {
    monthlyAmount = monthlyAmount.minus(clientBillingRateMonthlyInr.mul(overheadPercent).div(100));
  }

  if (monthlyAmount.lte(decimalZero)) {
    throw new ValidationError(
      'Monthly margin must stay positive after candidate cost and overhead are applied'
    );
  }

  if (activeDays >= daysInPeriod) {
    return monthlyAmount;
  }

  return monthlyAmount.mul(activeDays).div(daysInPeriod);
};

export const hireFinanceUtils = {
  daysInclusive,
  startOfMonth,
  endOfMonth,
  resolveRateAmountOrThrow,
  computeMonthlyMarginAmount,
  isRecurringMarginRateBasis
};

const feeEventWithInvoiceInclude = Prisma.validator<Prisma.HireFeeEventInclude>()({
  invoiceLines: {
    include: {
      invoice: true
    }
  }
});

const hireInvoiceInclude = Prisma.validator<Prisma.HireInvoiceInclude>()({
  client: {
    select: {
      id: true,
      name: true,
      code: true,
      contacts: {
        where: {
          isPrimary: true,
          status: 'active'
        },
        select: {
          email: true,
          name: true
        }
      }
    }
  },
  createdBy: {
    select: {
      id: true,
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  },
  approvedBy: {
    select: {
      id: true,
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  },
  lines: {
    include: {
      feeEvent: {
        include: {
          feeType: {
            select: {
              id: true,
              type: true,
              calcRuleRef: true
            }
          },
          placement: {
            select: {
              candidateRequisition: {
                select: {
                  candidate: {
                    select: {
                      fullName: true
                    }
                  },
                  requisition: {
                    select: {
                      requisitionCode: true,
                      positionTitle: true
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  payments: {
    include: {
      paymentMode: {
        select: {
          id: true,
          mode: true
        }
      },
      recordedBy: {
        select: {
          id: true,
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: {
      paymentDate: 'desc'
    }
  },
  creditNotes: {
    include: {
      createdBy: {
        select: {
          id: true,
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  }
});

const getToday = () => startOfDay(new Date());

const resolveOutstandingInvoiceStatus = (
  balanceInr: Prisma.Decimal,
  dueDate: Date,
  preferredOpenStatus: 'partially_paid' | 'credit_note_issued' = 'partially_paid'
): 'paid' | 'overdue' | 'partially_paid' | 'credit_note_issued' => {
  if (balanceInr.lte(decimalZero)) {
    return 'paid';
  }

  if (startOfDay(dueDate) < getToday()) {
    return 'overdue';
  }

  return preferredOpenStatus;
};

const resolveCreditNoteDrivenStatus = (balanceInr: Prisma.Decimal, dueDate: Date) =>
  resolveOutstandingInvoiceStatus(balanceInr, dueDate, 'credit_note_issued');

const getInvoiceAgingBucket = (dueDate: Date, today = getToday()) => {
  const normalizedDueDate = startOfDay(dueDate);
  const diffDays = Math.floor((today.getTime() - normalizedDueDate.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return 'current';
  }
  if (diffDays <= 30) {
    return '1_30';
  }
  if (diffDays <= 60) {
    return '31_60';
  }
  if (diffDays <= 90) {
    return '61_90';
  }
  return '90_plus';
};

const openInvoiceStatusesForOverdueRefresh = [
  'approved',
  'dispatched',
  'partially_paid',
  'credit_note_issued',
  'overdue'
] as const;

const refreshOverdueInvoiceStatuses = async (tenantId: string) => {
  await prisma.hireInvoice.updateMany({
    where: {
      tenantId,
      balanceInr: {
        gt: decimalZero
      },
      dueDate: {
        lt: getToday()
      },
      status: {
        in: [...openInvoiceStatusesForOverdueRefresh]
      }
    },
    data: {
      status: 'overdue'
    }
  });
};

const findActorMembershipIdsForInvoice = async (tenantId: string, invoiceId: string) => {
  const events = await prisma.hireActivityEvent.findMany({
    where: {
      tenantId,
      entityType: 'hire_invoice',
      entityId: invoiceId,
      eventType: {
        in: ['hire_invoice_created', 'hire_invoice_approved', 'hire_invoice_dispatched']
      }
    },
    select: {
      eventType: true,
      actorMembershipId: true,
      metadata: true,
      createdAt: true
    },
    orderBy: {
      createdAt: 'asc'
    }
  });

  return new Set(
    events
      .map((event) => {
        if (event.actorMembershipId) {
          return event.actorMembershipId;
        }
        if (
          event.metadata &&
          typeof event.metadata === 'object' &&
          'actor' in event.metadata &&
          event.metadata.actor &&
          typeof event.metadata.actor === 'object' &&
          'membershipId' in event.metadata.actor &&
          typeof (event.metadata.actor as { membershipId?: unknown }).membershipId === 'string'
        ) {
          return (event.metadata.actor as { membershipId: string }).membershipId;
        }
        return null;
      })
      .filter((value): value is string => Boolean(value))
  );
};

const listInvoiceAlertRecipients = async (tenantId: string, clientId: string) => {
  const [tenantAdmins, moduleAssignments, clientRecord] = await Promise.all([
    prisma.membership.findMany({
      where: {
        tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        id: true
      }
    }),
    prisma.moduleRoleAssignment.findMany({
      where: {
        tenantId,
        moduleKey: 'hire',
        status: 'active',
        roleKey: {
          in: ['finance', 'management', 'hire_admin']
        }
      },
      select: {
        membershipId: true
      }
    }),
    prisma.hireClient.findFirst({
      where: {
        tenantId,
        id: clientId
      },
      select: {
        accountOwnerMembershipId: true
      }
    })
  ]);

  return Array.from(
    new Set(
      [
        ...tenantAdmins.map((membership) => membership.id),
        ...moduleAssignments.map((assignment) => assignment.membershipId),
        clientRecord?.accountOwnerMembershipId ?? null
      ].filter((value): value is string => Boolean(value))
    )
  );
};

const sendHireInvoiceAlert = async ({
  tenantId,
  eventType,
  invoice,
  message,
  ctx,
  metadata
}: {
  tenantId: string;
  eventType: string;
  invoice: {
    id: string;
    invoiceNumber: string;
    clientId: string;
    dueDate: Date;
    balanceInr: Prisma.Decimal;
    client: {
      name: string;
      code: string;
    };
  };
  message: string;
  ctx: HireContext;
  metadata: Record<string, unknown>;
}) => {
  const recipientMembershipIds = await listInvoiceAlertRecipients(tenantId, invoice.clientId);

  if (recipientMembershipIds.length === 0) {
    return null;
  }

  try {
    return await notifyEvent({
      tenantId,
      eventType,
      actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      recipientMembershipIds,
      entityType: 'hire_invoice',
      entityId: invoice.id,
      title:
        eventType === 'hire.invoice_due'
          ? `Invoice due today · ${invoice.invoiceNumber}`
          : `Invoice overdue alert · ${invoice.invoiceNumber}`,
      message,
      actionUrl: '/app/hire/finance',
      metadata
    });
  } catch (error) {
    logger.warn({
      service: 'hire-finance',
      message: 'Hire invoice alert notification failed',
      invoiceId: invoice.id,
      eventType,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
    return null;
  }
};

type FeeEventWithInvoiceLines = Prisma.HireFeeEventGetPayload<{
  include: typeof feeEventWithInvoiceInclude;
}>;

const createInvoiceFromFeeEventsTx = async (
  tenantId: string,
  feeEventIds: string[],
  ctx: HireContext,
  client: Prisma.TransactionClient
) => {
  const feeEvents = await client.hireFeeEvent.findMany({
    where: {
      tenantId,
      id: {
        in: feeEventIds
      }
    },
    include: {
      feeType: {
        select: {
          id: true,
          type: true,
          calcRuleRef: true
        }
      },
      client: {
        select: {
          id: true,
          name: true,
          code: true
        }
      },
      placement: {
        select: {
          candidateRequisition: {
            select: {
              candidate: {
                select: {
                  fullName: true
                }
              },
              requisition: {
                select: {
                  requisitionCode: true,
                  positionTitle: true
                }
              }
            }
          }
        }
      },
      conversionEvent: {
        select: {
          id: true
        }
      },
      invoiceLines: {
        select: {
          id: true,
          invoiceId: true
        }
      }
    }
  });

  if (feeEvents.length !== feeEventIds.length) {
    throw new NotFoundError('Hire fee event');
  }

  const duplicateInvoiceLine = feeEvents.find((event) => event.invoiceLines.length > 0);
  if (duplicateInvoiceLine) {
    throw new ConflictError('One of the selected fee events is already attached to an invoice');
  }

  const distinctClientIds = [...new Set(feeEvents.map((event) => event.clientId))];
  if (distinctClientIds.length !== 1) {
    throw new ValidationError('Invoice creation requires fee events from a single client');
  }

  const pendingEventIds = feeEvents.filter((event) => event.status === 'pending').map((event) => event.id);
  if (pendingEventIds.length !== feeEvents.length) {
    throw new ConflictError('Only pending fee events can be invoiced');
  }

  const invoiceDate = new Date();
  const { paymentTermsDays, gstin, taxConfig } = await findTaxConfigForClient(
    tenantId,
    distinctClientIds[0],
    client
  );
  const subtotalInr = feeEvents.reduce(
    (sum, event) => sum.plus(toDecimal(event.computedAmountInr)),
    decimalZero
  );
  const gstRate = taxConfig?.gstRate ? toDecimal(taxConfig.gstRate) : decimalZero;
  const gstAmount = subtotalInr.mul(gstRate).div(100);

  const getFinancialYearRange = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    let startYear = year;
    if (month < 3) {
      startYear = year - 1;
    }
    const startDate = new Date(Date.UTC(startYear, 3, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(startYear + 1, 2, 31, 23, 59, 59, 999));
    return { startDate, endDate };
  };

  const validatePAN = (panVal: string | null): boolean => {
    if (!panVal) return false;
    return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panVal.trim().toUpperCase());
  };

  const extractPANFromGSTIN = (gstinStr: string | null): string | null => {
    if (!gstinStr) return null;
    const trimmed = gstinStr.trim();
    if (trimmed.length !== 15) return null;
    return trimmed.substring(2, 12).toUpperCase();
  };

  const { startDate: fyStart, endDate: fyEnd } = getFinancialYearRange(invoiceDate);

  const pastInvoices = await client.hireInvoice.findMany({
    where: {
      tenantId,
      clientId: distinctClientIds[0],
      status: {
        notIn: ['draft']
      },
      invoiceDate: {
        gte: fyStart,
        lte: fyEnd
      }
    },
    select: {
      subtotalInr: true,
      tdsAmountInr: true
    }
  });

  const pastSubtotalSum = pastInvoices.reduce(
    (sum, inv) => sum.plus(toDecimal(inv.subtotalInr)),
    decimalZero
  );

  const pastTdsSum = pastInvoices.reduce(
    (sum, inv) => sum.plus(toDecimal(inv.tdsAmountInr)),
    decimalZero
  );

  const cumulativeSubtotal = pastSubtotalSum.plus(subtotalInr);
  const threshold = new Prisma.Decimal(30000);

  const pan = extractPANFromGSTIN(gstin);
  const hasValidPan = validatePAN(pan);

  let activeTdsRate = decimalZero;
  if (taxConfig && taxConfig.tdsRate && toDecimal(taxConfig.tdsRate).gt(decimalZero)) {
    activeTdsRate = hasValidPan ? toDecimal(taxConfig.tdsRate) : new Prisma.Decimal(20);
  }

  let tdsAmount = decimalZero;
  if (activeTdsRate.gt(decimalZero)) {
    if (cumulativeSubtotal.gte(threshold)) {
      const cumulativeTds = cumulativeSubtotal.mul(activeTdsRate).div(100);
      tdsAmount = cumulativeTds.minus(pastTdsSum);
      if (tdsAmount.lt(decimalZero)) {
        tdsAmount = decimalZero;
      }
    }
  }

  const gstSplitKind = taxConfig?.gstSplitKind === 'cgst_sgst' ? 'cgst_sgst' : 'igst';
  const cgstInr = gstSplitKind === 'cgst_sgst' ? gstAmount.div(2) : decimalZero;
  const sgstInr = gstSplitKind === 'cgst_sgst' ? gstAmount.div(2) : decimalZero;
  const igstInr = gstSplitKind === 'igst' ? gstAmount : decimalZero;
  const totalInr = subtotalInr.plus(gstAmount).minus(tdsAmount);
  const invoiceNumber = await buildInvoiceNumber(tenantId, invoiceDate, client);

  const invoice = await client.hireInvoice.create({
    data: {
      tenantId,
      clientId: distinctClientIds[0],
      invoiceNumber,
      invoiceDate,
      dueDate: addDays(invoiceDate, paymentTermsDays),
      subtotalInr,
      gstSplitKind,
      cgstInr,
      sgstInr,
      igstInr,
      tdsSection: taxConfig?.tdsSection ?? null,
      tdsAmountInr: tdsAmount,
      totalInr,
      balanceInr: totalInr,
      status: 'draft',
      createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      pdfRef: `tenants/${tenantId}/hire/invoices/${invoiceNumber}.pdf`,
      lines: {
        create: feeEvents.map((event) => ({
          tenantId,
          feeEventId: event.id,
          description: buildInvoiceLineDescription(event),
          amountInr: event.computedAmountInr
        }))
      }
    },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          code: true
        }
      },
      lines: {
        include: {
          feeEvent: {
            include: {
              feeType: {
                select: {
                  id: true,
                  type: true,
                  calcRuleRef: true
                }
              }
            }
          }
        }
      }
    }
  });

  await client.hireFeeEvent.updateMany({
    where: {
      tenantId,
      id: {
        in: feeEventIds
      }
    },
    data: {
      status: 'invoiced'
    }
  });

  return invoice;
};

const getInvoiceActorMetadata = (ctx: HireContext) =>
  ctx.scope === 'tenant'
    ? {
        membershipId: ctx.membershipId,
        displayName: ctx.displayName,
        email: ctx.email
      }
    : {
        membershipId: null,
        displayName: ctx.displayName ?? 'Platform admin',
        email: ctx.email
      };

const findHireInvoiceOrThrow = async (
  tenantId: string,
  invoiceId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) => {
  const invoice = await client.hireInvoice.findFirst({
    where: {
      tenantId,
      id: invoiceId
    },
    include: hireInvoiceInclude
  });

  if (!invoice) {
    throw new NotFoundError('Hire invoice', invoiceId);
  }

  return invoice;
};

export const raiseConversionFeeAndInvoice = async (
  tenantId: string,
  conversionId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  const conversion = await prisma.hireConversionEvent.findFirst({
    where: {
      tenantId,
      id: conversionId
    },
    include: {
      contract: {
        include: {
          client: {
            select: {
              id: true,
              name: true,
              code: true
            }
          },
          placement: {
            select: {
              id: true,
              candidateRequisition: {
                select: {
                  candidate: {
                    select: {
                      fullName: true
                    }
                  },
                  requisition: {
                    select: {
                      requisitionCode: true,
                      positionTitle: true
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!conversion) {
    throw new NotFoundError('Hire conversion', conversionId);
  }

  if (!conversion.withinWindow || !conversion.feeValueComputedInr) {
    return { feeEvent: null, invoice: null };
  }

  const computedAmountInr = conversion.feeValueComputedInr;

  const feeType = await prisma.hireFeeType.findFirst({
    where: {
      tenantId,
      calcRuleRef: 'conversion_fee',
      status: 'active'
    }
  });

  if (!feeType) {
    throw new ValidationError('Active Conversion Fee master is required before conversion can be invoiced');
  }

  const idempotencyKey = `conversion:${conversionId}`;

  const result = await prisma.$transaction(async (tx) => {
    let feeEvent: FeeEventWithInvoiceLines | null = await tx.hireFeeEvent.findFirst({
      where: {
        tenantId,
        idempotencyKey
      },
      include: feeEventWithInvoiceInclude
    });

    if (!feeEvent) {
      feeEvent = await tx.hireFeeEvent.create({
        data: {
          tenantId,
          feeTypeId: feeType.id,
          clientId: conversion.contract.clientId,
          placementId: conversion.contract.placementId,
          contractId: conversion.contract.id,
          conversionEventId: conversion.id,
          sourceTrigger: 'conversion',
          basis:
            conversion.feeBasis === 'percent_annual_ctc'
              ? 'percent_annual_ctc'
              : 'flat',
          computedAmountInr,
          status: 'pending',
          idempotencyKey
        },
        include: feeEventWithInvoiceInclude
      });
    }

    if (!feeEvent) {
      throw new ValidationError('Unable to create or load conversion fee event');
    }

    let invoice = feeEvent.invoiceLines[0]?.invoice ?? null;
    if (!invoice) {
      invoice = await createInvoiceFromFeeEventsTx(tenantId, [feeEvent.id], ctx, tx);
    }

    await tx.hireConversionEvent.update({
      where: {
        id: conversionId
      },
      data: {
        feeEventId: feeEvent.id,
        status: 'invoice_raised'
      }
    });

    return { feeEvent, invoice };
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: conversion.contract.id,
      eventType: 'hire_fee_event_raised',
      metadata: {
        conversionId,
        feeEventId: result.feeEvent.id,
        invoiceId: result.invoice.id,
        amountInr: result.feeEvent.computedAmountInr.toString(),
        feeType: feeType.type
      }
    },
    ctx
  );

  if (!result.feeEvent || !result.invoice) {
    throw new ValidationError('Conversion finance handoff did not complete');
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_invoice',
      entityId: result.invoice.id,
      eventType: 'hire_invoice_created',
      metadata: {
        feeEventIds: [result.feeEvent.id],
        invoiceNumber: result.invoice.invoiceNumber,
        conversionId
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.finance.raise_conversion_fee',
      entityType: 'hire_fee_event',
      entityId: result.feeEvent.id,
      after: {
        conversionId,
        invoiceId: result.invoice.id,
        amountInr: result.feeEvent.computedAmountInr.toString()
      }
    },
    ctx
  );

  return result;
};

export const resolveBillingConfig = async (
  tenantId: string,
  input: {
    clientId: string;
    requisitionId?: string | null;
    contractId?: string | null;
  },
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  const clientRecord = await prisma.hireClient.findFirst({
    where: {
      tenantId,
      id: input.clientId
    },
    select: {
      id: true,
      billingConfig: {
        select: {
          defaultCommercialModel: true,
          defaultRateBasis: true,
          defaultRateValue: true,
          paymentTermsDays: true,
          replacementGuaranteeDays: true,
          overheadPercent: true,
          gstin: true,
          conversionDefaultEligible: true,
          conversionDefaultWindowBasis: true,
          conversionDefaultWindowDays: true,
          conversionDefaultFeeBasis: true,
          conversionDefaultFeeValue: true
        }
      }
    }
  });

  if (!clientRecord) {
    throw new NotFoundError('Hire client', input.clientId);
  }

  const requisition =
    input.requisitionId
      ? await prisma.hireRequisition.findFirst({
          where: {
            tenantId,
            id: input.requisitionId,
            clientId: input.clientId
          },
          select: {
            id: true,
            commercialModel: true,
            rateBasis: true,
            rateValue: true,
            paymentTermsDays: true,
            replacementGuaranteeDays: true,
            overheadPercent: true,
            billingGstin: true,
            conversionFeeEligible: true,
            conversionWindowBasis: true,
            conversionWindowDays: true,
            conversionFeeBasis: true,
            conversionFeeValue: true
          }
        })
      : null;

  if (input.requisitionId && !requisition) {
    throw new NotFoundError('Hire requisition', input.requisitionId);
  }

  const contract =
    input.contractId
      ? await prisma.hireContract.findFirst({
          where: {
            tenantId,
            id: input.contractId,
            clientId: input.clientId
          },
          select: {
            id: true,
            clientBillingRateMonthlyInr: true,
            overheadPercent: true,
            billingCycleDay: true,
            conversionEligible: true,
            windowBasis: true,
            windowDays: true,
            feeBasis: true,
            feeValue: true,
            placement: {
              select: {
                candidateRequisition: {
                  select: {
                    requisitionId: true
                  }
                }
              }
            }
          }
        })
      : null;

  if (input.contractId && !contract) {
    throw new NotFoundError('Hire contract', input.contractId);
  }

  const billingConfig = clientRecord.billingConfig;
  if (!billingConfig) {
    throw new ValidationError('Client billing configuration is required before fee events can be calculated');
  }

  return {
    clientId: input.clientId,
    commercialModel:
      requisition?.commercialModel ?? billingConfig.defaultCommercialModel,
    rateBasis:
      contract?.clientBillingRateMonthlyInr !== null && contract?.clientBillingRateMonthlyInr !== undefined
        ? requisition?.rateBasis ?? billingConfig.defaultRateBasis
        : requisition?.rateBasis ?? billingConfig.defaultRateBasis,
    rateValue:
      contract?.clientBillingRateMonthlyInr ??
      requisition?.rateValue ??
      billingConfig.defaultRateValue,
    paymentTermsDays: requisition?.paymentTermsDays ?? billingConfig.paymentTermsDays,
    replacementGuaranteeDays:
      requisition?.replacementGuaranteeDays ?? billingConfig.replacementGuaranteeDays,
    overheadPercent:
      contract?.overheadPercent ?? requisition?.overheadPercent ?? billingConfig.overheadPercent,
    billingGstin: requisition?.billingGstin ?? billingConfig.gstin ?? null,
    conversionFeeEligible:
      contract?.conversionEligible ?? requisition?.conversionFeeEligible ?? billingConfig.conversionDefaultEligible,
    conversionWindowBasis:
      contract?.windowBasis ?? requisition?.conversionWindowBasis ?? billingConfig.conversionDefaultWindowBasis,
    conversionWindowDays:
      contract?.windowDays ?? requisition?.conversionWindowDays ?? billingConfig.conversionDefaultWindowDays,
    conversionFeeBasis:
      contract?.feeBasis ?? requisition?.conversionFeeBasis ?? billingConfig.conversionDefaultFeeBasis,
    conversionFeeValue:
      contract?.feeValue ?? requisition?.conversionFeeValue ?? billingConfig.conversionDefaultFeeValue
  } satisfies ResolvedBillingConfig;
};

export const raisePlacementFeeEvent = async (
  tenantId: string,
  placementId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  const placement = await prisma.hirePlacement.findFirst({
    where: {
      tenantId,
      id: placementId
    },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          code: true
        }
      },
      candidateRequisition: {
        select: {
          requisitionId: true,
          requisition: {
            select: {
              id: true,
              requisitionCode: true,
              positionTitle: true,
              commercialModel: true
            }
          }
        }
      },
      offer: {
        select: {
          id: true,
          candidateAnnualCtcInr: true,
          candidateCompMonthlyInr: true
        }
      }
    }
  });

  if (!placement) {
    throw new NotFoundError('Hire placement', placementId);
  }

  if (placement.placementType !== 'commission_placement') {
    return { feeEvent: null };
  }

  const billingConfig = await resolveBillingConfig(
    tenantId,
    {
      clientId: placement.clientId,
      requisitionId: placement.candidateRequisition.requisitionId
    },
    ctx
  );

  const feeType = await getActiveFeeTypeOrThrow(tenantId, 'placement_fee');
  const computedAmountInr = resolveRateAmountOrThrow(
    billingConfig,
    resolveOfferAnnualCtcForBilling(placement.offer),
    'Placement fee'
  );
  const idempotencyKey = `placement:${placement.id}`;
  const existingFeeEvent = await prisma.hireFeeEvent.findFirst({
    where: {
      tenantId,
      idempotencyKey
    },
    select: {
      id: true
    }
  });

  const feeEvent = await prisma.hireFeeEvent.upsert({
    where: {
      tenantId_idempotencyKey: {
        tenantId,
        idempotencyKey
      }
    },
    update: {},
    create: {
      tenantId,
      feeTypeId: feeType.id,
      clientId: placement.clientId,
      placementId: placement.id,
      sourceTrigger: 'joining',
      basis:
        billingConfig.rateBasis === 'percent_annual_ctc' ? 'percent_annual_ctc' : 'flat',
      computedAmountInr,
      status: 'pending',
      idempotencyKey
    },
    include: {
      feeType: {
        select: {
          id: true,
          type: true,
          calcRuleRef: true
        }
      }
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_placement',
      entityId: placement.id,
      eventType: 'hire_fee_event_raised',
      metadata: {
        feeEventId: feeEvent.id,
        feeType: feeEvent.feeType.type,
        amountInr: feeEvent.computedAmountInr.toString(),
        sourceTrigger: feeEvent.sourceTrigger
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.finance.raise_placement_fee',
      entityType: 'hire_fee_event',
      entityId: feeEvent.id,
      after: {
        placementId: placement.id,
        feeType: feeEvent.feeType.type,
        amountInr: feeEvent.computedAmountInr.toString()
      }
    },
    ctx
  );

  return { feeEvent, created: !existingFeeEvent };
};

export const recoverCommissionPlacementFeeEvent = async (
  tenantId: string,
  placementId: string
) => {
  try {
    return await raisePlacementFeeEvent(
      tenantId,
      placementId,
      INTERNAL_HIRE_FINANCE_SCHEDULER_CONTEXT
    );
  } catch (error) {
    logger.warn({
      service: 'hire-finance',
      message: 'Automatic commission placement fee recovery failed',
      tenantId,
      placementId,
      error: error instanceof Error ? error.message : 'Unknown recovery error'
    });
    return { feeEvent: null, created: false, recovered: false as const };
  }
};

export const backfillCommissionPlacementFees = async (
  tenantId: string,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);

  const placements = await prisma.hirePlacement.findMany({
    where: {
      tenantId,
      placementType: 'commission_placement',
      status: 'active'
    },
    select: {
      id: true
    },
    orderBy: {
      createdAt: 'asc'
    }
  });

  const summary = {
    processedPlacements: placements.length,
    createdFeeEvents: 0,
    reusedFeeEvents: 0
  };

  for (const placement of placements) {
    const result = await raisePlacementFeeEvent(tenantId, placement.id, ctx);
    if (result.feeEvent) {
      if (result.created) {
        summary.createdFeeEvents += 1;
      } else {
        summary.reusedFeeEvents += 1;
      }
    }
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_finance',
      entityId: 'commission-placement-fee-backfill',
      eventType: 'hire_commission_fee_backfill_run',
      metadata: summary
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.finance.backfill_commission_placement_fees',
      entityType: 'hire_finance',
      entityId: 'commission-placement-fee-backfill',
      after: summary
    },
    ctx
  );

  return { summary };
};

export const backfillReplacementGuaranteeCredits = async (
  tenantId: string,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);

  const placements = await prisma.hirePlacement.findMany({
    where: {
      tenantId,
      offboarding: {
        replacementGuaranteeOutcome: 'replacement_due',
        status: 'completed'
      }
    },
    select: {
      id: true
    },
    orderBy: {
      createdAt: 'asc'
    }
  });

  const summary = {
    processedPlacements: placements.length,
    createdFeeEvents: 0,
    reusedFeeEvents: 0
  };

  for (const placement of placements) {
    const result = await raiseReplacementGuaranteeCredit(tenantId, placement.id, ctx);
    if (result.feeEvent) {
      if (result.created) {
        summary.createdFeeEvents += 1;
      } else {
        summary.reusedFeeEvents += 1;
      }
    }
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_finance',
      entityId: 'replacement-guarantee-credit-backfill',
      eventType: 'hire_replacement_credit_backfill_run',
      metadata: summary
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.finance.backfill_replacement_guarantee_credits',
      entityType: 'hire_finance',
      entityId: 'replacement-guarantee-credit-backfill',
      after: summary
    },
    ctx
  );

  return { summary };
};

const raiseRecurringContractFeeEvent = async (
  tenantId: string,
  contractId: string,
  periodStart: Date,
  periodEnd: Date,
  ctx: HireContext
) => {
  const contract = await prisma.hireContract.findFirst({
    where: {
      tenantId,
      id: contractId
    },
    include: {
      placement: {
        select: {
          id: true,
          placementDate: true,
          status: true,
          clientId: true,
          placementType: true,
          candidateRequisition: {
            select: {
              requisitionId: true,
              requisition: {
                select: {
                  id: true,
                  commercialModel: true,
                  rateBasis: true,
                  rateValue: true
                }
              }
            }
          }
        }
      },
      currentTerm: {
        select: {
          id: true,
          startDate: true,
          endDate: true
        }
      }
    }
  });

  if (!contract) {
    throw new NotFoundError('Hire contract', contractId);
  }

  if (contract.status === 'on_hold') {
    return { feeEvent: null, skipped: 'on_hold' as const };
  }

  if (!['active', 'extended'].includes(contract.status)) {
    return { feeEvent: null, skipped: 'inactive' as const };
  }

  const termStart = contract.currentTerm?.startDate ?? contract.placement.placementDate;
  const termEnd = contract.lastWorkingDay ?? contract.currentTerm?.endDate ?? null;
  const effectiveStart = maxDate(startOfDay(periodStart), startOfDay(termStart));
  const effectiveEnd = termEnd ? minDate(startOfDay(periodEnd), startOfDay(termEnd)) : startOfDay(periodEnd);

  if (effectiveEnd < effectiveStart) {
    return { feeEvent: null, skipped: 'out_of_period' as const };
  }

  const billingConfig = await resolveBillingConfig(
    tenantId,
    {
      clientId: contract.clientId,
      requisitionId: contract.placement.candidateRequisition.requisitionId,
      contractId: contract.id
    },
    ctx
  );

  const daysInPeriod = daysInclusive(periodStart, periodEnd);
  const activeDays = daysInclusive(effectiveStart, effectiveEnd);
  const isManagementFee = contract.placement.placementType === 'management_fee';
  const feeType = await getActiveFeeTypeOrThrow(
    tenantId,
    isManagementFee ? 'management_fee' : 'monthly_margin'
  );

  const computedAmountInr =
    billingConfig.rateBasis === 'fixed_per_resource' || isManagementFee
      ? resolveRateAmountOrThrow(billingConfig, null, isManagementFee ? 'Management fee' : 'Recurring fee')
          .mul(activeDays)
          .div(daysInPeriod)
      : computeMonthlyMarginAmount({
          clientBillingRateMonthlyInr: contract.clientBillingRateMonthlyInr,
          candidateCostMonthlyInr: contract.candidateCostMonthlyInr,
          overheadPercent: billingConfig.overheadPercent,
          activeDays,
          daysInPeriod
        });

  const idempotencyKey = `${isManagementFee ? 'management' : 'billing-cycle'}:${contract.id}:${periodStart.toISOString().slice(0, 10)}`;
  const existingFeeEvent = await prisma.hireFeeEvent.findFirst({
    where: {
      tenantId,
      idempotencyKey
    },
    select: {
      id: true
    }
  });

  const feeEvent = await prisma.hireFeeEvent.upsert({
    where: {
      tenantId_idempotencyKey: {
        tenantId,
        idempotencyKey
      }
    },
    update: {},
    create: {
      tenantId,
      feeTypeId: feeType.id,
      clientId: contract.clientId,
      placementId: contract.placementId,
      contractId: contract.id,
      sourceTrigger: 'billing_cycle',
      periodStart,
      periodEnd,
      basis:
        billingConfig.rateBasis === 'fixed_per_resource' || isManagementFee
          ? 'fixed_per_resource'
          : 'margin',
      computedAmountInr,
      status: 'pending',
      idempotencyKey
    },
    include: {
      feeType: {
        select: {
          id: true,
          type: true
        }
      }
    }
  });

  return { feeEvent, skipped: null, created: !existingFeeEvent };
};

export const raiseManagementFeeEvent = async (
  tenantId: string,
  placementId: string,
  periodStart: Date,
  periodEnd: Date,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  const placement = await prisma.hirePlacement.findFirst({
    where: {
      tenantId,
      id: placementId
    },
    include: {
      candidateRequisition: {
        select: {
          requisitionId: true,
          requisition: {
            select: {
              id: true,
              commercialModel: true,
              rateBasis: true,
              rateValue: true
            }
          }
        }
      }
    }
  });

  if (!placement) {
    throw new NotFoundError('Hire placement', placementId);
  }

  if (placement.placementType !== 'management_fee') {
    return { feeEvent: null, skipped: 'not_management_fee', created: false };
  }

  if (placement.status !== 'active') {
    return { feeEvent: null, skipped: 'inactive', created: false };
  }

  const effectiveStart = maxDate(startOfDay(periodStart), startOfDay(placement.placementDate));
  const effectiveEnd = startOfDay(periodEnd);

  if (effectiveEnd < effectiveStart) {
    return { feeEvent: null, skipped: 'out_of_period', created: false };
  }

  const billingConfig = await resolveBillingConfig(
    tenantId,
    {
      clientId: placement.clientId,
      requisitionId: placement.candidateRequisition.requisitionId
    },
    ctx
  );

  const daysInPeriod = daysInclusive(periodStart, periodEnd);
  const activeDays = daysInclusive(effectiveStart, effectiveEnd);
  const feeType = await getActiveFeeTypeOrThrow(tenantId, 'management_fee');
  const computedAmountInr = resolveRateAmountOrThrow(billingConfig, null, 'Management fee')
    .mul(activeDays)
    .div(daysInPeriod);
  const idempotencyKey = `management:${placement.id}:${periodStart.toISOString().slice(0, 10)}`;
  const existingFeeEvent = await prisma.hireFeeEvent.findFirst({
    where: {
      tenantId,
      idempotencyKey
    },
    select: {
      id: true
    }
  });

  const feeEvent = await prisma.hireFeeEvent.upsert({
    where: {
      tenantId_idempotencyKey: {
        tenantId,
        idempotencyKey
      }
    },
    update: {},
    create: {
      tenantId,
      feeTypeId: feeType.id,
      clientId: placement.clientId,
      placementId: placement.id,
      contractId: null,
      sourceTrigger: 'billing_cycle',
      periodStart,
      periodEnd,
      basis: billingConfig.rateBasis === 'fixed_per_resource' ? 'fixed_per_resource' : 'flat',
      computedAmountInr,
      status: 'pending',
      idempotencyKey
    },
    include: {
      feeType: {
        select: {
          id: true,
          type: true
        }
      }
    }
  });

  return { feeEvent, skipped: null, created: !existingFeeEvent };
};

export const raiseReplacementGuaranteeCredit = async (
  tenantId: string,
  placementId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  const placement = await prisma.hirePlacement.findFirst({
    where: {
      tenantId,
      id: placementId
    },
    include: {
      candidateRequisition: {
        select: {
          requisitionId: true,
          requisition: {
            select: {
              id: true,
              commercialModel: true,
              rateBasis: true,
              rateValue: true
            }
          }
        }
      },
      offer: {
        select: {
          candidateAnnualCtcInr: true,
          candidateCompMonthlyInr: true
        }
      },
      contract: {
        select: {
          id: true
        }
      },
      offboarding: {
        select: {
          id: true,
          replacementGuaranteeOutcome: true
        }
      }
    }
  });

  if (!placement) {
    throw new NotFoundError('Hire placement', placementId);
  }

  if (placement.offboarding?.replacementGuaranteeOutcome !== 'replacement_due') {
    return { feeEvent: null };
  }

  const billingConfig = await resolveBillingConfig(
    tenantId,
    {
      clientId: placement.clientId,
      requisitionId: placement.candidateRequisition.requisitionId
    },
    ctx
  );

  const feeType = await getActiveFeeTypeOrThrow(tenantId, 'replacement_guarantee_credit');
  const positiveAmount =
    isRecurringMarginRateBasis(billingConfig.rateBasis)
      ? decimalZero
      : resolveRateAmountOrThrow(
          billingConfig,
          resolveOfferAnnualCtcForBilling(placement.offer),
          'Replacement guarantee credit'
        );
  const computedAmountInr = positiveAmount.mul(-1);
  const idempotencyKey = `replacement:${placement.id}`;
  const existingFeeEvent = await prisma.hireFeeEvent.findFirst({
    where: {
      tenantId,
      idempotencyKey
    },
    select: {
      id: true
    }
  });

  const feeEvent = await prisma.hireFeeEvent.upsert({
    where: {
      tenantId_idempotencyKey: {
        tenantId,
        idempotencyKey
      }
    },
    update: {},
    create: {
      tenantId,
      feeTypeId: feeType.id,
      clientId: placement.clientId,
      placementId: placement.id,
      contractId: placement.contract?.id ?? null,
      sourceTrigger: 'exit',
      basis:
        billingConfig.rateBasis === 'percent_annual_ctc'
          ? 'percent_annual_ctc'
          : billingConfig.rateBasis === 'fixed_per_resource'
            ? 'fixed_per_resource'
            : 'flat',
      computedAmountInr,
      status: 'credited',
      idempotencyKey
    },
    include: {
      feeType: {
        select: {
          id: true,
          type: true
        }
      }
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_placement',
      entityId: placement.id,
      eventType: 'hire_fee_event_raised',
      metadata: {
        feeEventId: feeEvent.id,
        feeType: feeEvent.feeType.type,
        amountInr: feeEvent.computedAmountInr.toString(),
        sourceTrigger: feeEvent.sourceTrigger
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.finance.raise_replacement_credit',
      entityType: 'hire_fee_event',
      entityId: feeEvent.id,
      after: {
        placementId: placement.id,
        amountInr: feeEvent.computedAmountInr.toString()
      }
    },
    ctx
  );

  return { feeEvent, created: !existingFeeEvent };
};

export const runHireBillingCycle = async (
  tenantId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = runBillingCycleSchema.parse(input);
  const asOfDate = payload.asOfDate ?? new Date();
  const periodStart = startOfMonth(asOfDate);
  const periodEnd = endOfMonth(asOfDate);

  const contracts = await prisma.hireContract.findMany({
    where: {
      tenantId,
      status: {
        in: ['active', 'extended', 'on_hold']
      }
    },
    select: {
      id: true
    },
    orderBy: {
      createdAt: 'asc'
    }
  });

  const managementPlacements = await prisma.hirePlacement.findMany({
    where: {
      tenantId,
      placementType: 'management_fee',
      status: 'active'
    },
    select: {
      id: true
    },
    orderBy: {
      createdAt: 'asc'
    }
  });

  const summary = {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    processedContracts: contracts.length,
    processedManagementPlacements: managementPlacements.length,
    createdFeeEvents: 0,
    reusedFeeEvents: 0,
    skippedOnHold: 0,
    skippedInactive: 0,
    skippedOutOfPeriod: 0
  };

  for (const contract of contracts) {
    const result = await raiseRecurringContractFeeEvent(
      tenantId,
      contract.id,
      periodStart,
      periodEnd,
      ctx
    );

    if (result.feeEvent) {
      if (result.created) {
        summary.createdFeeEvents += 1;
      } else {
        summary.reusedFeeEvents += 1;
      }
      continue;
    }

    if (result.skipped === 'on_hold') {
      summary.skippedOnHold += 1;
    } else if (result.skipped === 'inactive') {
      summary.skippedInactive += 1;
    } else if (result.skipped === 'out_of_period') {
      summary.skippedOutOfPeriod += 1;
    }
  }

  for (const placement of managementPlacements) {
    const result = await raiseManagementFeeEvent(
      tenantId,
      placement.id,
      periodStart,
      periodEnd,
      ctx
    );

    if (result.feeEvent) {
      if (result.created) {
        summary.createdFeeEvents += 1;
      } else {
        summary.reusedFeeEvents += 1;
      }
      continue;
    }

    if (result.skipped === 'inactive') {
      summary.skippedInactive += 1;
    } else if (result.skipped === 'out_of_period') {
      summary.skippedOutOfPeriod += 1;
    }
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_finance',
      entityId: `${periodStart.toISOString().slice(0, 10)}:${periodEnd.toISOString().slice(0, 10)}`,
      eventType: 'hire_billing_cycle_run',
      metadata: summary
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.finance.run_billing_cycle',
      entityType: 'hire_finance',
      entityId: `${periodStart.toISOString().slice(0, 10)}:${periodEnd.toISOString().slice(0, 10)}`,
      after: summary
    },
    ctx
  );

  return { summary };
};

export const listHireFeeEvents = async (
  tenantId: string,
  ctx: HireContext,
  filters: {
    status?: string;
    clientId?: string;
  } = {}
) => {
  await ensureFinanceAccess(tenantId, ctx);

  const feeEvents = await prisma.hireFeeEvent.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status as Prisma.EnumHireFeeEventStatusFilter } : {}),
      ...(filters.clientId ? { clientId: filters.clientId } : {})
    },
    include: {
      feeType: {
        select: {
          id: true,
          type: true,
          calcRuleRef: true
        }
      },
      client: {
        select: {
          id: true,
          name: true,
          code: true
        }
      },
      placement: {
        select: {
          id: true,
          candidateRequisition: {
            select: {
              candidate: {
                select: {
                  fullName: true
                }
              },
              requisition: {
                select: {
                  requisitionCode: true,
                  positionTitle: true
                }
              }
            }
          }
        }
      },
      invoiceLines: {
        select: {
          id: true,
          invoiceId: true
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  return { feeEvents };
};

export const listHireInvoices = async (
  tenantId: string,
  ctx: HireContext,
  filters: {
    status?: string;
    clientId?: string;
  } = {}
) => {
  await ensureFinanceAccess(tenantId, ctx);
  await refreshOverdueInvoiceStatuses(tenantId);

  const invoices = await prisma.hireInvoice.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status as Prisma.EnumHireInvoiceStatusFilter } : {}),
      ...(filters.clientId ? { clientId: filters.clientId } : {})
    },
    include: hireInvoiceInclude,
    orderBy: {
      createdAt: 'desc'
    }
  });

  return { invoices };
};

export const getHireInvoice = async (
  tenantId: string,
  invoiceId: string,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  await refreshOverdueInvoiceStatuses(tenantId);
  const invoice = await findHireInvoiceOrThrow(tenantId, invoiceId);

  return { invoice };
};

export const updateHireInvoiceLine = async (
  tenantId: string,
  invoiceId: string,
  lineId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = updateInvoiceLineSchema.parse(input);
  const invoice = await findHireInvoiceOrThrow(tenantId, invoiceId);

  if (invoice.status !== 'draft') {
    throw new ConflictError('Invoice work details can only be edited while the invoice is a draft');
  }

  const line = await prisma.hireInvoiceLine.findFirst({ where: { id: lineId, tenantId, invoiceId } });
  if (!line) throw new NotFoundError('Hire invoice line', lineId);

  await prisma.hireInvoiceLine.update({
    where: { id: line.id },
    data: {
      workStartDate: payload.workStartDate ?? null,
      workEndDate: payload.workEndDate ?? null,
      workingDays: payload.workingDays === null || payload.workingDays === undefined ? null : new Prisma.Decimal(payload.workingDays)
    } as never
  });

  await recordHireActivity({
    tenantId,
    entityType: 'hire_invoice',
    entityId: invoiceId,
    eventType: 'hire_invoice_line_work_details_updated',
    metadata: { invoiceNumber: invoice.invoiceNumber, invoiceLineId: lineId, ...payload }
  }, ctx);

  return { invoice: await findHireInvoiceOrThrow(tenantId, invoiceId) };
};

export const createHireInvoiceFromFeeEvents = async (
  tenantId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = createInvoiceSchema.parse(input);

  const invoice = await prisma.$transaction((tx) =>
    createInvoiceFromFeeEventsTx(tenantId, payload.feeEventIds, ctx, tx)
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_invoice',
      entityId: invoice.id,
      eventType: 'hire_invoice_created',
      metadata: {
        invoiceNumber: invoice.invoiceNumber,
        feeEventIds: payload.feeEventIds,
        pdfRef: invoice.pdfRef
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.invoice.create',
      entityType: 'hire_invoice',
      entityId: invoice.id,
      after: {
        invoiceNumber: invoice.invoiceNumber,
        feeEventIds: payload.feeEventIds,
        pdfRef: invoice.pdfRef
      }
    },
    ctx
  );

  return { invoice };
};

export const approveHireInvoice = async (
  tenantId: string,
  invoiceId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = invoiceActionSchema.parse(input);
  const invoice = await findHireInvoiceOrThrow(tenantId, invoiceId);

  if (invoice.status !== 'draft') {
    throw new ConflictError('Only draft invoices can be approved');
  }

  const capabilities = await resolveHireCapabilities(ctx);
  const bypassSameActorRestriction =
    capabilities.isTenantAdmin ||
    capabilities.roles.includes('hr_manager') ||
    capabilities.roles.includes('finance');

  if (!bypassSameActorRestriction && ctx.scope === 'tenant' && invoice.createdByMembershipId === ctx.membershipId) {
    throw new ConflictError('Invoice creator cannot approve the same invoice');
  }

  const updated = await prisma.hireInvoice.update({
    where: { id: invoiceId },
    data: {
      status: 'approved',
      approvedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
    },
    include: hireInvoiceInclude
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_invoice',
      entityId: updated.id,
      eventType: 'hire_invoice_approved',
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        remarks: payload.remarks,
        actor: getInvoiceActorMetadata(ctx)
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.invoice.approve',
      entityType: 'hire_invoice',
      entityId: updated.id,
      before: {
        status: invoice.status,
        approvedByMembershipId: invoice.approvedByMembershipId
      },
      after: {
        status: updated.status,
        approvedByMembershipId: updated.approvedByMembershipId
      },
      metadata: {
        remarks: payload.remarks,
        actor: getInvoiceActorMetadata(ctx)
      }
    },
    ctx
  );

  return { invoice: updated };
};

export const dispatchHireInvoice = async (
  tenantId: string,
  invoiceId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = invoiceActionSchema.parse(input);
  const invoice = await findHireInvoiceOrThrow(tenantId, invoiceId);

  if (invoice.status !== 'approved') {
    throw new ConflictError('Only approved invoices can be dispatched');
  }

  const capabilities = await resolveHireCapabilities(ctx);
  const bypassSameActorRestriction =
    capabilities.isTenantAdmin ||
    capabilities.roles.includes('hr_manager') ||
    capabilities.roles.includes('finance');

  if (!bypassSameActorRestriction && ctx.scope === 'tenant' && invoice.createdByMembershipId === ctx.membershipId) {
    throw new ConflictError('Invoice creator cannot dispatch the same invoice');
  }

  const updated = await prisma.hireInvoice.update({
    where: { id: invoiceId },
    data: {
      status: 'dispatched',
      dispatchedAt: new Date()
    },
    include: hireInvoiceInclude
  });

  const primaryContact = (updated.client as { contacts?: Array<{ email: string; name?: string }> }).contacts?.[0] ?? null;
  const recipientEmail = primaryContact?.email;

  if (recipientEmail) {
    try {
      const subject = `Invoice ${updated.invoiceNumber} from SaasHRMS`;
      const appUrl = payload.origin || getEnv().APP_URL || 'http://localhost:3000';
      const bodyHtml = `
        <p>Dear ${primaryContact.name || 'Client'},</p>
        <p>We are pleased to share invoice <strong>${updated.invoiceNumber}</strong> for your review.</p>
        <p><strong>Invoice Details:</strong></p>
        <ul>
          <li>Invoice Date: ${updated.invoiceDate.toLocaleDateString('en-IN')}</li>
          <li>Due Date: ${updated.dueDate.toLocaleDateString('en-IN')}</li>
          <li>Amount Due: INR ${updated.totalInr.toString()}</li>
        </ul>
        <p>You can view and download your full PDF invoice directly using the following link:</p>
        <p><a href="${appUrl}/public/invoices/${updated.id}" style="display: inline-block; padding: 10px 18px; font-size: 14px; font-weight: bold; color: #ffffff; background-color: #4f46e5; border-radius: 6px; text-decoration: none;">View & Download Invoice</a></p>
        <p>Best regards,<br/>Finance Team</p>
      `;

      await sendEmailJsTemplate({
        toEmail: recipientEmail,
        subject,
        bodyHtml
      });

      logger.info({
        service: 'hire-finance',
        message: `EmailJS invoice dispatch sent to primary contact ${recipientEmail}`,
        invoiceId,
        invoiceNumber: updated.invoiceNumber
      });
    } catch (emailError) {
      logger.warn({
        service: 'hire-finance',
        message: 'Failed to send dispatch email through EmailJS',
        error: emailError instanceof Error ? emailError.message : String(emailError),
        invoiceId
      });
    }
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_invoice',
      entityId: updated.id,
      eventType: 'hire_invoice_dispatched',
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        dispatchedAt: updated.dispatchedAt?.toISOString() ?? null,
        remarks: payload.remarks,
        actor: getInvoiceActorMetadata(ctx)
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.invoice.dispatch',
      entityType: 'hire_invoice',
      entityId: updated.id,
      before: {
        status: invoice.status,
        dispatchedAt: invoice.dispatchedAt?.toISOString() ?? null
      },
      after: {
        status: updated.status,
        dispatchedAt: updated.dispatchedAt?.toISOString() ?? null
      },
      metadata: {
        remarks: payload.remarks,
        actor: getInvoiceActorMetadata(ctx)
      }
    },
    ctx
  );

  return { invoice: updated };
};

export const listHireFinanceReferenceData = async (tenantId: string, ctx: HireContext) => {
  await ensureFinanceAccess(tenantId, ctx);

  const paymentModes = await prisma.hirePaymentMode.findMany({
    where: {
      tenantId,
      status: 'active'
    },
    select: {
      id: true,
      mode: true
    },
    orderBy: {
      mode: 'asc'
    }
  });

  const capabilities = await resolveHireCapabilities(ctx);
  const bypassSameActorRestriction =
    capabilities.isTenantAdmin ||
    capabilities.roles.includes('hr_manager') ||
    capabilities.roles.includes('finance');

  return { paymentModes, bypassSameActorRestriction };
};

export const recordHirePayment = async (
  tenantId: string,
  invoiceId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = recordPaymentSchema.parse(input);
  const invoice = await findHireInvoiceOrThrow(tenantId, invoiceId);

  if (invoice.status === 'draft') {
    throw new ConflictError('Approve and dispatch the invoice before recording payments');
  }

  if (invoice.status === 'paid') {
    throw new ConflictError('This invoice is already fully paid');
  }

  const capabilities = await resolveHireCapabilities(ctx);
  const bypassSameActorRestriction =
    capabilities.isTenantAdmin ||
    capabilities.roles.includes('hr_manager') ||
    capabilities.roles.includes('finance');

  if (!bypassSameActorRestriction && ctx.scope === 'tenant') {
    const lifecycleActorMembershipIds = await findActorMembershipIdsForInvoice(tenantId, invoiceId);
    if (lifecycleActorMembershipIds.has(ctx.membershipId)) {
      throw new ConflictError(
        'The same actor cannot create, approve, dispatch, and record payment on the same invoice'
      );
    }
  }

  const paymentMode = await prisma.hirePaymentMode.findFirst({
    where: {
      tenantId,
      id: payload.paymentModeId,
      status: 'active'
    },
    select: {
      id: true,
      mode: true
    }
  });

  if (!paymentMode) {
    throw new NotFoundError('Hire payment mode', payload.paymentModeId);
  }

  const amountInr = toDecimal(payload.amountInr);
  const currentBalance = toDecimal(invoice.balanceInr);

  if (amountInr.gt(currentBalance)) {
    throw new ValidationError('Payment amount cannot exceed the invoice balance');
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hirePayment.create({
      data: {
        tenantId,
        invoiceId,
        paymentModeId: paymentMode.id,
        amountInr,
        paymentDate: payload.paymentDate,
        reference: payload.reference,
        tdsWithheldInr: toDecimal(payload.tdsWithheldInr),
        recordedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
      }
    });

    const newBalance = currentBalance.minus(amountInr);

    return tx.hireInvoice.update({
      where: {
        id: invoiceId
      },
      data: {
        balanceInr: newBalance,
        status: resolveOutstandingInvoiceStatus(newBalance, invoice.dueDate)
      },
      include: hireInvoiceInclude
    });
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_invoice',
      entityId: updated.id,
      eventType: 'hire_payment_recorded',
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        paymentMode: paymentMode.mode,
        amountInr: amountInr.toString(),
        tdsWithheldInr: String(payload.tdsWithheldInr ?? 0),
        paymentDate: payload.paymentDate.toISOString(),
        reference: payload.reference,
        remarks: payload.remarks,
        actor: getInvoiceActorMetadata(ctx)
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.invoice.record_payment',
      entityType: 'hire_invoice',
      entityId: updated.id,
      before: {
        balanceInr: invoice.balanceInr.toString(),
        status: invoice.status
      },
      after: {
        balanceInr: updated.balanceInr.toString(),
        status: updated.status
      },
      metadata: {
        paymentModeId: paymentMode.id,
        paymentMode: paymentMode.mode,
        amountInr: amountInr.toString(),
        tdsWithheldInr: String(payload.tdsWithheldInr ?? 0),
        paymentDate: payload.paymentDate.toISOString(),
        reference: payload.reference,
        remarks: payload.remarks
      }
    },
    ctx
  );

  return { invoice: updated };
};

export const issueHireCreditNote = async (
  tenantId: string,
  invoiceId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureFinanceAccess(tenantId, ctx);
  const payload = creditNoteSchema.parse(input);
  const invoice = await findHireInvoiceOrThrow(tenantId, invoiceId);

  if (invoice.status === 'draft') {
    throw new ConflictError('Draft invoices cannot receive a credit note');
  }

  const amountInr = toDecimal(payload.amountInr);
  const currentBalance = toDecimal(invoice.balanceInr);
  const totalInr = toDecimal(invoice.totalInr);

  let settlementType = 'store_credit';
  try {
    const parsedReason = JSON.parse(payload.reason);
    if (parsedReason && typeof parsedReason === 'object' && 'settlementType' in parsedReason) {
      settlementType = String(parsedReason.settlementType);
    }
  } catch {
    // Fallback if not JSON
  }

  if (settlementType === 'store_credit') {
    if (amountInr.gt(currentBalance)) {
      throw new ValidationError(`Store credit amount cannot exceed the pending invoice balance of INR ${currentBalance.toString()}`);
    }
  } else {
    const existingCreditsSum = invoice.creditNotes.reduce(
      (sum, note) => sum.plus(toDecimal(note.amountInr)),
      toDecimal(0)
    );
    const maxAllowedCredit = totalInr.minus(existingCreditsSum);
    if (amountInr.gt(maxAllowedCredit)) {
      throw new ValidationError(`Direct refund amount cannot exceed the remaining invoice limit of INR ${maxAllowedCredit.toString()}`);
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hireCreditNote.create({
      data: {
        tenantId,
        clientId: invoice.clientId,
        originalInvoiceId: invoiceId,
        reason: payload.reason,
        amountInr,
        createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
      }
    });

    const newBalance = currentBalance.minus(amountInr);

    const totalCreditsSum = invoice.creditNotes
      .reduce((sum, note) => sum.plus(toDecimal(note.amountInr)), toDecimal(0))
      .plus(amountInr);
    const isFullyCredited = totalCreditsSum.gte(totalInr);
    const finalStatus = isFullyCredited ? 'credit_note_issued' : resolveCreditNoteDrivenStatus(newBalance, invoice.dueDate);

    return tx.hireInvoice.update({
      where: {
        id: invoiceId
      },
      data: {
        balanceInr: newBalance,
        status: finalStatus
      },
      include: hireInvoiceInclude
    });
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_invoice',
      entityId: updated.id,
      eventType: 'hire_credit_note_issued',
      metadata: {
        invoiceNumber: updated.invoiceNumber,
        amountInr: amountInr.toString(),
        reason: payload.reason,
        remarks: payload.remarks,
        actor: getInvoiceActorMetadata(ctx)
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.invoice.issue_credit_note',
      entityType: 'hire_invoice',
      entityId: updated.id,
      before: {
        balanceInr: invoice.balanceInr.toString(),
        status: invoice.status
      },
      after: {
        balanceInr: updated.balanceInr.toString(),
        status: updated.status
      },
      metadata: {
        amountInr: amountInr.toString(),
        reason: payload.reason,
        remarks: payload.remarks
      }
    },
    ctx
  );

  return { invoice: updated };
};

export const getHireInvoiceAging = async (
  tenantId: string,
  ctx: HireContext,
  filters: {
    clientId?: string;
  } = {}
) => {
  await ensureFinanceAccess(tenantId, ctx);
  await refreshOverdueInvoiceStatuses(tenantId);

  const today = getToday();
  const invoices = await prisma.hireInvoice.findMany({
    where: {
      tenantId,
      ...(filters.clientId ? { clientId: filters.clientId } : {}),
      balanceInr: {
        gt: decimalZero
      },
      status: {
        not: 'paid'
      }
    },
    select: {
      id: true,
      invoiceNumber: true,
      invoiceDate: true,
      dueDate: true,
      totalInr: true,
      balanceInr: true,
      status: true,
      client: {
        select: {
          id: true,
          name: true,
          code: true
        }
      }
    },
    orderBy: {
      dueDate: 'asc'
    }
  });

  const buckets = {
    current: decimalZero,
    '1_30': decimalZero,
    '31_60': decimalZero,
    '61_90': decimalZero,
    '90_plus': decimalZero
  };

  const rows = invoices.map((invoice) => {
    const bucket = getInvoiceAgingBucket(invoice.dueDate, today);
    buckets[bucket] = buckets[bucket].plus(invoice.balanceInr);

    return {
      ...invoice,
      agingBucket: bucket,
      agingDays: Math.max(
        0,
        Math.floor((today.getTime() - startOfDay(invoice.dueDate).getTime()) / (1000 * 60 * 60 * 24))
      )
    };
  });

  return {
    asOfDate: today.toISOString(),
    summary: {
      totalOutstandingInr: rows.reduce(
        (sum, row) => sum.plus(row.balanceInr),
        decimalZero
      ),
      currentInr: buckets.current,
      days1To30Inr: buckets['1_30'],
      days31To60Inr: buckets['31_60'],
      days61To90Inr: buckets['61_90'],
      days90PlusInr: buckets['90_plus']
    },
    invoices: rows
  };
};

const runHireInvoiceDueAlertsInternal = async (tenantId: string, ctx: HireContext) => {
  await refreshOverdueInvoiceStatuses(tenantId);

  const today = getToday();
  const tomorrow = addDays(today, 1);
  const existingStart = startOfDay(today);

  const invoices = await prisma.hireInvoice.findMany({
    where: {
      tenantId,
      balanceInr: {
        gt: decimalZero
      },
      dueDate: {
        gte: existingStart,
        lt: tomorrow
      },
      status: {
        in: ['approved', 'dispatched', 'partially_paid', 'credit_note_issued', 'overdue']
      }
    },
    select: {
      id: true,
      invoiceNumber: true,
      clientId: true,
      dueDate: true,
      balanceInr: true,
      client: {
        select: {
          name: true,
          code: true
        }
      }
    }
  });

  let notified = 0;
  let skippedExisting = 0;

  for (const invoice of invoices) {
    const existing = await prisma.notification.findFirst({
      where: {
        tenantId,
        type: 'hire.invoice_due',
        entityType: 'hire_invoice',
        entityId: invoice.id,
        createdAt: {
          gte: existingStart,
          lt: tomorrow
        }
      },
      select: {
        id: true
      }
    });

    if (existing) {
      skippedExisting += 1;
      continue;
    }

    await sendHireInvoiceAlert({
      tenantId,
      eventType: 'hire.invoice_due',
      invoice,
      message: `${invoice.invoiceNumber} for ${invoice.client.name} is due today with an open balance of ${formatInrAmount(invoice.balanceInr.toString())}.`,
      ctx,
      metadata: {
        dueDate: invoice.dueDate.toISOString(),
        balanceInr: invoice.balanceInr.toString(),
        clientCode: invoice.client.code
      }
    });
    notified += 1;
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_finance',
      entityId: 'invoice-due-alerts',
      eventType: 'hire_invoice_due_alerts_run',
      metadata: {
        notified,
        skippedExisting,
        runDate: today.toISOString()
      }
    },
    ctx
  );

  return {
    summary: {
      notified,
      skippedExisting
    }
  };
};

export const runHireInvoiceDueAlerts = async (tenantId: string, ctx: HireContext) => {
  await ensureFinanceAccess(tenantId, ctx);
  return runHireInvoiceDueAlertsInternal(tenantId, ctx);
};

const runHireInvoiceOverdueEscalationInternal = async (tenantId: string, ctx: HireContext) => {
  await refreshOverdueInvoiceStatuses(tenantId);

  const today = getToday();
  const settings = await resolveHireNotificationSettingsForTenant(tenantId);
  const existingStart = startOfDay(today);
  const thresholdStart = addDays(today, -(settings.invoiceOverdueEscalationDays + 1));
  const thresholdEnd = addDays(today, -settings.invoiceOverdueEscalationDays);
  const overdueEventType = `hire.invoice_overdue_${String(settings.invoiceOverdueEscalationDays)}`;

  const invoices = await prisma.hireInvoice.findMany({
    where: {
      tenantId,
      balanceInr: {
        gt: decimalZero
      },
      dueDate: {
        gte: thresholdStart,
        lt: thresholdEnd
      },
      status: {
        in: ['overdue', 'partially_paid', 'credit_note_issued', 'dispatched', 'approved']
      }
    },
    select: {
      id: true,
      invoiceNumber: true,
      clientId: true,
      dueDate: true,
      balanceInr: true,
      client: {
        select: {
          name: true,
          code: true
        }
      }
    }
  });

  let notified = 0;
  let skippedExisting = 0;

  for (const invoice of invoices) {
    const existing = await prisma.notification.findFirst({
      where: {
        tenantId,
        type: overdueEventType,
        entityType: 'hire_invoice',
        entityId: invoice.id,
        createdAt: {
          gte: existingStart,
          lt: addDays(existingStart, 1)
        }
      },
      select: {
        id: true
      }
    });

    if (existing) {
      skippedExisting += 1;
      continue;
    }

    await sendHireInvoiceAlert({
      tenantId,
      eventType: overdueEventType,
      invoice,
      message: `${invoice.invoiceNumber} for ${invoice.client.name} is overdue by ${String(settings.invoiceOverdueEscalationDays)} days with an open balance of ${formatInrAmount(invoice.balanceInr.toString())}.`,
      ctx,
      metadata: {
        dueDate: invoice.dueDate.toISOString(),
        balanceInr: invoice.balanceInr.toString(),
        clientCode: invoice.client.code,
        escalationLevel: `${String(settings.invoiceOverdueEscalationDays)}_days`
      }
    });
    notified += 1;
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_finance',
      entityId: 'invoice-overdue-escalation',
      eventType: 'hire_invoice_overdue_escalation_run',
      metadata: {
        notified,
        skippedExisting,
        runDate: today.toISOString()
      }
    },
    ctx
  );

  return {
    summary: {
      notified,
      skippedExisting
    }
  };
};

export const runHireInvoiceOverdueEscalation = async (tenantId: string, ctx: HireContext) => {
  await ensureFinanceAccess(tenantId, ctx);
  return runHireInvoiceOverdueEscalationInternal(tenantId, ctx);
};

export const runHireFinanceNotificationJob = async () => {
  const tenants = await prisma.tenant.findMany({
    where: {
      status: 'active'
    },
    select: {
      id: true
    }
  });

  const results: Array<{
    tenantId: string;
    due: { notified: number; skippedExisting: number };
    overdue: { notified: number; skippedExisting: number };
  }> = [];
  let dueNotified = 0;
  let dueSkippedExisting = 0;
  let overdueNotified = 0;
  let overdueSkippedExisting = 0;

  for (const tenant of tenants) {
    const due = await runHireInvoiceDueAlertsInternal(
      tenant.id,
      INTERNAL_HIRE_FINANCE_SCHEDULER_CONTEXT
    );
    const overdue = await runHireInvoiceOverdueEscalationInternal(
      tenant.id,
      INTERNAL_HIRE_FINANCE_SCHEDULER_CONTEXT
    );

    dueNotified += due.summary.notified;
    dueSkippedExisting += due.summary.skippedExisting;
    overdueNotified += overdue.summary.notified;
    overdueSkippedExisting += overdue.summary.skippedExisting;

    results.push({
      tenantId: tenant.id,
      due: due.summary,
      overdue: overdue.summary
    });
  }

  logger.info({
    service: 'hire-finance',
    auditEvent: true,
    message: 'Hire finance notification job completed',
    processedTenants: tenants.length,
    dueNotified,
    dueSkippedExisting,
    overdueNotified,
    overdueSkippedExisting
  });

  return {
    processedTenants: tenants.length,
    summary: {
      dueNotified,
      dueSkippedExisting,
      overdueNotified,
      overdueSkippedExisting
    },
    results
  };
};
