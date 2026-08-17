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
  writeHireAudit,
  countActiveAcceptedHirePaths
} from '@/modules/hire/hire-foundation.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const nullableString = (max = 240) => z.string().trim().max(max).optional().nullable();
const requiredString = (max = 240) => z.string().trim().min(1).max(max);

const payrollRelationshipSchema = z.enum([
  'internal',
  'agency_payroll_at_client',
  'client_payroll'
]);
const commercialModelSchema = z.enum([
  'none',
  'commission_placement',
  'contract_margin',
  'contract_plus_conversion',
  'management_fee'
]);
const rateBasisSchema = z.enum([
  'percent_annual_ctc',
  'monthly_margin',
  'fixed_per_resource',
  'flat'
]);

const commercialModelRules: Record<
  z.infer<typeof commercialModelSchema>,
  {
    rateBasis: Array<z.infer<typeof rateBasisSchema>>;
    showReplacement: boolean;
    showOverhead: boolean;
    showConversion: boolean;
  }
> = {
  none: { rateBasis: [], showReplacement: false, showOverhead: false, showConversion: false },
  commission_placement: {
    rateBasis: ['percent_annual_ctc', 'flat'],
    showReplacement: true,
    showOverhead: false,
    showConversion: false
  },
  contract_margin: {
    rateBasis: ['monthly_margin', 'fixed_per_resource'],
    showReplacement: false,
    showOverhead: true,
    showConversion: false
  },
  contract_plus_conversion: {
    rateBasis: ['monthly_margin', 'fixed_per_resource'],
    showReplacement: true,
    showOverhead: true,
    showConversion: true
  },
  management_fee: {
    rateBasis: ['flat', 'fixed_per_resource'],
    showReplacement: false,
    showOverhead: true,
    showConversion: false
  }
};

const roundInputSchema = z.object({
  roundTypeId: requiredString(64),
  conductor: z.enum(['internal', 'client']),
  isCustom: z.boolean().default(false),
  customLabel: nullableString(120)
});

const requisitionInputSchema = z.object({
  hiringStream: z.enum(['internal', 'external']),
  clientId: requiredString(64),
  positionTitle: requiredString(180),
  roleFamilyId: nullableString(64),
  roleId: nullableString(64),
  experienceMinYears: z.coerce.number().min(0).max(80).optional().nullable(),
  experienceMaxYears: z.coerce.number().min(0).max(80).optional().nullable(),
  numberOfPositions: z.coerce.number().int().min(1).max(999).default(1),
  targetJoiningDate: z.coerce.date().optional().nullable(),
  budgetOrRateMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  workModel: nullableString(80),
  shift: nullableString(80),
  payrollRelationship: payrollRelationshipSchema,
  commercialModel: commercialModelSchema,
  rateBasis: rateBasisSchema.optional().nullable(),
  rateValue: z.coerce.number().min(0).optional().nullable(),
  paymentTermsDays: z.coerce.number().int().min(0).max(3650).optional().nullable(),
  replacementGuaranteeDays: z.coerce.number().int().min(0).max(3650).optional().nullable(),
  overheadPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  conversionFeeEligible: z.boolean().default(false),
  conversionWindowBasis: nullableString(80),
  conversionWindowDays: z.coerce.number().int().min(0).max(3650).optional().nullable(),
  conversionFeeBasis: nullableString(80),
  conversionFeeValue: z.coerce.number().min(0).optional().nullable(),
  billingGstin: nullableString(32),
  commercialNotes: nullableString(1000),
  departmentId: nullableString(64),
  reportingManagerEmployeeId: nullableString(64),
  clientLocationId: nullableString(64),
  clientReference: nullableString(120),
  spocContactIds: z.array(z.string().trim().min(1)).default([]),
  contractTerm: nullableString(120),
  conversionClause: z.record(z.unknown()).default({}),
  accountOwnerMembershipId: nullableString(64),
  skillIds: z.array(z.string().trim().min(1)).default([]),
  roundPlan: z.array(roundInputSchema).default([])
});

const requisitionUpdateSchema = requisitionInputSchema.partial();
const statusActionSchema = z.object({
  reason: nullableString(500)
});

const toDecimalOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Prisma.Decimal(value);

const toJsonObject = (value: Record<string, unknown>) =>
  value as Prisma.InputJsonObject;

