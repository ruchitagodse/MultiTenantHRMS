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
  countActiveAcceptedHirePaths,
  ensureHireTenantScope,
  recordHireActivity,
  syncHireRequisitionPositionsFilled,
  writeHireAudit
} from '@/modules/hire/hire-foundation.service';
import { createPlacementFromJoiningTx } from '@/modules/hire/hire-contracts.service';
import {
  raisePlacementFeeEvent,
  recoverCommissionPlacementFeeEvent
} from '@/modules/hire/hire-finance.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type HireContext = TenantScopedSession | PlatformAdminSession;

const onboardingActorSelect = {
  id: true,
  user: { select: { displayName: true, email: true } }
};

const nullableString = (max = 240) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const onboardingCaseStatusSchema = z.enum([
  'initiated',
  'pre_joining',
  'ready_to_join',
  'joined',
  'completed',
  'deferred',
  'withdrawn'
]);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const prejoiningStatusSchema = z.enum([
  'initiated',
  'bgv_in_progress',
  'ready_to_join',
  'deferred',
  'withdrawn'
]);

const bgvStatusSchema = z.enum([
  'not_required',
  'pending',
  'in_progress',
  'cleared',
  'failed'
]);

const onboardingPrejoiningUpdateSchema = z.object({
  confirmedJoiningDate: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((value) => (value ? value : null)),
  bgvVendor: nullableString(120),
  bgvTatDays: z
    .union([z.number().int().min(0).max(365), z.nan()])
    .optional()
    .transform((value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)),
  bgvStatus: bgvStatusSchema.optional(),
  remarks: nullableString(500)
});

const onboardingDeferralSchema = z.object({
  newJoiningDate: z.string().trim().min(1),
  remarks: z.string().trim().min(1).max(500)
});

const onboardingWithdrawSchema = z.object({
  withdrawnReasonId: z.string().trim().min(1),
  remarks: z.string().trim().min(1).max(500)
});

const onboardingDocumentVerificationSchema = z
  .object({
    decision: z.enum(['approved', 'rejected', 'under_verification']),
    rejectionRemark: nullableString(500)
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'rejected' && !value.rejectionRemark) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Rejection remark is required when rejecting a document',
        path: ['rejectionRemark']
      });
    }
  });

const joiningInputSchema = z.object({
  joiningDate: z.string().trim().min(1),
  ndaAccepted: z.boolean().default(false),
  policyAcknowledgements: z.array(z.string().trim().min(1).max(120)).default([]),
  clientIssuedEmployeeId: nullableString(120),
  clientIssuedEmail: z.string().trim().email('Invalid email format').max(160),
  remarks: nullableString(500)
});

const noShowInputSchema = z.object({
  remarks: z.string().trim().min(1).max(500),
  eventDate: z.string().trim().optional().nullable()
});

const inductionTypeSchema = z.enum(['hr', 'functional', 'compliance']);

const inductionAttendanceStatusSchema = z.enum(['pending', 'attended', 'missed']);

const inductionStatusSchema = z.enum(['pending', 'scheduled', 'in_progress', 'completed']);

const onboardingInductionSchema = z.object({
  inductionType: inductionTypeSchema,
  scheduledAt: z.string().trim().optional().nullable(),
  attendanceStatus: inductionAttendanceStatusSchema.optional(),
  feedback: nullableString(1000),
  status: inductionStatusSchema.optional()
});

const assetProvidedBySchema = z.enum(['agency', 'client']);

const assetAllocationStatusSchema = z.enum([
  'requested',
  'approved',
  'provisioned',
  'allocated',
  'acknowledged'
]);

const onboardingAssetCreateSchema = z.object({
  assetAccessTypeId: z.string().trim().min(1),
  providedBy: assetProvidedBySchema.optional(),
  assetRef: nullableString(240),
  issuedAt: z.string().trim().optional().nullable(),
  acknowledgedAt: z.string().trim().optional().nullable(),
  status: assetAllocationStatusSchema.optional()
});

const onboardingAssetUpdateSchema = z
  .object({
    providedBy: assetProvidedBySchema.optional(),
    assetRef: nullableString(240),
    issuedAt: z.string().trim().optional().nullable(),
    acknowledgedAt: z.string().trim().optional().nullable(),
    status: assetAllocationStatusSchema.optional()
  })
  .refine(
    (value) =>
      value.providedBy !== undefined ||
      value.assetRef !== undefined ||
      value.issuedAt !== undefined ||
      value.acknowledgedAt !== undefined ||
      value.status !== undefined,
    {
      message: 'At least one asset field must be updated'
    }
  );

const managerOrSpocConfirmationSchema = z.object({
  remarks: nullableString(500)
});

type RequirementLevel = 'mandatory' | 'optional' | 'per_client' | 'n_a';

const employeeCategoryDocumentMatrix: Record<string, Record<string, RequirementLevel>> = {
  internal_on_roll: {
    Resume: 'optional',
    Photo: 'optional',
    PAN: 'mandatory',
    Aadhaar: 'mandatory',
    Bank: 'mandatory',
    'Address Proof': 'optional',
    'Education Certificates': 'optional',
    'Experience Certificate': 'optional',
    'Relieving Letter': 'optional',
    Payslips: 'optional',
    'Contract Agreement': 'n_a',
    'Client NDA': 'per_client',
    'BGV Consent': 'optional',
    Passport: 'optional'
  },
  managed_on_roll: {
    Resume: 'optional',
    Photo: 'optional',
    PAN: 'mandatory',
    Aadhaar: 'mandatory',
    Bank: 'mandatory',
    'Address Proof': 'optional',
    'Education Certificates': 'optional',
    'Experience Certificate': 'optional',
    'Relieving Letter': 'optional',
    Payslips: 'optional',
    'Contract Agreement': 'optional',
    'Client NDA': 'per_client',
    'BGV Consent': 'optional',
    Passport: 'optional'
  },
  contractor: {
    Resume: 'optional',
    Photo: 'optional',
    PAN: 'mandatory',
    Aadhaar: 'mandatory',
    Bank: 'mandatory',
    'Address Proof': 'optional',
    'Education Certificates': 'optional',
    'Experience Certificate': 'optional',
    'Relieving Letter': 'optional',
    Payslips: 'optional',
    'Contract Agreement': 'optional',
    'Client NDA': 'per_client',
    'BGV Consent': 'optional',
    Passport: 'optional'
  },
  commission_placement: {
    Resume: 'optional',
    Photo: 'n_a',
    PAN: 'n_a',
    Aadhaar: 'n_a',
    Bank: 'n_a',
    'Address Proof': 'n_a',
    'Education Certificates': 'n_a',
    'Experience Certificate': 'n_a',
    'Relieving Letter': 'n_a',
    Payslips: 'n_a',
    'Contract Agreement': 'n_a',
    'Client NDA': 'per_client',
    'BGV Consent': 'optional',
    Passport: 'n_a'
  }
};

export const hireOnboardingCaseInclude = {
  startedBy: { select: onboardingActorSelect },
  prejoining: {
    include: {
      withdrawnReason: {
        select: {
          id: true,
          value: true,
          reasonKind: true
        }
      }
    }
  },
  documents: {
    orderBy: [{ documentType: { name: 'asc' } }, { version: 'desc' }],
    include: {
      documentType: {
        select: {
          id: true,
          name: true,
          validationKind: true,
          supportsVersions: true
        }
      },
      verifiedBy: {
        select: onboardingActorSelect
      }
    }
  },
  joining: {
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          employeeCode: true,
          designation: true,
          employmentType: true,
          workMode: true,
          joinDate: true
        }
      }
    }
  },
  inductions: {
    orderBy: { inductionType: 'asc' }
  },
  assetAllocations: {
    orderBy: [{ createdAt: 'asc' }],
    include: {
      assetAccessType: {
        select: {
          id: true,
          name: true,
          defaultProvidedBy: true
        }
      }
    }
  },
  completion: true
} satisfies Prisma.HireOnboardingCaseInclude;

const hireActivityInclude = {
  actorMembership: {
    select: onboardingActorSelect
  }
} satisfies Prisma.HireActivityEventInclude;

const ensureOnboardingAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  const capabilities = await resolveHireCapabilities(ctx);
  if (capabilities.canManageHireOnboarding || capabilities.canManageHireRecruitment) {
    return;
  }
  assertHireCapability(capabilities, 'canManageHireOnboarding');
};

export const resolveOnboardingTrack = (employeeCategory: string, payrollRelationship: string) => {
  if (payrollRelationship === 'client_payroll' || employeeCategory === 'commission_placement') {
    return 'light' as const;
  }

  return 'full' as const;
};

const buildReminderSchedule = (joiningDate: Date | null) => {
  if (!joiningDate) {
    return [];
  }

  return [7, 3, 1].map((daysBefore) => {
    const remindAt = new Date(joiningDate);
    remindAt.setDate(remindAt.getDate() - daysBefore);
    return {
      label: `D-${daysBefore}`,
      remindAt: remindAt.toISOString(),
      status: 'pending'
    };
  });
};

