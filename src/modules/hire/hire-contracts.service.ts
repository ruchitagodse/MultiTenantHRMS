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
  ensureHireTenantScope
} from '@/modules/hire/hire-foundation.service';
import {
  raiseConversionFeeAndInvoice,
  raiseReplacementGuaranteeCredit
} from '@/modules/hire/hire-finance.service';
import {
  recordHireActivity,
  writeHireAudit
} from '@/modules/hire/hire-foundation.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';

type HireContext = TenantScopedSession | PlatformAdminSession;

type ContractLike = {
  id: string;
  conversionEligible: boolean;
  windowBasis: string | null;
  windowDays: number | null;
  placement?: {
    placementDate?: Date | string | null;
    offer?: {
      respondedAt?: Date | string | null;
    } | null;
  } | null;
  currentTerm: {
    startDate: Date | string;
    endDate: Date | string | null;
  } | null;
};

type HirePlacementBootstrapInput = {
  tenantId: string;
  candidateRequisitionId: string;
  offerId: string;
  onboardingCaseId: string;
  employeeId: string | null;
  clientId: string;
  placementType: 'none' | 'commission_placement' | 'contract_margin' | 'contract_plus_conversion' | 'management_fee';
  payrollRelationship: 'internal' | 'agency_payroll_at_client' | 'client_payroll';
  placementDate: Date;
  replacementGuaranteeStartDate: Date | null;
  replacementGuaranteeDays: number | null;
  candidateCostMonthlyInr: string | number | Prisma.Decimal | null;
  clientBillingRateMonthlyInr: string | number | Prisma.Decimal | null;
  overheadPercent: string | number | Prisma.Decimal | null;
  conversionEligible: boolean;
  conversionWindowBasis: string | null;
  conversionWindowDays: number | null;
  conversionFeeBasis: string | null;
  conversionFeeValue: string | number | Prisma.Decimal | null;
  contractTermEndDate: Date | null;
};

const toDecimalOrNull = (
  value: string | number | Prisma.Decimal | null | undefined
) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
};

const serializeDecimal = (value: string | number | Prisma.Decimal | null | undefined) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  return value instanceof Prisma.Decimal ? value.toString() : String(value);
};

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const startOfDay = (value: Date) => {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
};

const addDays = (value: Date, days: number) => {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
};

const toDateOrNull = (value: Date | string | null | undefined) => {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
};

export const computeConversionWindowRemaining = (
  contract: ContractLike,
  today = new Date()
) => {
  if (!contract.conversionEligible || !contract.currentTerm) {
    return {
      windowEndDate: null,
      daysRemaining: null,
      isExpired: false,
      shouldAlertD30: false
    };
  }

  const termStartDate = toDateOrNull(contract.currentTerm.startDate);
  if (!termStartDate) {
    return {
      windowEndDate: null,
      daysRemaining: null,
      isExpired: false,
      shouldAlertD30: false
    };
  }

  let windowEndDate: Date | null = null;
  if (contract.windowBasis === 'contract_term') {
    windowEndDate = toDateOrNull(contract.currentTerm.endDate);
  } else if (contract.windowBasis === 'fixed_days' && contract.windowDays && contract.windowDays > 0) {
    windowEndDate = addDays(termStartDate, contract.windowDays);
  } else if (contract.windowDays && contract.windowDays > 0) {
    const joiningDate = toDateOrNull(contract.placement?.placementDate);
    const offerAcceptanceDate = toDateOrNull(contract.placement?.offer?.respondedAt);

    if (contract.windowBasis === 'joining_date' && joiningDate) {
      windowEndDate = addDays(joiningDate, contract.windowDays);
    } else if (contract.windowBasis === 'contract_start') {
      windowEndDate = addDays(termStartDate, contract.windowDays);
    } else if (contract.windowBasis === 'offer_acceptance' && offerAcceptanceDate) {
      windowEndDate = addDays(offerAcceptanceDate, contract.windowDays);
    }
  }

  if (!windowEndDate) {
    return {
      windowEndDate: null,
      daysRemaining: null,
      isExpired: false,
      shouldAlertD30: false
    };
  }

  const remainingDays = Math.ceil(
    (startOfDay(windowEndDate).getTime() - startOfDay(today).getTime()) / MS_PER_DAY
  );

  return {
    windowEndDate,
    daysRemaining: remainingDays,
    isExpired: remainingDays < 0,
    shouldAlertD30: remainingDays >= 0 && remainingDays <= 30
  };
};

const deriveContractAlerts = (contract: ContractLike, today = new Date()) => {
  const conversionWindow = computeConversionWindowRemaining(contract, today);
  const termEndDate = toDateOrNull(contract.currentTerm?.endDate);
  const termDaysRemaining =
    termEndDate === null
      ? null
      : Math.ceil((startOfDay(termEndDate).getTime() - startOfDay(today).getTime()) / MS_PER_DAY);

  return {
    conversionWindow: {
      windowEndDate: conversionWindow.windowEndDate?.toISOString() ?? null,
      daysRemaining: conversionWindow.daysRemaining,
      isExpired: conversionWindow.isExpired,
      shouldAlertD30: conversionWindow.shouldAlertD30
    },
    contractEnd: {
      endDate: termEndDate?.toISOString() ?? null,
      daysRemaining: termDaysRemaining,
      shouldAlertD45: termDaysRemaining !== null && termDaysRemaining >= 0 && termDaysRemaining <= 45,
      shouldAlertD15: termDaysRemaining !== null && termDaysRemaining >= 0 && termDaysRemaining <= 15,
      isExpired: termDaysRemaining !== null && termDaysRemaining < 0
    }
  };
};

const nullableString = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));

const holdContractSchema = z.object({
  reason: z.string().trim().min(1, 'Hold reason is required').max(500)
});

const resumeContractSchema = z.object({
  reason: nullableString(500)
});

const extendContractSchema = z
  .object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date().nullable().optional(),
    clientBillingRateMonthlyInr: z.coerce.number().min(0).nullable().optional(),
    candidateCostMonthlyInr: z.coerce.number().min(0).nullable().optional(),
    remarks: nullableString(1000)
  })
  .superRefine((value, ctx) => {
    if (value.endDate && value.endDate < value.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'End date must be on or after start date',
        path: ['endDate']
      });
    }
  });