export const resolveEmployeeCategory = (
  payrollRelationship: z.infer<typeof payrollRelationshipSchema>,
  commercialModel: z.infer<typeof commercialModelSchema>
) => {
  if (payrollRelationship === 'internal' && commercialModel === 'none') {
    return 'internal_on_roll' as const;
  }

  if (payrollRelationship === 'client_payroll' && commercialModel === 'commission_placement') {
    return 'commission_placement' as const;
  }

  if (
    payrollRelationship === 'agency_payroll_at_client' &&
    (commercialModel === 'contract_margin' || commercialModel === 'contract_plus_conversion')
  ) {
    return 'contractor' as const;
  }

  if (
    (payrollRelationship === 'internal' || payrollRelationship === 'agency_payroll_at_client') &&
    commercialModel === 'management_fee'
  ) {
    return 'managed_on_roll' as const;
  }

  throw new ValidationError('Invalid payroll relationship and commercial model combination');
};

type RequisitionPayload = z.infer<typeof requisitionInputSchema>;

const normalizeCommercialTerms = (input: RequisitionPayload): RequisitionPayload => {
  const payload = { ...input };
  const rules = commercialModelRules[payload.commercialModel];

  if (payload.commercialModel === 'none') {
    payload.rateBasis = null;
    payload.rateValue = null;
    payload.replacementGuaranteeDays = null;
    payload.overheadPercent = null;
    payload.conversionFeeEligible = false;
    payload.conversionWindowBasis = null;
    payload.conversionWindowDays = null;
    payload.conversionFeeBasis = null;
    payload.conversionFeeValue = null;
    payload.commercialNotes = payload.commercialNotes ?? null;
    return payload;
  }

  if (!payload.rateBasis || !rules.rateBasis.includes(payload.rateBasis)) {
    throw new ValidationError('Rate basis is required for the selected commercial model');
  }

  if (payload.rateValue === null || payload.rateValue === undefined) {
    throw new ValidationError('Rate value is required for the selected commercial model');
  }

  if (!rules.showReplacement) {
    payload.replacementGuaranteeDays = null;
  }

  if (!rules.showOverhead) {
    payload.overheadPercent = null;
  }

  if (!rules.showConversion) {
    payload.conversionFeeEligible = false;
    payload.conversionWindowBasis = null;
    payload.conversionWindowDays = null;
    payload.conversionFeeBasis = null;
    payload.conversionFeeValue = null;
  } else if (payload.conversionFeeEligible) {
    if (!payload.conversionWindowBasis || !payload.conversionWindowDays) {
      throw new ValidationError('Conversion window basis and days are required when conversion fee is enabled');
    }
    if (!payload.conversionFeeBasis || payload.conversionFeeValue === null || payload.conversionFeeValue === undefined) {
      throw new ValidationError('Conversion fee basis and value are required when conversion fee is enabled');
    }
  } else {
    payload.conversionWindowBasis = null;
    payload.conversionWindowDays = null;
    payload.conversionFeeBasis = null;
    payload.conversionFeeValue = null;
  }

  payload.paymentTermsDays = payload.paymentTermsDays ?? 30;
  payload.commercialNotes = payload.commercialNotes ?? null;
  return payload;
};

const applyClientCommercialDefaults = async (
  tenantId: string,
  payload: RequisitionPayload
): Promise<RequisitionPayload> => {
  if (!payload.clientId || payload.commercialModel === 'none') {
    return normalizeCommercialTerms(payload);
  }

  const billingConfig = await prisma.hireClientBillingConfig.findFirst({
    where: { tenantId, clientId: payload.clientId }
  });

  if (!billingConfig || billingConfig.defaultCommercialModel !== payload.commercialModel) {
    return normalizeCommercialTerms(payload);
  }

  return normalizeCommercialTerms({
    ...payload,
    rateBasis: payload.rateBasis ?? (billingConfig.defaultRateBasis as RequisitionPayload['rateBasis']),
    rateValue: payload.rateValue ?? (billingConfig.defaultRateValue ? Number(billingConfig.defaultRateValue) : null),
    paymentTermsDays: payload.paymentTermsDays ?? billingConfig.paymentTermsDays,
    replacementGuaranteeDays: payload.replacementGuaranteeDays ?? billingConfig.replacementGuaranteeDays,
    overheadPercent: payload.overheadPercent ?? (billingConfig.overheadPercent ? Number(billingConfig.overheadPercent) : null),
    conversionFeeEligible:
      inputHasCommercialConversion(payload)
        ? payload.conversionFeeEligible
        : billingConfig.conversionDefaultEligible,
    conversionWindowBasis: payload.conversionWindowBasis ?? billingConfig.conversionDefaultWindowBasis,
    conversionWindowDays: payload.conversionWindowDays ?? billingConfig.conversionDefaultWindowDays,
    conversionFeeBasis: payload.conversionFeeBasis ?? billingConfig.conversionDefaultFeeBasis,
    conversionFeeValue:
      payload.conversionFeeValue ??
      (billingConfig.conversionDefaultFeeValue ? Number(billingConfig.conversionDefaultFeeValue) : null),
    billingGstin: payload.billingGstin ?? billingConfig.gstin
  });
};