const resolveDocumentRequirementLevel = ({
  employeeCategory,
  documentTypeName,
  clientIsInternalOrg
}: {
  employeeCategory: string;
  documentTypeName: string;
  clientIsInternalOrg: boolean;
}) => {
  const matrix = employeeCategoryDocumentMatrix[employeeCategory] ?? {};
  const configured = matrix[documentTypeName] ?? 'optional';

  if (configured === 'per_client') {
    return clientIsInternalOrg ? 'optional' : 'mandatory';
  }

  return configured;
};

const assertDocumentNumberValidity = ({
  validationKind,
  documentNumber
}: {
  validationKind: string | null | undefined;
  documentNumber: string | null;
}) => {
  if (!validationKind) {
    return;
  }

  if (!documentNumber) {
    throw new ValidationError('Document number is required for this document type');
  }

  const normalized = documentNumber.trim().toUpperCase();

  if (validationKind === 'pan' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalized)) {
    throw new ValidationError('PAN must match format AAAAA9999A');
  }

  if (validationKind === 'aadhaar' && !/^\d{12}$/.test(documentNumber.trim())) {
    throw new ValidationError('Aadhaar must be exactly 12 digits');
  }

  if (validationKind === 'bank' && documentNumber.trim().length < 8) {
    throw new ValidationError('Bank document number must be at least 8 characters');
  }
};

const resolveEmployeeEmploymentType = (employeeCategory: string) => {
  if (employeeCategory === 'contractor') {
    return 'contractual' as const;
  }

  return 'full_time' as const;
};

const shouldTriggerPayrollForCategory = (employeeCategory: string) =>
  employeeCategory === 'internal_on_roll' || employeeCategory === 'managed_on_roll';

const resolveEmployeeWorkMode = (workModel: string | null | undefined) => {
  const normalized = workModel?.trim().toLowerCase() ?? '';
  if (!normalized) {
    return null;
  }
  if (normalized.includes('hybrid')) {
    return 'hybrid' as const;
  }
  if (normalized.includes('remote') || normalized.includes('wfh')) {
    return 'wfh' as const;
  }
  return 'wfo' as const;
};

const requiresInductionForCategory = (employeeCategory: string) =>
  employeeCategory === 'internal_on_roll' || employeeCategory === 'managed_on_roll';

const supportsAssetAllocationForCategory = (employeeCategory: string) =>
  employeeCategory !== 'commission_placement';

const resolveInductionStatus = ({
  status,
  scheduledAt,
  attendanceStatus
}: {
  status?: z.infer<typeof inductionStatusSchema>;
  scheduledAt: Date | null;
  attendanceStatus: z.infer<typeof inductionAttendanceStatusSchema>;
}) => {
  if (status) {
    return status;
  }
  if (attendanceStatus === 'attended') {
    return 'completed' as const;
  }
  if (scheduledAt) {
    return 'scheduled' as const;
  }
  return 'pending' as const;
};

const resolveAssetAllocationStatus = ({
  status,
  issuedAt,
  acknowledgedAt
}: {
  status?: z.infer<typeof assetAllocationStatusSchema>;
  issuedAt: Date | null;
  acknowledgedAt: Date | null;
}) => {
  if (status) {
    return status;
  }
  if (acknowledgedAt) {
    return 'acknowledged' as const;
  }
  if (issuedAt) {
    return 'allocated' as const;
  }
  return 'requested' as const;
};

const normalizeAssetAllocationTransition = ({
  requestedStatus,
  issuedAt,
  acknowledgedAt
}: {
  requestedStatus?: z.infer<typeof assetAllocationStatusSchema>;
  issuedAt: Date | null;
  acknowledgedAt: Date | null;
}) => {
  let nextIssuedAt = issuedAt;
  let nextAcknowledgedAt = acknowledgedAt;

  if (requestedStatus === 'requested' || requestedStatus === 'approved' || requestedStatus === 'provisioned') {
    nextIssuedAt = null;
    nextAcknowledgedAt = null;
  }

  if (requestedStatus === 'allocated') {
    nextAcknowledgedAt = null;
  }

  if (requestedStatus === 'acknowledged') {
    nextAcknowledgedAt = nextAcknowledgedAt ?? new Date();
    if (!nextIssuedAt) {
      nextIssuedAt = nextAcknowledgedAt;
    }
  }

  if (nextIssuedAt && nextAcknowledgedAt && nextAcknowledgedAt < nextIssuedAt) {
    throw new ValidationError('Acknowledged date cannot be earlier than issued date');
  }

  const nextStatus = resolveAssetAllocationStatus({
    status: requestedStatus,
    issuedAt: nextIssuedAt,
    acknowledgedAt: nextAcknowledgedAt
  });

  return {
    issuedAt: nextIssuedAt,
    acknowledgedAt: nextAcknowledgedAt,
    status: nextStatus
  };
};

const requiredInductionTypes = ['hr', 'functional', 'compliance'] as const;

const buildCompletionSnapshot = ({
  track,
  mandatoryDocsComplete,
  joinedComplete,
  inductionApplicable,
  inductionComplete,
  assetsApplicable,
  assetsAcknowledged,
  managerOrSpocConfirmed,
  hrClosed
}: {
  track: 'full' | 'light';
  mandatoryDocsComplete: boolean;
  joinedComplete: boolean;
  inductionApplicable: boolean;
  inductionComplete: boolean;
  assetsApplicable: boolean;
  assetsAcknowledged: boolean;
  managerOrSpocConfirmed: boolean;
  hrClosed: boolean;
}) => {
  const normalized = {
    mandatoryDocsComplete: track === 'light' ? true : mandatoryDocsComplete,
    joinedComplete,
    inductionComplete: inductionApplicable ? inductionComplete : true,
    assetsAcknowledged: assetsApplicable ? assetsAcknowledged : true,
    managerOrSpocConfirmed: track === 'light' ? true : managerOrSpocConfirmed,
    hrClosed
  };

  const readyForClose =
    normalized.mandatoryDocsComplete &&
    normalized.joinedComplete &&
    normalized.inductionComplete &&
    normalized.assetsAcknowledged &&
    normalized.managerOrSpocConfirmed;

  const status = hrClosed
    ? 'closed'
    : readyForClose
      ? 'completed'
      : normalized.joinedComplete
        ? 'pending_activities'
        : 'in_progress';

  return {
    ...normalized,
    status
  } as const;
};

const buildJoiningLetterRefs = ({
  onboardingCaseId,
  employeeCategory,
  joiningDate
}: {
  onboardingCaseId: string;
  employeeCategory: string;
  joiningDate: Date;
}) => {
  const categoryLetterType =
    employeeCategory === 'contractor'
      ? 'contract_agreement'
      : employeeCategory === 'commission_placement'
        ? 'placement_confirmation'
        : 'appointment_letter';

  return [
    {
      type: categoryLetterType,
      generatedAt: new Date().toISOString(),
      reference: `${onboardingCaseId}:${categoryLetterType}:${joiningDate.toISOString()}`
    }
  ];
};

const parseDateInput = (value: string, fieldLabel: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`${fieldLabel} is invalid`);
  }
  return parsed;
};