const recordLastWorkingDaySchema = z.object({
  lastWorkingDay: z.coerce.date(),
  remarks: nullableString(1000)
});

const terminateContractSchema = z.object({
  terminationDate: z.coerce.date(),
  remarks: z.string().trim().min(1, 'Termination remarks are required').max(1000)
});

const initiateOffboardingSchema = z.object({
  offboardingReasonId: z.string().trim().min(1, 'Offboarding reason is required'),
  lastWorkingDay: z.coerce.date().optional().nullable(),
  initiationRemarks: nullableString(1000)
});

const updateOffboardingSchema = z
  .object({
    lastWorkingDay: z.coerce.date().optional().nullable(),
    assetReturnChecklistRef: nullableString(500),
    assetReturnComplete: z.boolean().optional(),
    accessDeprovisionComplete: z.boolean().optional(),
    finalInvoiceId: nullableString(100),
    finalSettlementStatus: z.enum(['pending', 'in_progress', 'completed', 'waived']).optional(),
    finalSettlementRemarks: nullableString(1000),
    exitInterviewDone: z.boolean().optional(),
    exitInterviewRemarks: nullableString(1000),
    setAbscondingFlag: z.boolean().optional(),
    complete: z.boolean().optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one offboarding change is required'
  });

const initiateConversionSchema = z.object({
  notifiedDate: z.coerce.date(),
  newPayrollRelationship: z.enum(['client_payroll', 'internal']),
  remarks: nullableString(1000)
});

const assessConversionSchema = z.object({
  remarks: nullableString(1000)
});

const transitionConversionSchema = z.object({
  transitionDate: z.coerce.date(),
  remarks: nullableString(1000)
});

const requiresContractForPlacementType = (placementType: HirePlacementBootstrapInput['placementType']) =>
  placementType === 'contract_margin' || placementType === 'contract_plus_conversion';

export const createPlacementFromJoiningTx = async (
  tx: Prisma.TransactionClient,
  input: HirePlacementBootstrapInput
) => {
  const existingPlacement = await tx.hirePlacement.findFirst({
    where: {
      tenantId: input.tenantId,
      offerId: input.offerId
    },
    include: {
      contract: {
        include: {
          currentTerm: true,
          terms: {
            orderBy: { version: 'asc' }
          }
        }
      }
    }
  });

  if (existingPlacement) {
    return {
      placement: existingPlacement,
      contract: existingPlacement.contract
    };
  }

  const placement = await tx.hirePlacement.create({
    data: {
      tenantId: input.tenantId,
      candidateRequisitionId: input.candidateRequisitionId,
      offerId: input.offerId,
      employeeId: input.employeeId,
      clientId: input.clientId,
      placementType: input.placementType,
      payrollRelationship: input.payrollRelationship,
      placementDate: input.placementDate,
      replacementGuaranteeStartDate: input.replacementGuaranteeStartDate,
      replacementGuaranteeDays: input.replacementGuaranteeDays,
      recruiterPartnerCommissionSplit: Prisma.JsonNull,
      status: 'active'
    }
  });

  let contract:
    | (Prisma.HireContractGetPayload<{
        include: {
          currentTerm: true;
          terms: true;
        };
      }>)
    | null = null;

  if (requiresContractForPlacementType(input.placementType)) {
    const createdContract = await tx.hireContract.create({
      data: {
        tenantId: input.tenantId,
        placementId: placement.id,
        employeeId: input.employeeId!,
        clientId: input.clientId,
        clientBillingRateMonthlyInr: toDecimalOrNull(input.clientBillingRateMonthlyInr),
        candidateCostMonthlyInr: toDecimalOrNull(input.candidateCostMonthlyInr),
        overheadPercent: toDecimalOrNull(input.overheadPercent),
        conversionEligible: input.conversionEligible,
        windowBasis: input.conversionWindowBasis,
        windowDays: input.conversionWindowDays,
        feeBasis: input.conversionFeeBasis,
        feeValue: toDecimalOrNull(input.conversionFeeValue),
        billingCycleDay: input.placementDate.getDate(),
        status: 'active'
      }
    });

    const createdTerm = await tx.hireContractTerm.create({
      data: {
        tenantId: input.tenantId,
        contractId: createdContract.id,
        version: 1,
        startDate: input.placementDate,
        endDate: input.contractTermEndDate,
        clientBillingRateMonthlyInr: toDecimalOrNull(input.clientBillingRateMonthlyInr),
        candidateCostMonthlyInr: toDecimalOrNull(input.candidateCostMonthlyInr),
        isCurrent: true
      }
    });

    contract = await tx.hireContract.update({
      where: { id: createdContract.id },
      data: {
        currentTermId: createdTerm.id
      },
      include: {
        currentTerm: true,
        terms: true
      }
    });
  }

  await tx.hireOnboardingCase.update({
    where: { id: input.onboardingCaseId },
    data: {
      placementId: placement.id
    }
  });

  return {
    placement,
    contract
  };
};

const ensureContractAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireContracts');
};

const ensureConversionInitiationAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  const capabilities = await resolveHireCapabilities(ctx);
  const canInitiate =
    capabilities.isTenantAdmin || capabilities.roles.includes('account_manager');

  if (!canInitiate) {
    throw new ConflictError('Conversion initiation requires account manager or tenant admin access');
  }
};

const findContractOrThrow = async (tenantId: string, contractId: string) => {
  const contract = await prisma.hireContract.findFirst({
    where: {
      tenantId,
      id: contractId
    },
    include: hireContractInclude
  });

  if (!contract) {
    throw new NotFoundError('Hire contract', contractId);
  }

  return contract;
};

const hireOffboardingInclude = {
  offboardingReason: {
    select: {
      id: true,
      value: true,
      category: true,
      noteRequired: true,
      behaviorFlags: true
    }
  },
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true
    }
  },
  placement: {
    select: {
      id: true,
      placementDate: true,
      replacementGuaranteeStartDate: true,
      replacementGuaranteeDays: true,
      status: true,
      candidateRequisition: {
        select: {
          id: true,
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              isFlagged: true
            }
          },
          requisition: {
            select: {
              id: true,
              requisitionCode: true,
              positionTitle: true
            }
          }
        }
      },
      onboardingCase: {
        select: {
          id: true,
          assetAllocations: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              providedBy: true,
              status: true,
              assetAccessType: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          }
        }
      }
    }
  }
} satisfies Prisma.HireOffboardingInclude;