const inputHasCommercialConversion = (payload: RequisitionPayload) =>
  payload.conversionFeeEligible ||
  Boolean(payload.conversionWindowBasis) ||
  Boolean(payload.conversionWindowDays) ||
  Boolean(payload.conversionFeeBasis) ||
  Boolean(payload.conversionFeeValue);

const ensureRequisitionAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const assertMembershipBelongsToTenant = async (
  tenantId: string,
  membershipId: string | null | undefined
) => {
  if (!membershipId) {
    return;
  }

  const membership = await prisma.membership.findFirst({
    where: { id: membershipId, tenantId, status: 'active' },
    select: { id: true }
  });

  if (!membership) {
    throw new NotFoundError('Membership', membershipId);
  }
};

const assertRoleFamilyBelongsToTenant = async (
  tenantId: string,
  roleFamilyId: string | null | undefined
) => {
  if (!roleFamilyId) {
    return;
  }

  const roleFamily = await prisma.hireDesignation.findFirst({
    where: { id: roleFamilyId, tenantId, status: 'active' },
    select: { id: true }
  });

  if (!roleFamily) {
    throw new NotFoundError('Hire designation', roleFamilyId);
  }
};

const assertRoleBelongsToRoleFamily = async (
  tenantId: string,
  roleId: string | null | undefined,
  roleFamilyId: string | null | undefined
) => {
  if (!roleId) return;
  if (!roleFamilyId) throw new ValidationError('Select a role family before selecting a role');
  const roleStore = prisma as unknown as {
    hireRole: { findFirst: (args: Record<string, unknown>) => Promise<{ id: string } | null> };
  };
  const role = await roleStore.hireRole.findFirst({
    where: { id: roleId, tenantId, roleFamilyId, status: 'active' },
    select: { id: true }
  });
  if (!role) throw new NotFoundError('Hire role', roleId);
};

const assertClientBelongsToTenant = async (tenantId: string, clientId: string) => {
  const client = await prisma.hireClient.findFirst({
    where: { id: clientId, tenantId, status: { not: 'archived' } },
    select: { id: true, isInternalOrg: true }
  });

  if (!client) {
    throw new NotFoundError('Hire client', clientId);
  }

  return client;
};

const assertClientChildrenBelongToClient = async (
  tenantId: string,
  clientId: string,
  clientLocationId: string | null | undefined,
  spocContactIds: string[]
) => {
  if (clientLocationId) {
    const location = await prisma.hireClientLocation.findFirst({
      where: { id: clientLocationId, tenantId, clientId, status: 'active' },
      select: { id: true }
    });

    if (!location) {
      throw new ValidationError('Client location must belong to the selected client');
    }
  }

  const uniqueContactIds = [...new Set(spocContactIds)];
  if (uniqueContactIds.length > 0) {
    const contacts = await prisma.hireClientContact.findMany({
      where: { id: { in: uniqueContactIds }, tenantId, clientId, status: 'active' },
      select: { id: true }
    });

    if (contacts.length !== uniqueContactIds.length) {
      throw new ValidationError('Client SPOCs must belong to the selected client');
    }
  }
};

const assertSkillsBelongToTenant = async (tenantId: string, skillIds: string[]) => {
  const uniqueSkillIds = [...new Set(skillIds)];
  if (uniqueSkillIds.length === 0) {
    return uniqueSkillIds;
  }

  const skills = await prisma.hireSkill.findMany({
    where: { id: { in: uniqueSkillIds }, tenantId, status: 'active' },
    select: { id: true }
  });

  if (skills.length !== uniqueSkillIds.length) {
    throw new ValidationError('Requisition contains an invalid skill');
  }

  return uniqueSkillIds;
};

const assertRoundTypesBelongToTenant = async (
  tenantId: string,
  roundPlan: z.infer<typeof roundInputSchema>[]
) => {
  const roundTypeIds = [...new Set(roundPlan.map((round) => round.roundTypeId))];
  if (roundTypeIds.length === 0) {
    return;
  }

  const roundTypes = await prisma.hireRoundType.findMany({
    where: { id: { in: roundTypeIds }, tenantId, status: 'active' },
    select: { id: true }
  });

  if (roundTypes.length !== roundTypeIds.length) {
    throw new ValidationError('Round plan contains an invalid round type');
  }
};

const isRoundConfigEntry = (value: unknown): value is z.infer<typeof roundInputSchema> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { roundTypeId?: unknown }).roundTypeId === 'string' &&
  ((value as { conductor?: unknown }).conductor === 'internal' ||
    (value as { conductor?: unknown }).conductor === 'client');