const tryResolveContractTermEndDate = (
  joiningDate: Date,
  contractTerm: string | null | undefined
) => {
  const normalized = contractTerm?.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const match = normalized.match(/^(\d+)\s*(day|days|month|months|year|years)$/);
  if (!match) {
    return null;
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const endDate = new Date(joiningDate);

  if (unit.startsWith('day')) {
    endDate.setDate(endDate.getDate() + amount);
    return endDate;
  }

  if (unit.startsWith('month')) {
    endDate.setMonth(endDate.getMonth() + amount);
    return endDate;
  }

  endDate.setFullYear(endDate.getFullYear() + amount);
  return endDate;
};

const resolvePrejoiningProgress = ({
  confirmedJoiningDate,
  bgvRequired,
  bgvStatus,
  withdrawn
}: {
  confirmedJoiningDate: Date | null;
  bgvRequired: boolean;
  bgvStatus: z.infer<typeof bgvStatusSchema>;
  withdrawn?: boolean;
}) => {
  if (withdrawn) {
    return {
      overallStatus: 'withdrawn' as z.infer<typeof onboardingCaseStatusSchema>,
      prejoiningStatus: 'withdrawn' as z.infer<typeof prejoiningStatusSchema>
    };
  }

  if (!confirmedJoiningDate) {
    return {
      overallStatus: 'initiated' as z.infer<typeof onboardingCaseStatusSchema>,
      prejoiningStatus: 'initiated' as z.infer<typeof prejoiningStatusSchema>
    };
  }

  if (!bgvRequired || bgvStatus === 'not_required' || bgvStatus === 'cleared') {
    return {
      overallStatus: 'ready_to_join' as z.infer<typeof onboardingCaseStatusSchema>,
      prejoiningStatus: 'ready_to_join' as z.infer<typeof prejoiningStatusSchema>
    };
  }

  if (bgvStatus === 'in_progress' || bgvStatus === 'failed') {
    return {
      overallStatus: 'pre_joining' as z.infer<typeof onboardingCaseStatusSchema>,
      prejoiningStatus: 'bgv_in_progress' as z.infer<typeof prejoiningStatusSchema>
    };
  }

  return {
    overallStatus: 'pre_joining' as z.infer<typeof onboardingCaseStatusSchema>,
    prejoiningStatus: 'initiated' as z.infer<typeof prejoiningStatusSchema>
  };
};

const buildOnboardingChecklistRows = ({
  tenantId,
  onboardingCaseId,
  employeeCategory,
  clientIsInternalOrg,
  documentTypes
}: {
  tenantId: string;
  onboardingCaseId: string;
  employeeCategory: string;
  clientIsInternalOrg: boolean;
  documentTypes: Array<{ id: string; name: string }>;
}) =>
  documentTypes
    .map((documentType) => ({
      documentTypeId: documentType.id,
      requirementLevel: resolveDocumentRequirementLevel({
        employeeCategory,
        documentTypeName: documentType.name,
        clientIsInternalOrg
      })
    }))
    .filter((item) => item.requirementLevel !== 'n_a')
    .map((item) => ({
      tenantId,
      onboardingCaseId,
      documentTypeId: item.documentTypeId,
      requirementLevel: item.requirementLevel,
      version: 1,
      verificationStatus: 'pending_upload' as const
    }));

const backfillOnboardingChecklistIfMissing = async <
  T extends {
    id: string;
    tenantId: string;
    employeeCategory: string;
    documents: Array<unknown>;
    candidateRequisition: {
      requisition: {
        client: {
          isInternalOrg: boolean;
        };
      };
    };
  }
>(
  onboardingCase: T
) => {
  if (onboardingCase.documents.length > 0) {
    return;
  }

  const documentTypes = await prisma.hireDocumentType.findMany({
    where: {
      tenantId: onboardingCase.tenantId,
      status: 'active'
    },
    select: {
      id: true,
      name: true
    },
    orderBy: { name: 'asc' }
  });

  if (documentTypes.length === 0) {
    return;
  }

  const checklistRows = buildOnboardingChecklistRows({
    tenantId: onboardingCase.tenantId,
    onboardingCaseId: onboardingCase.id,
    employeeCategory: onboardingCase.employeeCategory,
    clientIsInternalOrg: onboardingCase.candidateRequisition.requisition.client.isInternalOrg,
    documentTypes
  });

  if (checklistRows.length === 0) {
    return;
  }

  await prisma.hireOnboardingDocument.createMany({
    data: checklistRows,
    skipDuplicates: true
  });
};

const findOnboardingCaseOrThrow = async (tenantId: string, onboardingCaseId: string) => {
  let onboardingCase = await prisma.hireOnboardingCase.findFirst({
    where: { id: onboardingCaseId, tenantId },
    include: {
      ...hireOnboardingCaseInclude,
      offer: {
        select: {
          id: true,
          version: true,
          status: true,
          joiningDate: true,
          respondedAt: true,
          candidateCompMonthlyInr: true,
          candidateAnnualCtcInr: true,
          clientBillingRateMonthlyInr: true
        }
      },
      candidateRequisition: {
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              positionTitle: true,
              ownerMembershipId: true,
              currentCity: { select: { city: true, state: true } }
            }
          },
          requisition: {
            select: {
              id: true,
              requisitionCode: true,
              positionTitle: true,
              payrollRelationship: true,
              commercialModel: true,
              derivedEmployeeCategory: true,
              workModel: true,
              budgetOrRateMonthlyInr: true,
              replacementGuaranteeDays: true,
              overheadPercent: true,
              conversionFeeEligible: true,
              conversionWindowBasis: true,
              conversionWindowDays: true,
              conversionFeeBasis: true,
              conversionFeeValue: true,
              contractTerm: true,
              client: { select: { id: true, name: true, code: true, isInternalOrg: true } }
            }
          }
        }
      }
    }
  });

  if (!onboardingCase) {
    throw new NotFoundError('Hire onboarding case', onboardingCaseId);
  }

  if (onboardingCase.documents.length === 0) {
    await backfillOnboardingChecklistIfMissing(onboardingCase);
    onboardingCase = await prisma.hireOnboardingCase.findFirst({
      where: { id: onboardingCaseId, tenantId },
      include: {
        ...hireOnboardingCaseInclude,
        offer: {
          select: {
            id: true,
            version: true,
            status: true,
            joiningDate: true,
            respondedAt: true,
            candidateCompMonthlyInr: true,
            candidateAnnualCtcInr: true,
            clientBillingRateMonthlyInr: true
          }
        },
        candidateRequisition: {
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
                positionTitle: true,
                ownerMembershipId: true,
                currentCity: { select: { city: true, state: true } }
              }
            },
            requisition: {
              select: {
                id: true,
                requisitionCode: true,
                positionTitle: true,
                payrollRelationship: true,
                commercialModel: true,
                derivedEmployeeCategory: true,
                workModel: true,
                budgetOrRateMonthlyInr: true,
                replacementGuaranteeDays: true,
                overheadPercent: true,
                conversionFeeEligible: true,
                conversionWindowBasis: true,
                conversionWindowDays: true,
                conversionFeeBasis: true,
                conversionFeeValue: true,
                contractTerm: true,
                client: { select: { id: true, name: true, code: true, isInternalOrg: true } }
              }
            }
          }
        }
      }
    });

    if (!onboardingCase) {
      throw new NotFoundError('Hire onboarding case', onboardingCaseId);
    }
  }

  return onboardingCase;
};

const attachOnboardingActivityEvents = async <
  T extends {
    id: string;
    candidateRequisition: { id: string };
  }
>(
  tenantId: string,
  onboardingCase: T
) => {
  const events = await prisma.hireActivityEvent.findMany({
    where: {
      tenantId,
      OR: [
        { entityType: 'hire_onboarding_case', entityId: onboardingCase.id },
        {
          entityType: 'hire_candidate_requisition',
          entityId: onboardingCase.candidateRequisition.id
        }
      ]
    },
    include: hireActivityInclude,
    orderBy: { createdAt: 'desc' }
  });

  return {
    ...onboardingCase,
    activityEvents: events
  };
};

