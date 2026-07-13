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
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const createInvoiceSchema = z.object({
  feeEventIds: z.array(z.string().trim().min(1)).min(1, 'At least one fee event is required')
});

const ensureFinanceAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canRunHireFinance');
};

const toDecimal = (value: Prisma.Decimal | string | number) =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);

const decimalZero = new Prisma.Decimal(0);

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
          paymentTermsDays: true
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

const feeEventWithInvoiceInclude = Prisma.validator<Prisma.HireFeeEventInclude>()({
  invoiceLines: {
    include: {
      invoice: true
    }
  }
});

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
  const { paymentTermsDays, taxConfig } = await findTaxConfigForClient(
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
  const tdsRate = taxConfig?.tdsRate ? toDecimal(taxConfig.tdsRate) : decimalZero;
  const tdsAmount = subtotalInr.mul(tdsRate).div(100);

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

  const invoices = await prisma.hireInvoice.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status as Prisma.EnumHireInvoiceStatusFilter } : {}),
      ...(filters.clientId ? { clientId: filters.clientId } : {})
    },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          code: true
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
              }
            }
          }
        }
      }
    },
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

  const invoice = await prisma.hireInvoice.findFirst({
    where: {
      tenantId,
      id: invoiceId
    },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          code: true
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
      }
    }
  });

  if (!invoice) {
    throw new NotFoundError('Hire invoice', invoiceId);
  }

  return { invoice };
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
        feeEventIds: payload.feeEventIds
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
        feeEventIds: payload.feeEventIds
      }
    },
    ctx
  );

  return { invoice };
};