const resolveClientDefaultRoundPlan = async (
  tenantId: string,
  clientId: string,
  roleFamilyId: string | null | undefined
) => {
  const roundConfigs = await prisma.hireClientRoundConfig.findMany({
    where: {
      tenantId,
      clientId,
      status: 'active',
      OR: [{ roleFamilyId: roleFamilyId ?? null }, { roleFamilyId: null }]
    },
    orderBy: { roleFamilyId: 'desc' }
  });
  const selectedConfig =
    roundConfigs.find((config) => config.roleFamilyId === (roleFamilyId ?? null)) ??
    roundConfigs.find((config) => config.roleFamilyId === null);

  if (!selectedConfig || !Array.isArray(selectedConfig.orderedRounds)) {
    return [];
  }

  return selectedConfig.orderedRounds
    .filter(isRoundConfigEntry)
    .map((round) => roundInputSchema.parse(round));
};

const resolveEffectiveRoundPlan = async (
  tenantId: string,
  input: Pick<z.infer<typeof requisitionInputSchema>, 'clientId' | 'roleFamilyId' | 'roundPlan'>
) => {
  if (input.roundPlan.length > 0) {
    return input.roundPlan;
  }

  return resolveClientDefaultRoundPlan(tenantId, input.clientId, input.roleFamilyId);
};

const generateRequisitionCode = async (tenantId: string) => {
  const count = await prisma.hireRequisition.count({ where: { tenantId } });
  return `REQ-${String(count + 1).padStart(5, '0')}`;
};

const includeRequisition = {
  client: { select: { id: true, name: true, code: true, isInternalOrg: true } },
  roleFamily: { select: { id: true, code: true, roleFamily: true } },
  role: { select: { id: true, code: true, name: true } },
  clientLocation: { select: { id: true, label: true } },
  createdBy: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  accountOwner: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  sourceRequirement: {
    select: {
      id: true,
      kind: true,
      status: true,
      title: true,
      requestPayload: true,
      createdAt: true,
      client: { select: { id: true, name: true, code: true } },
      approvals: {
        orderBy: { stepOrder: 'asc' as const },
        select: {
          id: true,
          stepOrder: true,
          approverRole: true,
          status: true,
          actedAt: true,
          remarks: true
        }
      }
    }
  },
  skills: { include: { skill: { select: { id: true, name: true, family: true } } } },
  rounds: {
    include: { roundType: { select: { id: true, name: true } } },
    orderBy: { sequence: 'asc' as const }
  },
  candidateLinks: {
    include: {
      candidate: { select: { id: true, fullName: true, email: true, phone: true } },
      sourceChannel: true,
      screenings: {
        orderBy: { screeningDate: 'desc' as const },
        take: 1
      },
      submissions: {
        orderBy: { submittedAt: 'desc' as const },
        take: 1
      },
      selection: {
        include: {
          recommendedBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          approvedBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          }
        }
      },
      offers: {
        orderBy: { version: 'desc' as const },
        include: {
          createdBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          approvedBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          releasedBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          respondedBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          onboardingCase: {
            include: {
              startedBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
              },
              prejoining: true
            }
          }
        }
      },
      interviewRounds: {
        orderBy: { sequence: 'asc' as const },
        include: {
          roundType: { select: { id: true, name: true } },
          mode: { select: { id: true, mode: true } },
          outcomeReason: { select: { id: true, value: true, reasonKind: true } },
          scheduledBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' as const }
  },
  _count: { select: { candidateLinks: true } }
} as unknown as Prisma.HireRequisitionInclude;

const hireActivityInclude = {
  actorMembership: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  }
} satisfies Prisma.HireActivityEventInclude;

const attachRequisitionActivityEvents = async <
  T extends {
    id: string;
    sourceRequirement?: { id: string } | null;
    candidateLinks?: Array<{ id: string; interviewRounds?: Array<{ id: string }> }>;
  }