const hireContractInclude = {
  placement: {
    include: {
      offer: {
        select: {
          id: true,
          candidateAnnualCtcInr: true,
          candidateCompMonthlyInr: true,
          clientBillingRateMonthlyInr: true,
          respondedAt: true
        }
      },
      candidateRequisition: {
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true
            }
          },
          requisition: {
            select: {
              id: true,
              requisitionCode: true,
              positionTitle: true,
              commercialModel: true,
              payrollRelationship: true,
              client: {
                select: {
                  id: true,
                  name: true,
                  code: true
                }
              }
            }
          }
        }
      },
      onboardingCase: {
        select: {
          id: true,
          overallStatus: true,
          assetAllocations: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              providedBy: true,
              status: true,
              assetAccessType: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          }
        }
      }
    }
  },
  currentTerm: true,
  terms: {
    orderBy: { version: 'desc' }
  },
  conversionEvents: {
    orderBy: { createdAt: 'desc' }
  },
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true
    }
  },
  client: {
    select: {
      id: true,
      name: true,
      code: true
    }
  },
  offboarding: {
    include: hireOffboardingInclude
  }
} satisfies Prisma.HireContractInclude;

const hirePlacementInclude = {
  candidateRequisition: {
    include: {
      candidate: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isFlagged: true
        }
      },
      requisition: {
        select: {
          id: true,
          requisitionCode: true,
          positionTitle: true,
          commercialModel: true,
          payrollRelationship: true
        }
      }
    }
  },
  client: {
    select: {
      id: true,
      name: true,
      code: true
    }
  },
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true
    }
  },
  contract: {
    include: {
      currentTerm: true
    }
  },
  onboardingCase: {
    select: {
      id: true,
      overallStatus: true
    }
  },
  offboarding: {
    include: hireOffboardingInclude
  }
} satisfies Prisma.HirePlacementInclude;

const attachContractActivityEvents = async <
  T extends { id: string }
>(tenantId: string, contracts: T[]) => {
  if (contracts.length === 0) {
    return contracts.map((contract) => ({ ...contract, activityEvents: [] }));
  }

  const events = await prisma.hireActivityEvent.findMany({
    where: {
      tenantId,
      entityType: 'hire_contract',
      entityId: { in: contracts.map((contract) => contract.id) }
    },
    orderBy: { createdAt: 'desc' },
    include: {
      actorMembership: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      }
    }
  });

  const eventsById = new Map<string, typeof events>();
  for (const event of events) {
    const current = eventsById.get(event.entityId) ?? [];
    current.push(event);
    eventsById.set(event.entityId, current);
  }

  return contracts.map((contract) => ({
    ...contract,
    activityEvents: eventsById.get(contract.id) ?? [],
    derivedAlerts: deriveContractAlerts(contract as T & ContractLike)
  }));
};

const findOffboardingReasonOrThrow = async (tenantId: string, reasonId: string) => {
  const reason = await prisma.hireReason.findFirst({
    where: {
      tenantId,
      id: reasonId,
      reasonKind: 'offboarding',
      status: 'active'
    }
  });

  if (!reason) {
    throw new NotFoundError('Hire offboarding reason', reasonId);
  }

  return reason;
};

const findPlacementForOffboardingOrThrow = async (tenantId: string, placementId: string) => {
  const placement = await prisma.hirePlacement.findFirst({
    where: {
      tenantId,
      id: placementId
    },
    include: {
      contract: {
        include: hireContractInclude
      },
      candidateRequisition: {
        select: {
          id: true,
          candidate: {
            select: {
              id: true,
              isFlagged: true
            }
          }
        }
      },
      onboardingCase: {
        select: {
          id: true,
          assetAllocations: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              providedBy: true,
              status: true,
              assetAccessType: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!placement) {
    throw new NotFoundError('Hire placement', placementId);
  }

  return placement;
};

const findOffboardingOrThrow = async (tenantId: string, offboardingId: string) => {
  const offboarding = await prisma.hireOffboarding.findFirst({
    where: {
      tenantId,
      id: offboardingId
    },
    include: hireOffboardingInclude
  });

  if (!offboarding) {
    throw new NotFoundError('Hire offboarding', offboardingId);
  }

  return offboarding;
};

const getAgencyAssetAllocations = (
  offboarding: Awaited<ReturnType<typeof findOffboardingOrThrow>>
) =>
  offboarding.placement.onboardingCase?.assetAllocations.filter(
    (asset: { providedBy: string }) => asset.providedBy === 'agency'
  ) ?? [];

const isReplacementGuaranteeBreached = (
  placement: {
    placementDate: Date | string;
    replacementGuaranteeStartDate: Date | string | null;
    replacementGuaranteeDays: number | null;
  },
  lastWorkingDay: Date | null | undefined
) => {
  const startDate = toDateOrNull(placement.replacementGuaranteeStartDate ?? placement.placementDate);
  const days = placement.replacementGuaranteeDays;
  const exitDate = toDateOrNull(lastWorkingDay);

  if (!startDate || !days || days <= 0 || !exitDate) {
    return false;
  }

  return startOfDay(exitDate).getTime() <= startOfDay(addDays(startDate, days)).getTime();
};

const deriveOffboardingTerminalContractStatus = (reasonValue: string) => {
  const normalized = reasonValue.toLowerCase();
  if (normalized.includes('conversion') || normalized.includes('contract end')) {
    return 'completed' as const;
  }
  return 'terminated' as const;
};

const hasOffboardingClearance = (
  offboarding: Awaited<ReturnType<typeof findOffboardingOrThrow>>
) => {
  const requiresAssetReturn = getAgencyAssetAllocations(offboarding).length > 0;
  const assetClear = requiresAssetReturn ? offboarding.assetReturnComplete : true;
  const lwdRecorded = !!offboarding.lastWorkingDay;
  const accessClear = offboarding.accessDeprovisionComplete;
  const settlementClear =
    offboarding.finalSettlementStatus === 'completed' || offboarding.finalSettlementStatus === 'waived';

  const missingSteps = [
    lwdRecorded ? null : 'last working day',
    assetClear ? null : 'asset clearance',
    accessClear ? null : 'access de-provision',
    settlementClear ? null : 'final settlement'
  ].filter((value): value is string => value !== null);

  return {
    requiresAssetReturn,
    lwdRecorded,
    assetClear,
    accessClear,
    settlementClear,
    canComplete: lwdRecorded && assetClear && accessClear && settlementClear,
    missingSteps
  };
};

const deriveOffboardingStatus = (
  offboarding: Pick<
    Awaited<ReturnType<typeof findOffboardingOrThrow>>,
    'status' | 'lastWorkingDay' | 'assetReturnComplete' | 'accessDeprovisionComplete' | 'finalSettlementStatus'
  >,
  requiresAssetReturn: boolean
) => {
  if (offboarding.status === 'completed') {
    return 'completed' as const;
  }

  const hasProgress =
    !!offboarding.lastWorkingDay ||
    offboarding.assetReturnComplete ||
    offboarding.accessDeprovisionComplete ||
    offboarding.finalSettlementStatus !== 'pending';

  if (!hasProgress) {
    return 'initiated' as const;
  }

  const assetClear = requiresAssetReturn ? offboarding.assetReturnComplete : true;
  const settlementClear =
    offboarding.finalSettlementStatus === 'completed' || offboarding.finalSettlementStatus === 'waived';

  if (!!offboarding.lastWorkingDay && assetClear && offboarding.accessDeprovisionComplete && settlementClear) {
    return 'pending_clearance' as const;
  }

  return 'in_progress' as const;
};

const recordContractScopedOffboardingActivity = async (
  tenantId: string,
  contractId: string | null,
  eventType: string,
  metadata: Prisma.InputJsonValue | undefined,
  ctx: HireContext
) => {
  if (!contractId) {
    return;
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType,
      metadata
    },
    ctx
  );
};

export const listHireContracts = async (
  tenantId: string,
  ctx: HireContext,
  filters: {
    status?: string;
    search?: string;
  } = {}
) => {
  await ensureContractAccess(tenantId, ctx);
  const search = filters.search?.trim();

  const contracts = await prisma.hireContract.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status as Prisma.EnumHireContractStatusFilter['equals'] } : {}),
      ...(search
        ? {
            OR: [
              { placement: { candidateRequisition: { candidate: { fullName: { contains: search, mode: 'insensitive' } } } } },
              { placement: { candidateRequisition: { requisition: { requisitionCode: { contains: search, mode: 'insensitive' } } } } },
              { placement: { candidateRequisition: { requisition: { positionTitle: { contains: search, mode: 'insensitive' } } } } },
              { client: { name: { contains: search, mode: 'insensitive' } } },
              { employee: { displayName: { contains: search, mode: 'insensitive' } } }
            ]
          }
        : {})
    },
    orderBy: { createdAt: 'desc' },
    include: hireContractInclude
  });

  return {
    contracts: await attachContractActivityEvents(tenantId, contracts)
  };
};