const findAcceptedOfferOrThrow = async (tenantId: string, offerId: string) => {
  const offer = await prisma.hireOffer.findFirst({
    where: { id: offerId, tenantId },
    include: {
      onboardingCase: { include: hireOnboardingCaseInclude },
      candidateRequisition: {
        include: {
          requisition: {
            select: {
              id: true,
              derivedEmployeeCategory: true,
              payrollRelationship: true,
              client: {
                select: {
                  id: true,
                  isInternalOrg: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!offer) {
    throw new NotFoundError('Hire offer', offerId);
  }

  if (offer.status !== 'accepted') {
    throw new ConflictError('Onboarding can start only from an accepted offer');
  }

  return offer;
};

const assertRequisitionHasSeatCapacityForOnboarding = async ({
  tenantId,
  requisitionId,
  currentCandidateRequisitionId
}: {
  tenantId: string;
  requisitionId: string;
  currentCandidateRequisitionId: string;
}) => {
  const requisition = await prisma.hireRequisition.findFirst({
    where: { id: requisitionId, tenantId },
    select: {
      id: true,
      numberOfPositions: true
    }
  });

  if (!requisition) {
    throw new NotFoundError('Hire requisition', requisitionId);
  }

  const otherAcceptedCount = await countActiveAcceptedHirePaths(
    tenantId,
    requisitionId,
    currentCandidateRequisitionId
  );

  if (otherAcceptedCount >= requisition.numberOfPositions) {
    throw new ConflictError('All openings for this requisition are already consumed by accepted hire paths');
  }
};

export const startOnboardingCaseForAcceptedOffer = async (
  tenantId: string,
  offerId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  return createOnboardingCaseFromAcceptedOffer(tenantId, offerId, ctx);
};

export const createOnboardingCaseFromAcceptedOffer = async (
  tenantId: string,
  offerId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);
  const offer = await findAcceptedOfferOrThrow(tenantId, offerId);

  if (offer.onboardingCase) {
    return { onboardingCase: offer.onboardingCase, created: false };
  }

  await assertRequisitionHasSeatCapacityForOnboarding({
    tenantId,
    requisitionId: offer.candidateRequisition.requisition.id,
    currentCandidateRequisitionId: offer.candidateRequisitionId
  });

  const employeeCategory = offer.candidateRequisition.requisition.derivedEmployeeCategory;
  const track = resolveOnboardingTrack(
    employeeCategory,
    offer.candidateRequisition.requisition.payrollRelationship
  );
  const confirmedJoiningDate = offer.joiningDate ?? null;
  const now = new Date();

  const onboardingCase = await prisma.$transaction(async (tx) => {
    const documentTypes = await tx.hireDocumentType.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      select: {
        id: true,
        name: true
      },
      orderBy: { name: 'asc' }
    });

    const createdCase = await tx.hireOnboardingCase.create({
      data: {
        tenantId,
        candidateRequisitionId: offer.candidateRequisitionId,
        offerId: offer.id,
        employeeCategory,
        track,
        overallStatus: confirmedJoiningDate ? 'pre_joining' : 'initiated',
        startedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
      },
      include: hireOnboardingCaseInclude
    });

    await tx.hirePrejoining.create({
      data: {
        tenantId,
        onboardingCaseId: createdCase.id,
        confirmedJoiningDate,
        checklistRef: `${employeeCategory}:${track}:baseline`,
        bgvRequired: track === 'full',
        bgvStatus: track === 'full' ? 'pending' : 'not_required',
        reminderSchedule: buildReminderSchedule(confirmedJoiningDate) as Prisma.InputJsonValue,
        status: confirmedJoiningDate ? 'initiated' : 'initiated',
        createdAt: now
      }
    });

    const checklistRows = buildOnboardingChecklistRows({
      tenantId,
      onboardingCaseId: createdCase.id,
      employeeCategory,
      clientIsInternalOrg: offer.candidateRequisition.requisition.client.isInternalOrg,
      documentTypes
    });

    if (checklistRows.length > 0) {
      await tx.hireOnboardingDocument.createMany({
        data: checklistRows
      });
    }

    return tx.hireOnboardingCase.findUniqueOrThrow({
      where: { id: createdCase.id },
      include: hireOnboardingCaseInclude
    });
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_case_started',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata: {
        offerId,
        candidateRequisitionId: offer.candidateRequisitionId,
        employeeCategory,
        track
      }
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: offer.candidateRequisitionId,
      eventType: 'hire_onboarding_case_started',
      metadata: {
        offerId,
        onboardingCaseId: onboardingCase.id,
        employeeCategory,
        track,
        confirmedJoiningDate: confirmedJoiningDate?.toISOString() ?? null
      }
    },
    ctx
  );

  return { onboardingCase, created: true };
};

type OnboardingCaseListFilters = {
  status?: string;
  track?: string;
  search?: string;
};

export const listHireOnboardingCases = async (
  tenantId: string,
  ctx: HireContext,
  filters: OnboardingCaseListFilters = {}
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const search = filters.search?.trim();

  const cases = await prisma.hireOnboardingCase.findMany({
    where: {
      tenantId,
      ...(filters.status ? { overallStatus: filters.status as never } : {}),
      ...(filters.track ? { track: filters.track as never } : {}),
      ...(search
        ? {
            OR: [
              {
                candidateRequisition: {
                  candidate: { fullName: { contains: search, mode: 'insensitive' } }
                }
              },
              {
                candidateRequisition: {
                  candidate: { email: { contains: search, mode: 'insensitive' } }
                }
              },
              {
                candidateRequisition: {
                  requisition: { requisitionCode: { contains: search, mode: 'insensitive' } }
                }
              },
              {
                candidateRequisition: {
                  requisition: { positionTitle: { contains: search, mode: 'insensitive' } }
                }
              }
            ]
          }
        : {})
    },
    orderBy: { createdAt: 'desc' },
    include: {
      ...hireOnboardingCaseInclude,
      offer: {
        select: {
          id: true,
          version: true,
          status: true,
          joiningDate: true,
          respondedAt: true,
          candidateCompMonthlyInr: true,
          candidateAnnualCtcInr: true,
          clientBillingRateMonthlyInr: true
        }
      },
      candidateRequisition: {
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              currentCity: { select: { city: true, state: true } }
            }
          },
          requisition: {
            select: {
              id: true,
              requisitionCode: true,
              positionTitle: true,
              payrollRelationship: true,
              commercialModel: true,
              derivedEmployeeCategory: true,
              client: { select: { id: true, name: true, code: true } }
            }
          }
        }
      }
    }
  });

  return { onboardingCases: cases };
};

export const listHireOnboardingReferenceData = async (tenantId: string, ctx: HireContext) => {
  await ensureOnboardingAccess(tenantId, ctx);

  const [withdrawalReasons, assetAccessTypes] = await Promise.all([
    prisma.hireReason.findMany({
      where: {
        tenantId,
        reasonKind: 'offer_decline',
        status: 'active'
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        value: true,
        category: true
      }
    }),
    prisma.hireAssetAccessType.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        defaultProvidedBy: true
      }
    })
  ]);

  return {
    withdrawalReasons,
    assetAccessTypes
  };
};

const evaluateCompletionForCase = async (tenantId: string, onboardingCaseId: string) => {
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);
  const existingCompletion = onboardingCase.completion;

  const latestDocuments = new Map<string, (typeof onboardingCase.documents)[number]>();
  for (const document of onboardingCase.documents) {
    const previous = latestDocuments.get(document.documentTypeId);
    if (!previous || document.version > previous.version) {
      latestDocuments.set(document.documentTypeId, document);
    }
  }

  const mandatoryDocuments = Array.from(latestDocuments.values()).filter(
    (document) => document.requirementLevel === 'mandatory'
  );
  const mandatoryDocsComplete =
    mandatoryDocuments.length === 0 ||
    mandatoryDocuments.every((document) => document.verificationStatus === 'approved');
  const joinedComplete = onboardingCase.joining?.status === 'joined';

  const inductionApplicable = requiresInductionForCategory(onboardingCase.employeeCategory);
  const inductionComplete = inductionApplicable
    ? requiredInductionTypes.every((type) =>
        onboardingCase.inductions.some(
          (induction) => induction.inductionType === type && induction.status === 'completed'
        )
      )
    : true;

  const assetsApplicable = supportsAssetAllocationForCategory(onboardingCase.employeeCategory);
  const assetsAcknowledged = assetsApplicable
    ? onboardingCase.assetAllocations.length > 0 &&
      onboardingCase.assetAllocations.every(
        (allocation) => allocation.status === 'acknowledged'
      )
    : true;

  const snapshot = buildCompletionSnapshot({
    track: onboardingCase.track,
    mandatoryDocsComplete,
    joinedComplete,
    inductionApplicable,
    inductionComplete,
    assetsApplicable,
    assetsAcknowledged,
    managerOrSpocConfirmed: existingCompletion?.managerOrSpocConfirmed ?? false,
    hrClosed: existingCompletion?.hrClosed ?? false
  });

  const completion = await prisma.hireOnboardingCompletion.upsert({
    where: {
      onboardingCaseId: onboardingCase.id
    },
    update: {
      mandatoryDocsComplete: snapshot.mandatoryDocsComplete,
      joinedComplete: snapshot.joinedComplete,
      inductionComplete: snapshot.inductionComplete,
      assetsAcknowledged: snapshot.assetsAcknowledged,
      managerOrSpocConfirmed: snapshot.managerOrSpocConfirmed,
      hrClosed: snapshot.hrClosed,
      status: snapshot.status
    },
    create: {
      tenantId,
      onboardingCaseId: onboardingCase.id,
      mandatoryDocsComplete: snapshot.mandatoryDocsComplete,
      joinedComplete: snapshot.joinedComplete,
      inductionComplete: snapshot.inductionComplete,
      assetsAcknowledged: snapshot.assetsAcknowledged,
      managerOrSpocConfirmed: snapshot.managerOrSpocConfirmed,
      hrClosed: snapshot.hrClosed,
      status: snapshot.status
    }
  });

  if (
    (snapshot.status === 'completed' || snapshot.status === 'closed') &&
    onboardingCase.overallStatus !== 'completed'
  ) {
    await prisma.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        overallStatus: 'completed'
      }
    });
  }

  return {
    completion,
    snapshot,
    onboardingCase: await findOnboardingCaseOrThrow(tenantId, onboardingCase.id)
  };
};

export const evaluateHireOnboardingCompletion = async (
  tenantId: string,
  onboardingCaseId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const result = await evaluateCompletionForCase(tenantId, onboardingCaseId);

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCaseId,
      eventType: 'hire_onboarding_completion_evaluated',
      metadata: result.snapshot
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_completion_evaluated',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCaseId,
      metadata: result.snapshot
    },
    ctx
  );

  return result;
};

export const confirmHireOnboardingManagerOrSpoc = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = managerOrSpocConfirmationSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (onboardingCase.track === 'light') {
    throw new ValidationError('Manager or SPOC confirmation is not required for light-track onboarding');
  }

  await prisma.hireOnboardingCompletion.upsert({
    where: {
      onboardingCaseId: onboardingCase.id
    },
    update: {
      managerOrSpocConfirmed: true
    },
    create: {
      tenantId,
      onboardingCaseId: onboardingCase.id,
      managerOrSpocConfirmed: true
    }
  });

  const result = await evaluateCompletionForCase(tenantId, onboardingCase.id);
  const metadata = {
    ...result.snapshot,
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType: 'hire_onboarding_manager_or_spoc_confirmed',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_onboarding_manager_or_spoc_confirmed',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_manager_or_spoc_confirmed',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata
    },
    ctx
  );

  return result;
};