>(
  tenantId: string,
  requisitions: T[]
) => {
  if (requisitions.length === 0) {
    return requisitions.map((requisition) => ({ ...requisition, activityEvents: [] }));
  }

  const requisitionIds = requisitions.map((requisition) => requisition.id);
  const requirementIds = requisitions
    .map((requisition) => requisition.sourceRequirement?.id)
    .filter((id): id is string => Boolean(id));
  const candidateLinkIds = requisitions.flatMap((requisition) =>
    (requisition.candidateLinks ?? []).map((link) => link.id)
  );
  const interviewRoundIds = requisitions.flatMap((requisition) =>
    (requisition.candidateLinks ?? []).flatMap((link) =>
      (link.interviewRounds ?? []).map((round) => round.id)
    )
  );

  const events = await prisma.hireActivityEvent.findMany({
    where: {
      tenantId,
      OR: [
        { entityType: 'hire_requisition', entityId: { in: requisitionIds } },
        ...(requirementIds.length > 0
          ? [{ entityType: 'hire_requirement', entityId: { in: requirementIds } }]
          : []),
        ...(candidateLinkIds.length > 0
          ? [{ entityType: 'hire_candidate_requisition', entityId: { in: candidateLinkIds } }]
          : []),
        ...(interviewRoundIds.length > 0
          ? [{ entityType: 'hire_interview_round', entityId: { in: interviewRoundIds } }]
          : [])
      ]
    },
    orderBy: { createdAt: 'desc' },
    include: hireActivityInclude
  });

  const eventsByEntityId = new Map<string, typeof events>();
  for (const event of events) {
    const entityEvents = eventsByEntityId.get(event.entityId) ?? [];
    entityEvents.push(event);
    eventsByEntityId.set(event.entityId, entityEvents);
  }

  return requisitions.map((requisition) => ({
    ...requisition,
    activityEvents: [
      ...(eventsByEntityId.get(requisition.id) ?? []),
      ...(requisition.sourceRequirement
        ? eventsByEntityId.get(requisition.sourceRequirement.id) ?? []
        : [])
    ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()),
    candidateLinks: (requisition.candidateLinks ?? []).map((link) => ({
      ...link,
      activityEvents: eventsByEntityId.get(link.id) ?? [],
      interviewRounds: (link.interviewRounds ?? []).map((round) => ({
        ...round,
        activityEvents: eventsByEntityId.get(round.id) ?? []
      }))
    }))
  }));
};

const withLivePositionsFilled = async <
  T extends {
    id: string;
    tenantId: string;
    numberOfPositions: number;
    positionsFilled: number;
  }
>(
  requisitions: T[]
) =>
  Promise.all(
    requisitions.map(async (requisition) => ({
      ...requisition,
      positionsFilled: await countActiveAcceptedHirePaths(requisition.tenantId, requisition.id)
    }))
  );

const findRequisitionOrThrow = async (tenantId: string, requisitionId: string) => {
  const requisition = await prisma.hireRequisition.findFirst({
    where: { id: requisitionId, tenantId },
    include: includeRequisition
  });

  if (!requisition) {
    throw new NotFoundError('Hire requisition', requisitionId);
  }

  const [requisitionWithEvents] = await attachRequisitionActivityEvents(
    tenantId,
    await withLivePositionsFilled([requisition])
  );

  return requisitionWithEvents;
};

const validateRequisitionPayload = async (
  tenantId: string,
  input: z.infer<typeof requisitionInputSchema>,
  effectiveRoundPlan: z.infer<typeof roundInputSchema>[]
) => {
  const client = await assertClientBelongsToTenant(tenantId, input.clientId);
  await assertRoleFamilyBelongsToTenant(tenantId, input.roleFamilyId);
  await assertRoleBelongsToRoleFamily(tenantId, input.roleId, input.roleFamilyId);
  await assertMembershipBelongsToTenant(tenantId, input.accountOwnerMembershipId);
  await assertClientChildrenBelongToClient(
    tenantId,
    input.clientId,
    input.clientLocationId,
    input.spocContactIds
  );
  const skillIds = await assertSkillsBelongToTenant(tenantId, input.skillIds);
  await assertRoundTypesBelongToTenant(tenantId, effectiveRoundPlan);

  if (input.hiringStream === 'internal' && !client.isInternalOrg) {
    throw new ValidationError('Internal requisitions must use the internal organization client');
  }

  if (input.hiringStream === 'external' && client.isInternalOrg) {
    throw new ValidationError('External requisitions must use an external client');
  }

  if (input.experienceMinYears && input.experienceMaxYears && input.experienceMinYears > input.experienceMaxYears) {
    throw new ValidationError('Minimum experience cannot exceed maximum experience');
  }

  return {
    skillIds,
    derivedEmployeeCategory: resolveEmployeeCategory(
      input.payrollRelationship,
      input.commercialModel
    ),
    roundPlan: effectiveRoundPlan
  };
};