export const listHirePlacements = async (
  tenantId: string,
  ctx: HireContext,
  filters: {
    status?: string;
    search?: string;
  } = {}
) => {
  await ensureContractAccess(tenantId, ctx);
  const search = filters.search?.trim();

  const placements = await prisma.hirePlacement.findMany({
    where: {
      tenantId,
      ...(filters.status
        ? { status: filters.status as Prisma.EnumHirePlacementStatusFilter['equals'] }
        : {}),
      ...(search
        ? {
            OR: [
              {
                candidateRequisition: {
                  candidate: {
                    fullName: { contains: search, mode: 'insensitive' }
                  }
                }
              },
              {
                candidateRequisition: {
                  requisition: {
                    requisitionCode: { contains: search, mode: 'insensitive' }
                  }
                }
              },
              {
                candidateRequisition: {
                  requisition: {
                    positionTitle: { contains: search, mode: 'insensitive' }
                  }
                }
              },
              { client: { name: { contains: search, mode: 'insensitive' } } },
              { employee: { displayName: { contains: search, mode: 'insensitive' } } }
            ]
          }
        : {})
    },
    orderBy: { createdAt: 'desc' },
    include: hirePlacementInclude
  });

  return { placements };
};

export const getHireContract = async (
  tenantId: string,
  contractId: string,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);

  const contract = await prisma.hireContract.findFirst({
    where: {
      tenantId,
      id: contractId
    },
    include: hireContractInclude
  });

  if (!contract) {
    throw new NotFoundError('Hire contract', contractId);
  }

  const [contractWithEvents] = await attachContractActivityEvents(tenantId, [contract]);
  return { contract: contractWithEvents };
};

const rehydrateContract = async (tenantId: string, contractId: string) => {
  const contract = await findContractOrThrow(tenantId, contractId);
  const [contractWithEvents] = await attachContractActivityEvents(tenantId, [contract]);
  return contractWithEvents;
};

const findConversionOrThrow = async (tenantId: string, conversionId: string) => {
  const conversion = await prisma.hireConversionEvent.findFirst({
    where: {
      tenantId,
      id: conversionId
    },
    include: {
      contract: {
        include: hireContractInclude
      }
    }
  });

  if (!conversion) {
    throw new NotFoundError('Hire conversion event', conversionId);
  }

  return conversion;
};

const calculateConversionFee = (
  contract: Awaited<ReturnType<typeof findContractOrThrow>>
) => {
  if (!contract.feeBasis) {
    throw new ValidationError('Conversion fee basis is not configured on this contract');
  }

  if (contract.feeBasis === 'flat') {
    if (contract.feeValue === null) {
      throw new ValidationError('Flat conversion fee value is not configured on this contract');
    }
    return new Prisma.Decimal(contract.feeValue);
  }

  if (contract.feeBasis === 'percent_annual_ctc') {
    const annualCtc = contract.placement.offer?.candidateAnnualCtcInr;
    if (annualCtc === null || annualCtc === undefined) {
      throw new ValidationError('Candidate annual CTC is required to calculate percentage conversion fee');
    }

    if (contract.feeValue === null) {
      throw new ValidationError('Percentage conversion fee value is not configured on this contract');
    }

    return new Prisma.Decimal(annualCtc)
      .mul(new Prisma.Decimal(contract.feeValue))
      .div(new Prisma.Decimal(100));
  }

  throw new ValidationError('Unsupported conversion fee basis on this contract');
};