export const closeHireOnboarding = async (
  tenantId: string,
  onboardingCaseId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const evaluated = await evaluateCompletionForCase(tenantId, onboardingCaseId);

  if (evaluated.snapshot.status !== 'completed') {
    throw new ConflictError('Onboarding cannot be closed until all applicable completion criteria are satisfied');
  }

  await prisma.hireOnboardingCompletion.update({
    where: {
      onboardingCaseId
    },
    data: {
      hrClosed: true,
      status: 'closed'
    }
  });

  await prisma.hireOnboardingCase.update({
    where: { id: onboardingCaseId },
    data: {
      overallStatus: 'completed'
    }
  });

  const result = await evaluateCompletionForCase(tenantId, onboardingCaseId);

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCaseId,
      eventType: 'hire_onboarding_closed',
      metadata: result.snapshot
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: result.onboardingCase.candidateRequisitionId,
      eventType: 'hire_onboarding_closed',
      metadata: result.snapshot
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_closed',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCaseId,
      metadata: result.snapshot
    },
    ctx
  );

  return result;
};

export const getHireOnboardingCase = async (
  tenantId: string,
  onboardingCaseId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);
  return attachOnboardingActivityEvents(tenantId, onboardingCase);
};

export const listHireOnboardingDocuments = async (
  tenantId: string,
  onboardingCaseId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);
  return { documents: onboardingCase.documents };
};

export const getHireOnboardingDocumentFile = async (
  tenantId: string,
  documentId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const document = await prisma.hireOnboardingDocument.findFirst({
    where: {
      id: documentId,
      tenantId
    },
    select: {
      id: true,
      onboardingCaseId: true,
      documentRef: true,
      originalFileName: true,
      mimeType: true
    }
  });

  if (!document) {
    throw new NotFoundError('Onboarding document', documentId);
  }

  if (!document.documentRef) {
    throw new ConflictError('No uploaded file is available for this onboarding document');
  }

  return { document };
};

export const submitHireOnboardingDocument = async (
  tenantId: string,
  onboardingCaseId: string,
  input: {
    documentTypeId: string;
    documentRef: string;
    originalFileName: string;
    mimeType: string | null;
    fileSizeBytes: number;
    documentNumber?: string | null;
  },
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  const latestDocument = onboardingCase.documents.find(
    (item) => item.documentTypeId === input.documentTypeId
  );

  if (!latestDocument) {
    throw new NotFoundError('Onboarding checklist document type', input.documentTypeId);
  }

  assertDocumentNumberValidity({
    validationKind: latestDocument.documentType.validationKind,
    documentNumber: input.documentNumber ?? null
  });

  if (
    latestDocument.verificationStatus === 'submitted' ||
    latestDocument.verificationStatus === 'under_verification'
  ) {
    throw new ConflictError('This document is already submitted and awaiting verification');
  }

  if (latestDocument.verificationStatus === 'approved') {
    throw new ConflictError('This document is already approved');
  }

  const document = await prisma.$transaction(async (tx) => {
    if (latestDocument.verificationStatus === 'pending_upload') {
      return tx.hireOnboardingDocument.update({
        where: { id: latestDocument.id },
        data: {
          documentRef: input.documentRef,
          originalFileName: input.originalFileName,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
          documentNumber: input.documentNumber?.trim() ? input.documentNumber.trim() : null,
          verificationStatus: 'submitted',
          verifiedByMembershipId: null,
          rejectionRemark: null
        },
        include: {
          documentType: true,
          verifiedBy: { select: onboardingActorSelect }
        }
      });
    }

    if (
      latestDocument.verificationStatus === 'rejected' &&
      latestDocument.documentType.supportsVersions
    ) {
      return tx.hireOnboardingDocument.create({
        data: {
          tenantId,
          onboardingCaseId,
          documentTypeId: latestDocument.documentTypeId,
          requirementLevel: latestDocument.requirementLevel,
          version: latestDocument.version + 1,
          documentRef: input.documentRef,
          originalFileName: input.originalFileName,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
          documentNumber: input.documentNumber?.trim() ? input.documentNumber.trim() : null,
          verificationStatus: 'submitted'
        },
        include: {
          documentType: true,
          verifiedBy: { select: onboardingActorSelect }
        }
      });
    }

    throw new ConflictError('This document cannot be resubmitted in its current state');
  });

  const metadata = {
    onboardingCaseId,
    documentId: document.id,
    documentTypeId: document.documentTypeId,
    documentType: document.documentType.name,
    version: document.version,
    requirementLevel: document.requirementLevel,
    originalFileName: document.originalFileName,
    documentNumber: document.documentNumber ?? null
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCaseId,
      eventType: 'hire_onboarding_document_submitted',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_onboarding_document_submitted',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_document_submitted',
      entityType: 'hire_onboarding_document',
      entityId: document.id,
      metadata
    },
    ctx
  );

  return { document };
};

export const verifyHireOnboardingDocument = async (
  tenantId: string,
  documentId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingDocumentVerificationSchema.parse(input);

  const document = await prisma.hireOnboardingDocument.findFirst({
    where: { id: documentId, tenantId },
    include: {
      documentType: true,
      onboardingCase: {
        select: {
          id: true,
          candidateRequisitionId: true
        }
      }
    }
  });

  if (!document) {
    throw new NotFoundError('Onboarding document', documentId);
  }

  if (document.verificationStatus === 'pending_upload') {
    throw new ConflictError('Upload the document before verifying it');
  }

  const updated = await prisma.hireOnboardingDocument.update({
    where: { id: document.id },
    data: {
      verificationStatus: payload.decision,
      verifiedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      rejectionRemark: payload.decision === 'rejected' ? payload.rejectionRemark : null
    },
    include: {
      documentType: true,
      verifiedBy: {
        select: onboardingActorSelect
      }
    }
  });

  const eventType =
    payload.decision === 'approved'
      ? 'hire_onboarding_document_approved'
      : payload.decision === 'rejected'
        ? 'hire_onboarding_document_rejected'
        : 'hire_onboarding_document_under_verification';

  const metadata = {
    onboardingCaseId: document.onboardingCaseId,
    documentId: document.id,
    documentTypeId: document.documentTypeId,
    documentType: document.documentType.name,
    version: document.version,
    decision: payload.decision,
    rejectionRemark: payload.rejectionRemark ?? null
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: document.onboardingCaseId,
      eventType,
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: document.onboardingCase.candidateRequisitionId,
      eventType,
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: eventType,
      entityType: 'hire_onboarding_document',
      entityId: document.id,
      metadata
    },
    ctx
  );

  return { document: updated };
};