export const listHireRequisitions = async (
  tenantId: string,
  ctx: HireContext,
  filters: { status?: string; clientId?: string } = {}
) => {
  await ensureRequisitionAccess(tenantId, ctx);
  const where: Prisma.HireRequisitionWhereInput = { tenantId };

  if (filters.status) {
    where.status = filters.status as Prisma.EnumHireRequisitionStatusFilter;
  }

  if (filters.clientId) {
    where.clientId = filters.clientId;
  }

  const requisitions = await prisma.hireRequisition.findMany({
    where,
    include: includeRequisition,
    orderBy: { createdAt: 'desc' }
  });

  return {
    requisitions: await attachRequisitionActivityEvents(
      tenantId,
      await withLivePositionsFilled(requisitions)
    )
  };
};

export const listHireRequisitionReferenceData = async (tenantId: string, ctx: HireContext) => {
  await ensureRequisitionAccess(tenantId, ctx);
  const [clients, skills, roleFamilies, roles, roundTypes, internalDepartments] = await Promise.all([
    prisma.hireClient.findMany({
      where: { tenantId, status: 'active' },
      select: {
        id: true,
        name: true,
        code: true,
        isInternalOrg: true,
        locations: {
          where: { status: 'active' },
          select: { id: true, label: true }
        },
        contacts: {
          where: { status: 'active' },
          select: { id: true, name: true, isPrimary: true }
        },
        billingConfig: {
          select: {
            defaultCommercialModel: true,
            defaultRateBasis: true,
            defaultRateValue: true,
            paymentTermsDays: true,
            conversionDefaultEligible: true,
            conversionDefaultWindowBasis: true,
            conversionDefaultWindowDays: true,
            conversionDefaultFeeBasis: true,
            conversionDefaultFeeValue: true,
            replacementGuaranteeDays: true,
            overheadPercent: true,
            gstin: true
          }
        },
        roundConfigs: {
          where: { status: 'active' },
          select: { roleFamilyId: true, orderedRounds: true, status: true }
        }
      },
      orderBy: [{ isInternalOrg: 'desc' }, { name: 'asc' }]
    }),
    prisma.hireSkill.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, name: true, family: true },
      orderBy: { name: 'asc' }
    }),
    prisma.hireDesignation.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, code: true, roleFamily: true },
      orderBy: { roleFamily: 'asc' }
    }),
    (prisma as unknown as {
      hireRole: { findMany: (args: Record<string, unknown>) => Promise<Array<{ id: string; code: string; name: string; roleFamilyId: string }>> };
    }).hireRole.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, code: true, name: true, roleFamilyId: true },
      orderBy: { name: 'asc' }
    }),
    prisma.hireRoundType.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    }),
    prisma.hireInternalDepartment.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    })
  ]);

  return { clients, skills, roleFamilies, roles, roundTypes, internalDepartments };
};

export const getHireRequisition = async (
  tenantId: string,
  requisitionId: string,
  ctx: HireContext
) => {
  await ensureRequisitionAccess(tenantId, ctx);
  return { requisition: await findRequisitionOrThrow(tenantId, requisitionId) };
};

export const createHireRequisition = async (
  tenantId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureRequisitionAccess(tenantId, ctx);
  const payload = await applyClientCommercialDefaults(tenantId, requisitionInputSchema.parse(input));
  const effectiveRoundPlan = await resolveEffectiveRoundPlan(tenantId, payload);
  const validation = await validateRequisitionPayload(tenantId, payload, effectiveRoundPlan);
  const requisitionCode = await generateRequisitionCode(tenantId);

  const requisition = await prisma.$transaction(async (tx) => {
    const created = await tx.hireRequisition.create({
      data: {
        tenantId,
        requisitionCode,
        hiringStream: payload.hiringStream,
        clientId: payload.clientId,
        positionTitle: payload.positionTitle,
        roleFamilyId: payload.roleFamilyId,
        roleId: payload.roleId,
        experienceMinYears: toDecimalOrNull(payload.experienceMinYears),
        experienceMaxYears: toDecimalOrNull(payload.experienceMaxYears),
        numberOfPositions: payload.numberOfPositions,
        targetJoiningDate: payload.targetJoiningDate,
        budgetOrRateMonthlyInr: toDecimalOrNull(payload.budgetOrRateMonthlyInr),
        workModel: payload.workModel,
        shift: payload.shift,
        payrollRelationship: payload.payrollRelationship,
        commercialModel: payload.commercialModel,
        derivedEmployeeCategory: validation.derivedEmployeeCategory,
        rateBasis: payload.rateBasis,
        rateValue: toDecimalOrNull(payload.rateValue),
        paymentTermsDays: payload.paymentTermsDays,
        replacementGuaranteeDays: payload.replacementGuaranteeDays,
        overheadPercent: toDecimalOrNull(payload.overheadPercent),
        conversionFeeEligible: payload.conversionFeeEligible,
        conversionWindowBasis: payload.conversionWindowBasis,
        conversionWindowDays: payload.conversionWindowDays,
        conversionFeeBasis: payload.conversionFeeBasis,
        conversionFeeValue: toDecimalOrNull(payload.conversionFeeValue),
        billingGstin: payload.billingGstin,
        commercialNotes: payload.commercialNotes,
        departmentId: payload.departmentId,
        reportingManagerEmployeeId: payload.reportingManagerEmployeeId,
        clientLocationId: payload.clientLocationId,
        spocContactIds: payload.spocContactIds,
        contractTerm: payload.contractTerm,
        conversionClause: toJsonObject(payload.conversionClause),
        accountOwnerMembershipId: payload.accountOwnerMembershipId,
        clientReference: payload.clientReference,
        createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        status: payload.hiringStream === 'external' ? 'open' : 'draft'
      } as unknown as Prisma.HireRequisitionUncheckedCreateInput
    });

    if (validation.skillIds.length > 0) {
      await tx.hireRequisitionSkill.createMany({
        data: validation.skillIds.map((skillId) => ({
          tenantId,
          requisitionId: created.id,
          skillId
        }))
      });
    }

    if (validation.roundPlan.length > 0) {
      await tx.hireRequisitionRound.createMany({
        data: validation.roundPlan.map((round, index) => ({
          tenantId,
          requisitionId: created.id,
          sequence: index + 1,
          roundTypeId: round.roundTypeId,
          conductor: round.conductor,
          isCustom: round.isCustom,
          customLabel: round.customLabel
        }))
      });
    }

    return created;
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_requisition',
      entityId: requisition.id,
      eventType: 'hire_requisition_created',
      metadata: { requisitionCode, status: requisition.status }
    },
    ctx
  );

  return { requisition: await findRequisitionOrThrow(tenantId, requisition.id) };
};