const resolveEmployeeEmploymentTypeForPayrollRelationship = (
  payrollRelationship: string
) => {
  if (payrollRelationship === 'internal') {
    return 'full_time' as const;
  }

  return 'full_time' as const;
};

export const initiateHireConversion = async (
  tenantId: string,
  contractId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureConversionInitiationAccess(tenantId, ctx);
  const payload = initiateConversionSchema.parse(input);
  const contract = await findContractOrThrow(tenantId, contractId);

  if (!contract.conversionEligible) {
    throw new ConflictError('Conversion can be initiated only for conversion-eligible contracts');
  }

  if (contract.status === 'terminated' || contract.status === 'completed') {
    throw new ConflictError('Completed or terminated contracts cannot enter conversion');
  }

  const existingConversion = await prisma.hireConversionEvent.findFirst({
    where: {
      tenantId,
      contractId
    }
  });

  if (existingConversion) {
    throw new ConflictError('A conversion flow already exists for this contract');
  }

  const conversionWindow = computeConversionWindowRemaining(contract, payload.notifiedDate);

  const conversion = await prisma.$transaction(async (tx) => {
    const created = await tx.hireConversionEvent.create({
      data: {
        tenantId,
        contractId,
        notifiedDate: payload.notifiedDate,
        windowEndDate: conversionWindow.windowEndDate,
        withinWindow: Boolean(conversionWindow.windowEndDate) && !conversionWindow.isExpired,
        feeBasis: contract.feeBasis,
        newPayrollRelationship: payload.newPayrollRelationship,
        status: 'notified'
      }
    });

    await tx.hireContract.update({
      where: { id: contractId },
      data: {
        status: 'conversion_in_progress'
      }
    });

    return created;
  });

  const metadata = {
    conversionId: conversion.id,
    notifiedDate: payload.notifiedDate.toISOString(),
    windowEndDate: conversionWindow.windowEndDate?.toISOString() ?? null,
    withinWindow: Boolean(conversionWindow.windowEndDate) && !conversionWindow.isExpired,
    newPayrollRelationship: payload.newPayrollRelationship,
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType: 'hire_conversion_initiated',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_conversion',
      entityId: conversion.id,
      eventType: 'hire_conversion_initiated',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.conversion.initiate',
      entityType: 'hire_conversion',
      entityId: conversion.id,
      metadata
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, contractId) };
};

export const assessHireConversionFee = async (
  tenantId: string,
  conversionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = assessConversionSchema.parse(input);
  const existing = await findConversionOrThrow(tenantId, conversionId);

  if (existing.status !== 'notified') {
    throw new ConflictError('Only notified conversions can be assessed');
  }

  const withinWindow = existing.withinWindow;
  const feeAmount = withinWindow ? calculateConversionFee(existing.contract) : null;
  const nextStatus = withinWindow
    ? 'fee_assessed_within_window'
    : 'fee_assessed_outside_window';

  await prisma.hireConversionEvent.update({
    where: { id: conversionId },
    data: {
      feeBasis: existing.contract.feeBasis,
      feeValueComputedInr: feeAmount,
      status: nextStatus
    }
  });

  let raisedFinance: Awaited<ReturnType<typeof raiseConversionFeeAndInvoice>> | null = null;
  if (withinWindow) {
    raisedFinance = await raiseConversionFeeAndInvoice(tenantId, conversionId, ctx);
  }

  const metadata = {
    conversionId,
    withinWindow,
    feeBasis: existing.contract.feeBasis,
    feeValueComputedInr: feeAmount?.toString() ?? null,
    feeEventId: raisedFinance?.feeEvent?.id ?? null,
    invoiceId: raisedFinance?.invoice?.id ?? null,
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: existing.contract.id,
      eventType: 'hire_conversion_fee_assessed',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_conversion',
      entityId: conversionId,
      eventType: 'hire_conversion_fee_assessed',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.conversion.assess',
      entityType: 'hire_conversion',
      entityId: conversionId,
      metadata
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, existing.contract.id) };
};

export const recordHireConversionTransition = async (
  tenantId: string,
  conversionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = transitionConversionSchema.parse(input);
  const existing = await findConversionOrThrow(tenantId, conversionId);

  if (
    existing.status !== 'fee_assessed_within_window' &&
    existing.status !== 'fee_assessed_outside_window' &&
    existing.status !== 'invoice_raised'
  ) {
    throw new ConflictError('Conversion must be assessed before it can transition');
  }

  if (payload.transitionDate < new Date(existing.contract.placement.placementDate)) {
    throw new ConflictError('Transition date cannot be earlier than placement date');
  }

  await prisma.$transaction(async (tx) => {
    await tx.hireConversionEvent.update({
      where: { id: conversionId },
      data: {
        transitionDate: payload.transitionDate,
        status: 'transitioned'
      }
    });

    await tx.hireContract.update({
      where: { id: existing.contract.id },
      data: {
        status: 'completed',
        lastWorkingDay: payload.transitionDate
      }
    });

    await tx.hirePlacement.update({
      where: { id: existing.contract.placement.id },
      data: {
        status: 'converted',
        payrollRelationship: existing.newPayrollRelationship
      }
    });

    await tx.employee.update({
      where: { id: existing.contract.employee.id },
      data: {
        employmentType: resolveEmployeeEmploymentTypeForPayrollRelationship(
          existing.newPayrollRelationship
        )
      }
    });
  });

  const metadata = {
    conversionId,
    transitionDate: payload.transitionDate.toISOString(),
    newPayrollRelationship: existing.newPayrollRelationship,
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: existing.contract.id,
      eventType: 'hire_conversion_transitioned',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_conversion',
      entityId: conversionId,
      eventType: 'hire_conversion_transitioned',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.conversion.transition',
      entityType: 'hire_conversion',
      entityId: conversionId,
      metadata
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, existing.contract.id) };
};