export const recordHireJoining = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = joiningInputSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (onboardingCase.joining?.status === 'joined') {
    throw new ConflictError('Joining is already recorded for this onboarding case');
  }

  if (onboardingCase.overallStatus === 'withdrawn') {
    throw new ConflictError('Withdrawn onboarding cases cannot be joined');
  }

  await assertRequisitionHasSeatCapacityForOnboarding({
    tenantId,
    requisitionId: onboardingCase.candidateRequisition.requisition.id,
    currentCandidateRequisitionId: onboardingCase.candidateRequisitionId
  });

  const joiningDate = parseDateInput(payload.joiningDate, 'Joining date');
  const shouldTriggerPayroll = shouldTriggerPayrollForCategory(onboardingCase.employeeCategory);
  const placementFeeEventId =
    onboardingCase.employeeCategory === 'commission_placement'
      ? `placement-fee:${onboardingCase.id}`
      : null;
  const replacementGuaranteeStartDate =
    onboardingCase.employeeCategory === 'commission_placement' ? joiningDate : null;

  const result = await prisma.$transaction(async (tx) => {
    let employeeId = onboardingCase.employeeId;

    if (onboardingCase.employeeCategory === 'commission_placement') {
      employeeId = null;
    } else if (!employeeId) {
      const email =
        payload.clientIssuedEmail ??
        onboardingCase.candidateRequisition.candidate.email ??
        `hire.${onboardingCase.candidateRequisition.candidate.id}@placeholder.local`;

      const existingEmployee = await tx.employee.findFirst({
        where: {
          tenantId,
          email: {
            equals: email.trim().toLowerCase(),
            mode: 'insensitive'
          }
        }
      });

      if (existingEmployee) {
        employeeId = existingEmployee.id;
        await tx.employee.update({
          where: { id: employeeId },
          data: {
            employeeStatus: 'onboarding',
            employmentStatus: 'active'
          }
        });
      } else {
        const createdEmployee = await tx.employee.create({
          data: {
            tenantId,
            displayName: onboardingCase.candidateRequisition.candidate.fullName,
            email: email.trim().toLowerCase(),
            designation: onboardingCase.candidateRequisition.requisition.positionTitle,
            joiningCompanyName: onboardingCase.candidateRequisition.requisition.client.name,
            joinDate: joiningDate,
            employeeStatus: 'onboarding',
            employmentStatus: 'active',
            employmentType: resolveEmployeeEmploymentType(onboardingCase.employeeCategory),
            workMode: resolveEmployeeWorkMode(onboardingCase.candidateRequisition.requisition.workModel)
          }
        });

        employeeId = createdEmployee.id;

        if (onboardingCase.candidateRequisition.candidate.phone) {
          await tx.employeePersonalDetails.create({
            data: {
              tenantId,
              employeeId,
              phone: onboardingCase.candidateRequisition.candidate.phone
            }
          });
        }
      }
    }

    const joining =
      onboardingCase.joining
        ? await tx.hireJoining.update({
            where: { onboardingCaseId: onboardingCase.id },
            data: {
              employeeId,
              joiningDate,
              generatedLetterRefs: buildJoiningLetterRefs({
                onboardingCaseId: onboardingCase.id,
                employeeCategory: onboardingCase.employeeCategory,
                joiningDate
              }) as Prisma.InputJsonValue,
              ndaAcknowledgedAt: payload.ndaAccepted ? new Date() : null,
              policyAcknowledgements: payload.policyAcknowledgements as Prisma.InputJsonValue,
              payrollEnrollmentTriggered: shouldTriggerPayroll,
              clientIssuedEmployeeId: payload.clientIssuedEmployeeId,
              clientIssuedEmail: payload.clientIssuedEmail,
              placementFeeEventId,
              replacementGuaranteeStartDate,
              status: 'joined'
            },
            include: {
              employee: {
                select: {
                  id: true,
                  displayName: true,
                  email: true,
                  employeeCode: true,
                  designation: true,
                  employmentType: true,
                  workMode: true,
                  joinDate: true
                }
              }
            }
          })
        : await tx.hireJoining.create({
            data: {
              tenantId,
              onboardingCaseId: onboardingCase.id,
              employeeId,
              joiningDate,
              generatedLetterRefs: buildJoiningLetterRefs({
                onboardingCaseId: onboardingCase.id,
                employeeCategory: onboardingCase.employeeCategory,
                joiningDate
              }) as Prisma.InputJsonValue,
              ndaAcknowledgedAt: payload.ndaAccepted ? new Date() : null,
              policyAcknowledgements: payload.policyAcknowledgements as Prisma.InputJsonValue,
              payrollEnrollmentTriggered: shouldTriggerPayroll,
              clientIssuedEmployeeId: payload.clientIssuedEmployeeId,
              clientIssuedEmail: payload.clientIssuedEmail,
              placementFeeEventId,
              replacementGuaranteeStartDate,
              noShowGraceDays: 3,
              status: 'joined'
            },
            include: {
              employee: {
                select: {
                  id: true,
                  displayName: true,
                  email: true,
                  employeeCode: true,
                  designation: true,
                  employmentType: true,
                  workMode: true,
                  joinDate: true
                }
              }
            }
          });

    const updatedCase = await tx.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        employeeId,
        overallStatus: 'joined'
      },
      include: hireOnboardingCaseInclude
    });

    await tx.hireOffer.update({
      where: { id: onboardingCase.offerId },
      data: {
        joiningDate
      }
    });

    await tx.hireCandidateRequisition.update({
      where: { id: onboardingCase.candidateRequisitionId },
      data: {
        status: 'joined',
        onHoldDueToRequirement: false
      }
    });

    const placementOutcome = await createPlacementFromJoiningTx(tx, {
      tenantId,
      candidateRequisitionId: onboardingCase.candidateRequisitionId,
      offerId: onboardingCase.offerId,
      onboardingCaseId: onboardingCase.id,
      employeeId,
      clientId: onboardingCase.candidateRequisition.requisition.client.id,
      placementType: onboardingCase.candidateRequisition.requisition.commercialModel,
      payrollRelationship: onboardingCase.candidateRequisition.requisition.payrollRelationship,
      placementDate: joiningDate,
      replacementGuaranteeStartDate,
      replacementGuaranteeDays:
        onboardingCase.candidateRequisition.requisition.replacementGuaranteeDays ?? null,
      candidateCostMonthlyInr: onboardingCase.offer.candidateCompMonthlyInr,
      clientBillingRateMonthlyInr:
        onboardingCase.offer.clientBillingRateMonthlyInr ??
        onboardingCase.candidateRequisition.requisition.budgetOrRateMonthlyInr,
      overheadPercent: onboardingCase.candidateRequisition.requisition.overheadPercent,
      conversionEligible: onboardingCase.candidateRequisition.requisition.conversionFeeEligible,
      conversionWindowBasis:
        onboardingCase.candidateRequisition.requisition.conversionWindowBasis ?? null,
      conversionWindowDays:
        onboardingCase.candidateRequisition.requisition.conversionWindowDays ?? null,
      conversionFeeBasis:
        onboardingCase.candidateRequisition.requisition.conversionFeeBasis ?? null,
      conversionFeeValue: onboardingCase.candidateRequisition.requisition.conversionFeeValue,
      contractTermEndDate: tryResolveContractTermEndDate(
        joiningDate,
        onboardingCase.candidateRequisition.requisition.contractTerm
      )
    });

    await syncHireRequisitionPositionsFilled(
      tenantId,
      onboardingCase.candidateRequisition.requisition.id,
      tx
    );

    return { joining, onboardingCase: updatedCase, placementOutcome };
  });

  const raisedPlacementFee =
    onboardingCase.employeeCategory === 'commission_placement'
      ? await (async () => {
          try {
            return await raisePlacementFeeEvent(
              tenantId,
              result.placementOutcome.placement.id,
              ctx
            );
          } catch (error) {
            logger.warn({
              service: 'hire-onboarding',
              message:
                'Primary commission placement fee raise failed after joining; running automatic recovery',
              tenantId,
              onboardingCaseId,
              placementId: result.placementOutcome.placement.id,
              error: error instanceof Error ? error.message : 'Unknown fee raise error'
            });

            return recoverCommissionPlacementFeeEvent(
              tenantId,
              result.placementOutcome.placement.id
            );
          }
        })()
      : { feeEvent: null };

  const effectivePlacementFeeEventId =
    raisedPlacementFee.feeEvent?.id ?? placementFeeEventId;

  if (
    effectivePlacementFeeEventId &&
    result.joining.placementFeeEventId !== effectivePlacementFeeEventId
  ) {
    await prisma.hireJoining.update({
      where: { onboardingCaseId: onboardingCase.id },
      data: {
        placementFeeEventId: effectivePlacementFeeEventId
      }
    });
    result.joining.placementFeeEventId = effectivePlacementFeeEventId;
  }

  const metadata = {
    onboardingCaseId,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    employeeId: result.joining.employeeId,
    joiningDate: joiningDate.toISOString(),
    payrollEnrollmentTriggered: shouldTriggerPayroll,
    placementFeeEventId: effectivePlacementFeeEventId,
    replacementGuaranteeStartDate: replacementGuaranteeStartDate?.toISOString() ?? null,
    clientIssuedEmployeeId: payload.clientIssuedEmployeeId,
    clientIssuedEmail: payload.clientIssuedEmail,
    placementId: result.placementOutcome.placement.id,
    contractId: result.placementOutcome.contract?.id ?? null,
    remarks: payload.remarks ?? null
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType: 'hire_joining_recorded',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_joining_recorded',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType: 'hire_placement_created',
      metadata: {
        placementId: result.placementOutcome.placement.id,
        contractId: result.placementOutcome.contract?.id ?? null,
        placementType: onboardingCase.candidateRequisition.requisition.commercialModel,
        payrollRelationship: onboardingCase.candidateRequisition.requisition.payrollRelationship
      }
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_placement_created',
      metadata: {
        placementId: result.placementOutcome.placement.id,
        contractId: result.placementOutcome.contract?.id ?? null,
        placementType: onboardingCase.candidateRequisition.requisition.commercialModel,
        payrollRelationship: onboardingCase.candidateRequisition.requisition.payrollRelationship
      }
    },
    ctx
  );

  if (result.placementOutcome.contract) {
    await recordHireActivity(
      {
        tenantId,
        entityType: 'hire_contract',
        entityId: result.placementOutcome.contract.id,
        eventType: 'hire_contract_created',
        metadata: {
          placementId: result.placementOutcome.placement.id,
          contractId: result.placementOutcome.contract.id,
          candidateRequisitionId: onboardingCase.candidateRequisitionId
        }
      },
      ctx
    );

    await writeHireAudit(
      {
        tenantId,
        action: 'hire_contract_created',
        entityType: 'hire_contract',
        entityId: result.placementOutcome.contract.id,
        metadata: {
          onboardingCaseId,
          candidateRequisitionId: onboardingCase.candidateRequisitionId,
          placementId: result.placementOutcome.placement.id
        }
      },
      ctx
    );
  }

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_joining_recorded',
      entityType: 'hire_joining',
      entityId: result.joining.id,
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_placement_created',
      entityType: 'hire_placement',
      entityId: result.placementOutcome.placement.id,
      metadata: {
        onboardingCaseId,
        candidateRequisitionId: onboardingCase.candidateRequisitionId,
        contractId: result.placementOutcome.contract?.id ?? null
      }
    },
    ctx
  );

  return result;
};