export const updateHireRequisition = async (
  tenantId: string,
  requisitionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureRequisitionAccess(tenantId, ctx);
  const existing = await findRequisitionOrThrow(tenantId, requisitionId);
  const payload = requisitionUpdateSchema.parse(input);
  const merged = await applyClientCommercialDefaults(tenantId, requisitionInputSchema.parse({
    hiringStream: existing.hiringStream,
    clientId: existing.clientId,
    positionTitle: existing.positionTitle,
    roleFamilyId: existing.roleFamilyId,
    roleId: (existing as { roleId?: string | null }).roleId,
    experienceMinYears: existing.experienceMinYears,
    experienceMaxYears: existing.experienceMaxYears,
    numberOfPositions: existing.numberOfPositions,
    targetJoiningDate: existing.targetJoiningDate,
    budgetOrRateMonthlyInr: existing.budgetOrRateMonthlyInr,
    workModel: existing.workModel,
    shift: existing.shift,
    payrollRelationship: existing.payrollRelationship,
    commercialModel: existing.commercialModel,
    rateBasis: existing.rateBasis,
    rateValue: existing.rateValue,
    paymentTermsDays: existing.paymentTermsDays,
    replacementGuaranteeDays: existing.replacementGuaranteeDays,
    overheadPercent: existing.overheadPercent,
    conversionFeeEligible: existing.conversionFeeEligible,
    conversionWindowBasis: existing.conversionWindowBasis,
    conversionWindowDays: existing.conversionWindowDays,
    conversionFeeBasis: existing.conversionFeeBasis,
    conversionFeeValue: existing.conversionFeeValue,
    billingGstin: existing.billingGstin,
    commercialNotes: existing.commercialNotes,
    departmentId: existing.departmentId,
    reportingManagerEmployeeId: existing.reportingManagerEmployeeId,
    clientLocationId: existing.clientLocationId,
    spocContactIds: existing.spocContactIds,
    contractTerm: existing.contractTerm,
    conversionClause: existing.conversionClause,
    accountOwnerMembershipId: existing.accountOwnerMembershipId,
    clientReference: existing.clientReference,
    skillIds: existing.skills.map((skill) => skill.skillId),
    roundPlan: existing.rounds.map((round) => ({
      roundTypeId: round.roundTypeId,
      conductor: round.conductor,
      isCustom: round.isCustom,
      customLabel: round.customLabel
    })),
    ...payload
  }));
  const effectiveRoundPlan = await resolveEffectiveRoundPlan(tenantId, merged);
  const validation = await validateRequisitionPayload(tenantId, merged, effectiveRoundPlan);

  await prisma.$transaction(async (tx) => {
    await tx.hireRequisition.update({
      where: { id: requisitionId },
      data: {
        clientId: merged.clientId,
        positionTitle: merged.positionTitle,
        roleFamilyId: merged.roleFamilyId,
        roleId: merged.roleId,
        experienceMinYears: toDecimalOrNull(merged.experienceMinYears),
        experienceMaxYears: toDecimalOrNull(merged.experienceMaxYears),
        numberOfPositions: merged.numberOfPositions,
        targetJoiningDate: merged.targetJoiningDate,
        budgetOrRateMonthlyInr: toDecimalOrNull(merged.budgetOrRateMonthlyInr),
        workModel: merged.workModel,
        shift: merged.shift,
        payrollRelationship: merged.payrollRelationship,
        commercialModel: merged.commercialModel,
        derivedEmployeeCategory: validation.derivedEmployeeCategory,
        rateBasis: merged.rateBasis,
        rateValue: toDecimalOrNull(merged.rateValue),
        paymentTermsDays: merged.paymentTermsDays,
        replacementGuaranteeDays: merged.replacementGuaranteeDays,
        overheadPercent: toDecimalOrNull(merged.overheadPercent),
        conversionFeeEligible: merged.conversionFeeEligible,
        conversionWindowBasis: merged.conversionWindowBasis,
        conversionWindowDays: merged.conversionWindowDays,
        conversionFeeBasis: merged.conversionFeeBasis,
        conversionFeeValue: toDecimalOrNull(merged.conversionFeeValue),
        billingGstin: merged.billingGstin,
        commercialNotes: merged.commercialNotes,
        departmentId: merged.departmentId,
        reportingManagerEmployeeId: merged.reportingManagerEmployeeId,
        clientLocationId: merged.clientLocationId,
        spocContactIds: merged.spocContactIds,
        contractTerm: merged.contractTerm,
        conversionClause: toJsonObject(merged.conversionClause),
        accountOwnerMembershipId: merged.accountOwnerMembershipId,
        clientReference: merged.clientReference
      } as unknown as Prisma.HireRequisitionUncheckedUpdateInput
    });
    await tx.hireRequisitionSkill.deleteMany({ where: { tenantId, requisitionId } });
    if (validation.skillIds.length > 0) {
      await tx.hireRequisitionSkill.createMany({
        data: validation.skillIds.map((skillId) => ({ tenantId, requisitionId, skillId }))
      });
    }
    await tx.hireRequisitionRound.deleteMany({ where: { tenantId, requisitionId } });
    if (validation.roundPlan.length > 0) {
      await tx.hireRequisitionRound.createMany({
        data: validation.roundPlan.map((round, index) => ({
          tenantId,
          requisitionId,
          sequence: index + 1,
          roundTypeId: round.roundTypeId,
          conductor: round.conductor,
          isCustom: round.isCustom,
          customLabel: round.customLabel
        }))
      });
    }
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_requisition_updated',
      entityType: 'hire_requisition',
      entityId: requisitionId
    },
    ctx
  );

  return { requisition: await findRequisitionOrThrow(tenantId, requisitionId) };
};