export const generateHireConversionLetter = async (
  tenantId: string,
  conversionId: string,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const existing = await findConversionOrThrow(tenantId, conversionId);

  if (!existing.transitionDate) {
    throw new ConflictError('Conversion letter can be generated only after transition');
  }

  const letterRef =
    existing.conversionLetterRef ??
    `tenants/${tenantId}/hire/conversions/${conversionId}/conversion-confirmation-letter.pdf`;

  try {
    const bucket = getFirebaseAdminStorage().bucket();
    const file = bucket.file(letterRef);
    const mockPdfBuffer = Buffer.from(
      `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << >> /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length 54 >>\nstream\nBT\n/F1 24 Tf\n100 700 Td\n(Conversion Confirmation Letter Reference: ${conversionId}) Tj\nET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f\n0000000009 00000 n\n0000000056 00000 n\n0000000111 00000 n\n0000000192 00000 n\ntrailer\n<< /Size 5\n/Root 1 0 R\n>>\nstartxref\n297\n%%EOF`
    );
    await file.save(mockPdfBuffer, {
      contentType: 'application/pdf',
      metadata: {
        contentType: 'application/pdf'
      }
    });
  } catch (storageError) {
    console.error('Failed to write mock PDF to Firebase Storage:', storageError);
  }

  const conversion = await prisma.hireConversionEvent.update({
    where: { id: conversionId },
    data: {
      conversionLetterRef: letterRef,
      status: 'closed'
    }
  });

  const metadata = {
    conversionId,
    conversionLetterRef: letterRef
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: existing.contract.id,
      eventType: 'hire_conversion_letter_generated',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_conversion',
      entityId: conversionId,
      eventType: 'hire_conversion_letter_generated',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.conversion.generate_letter',
      entityType: 'hire_conversion',
      entityId: conversion.id,
      metadata
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, existing.contract.id) };
};

export const initiateHireOffboarding = async (
  tenantId: string,
  placementId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = initiateOffboardingSchema.parse(input);
  const placement = await findPlacementForOffboardingOrThrow(tenantId, placementId);
  const reason = await findOffboardingReasonOrThrow(tenantId, payload.offboardingReasonId);

  const existing = await prisma.hireOffboarding.findFirst({
    where: {
      tenantId,
      placementId
    }
  });

  if (existing) {
    throw new ConflictError('Offboarding is already initiated for this placement');
  }

  const abscondingFlagSet = Boolean(
    typeof reason.behaviorFlags === 'object' &&
      reason.behaviorFlags !== null &&
      'flags_database_record' in reason.behaviorFlags &&
      (reason.behaviorFlags as Record<string, unknown>).flags_database_record
  );

  const replacementGuaranteeOutcome = isReplacementGuaranteeBreached(
    placement,
    payload.lastWorkingDay ?? null
  )
    ? 'replacement_due'
    : null;

  const status = payload.lastWorkingDay ? 'in_progress' : 'initiated';

  const created = await prisma.$transaction(async (tx) => {
    const offboarding = await tx.hireOffboarding.create({
      data: {
        tenantId,
        placementId: placement.id,
        contractId: placement.contract?.id ?? null,
        employeeId: placement.employeeId!,
        offboardingReasonId: reason.id,
        lastWorkingDay: payload.lastWorkingDay ?? null,
        initiationRemarks: payload.initiationRemarks,
        abscondingFlagSet,
        replacementGuaranteeOutcome,
        status
      },
      include: hireOffboardingInclude
    });

    if (payload.lastWorkingDay && placement.contract?.id) {
      await tx.hireContract.update({
        where: { id: placement.contract.id },
        data: {
          lastWorkingDay: payload.lastWorkingDay
        }
      });
    }

    if (abscondingFlagSet) {
      await tx.hireCandidate.update({
        where: { id: placement.candidateRequisition.candidate.id },
        data: {
          isFlagged: true
        }
      });
    }

    return offboarding;
  });

  await recordContractScopedOffboardingActivity(
    tenantId,
    placement.contract?.id ?? null,
    'hire_offboarding_initiated',
    {
      reason: reason.value,
      lastWorkingDay: payload.lastWorkingDay?.toISOString() ?? null,
      abscondingFlagSet,
      replacementGuaranteeOutcome
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.offboarding.initiate',
      entityType: 'hire_offboarding',
      entityId: created.id,
      after: {
        status: created.status,
        reason: reason.value,
        lastWorkingDay: created.lastWorkingDay?.toISOString() ?? null,
        abscondingFlagSet,
        replacementGuaranteeOutcome
      },
      metadata: {
        placementId,
        contractId: placement.contract?.id ?? null
      }
    },
    ctx
  );

  if (placement.contract?.id) {
    return { contract: await rehydrateContract(tenantId, placement.contract.id) };
  }

  return { offboarding: created };
};