export const recordHireNoShow = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = noShowInputSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (!onboardingCase.joining) {
    throw new ConflictError('Record joining before marking a no show');
  }

  const eventDate = payload.eventDate
    ? parseDateInput(payload.eventDate, 'No show date')
    : new Date();
  const graceDays = onboardingCase.joining.noShowGraceDays;
  const graceEnd = new Date(onboardingCase.joining.joiningDate);
  graceEnd.setDate(graceEnd.getDate() + graceDays);

  if (eventDate > graceEnd) {
    throw new ConflictError(`No show can be recorded only within ${String(graceDays)} days of joining`);
  }

  const previousPayrollEnrollmentTriggered = onboardingCase.joining.payrollEnrollmentTriggered;
  const previousPlacementFeeEventId = onboardingCase.joining.placementFeeEventId;
  const previousReplacementGuaranteeStartDate =
    onboardingCase.joining.replacementGuaranteeStartDate;

  const joining = await prisma.$transaction(async (tx) => {
    const updatedJoining = await tx.hireJoining.update({
      where: { onboardingCaseId: onboardingCase.id },
      data: {
        payrollEnrollmentTriggered: false,
        placementFeeEventId: null,
        replacementGuaranteeStartDate: null,
        status: 'no_show'
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true,
            employeeCode: true,
            designation: true,
            employmentType: true,
            workMode: true,
            joinDate: true
          }
        }
      }
    });

    await tx.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        overallStatus: 'deferred'
      }
    });

    if (onboardingCase.prejoining) {
      await tx.hirePrejoining.update({
        where: { onboardingCaseId: onboardingCase.id },
        data: {
          status: 'deferred'
        }
      });
    }

    if (updatedJoining.employeeId) {
      await tx.employee.updateMany({
        where: {
          id: updatedJoining.employeeId,
          employeeStatus: 'onboarding'
        },
        data: {
          employeeStatus: 'inactive',
          employmentStatus: 'inactive',
          joinDate: null
        }
      });
    }

    await tx.hireCandidateRequisition.update({
      where: { id: onboardingCase.candidateRequisitionId },
      data: {
        status: 'on_hold'
      }
    });

    const placement = await tx.hirePlacement.findFirst({
      where: {
        tenantId,
        offerId: onboardingCase.offerId
      },
      select: {
        id: true
      }
    });

    if (placement) {
      await tx.hirePlacement.update({
        where: { id: placement.id },
        data: {
          status: 'cancelled'
        }
      });

      await tx.hireContract.updateMany({
        where: {
          tenantId,
          placementId: placement.id,
          status: {
            in: ['active', 'extended', 'on_hold', 'conversion_in_progress']
          }
        },
        data: {
          status: 'terminated',
          lastWorkingDay: eventDate
        }
      });
    }

    if (previousPlacementFeeEventId) {
      await tx.hireFeeEvent.updateMany({
        where: {
          tenantId,
          id: previousPlacementFeeEventId,
          status: 'pending'
        },
        data: {
          status: 'void'
        }
      });
    }

    await syncHireRequisitionPositionsFilled(
      tenantId,
      onboardingCase.candidateRequisition.requisitionId,
      tx
    );

    return updatedJoining;
  });

  const metadata = {
    onboardingCaseId,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    joiningId: joining.id,
    eventDate: eventDate.toISOString(),
    voidedPayrollEnrollmentTriggered: previousPayrollEnrollmentTriggered,
    voidedPlacementFeeEventId: previousPlacementFeeEventId,
    voidedReplacementGuaranteeStartDate:
      previousReplacementGuaranteeStartDate?.toISOString() ?? null,
    routedOverallStatus: 'deferred',
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType: 'hire_joining_no_show_recorded',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_joining_no_show_recorded',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_joining_no_show_recorded',
      entityType: 'hire_joining',
      entityId: joining.id,
      metadata
    },
    ctx
  );

  return { joining };
};

export const updateHireOnboardingPrejoining = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingPrejoiningUpdateSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (!onboardingCase.prejoining) {
    throw new ConflictError('Pre-joining record is missing for this onboarding case');
  }

  if (onboardingCase.overallStatus === 'withdrawn' || onboardingCase.prejoining.status === 'withdrawn') {
    throw new ConflictError('Withdrawn onboarding cases cannot be updated');
  }

  const confirmedJoiningDate =
    payload.confirmedJoiningDate !== undefined
      ? payload.confirmedJoiningDate
        ? parseDateInput(payload.confirmedJoiningDate, 'Confirmed joining date')
        : null
      : onboardingCase.prejoining.confirmedJoiningDate;
  const bgvStatus = payload.bgvStatus ?? onboardingCase.prejoining.bgvStatus;
  const progress = resolvePrejoiningProgress({
    confirmedJoiningDate,
    bgvRequired: onboardingCase.prejoining.bgvRequired,
    bgvStatus
  });

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hirePrejoining.update({
      where: { onboardingCaseId: onboardingCase.id },
      data: {
        confirmedJoiningDate,
        bgvVendor: payload.bgvVendor !== undefined ? payload.bgvVendor : undefined,
        bgvTatDays: payload.bgvTatDays !== undefined ? payload.bgvTatDays : undefined,
        bgvStatus,
        reminderSchedule: buildReminderSchedule(confirmedJoiningDate) as Prisma.InputJsonValue,
        status: progress.prejoiningStatus
      }
    });

    await tx.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        overallStatus: progress.overallStatus
      }
    });

    return tx.hireOnboardingCase.findUniqueOrThrow({
      where: { id: onboardingCase.id },
      include: hireOnboardingCaseInclude
    });
  });

  const metadata = {
    onboardingCaseId,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    confirmedJoiningDate: confirmedJoiningDate?.toISOString() ?? null,
    bgvStatus,
    bgvVendor: payload.bgvVendor !== undefined ? payload.bgvVendor : onboardingCase.prejoining.bgvVendor,
    bgvTatDays: payload.bgvTatDays !== undefined ? payload.bgvTatDays : onboardingCase.prejoining.bgvTatDays,
    remarks: payload.remarks ?? null
  };

  if (payload.confirmedJoiningDate !== undefined) {
    await recordHireActivity(
      {
        tenantId,
        entityType: 'hire_onboarding_case',
        entityId: onboardingCase.id,
        eventType: 'hire_onboarding_joining_date_confirmed',
        metadata
      },
      ctx
    );
  }

  if (
    payload.bgvStatus !== undefined ||
    payload.bgvVendor !== undefined ||
    payload.bgvTatDays !== undefined
  ) {
    await recordHireActivity(
      {
        tenantId,
        entityType: 'hire_onboarding_case',
        entityId: onboardingCase.id,
        eventType: 'hire_onboarding_bgv_updated',
        metadata
      },
      ctx
    );
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_onboarding_prejoining_updated',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_prejoining_updated',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata
    },
    ctx
  );

  return { onboardingCase: updated };
};

export const deferHireOnboardingCase = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingDeferralSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (!onboardingCase.prejoining) {
    throw new ConflictError('Pre-joining record is missing for this onboarding case');
  }

  if (onboardingCase.overallStatus === 'withdrawn') {
    throw new ConflictError('Withdrawn onboarding cases cannot be deferred');
  }

  const newJoiningDate = parseDateInput(payload.newJoiningDate, 'Deferred joining date');
  const previousJoiningDate = onboardingCase.prejoining.confirmedJoiningDate;
  const previousHistory = Array.isArray(onboardingCase.prejoining.deferralHistory)
    ? onboardingCase.prejoining.deferralHistory
    : [];
  const nextHistory = [
    ...previousHistory,
    {
      deferredAt: new Date().toISOString(),
      previousJoiningDate: previousJoiningDate?.toISOString() ?? null,
      newJoiningDate: newJoiningDate.toISOString(),
      remarks: payload.remarks,
      actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
    }
  ];

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hirePrejoining.update({
      where: { onboardingCaseId: onboardingCase.id },
      data: {
        confirmedJoiningDate: newJoiningDate,
        deferralHistory: nextHistory as Prisma.InputJsonValue,
        reminderSchedule: buildReminderSchedule(newJoiningDate) as Prisma.InputJsonValue,
        status: 'deferred'
      }
    });

    await tx.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        overallStatus: 'deferred'
      }
    });

    return tx.hireOnboardingCase.findUniqueOrThrow({
      where: { id: onboardingCase.id },
      include: hireOnboardingCaseInclude
    });
  });

  const metadata = {
    onboardingCaseId,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    previousJoiningDate: previousJoiningDate?.toISOString() ?? null,
    newJoiningDate: newJoiningDate.toISOString(),
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType: 'hire_onboarding_deferred',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_onboarding_deferred',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_deferred',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata
    },
    ctx
  );

  return { onboardingCase: updated };
};