export const transitionHireRequisition = async (
  tenantId: string,
  requisitionId: string,
  action: 'open' | 'hold' | 'reopen' | 'close' | 'cancel',
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureRequisitionAccess(tenantId, ctx);
  const existing = await findRequisitionOrThrow(tenantId, requisitionId);
  const payload = statusActionSchema.parse(input);

  if (action === 'open' && existing.status !== 'draft' && existing.status !== 'pending_approval') {
    throw new ConflictError('Only draft or pending requisitions can be opened');
  }

  if (action === 'hold' && existing.status !== 'open') {
    throw new ConflictError('Only open requisitions can be put on hold');
  }

  if (action === 'reopen' && existing.status !== 'on_hold') {
    throw new ConflictError('Only on-hold requisitions can be reopened');
  }

  const statusByAction = {
    open: 'open',
    hold: 'on_hold',
    reopen: 'open',
    close: 'closed',
    cancel: 'cancelled'
  } as const;

  const requisition = await prisma.hireRequisition.update({
    where: { id: requisitionId },
    data: {
      status: statusByAction[action],
      holdReason: action === 'hold' ? payload.reason : action === 'reopen' ? null : existing.holdReason,
      closedAt: action === 'close' ? new Date() : existing.closedAt,
      cancelledAt: action === 'cancel' ? new Date() : existing.cancelledAt
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_requisition',
      entityId: requisitionId,
      eventType: `hire_requisition_${action}`,
      metadata: { from: existing.status, to: requisition.status, reason: payload.reason }
    },
    ctx
  );

  return { requisition: await findRequisitionOrThrow(tenantId, requisitionId) };
};

export const hireRequisitionUtils = {
  requisitionInputSchema,
  resolveEmployeeCategory,
  roundInputSchema,
  resolveClientDefaultRoundPlan
};