export const updateHireOffboarding = async (
  tenantId: string,
  offboardingId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = updateOffboardingSchema.parse(input);
  const existing = await findOffboardingOrThrow(tenantId, offboardingId);

  if (existing.status === 'completed') {
    throw new ConflictError('Completed offboarding records are locked and cannot be changed');
  }

  const clearance = hasOffboardingClearance(existing);

  const nextLastWorkingDay =
    payload.lastWorkingDay === undefined ? existing.lastWorkingDay : payload.lastWorkingDay;
  const nextAssetReturnComplete =
    payload.assetReturnComplete ?? existing.assetReturnComplete;
  const nextAccessDeprovisionComplete =
    payload.accessDeprovisionComplete ?? existing.accessDeprovisionComplete;
  const nextFinalSettlementStatus =
    payload.finalSettlementStatus ?? existing.finalSettlementStatus;
  const nextAbscondingFlag = payload.setAbscondingFlag ?? existing.abscondingFlagSet;
  const nextReplacementOutcome =
    existing.replacementGuaranteeOutcome ??
    (isReplacementGuaranteeBreached(existing.placement, nextLastWorkingDay)
      ? 'replacement_due'
      : null);

  const derivedStatus = deriveOffboardingStatus(
    {
      status: existing.status,
      lastWorkingDay: nextLastWorkingDay,
      assetReturnComplete: nextAssetReturnComplete,
      accessDeprovisionComplete: nextAccessDeprovisionComplete,
      finalSettlementStatus: nextFinalSettlementStatus
    },
    clearance.requiresAssetReturn
  );

  const updated = await prisma.$transaction(async (tx) => {
    const offboarding = await tx.hireOffboarding.update({
      where: { id: offboardingId },
      data: {
        lastWorkingDay: nextLastWorkingDay,
        assetReturnChecklistRef:
          payload.assetReturnChecklistRef === undefined
            ? existing.assetReturnChecklistRef
            : payload.assetReturnChecklistRef,
        assetReturnComplete: nextAssetReturnComplete,
        accessDeprovisionComplete: nextAccessDeprovisionComplete,
        finalInvoiceId:
          payload.finalInvoiceId === undefined ? existing.finalInvoiceId : payload.finalInvoiceId,
        finalSettlementStatus: nextFinalSettlementStatus,
        finalSettlementRecordedAt:
          nextFinalSettlementStatus === 'completed' || nextFinalSettlementStatus === 'waived'
            ? new Date()
            : existing.finalSettlementRecordedAt,
        finalSettlementRemarks:
          payload.finalSettlementRemarks === undefined
            ? existing.finalSettlementRemarks
            : payload.finalSettlementRemarks,
        exitInterviewDone: payload.exitInterviewDone ?? existing.exitInterviewDone,
        exitInterviewRemarks:
          payload.exitInterviewRemarks === undefined
            ? existing.exitInterviewRemarks
            : payload.exitInterviewRemarks,
        abscondingFlagSet: nextAbscondingFlag,
        replacementGuaranteeOutcome: nextReplacementOutcome,
        status: derivedStatus
      },
      include: hireOffboardingInclude
    });

    if (nextLastWorkingDay && existing.contractId) {
      await tx.hireContract.update({
        where: { id: existing.contractId },
        data: {
          lastWorkingDay: nextLastWorkingDay
        }
      });
    }

    if (payload.setAbscondingFlag) {
      await tx.hireCandidate.update({
        where: { id: existing.placement.candidateRequisition.candidate.id },
        data: {
          isFlagged: true
        }
      });
    }

    if (payload.complete) {
      const refreshed = hasOffboardingClearance(offboarding);
      if (!refreshed.canComplete) {
        throw new ValidationError(
          `Offboarding clearance is incomplete. Complete ${refreshed.missingSteps.join(', ')} before closing this case.`
        );
      }

      await tx.hireOffboarding.update({
        where: { id: offboardingId },
        data: {
          status: 'completed'
        }
      });

      await tx.hirePlacement.update({
        where: { id: existing.placementId },
        data: {
          status: 'offboarded'
        }
      });

      if (existing.contractId) {
        await tx.hireContract.update({
          where: { id: existing.contractId },
          data: {
            status: deriveOffboardingTerminalContractStatus(existing.offboardingReason.value),
            lastWorkingDay: nextLastWorkingDay ?? existing.lastWorkingDay
          }
        });
      }
    }

    return offboarding;
  });

  const eventType = payload.complete
    ? 'hire_offboarding_completed'
    : payload.setAbscondingFlag
      ? 'hire_offboarding_absconding_flagged'
      : payload.exitInterviewDone
        ? 'hire_offboarding_exit_interview_recorded'
        : payload.finalSettlementStatus
          ? 'hire_offboarding_final_settlement_recorded'
          : payload.accessDeprovisionComplete !== undefined
            ? 'hire_offboarding_access_deprovisioned'
            : payload.assetReturnComplete !== undefined
              ? 'hire_offboarding_assets_updated'
              : payload.lastWorkingDay
                ? 'hire_offboarding_lwd_confirmed'
                : 'hire_offboarding_updated';

  await recordContractScopedOffboardingActivity(
    tenantId,
    existing.contractId,
    eventType,
    {
      status: payload.complete ? 'completed' : updated.status,
      lastWorkingDay: nextLastWorkingDay?.toISOString() ?? null,
      assetReturnComplete: nextAssetReturnComplete,
      accessDeprovisionComplete: nextAccessDeprovisionComplete,
      finalSettlementStatus: nextFinalSettlementStatus,
      exitInterviewDone: payload.exitInterviewDone ?? existing.exitInterviewDone,
      abscondingFlagSet: nextAbscondingFlag,
      replacementGuaranteeOutcome: nextReplacementOutcome
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: payload.complete ? 'hire.offboarding.complete' : 'hire.offboarding.update',
      entityType: 'hire_offboarding',
      entityId: offboardingId,
      before: {
        status: existing.status,
        lastWorkingDay: existing.lastWorkingDay?.toISOString() ?? null,
        assetReturnComplete: existing.assetReturnComplete,
        accessDeprovisionComplete: existing.accessDeprovisionComplete,
        finalSettlementStatus: existing.finalSettlementStatus,
        exitInterviewDone: existing.exitInterviewDone,
        abscondingFlagSet: existing.abscondingFlagSet
      },
      after: {
        status: payload.complete ? 'completed' : updated.status,
        lastWorkingDay: nextLastWorkingDay?.toISOString() ?? null,
        assetReturnComplete: nextAssetReturnComplete,
        accessDeprovisionComplete: nextAccessDeprovisionComplete,
        finalSettlementStatus: nextFinalSettlementStatus,
        exitInterviewDone: payload.exitInterviewDone ?? existing.exitInterviewDone,
        abscondingFlagSet: nextAbscondingFlag,
        replacementGuaranteeOutcome: nextReplacementOutcome
      }
    },
    ctx
  );

  if (payload.complete && nextReplacementOutcome === 'replacement_due') {
    await raiseReplacementGuaranteeCredit(tenantId, existing.placementId, ctx);
  }

  if (existing.contractId) {
    return { contract: await rehydrateContract(tenantId, existing.contractId) };
  }

  return { offboarding: await findOffboardingOrThrow(tenantId, offboardingId) };
};