export const withdrawHireOnboardingCase = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingWithdrawSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (!onboardingCase.prejoining) {
    throw new ConflictError('Pre-joining record is missing for this onboarding case');
  }

  if (onboardingCase.overallStatus === 'withdrawn') {
    throw new ConflictError('This onboarding case is already withdrawn');
  }

  const reason = await prisma.hireReason.findFirst({
    where: {
      id: payload.withdrawnReasonId,
      tenantId,
      reasonKind: 'offer_decline',
      status: 'active'
    }
  });

  if (!reason) {
    throw new NotFoundError('Hire withdrawal reason', payload.withdrawnReasonId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hirePrejoining.update({
      where: { onboardingCaseId: onboardingCase.id },
      data: {
        withdrawnReasonId: reason.id,
        status: 'withdrawn'
      }
    });

    await tx.hireOnboardingCase.update({
      where: { id: onboardingCase.id },
      data: {
        overallStatus: 'withdrawn'
      }
    });

    await syncHireRequisitionPositionsFilled(
      tenantId,
      onboardingCase.candidateRequisition.requisitionId,
      tx
    );

    return tx.hireOnboardingCase.findUniqueOrThrow({
      where: { id: onboardingCase.id },
      include: hireOnboardingCaseInclude
    });
  });

  const metadata = {
    onboardingCaseId,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    withdrawnReasonId: reason.id,
    withdrawnReason: reason.value,
    remarks: payload.remarks
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType: 'hire_onboarding_withdrawn',
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType: 'hire_onboarding_withdrawn',
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_withdrawn',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata
    },
    ctx
  );

  return { onboardingCase: updated };
};

export const upsertHireInduction = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingInductionSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (onboardingCase.track !== 'full') {
    throw new ValidationError('Light-track onboarding does not use induction');
  }

  const scheduledAt = payload.scheduledAt
    ? parseDateInput(payload.scheduledAt, 'Induction schedule')
    : null;
  const attendanceStatus = payload.attendanceStatus ?? 'pending';
  const status = resolveInductionStatus({
    status: payload.status,
    scheduledAt,
    attendanceStatus
  });

  const induction = await prisma.hireInduction.upsert({
    where: {
      tenantId_onboardingCaseId_inductionType: {
        tenantId,
        onboardingCaseId: onboardingCase.id,
        inductionType: payload.inductionType
      }
    },
    update: {
      scheduledAt,
      attendanceStatus,
      feedback: payload.feedback,
      status
    },
    create: {
      tenantId,
      onboardingCaseId: onboardingCase.id,
      inductionType: payload.inductionType,
      scheduledAt,
      attendanceStatus,
      feedback: payload.feedback,
      status
    }
  });

  const eventType = induction.status === 'completed'
    ? 'hire_induction_completed'
    : 'hire_induction_scheduled';
  const metadata = {
    onboardingCaseId: onboardingCase.id,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    inductionType: induction.inductionType,
    scheduledAt: induction.scheduledAt?.toISOString() ?? null,
    attendanceStatus: induction.attendanceStatus,
    status: induction.status,
    feedback: induction.feedback
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType,
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType,
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: eventType,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata
    },
    ctx
  );

  return {
    induction,
    onboardingCase: await findOnboardingCaseOrThrow(tenantId, onboardingCase.id)
  };
};

export const createHireAssetAllocation = async (
  tenantId: string,
  onboardingCaseId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingAssetCreateSchema.parse(input);
  const onboardingCase = await findOnboardingCaseOrThrow(tenantId, onboardingCaseId);

  if (!supportsAssetAllocationForCategory(onboardingCase.employeeCategory)) {
    throw new ValidationError('This onboarding track does not require asset allocation');
  }

  const assetAccessType = await prisma.hireAssetAccessType.findFirst({
    where: {
      id: payload.assetAccessTypeId,
      tenantId,
      status: 'active'
    },
    select: {
      id: true,
      name: true,
      defaultProvidedBy: true
    }
  });

  if (!assetAccessType) {
    throw new NotFoundError('Hire asset access type', payload.assetAccessTypeId);
  }

  const providedBy = payload.providedBy ??
    (assetAccessType.defaultProvidedBy === 'client' ? 'client' : 'agency');
  const rawIssuedAt = payload.issuedAt ? parseDateInput(payload.issuedAt, 'Issued at') : null;
  const rawAcknowledgedAt = payload.acknowledgedAt
    ? parseDateInput(payload.acknowledgedAt, 'Acknowledged at')
    : null;
  const { issuedAt, acknowledgedAt, status } = normalizeAssetAllocationTransition({
    requestedStatus: payload.status,
    issuedAt: rawIssuedAt,
    acknowledgedAt: rawAcknowledgedAt
  });

  const allocation = await prisma.hireAssetAllocation.create({
    data: {
      tenantId,
      onboardingCaseId: onboardingCase.id,
      assetAccessTypeId: assetAccessType.id,
      providedBy,
      assetRef: payload.assetRef,
      issuedAt,
      acknowledgedAt,
      status
    },
    include: {
      assetAccessType: {
        select: {
          id: true,
          name: true,
          defaultProvidedBy: true
        }
      }
    }
  });

  const eventType = allocation.status === 'acknowledged'
    ? 'hire_asset_acknowledged'
    : 'hire_asset_requested';
  const metadata = {
    onboardingCaseId: onboardingCase.id,
    candidateRequisitionId: onboardingCase.candidateRequisitionId,
    assetAllocationId: allocation.id,
    assetAccessType: allocation.assetAccessType.name,
    providedBy: allocation.providedBy,
    status: allocation.status,
    assetRef: allocation.assetRef,
    issuedAt: allocation.issuedAt?.toISOString() ?? null,
    acknowledgedAt: allocation.acknowledgedAt?.toISOString() ?? null
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      eventType,
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: onboardingCase.candidateRequisitionId,
      eventType,
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: eventType,
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata
    },
    ctx
  );

  return {
    assetAllocation: allocation,
    onboardingCase: await findOnboardingCaseOrThrow(tenantId, onboardingCase.id)
  };
};

export const updateHireAssetAllocation = async (
  tenantId: string,
  allocationId: string,
  input: unknown,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const payload = onboardingAssetUpdateSchema.parse(input);
  const allocation = await prisma.hireAssetAllocation.findFirst({
    where: {
      id: allocationId,
      tenantId
    },
    include: {
      assetAccessType: {
        select: {
          id: true,
          name: true,
          defaultProvidedBy: true
        }
      },
      onboardingCase: {
        select: {
          id: true,
          employeeCategory: true,
          candidateRequisitionId: true
        }
      }
    }
  });

  if (!allocation) {
    throw new NotFoundError('Hire asset allocation', allocationId);
  }

  if (!supportsAssetAllocationForCategory(allocation.onboardingCase.employeeCategory)) {
    throw new ValidationError('This onboarding track does not require asset allocation');
  }

  const rawIssuedAt = payload.issuedAt !== undefined
    ? (payload.issuedAt ? parseDateInput(payload.issuedAt, 'Issued at') : null)
    : allocation.issuedAt;
  const rawAcknowledgedAt = payload.acknowledgedAt !== undefined
    ? (payload.acknowledgedAt ? parseDateInput(payload.acknowledgedAt, 'Acknowledged at') : null)
    : allocation.acknowledgedAt;
  const { issuedAt, acknowledgedAt, status } = normalizeAssetAllocationTransition({
    requestedStatus: payload.status,
    issuedAt: rawIssuedAt,
    acknowledgedAt: rawAcknowledgedAt
  });

  const updated = await prisma.hireAssetAllocation.update({
    where: { id: allocation.id },
    data: {
      providedBy: payload.providedBy ?? allocation.providedBy,
      assetRef: payload.assetRef !== undefined ? payload.assetRef : allocation.assetRef,
      issuedAt,
      acknowledgedAt,
      status
    },
    include: {
      assetAccessType: {
        select: {
          id: true,
          name: true,
          defaultProvidedBy: true
        }
      }
    }
  });

  const eventType = updated.status === 'acknowledged'
    ? 'hire_asset_acknowledged'
    : 'hire_asset_updated';
  const metadata = {
    onboardingCaseId: allocation.onboardingCase.id,
    candidateRequisitionId: allocation.onboardingCase.candidateRequisitionId,
    assetAllocationId: updated.id,
    assetAccessType: updated.assetAccessType.name,
    previousStatus: allocation.status,
    status: updated.status,
    providedBy: updated.providedBy,
    assetRef: updated.assetRef,
    issuedAt: updated.issuedAt?.toISOString() ?? null,
    acknowledgedAt: updated.acknowledgedAt?.toISOString() ?? null
  };

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_onboarding_case',
      entityId: allocation.onboardingCase.id,
      eventType,
      metadata
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: allocation.onboardingCase.candidateRequisitionId,
      eventType,
      metadata
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: eventType,
      entityType: 'hire_onboarding_case',
      entityId: allocation.onboardingCase.id,
      metadata
    },
    ctx
  );

  return {
    assetAllocation: updated,
    onboardingCase: await findOnboardingCaseOrThrow(tenantId, allocation.onboardingCase.id)
  };
};

export const hireOnboardingUtils = {
  resolveOnboardingTrack,
  buildReminderSchedule,
  resolvePrejoiningProgress,
  shouldTriggerPayrollForCategory,
  requiresInductionForCategory,
  supportsAssetAllocationForCategory,
  resolveAssetAllocationStatus,
  buildCompletionSnapshot
};