export const holdHireContract = async (
  tenantId: string,
  contractId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = holdContractSchema.parse(input);
  const existing = await findContractOrThrow(tenantId, contractId);

  if (existing.status !== 'active' && existing.status !== 'extended') {
    throw new ConflictError('Only active or extended contracts can be put on hold');
  }

  const contract = await prisma.hireContract.update({
    where: { id: contractId },
    data: { status: 'on_hold' }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType: 'hire_contract_hold',
      metadata: {
        from: existing.status,
        to: contract.status,
        reason: payload.reason
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.contract.hold',
      entityType: 'hire_contract',
      entityId: contractId,
      before: { status: existing.status },
      after: { status: contract.status },
      metadata: { reason: payload.reason }
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, contractId) };
};

export const resumeHireContract = async (
  tenantId: string,
  contractId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = resumeContractSchema.parse(input);
  const existing = await findContractOrThrow(tenantId, contractId);

  if (existing.status !== 'on_hold') {
    throw new ConflictError('Only on-hold contracts can be resumed');
  }

  const resumedStatus =
    existing.terms.length > 1 || (existing.currentTerm?.version ?? 1) > 1 ? 'extended' : 'active';

  const contract = await prisma.hireContract.update({
    where: { id: contractId },
    data: { status: resumedStatus }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType: 'hire_contract_resumed',
      metadata: {
        from: existing.status,
        to: contract.status,
        reason: payload.reason
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.contract.resume',
      entityType: 'hire_contract',
      entityId: contractId,
      before: { status: existing.status },
      after: { status: contract.status },
      metadata: { reason: payload.reason }
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, contractId) };
};

export const extendHireContract = async (
  tenantId: string,
  contractId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = extendContractSchema.parse(input);
  const existing = await findContractOrThrow(tenantId, contractId);

  if (existing.status === 'terminated' || existing.status === 'completed') {
    throw new ConflictError('Completed or terminated contracts cannot be extended');
  }

  const currentTerm = existing.currentTerm;
  if (!currentTerm) {
    throw new ValidationError('Current contract term is missing');
  }

  if (payload.startDate < new Date(currentTerm.startDate)) {
    throw new ConflictError('Extended term start date cannot be before the current term start date');
  }

  await prisma.$transaction(async (tx) => {
    await tx.hireContractTerm.updateMany({
      where: {
        tenantId,
        contractId,
        isCurrent: true
      },
      data: {
        isCurrent: false
      }
    });

    const nextVersion =
      existing.terms.reduce((max, term) => Math.max(max, term.version), 0) + 1;

    const newTerm = await tx.hireContractTerm.create({
      data: {
        tenantId,
        contractId,
        version: nextVersion,
        startDate: payload.startDate,
        endDate: payload.endDate ?? null,
        clientBillingRateMonthlyInr: toDecimalOrNull(
          payload.clientBillingRateMonthlyInr ?? existing.clientBillingRateMonthlyInr
        ),
        candidateCostMonthlyInr: toDecimalOrNull(
          payload.candidateCostMonthlyInr ?? existing.candidateCostMonthlyInr
        ),
        isCurrent: true
      }
    });

    await tx.hireContract.update({
      where: { id: contractId },
      data: {
        currentTermId: newTerm.id,
        clientBillingRateMonthlyInr: toDecimalOrNull(
          payload.clientBillingRateMonthlyInr ?? existing.clientBillingRateMonthlyInr
        ),
        candidateCostMonthlyInr: toDecimalOrNull(
          payload.candidateCostMonthlyInr ?? existing.candidateCostMonthlyInr
        ),
        status: 'extended'
      }
    });
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType: 'hire_contract_extended',
      metadata: {
        previousVersion: currentTerm.version,
        startDate: payload.startDate.toISOString(),
        endDate: payload.endDate?.toISOString() ?? null,
        clientBillingRateMonthlyInr: serializeDecimal(
          payload.clientBillingRateMonthlyInr ?? existing.clientBillingRateMonthlyInr
        ),
        candidateCostMonthlyInr: serializeDecimal(
          payload.candidateCostMonthlyInr ?? existing.candidateCostMonthlyInr
        ),
        remarks: payload.remarks
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.contract.extend',
      entityType: 'hire_contract',
      entityId: contractId,
      before: {
        status: existing.status,
        currentTermVersion: currentTerm.version
      },
      after: {
        status: 'extended'
      },
      metadata: {
        startDate: payload.startDate.toISOString(),
        endDate: payload.endDate?.toISOString() ?? null,
        remarks: payload.remarks
      }
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, contractId) };
};

export const recordHireContractLastWorkingDay = async (
  tenantId: string,
  contractId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = recordLastWorkingDaySchema.parse(input);
  const existing = await findContractOrThrow(tenantId, contractId);

  if (existing.status === 'terminated') {
    throw new ConflictError('Terminated contracts cannot be updated with a new last working day');
  }

  if (payload.lastWorkingDay < new Date(existing.placement.placementDate)) {
    throw new ConflictError('Last working day cannot be earlier than placement date');
  }

  const contract = await prisma.hireContract.update({
    where: { id: contractId },
    data: {
      lastWorkingDay: payload.lastWorkingDay
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType: 'hire_contract_lwd_recorded',
      metadata: {
        lastWorkingDay: payload.lastWorkingDay.toISOString(),
        remarks: payload.remarks
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.contract.record_lwd',
      entityType: 'hire_contract',
      entityId: contractId,
      before: { lastWorkingDay: existing.lastWorkingDay },
      after: { lastWorkingDay: contract.lastWorkingDay },
      metadata: { remarks: payload.remarks }
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, contractId) };
};

export const terminateHireContract = async (
  tenantId: string,
  contractId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureContractAccess(tenantId, ctx);
  const payload = terminateContractSchema.parse(input);
  const existing = await findContractOrThrow(tenantId, contractId);

  if (existing.status === 'terminated') {
    throw new ConflictError('Contract is already terminated');
  }

  if (payload.terminationDate < new Date(existing.placement.placementDate)) {
    throw new ConflictError('Termination date cannot be earlier than placement date');
  }

  await prisma.$transaction(async (tx) => {
    await tx.hireContract.update({
      where: { id: contractId },
      data: {
        status: 'terminated',
        lastWorkingDay: payload.terminationDate
      }
    });

    await tx.hirePlacement.update({
      where: { id: existing.placement.id },
      data: {
        status: 'offboarded'
      }
    });
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_contract',
      entityId: contractId,
      eventType: 'hire_contract_terminated',
      metadata: {
        terminationDate: payload.terminationDate.toISOString(),
        remarks: payload.remarks
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire.contract.terminate',
      entityType: 'hire_contract',
      entityId: contractId,
      before: {
        status: existing.status,
        lastWorkingDay: existing.lastWorkingDay,
        placementStatus: existing.placement.status
      },
      after: {
        status: 'terminated',
        lastWorkingDay: payload.terminationDate.toISOString(),
        placementStatus: 'offboarded'
      },
      metadata: { remarks: payload.remarks }
    },
    ctx
  );

  return { contract: await rehydrateContract(tenantId, contractId) };
};

export const hireContractsUtils = {
  requiresContractForPlacementType,
  computeConversionWindowRemaining
};
