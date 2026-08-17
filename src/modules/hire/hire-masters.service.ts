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
type HireMasterKey =
  | 'cities'
  | 'designations'
  | 'roles'
  | 'skills'
  | 'internal-departments'
  | 'source-channels'
  | 'notice-periods'
  | 'round-types'
  | 'interview-modes'
  | 'reasons'
  | 'document-types'
  | 'letter-templates'
  | 'asset-access-types'
  | 'fee-types'
  | 'tax-configs'
  | 'payment-modes';

type HireMasterDefinition = {
  key: HireMasterKey;
  label: string;
  delegate: string;
  uniqueFields: string[];
  schema: z.ZodObject<Record<string, z.ZodTypeAny>>;
  seedValues: Record<string, unknown>[];
};

type HireMasterFieldDefinition = {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'checkbox' | 'textarea' | 'key_value' | 'csv';
  required?: boolean;
  options?: { label: string; value: string }[];
};

const statusSchema = z.enum(['active', 'inactive']).default('active');
const reasonKindSchema = z.enum(['rejection', 'hold', 'offer_decline', 'offboarding']);
const jsonObjectSchema = z.record(z.unknown()).default({});
const jsonArraySchema = z.array(z.unknown()).default([]);

const baseString = (max = 160) => z.string().trim().min(1).max(max);
const nullableString = (max = 160) => z.string().trim().max(max).optional().nullable();

const protectedReasonTerms = [
  'age',
  'caste',
  'religion',
  'gender',
  'pregnant',
  'pregnancy',
  'disability',
  'disabled',
  'marital status'
];

const rejectProtectedReasonLanguage = (value: Record<string, unknown>) => {
  const text = `${value.category as string ?? ''} ${value.value as string ?? ''}`.toLowerCase();
  const blockedTerm = protectedReasonTerms.find((term) => text.includes(term));

  if (blockedTerm) {
    throw new ValidationError(`Reason masters cannot include protected attribute language: ${blockedTerm}`);
  }
};

const masterDefinitions = [
  {
    key: 'cities',
    label: 'Cities',
    delegate: 'hireCity',
    uniqueFields: ['city', 'state'],
    schema: z.object({
      city: baseString(120),
      state: baseString(120),
      status: statusSchema
    }),
    seedValues: []
  },
  {
    key: 'designations',
    label: 'Designations',
    delegate: 'hireDesignation',
    uniqueFields: ['code'],
    schema: z.object({
      code: baseString(40).transform((value) => value.toUpperCase()),
      roleFamily: baseString(120),
      status: statusSchema
    }),
    seedValues: [
      { code: 'DEV', roleFamily: 'Developer' },
      { code: 'ARCH', roleFamily: 'Architect' },
      { code: 'QA', roleFamily: 'QA' },
      { code: 'PM', roleFamily: 'Project Mgmt' },
      { code: 'HR', roleFamily: 'HR' },
      { code: 'TA', roleFamily: 'Recruiter' }
    ]
  },
  {
    key: 'roles',
    label: 'Roles',
    delegate: 'hireRole',
    uniqueFields: ['code'],
    schema: z.object({
      roleFamilyId: baseString(64),
      code: baseString(40).transform((value) => value.toUpperCase()),
      name: baseString(120),
      status: statusSchema
    }),
    seedValues: []
  },
  {
    key: 'skills',
    label: 'Skills',
    delegate: 'hireSkill',
    uniqueFields: ['name'],
    schema: z.object({
      name: baseString(120),
      family: nullableString(120),
      status: statusSchema
    }),
    seedValues: [
      { name: 'JavaScript', family: 'Engineering' },
      { name: 'TypeScript', family: 'Engineering' },
      { name: 'React', family: 'Frontend' },
      { name: 'Node.js', family: 'Backend' },
      { name: 'PostgreSQL', family: 'Database' }
    ]
  },
  {
    key: 'internal-departments',
    label: 'Internal Departments',
    delegate: 'hireInternalDepartment',
    uniqueFields: ['name'],
    schema: z.object({
      name: baseString(120),
      status: statusSchema
    }),
    seedValues: [
      { name: 'Engineering' },
      { name: 'HR' },
      { name: 'TA' },
      { name: 'Finance' },
      { name: 'Operations' },
      { name: 'Sales' },
      { name: 'Marketing' },
      { name: 'Admin' },
      { name: 'IT' }
    ]
  },
  {
    key: 'source-channels',
    label: 'Source Channels',
    delegate: 'hireSourceChannel',
    uniqueFields: ['channel'],
    schema: z.object({
      channel: baseString(120),
      subFieldKind: nullableString(60),
      status: statusSchema
    }),
    seedValues: [
      { channel: 'Job Board', subFieldKind: 'platform' },
      { channel: 'Internal TA', subFieldKind: null },
      { channel: 'Referral', subFieldKind: 'referrer' },
      { channel: 'Recruitment Agency', subFieldKind: 'agency' },
      { channel: 'AI Matching Tool', subFieldKind: 'tool' },
      { channel: 'Walk-in', subFieldKind: null }
    ]
  },
  {
    key: 'notice-periods',
    label: 'Notice Periods',
    delegate: 'hireNoticePeriod',
    uniqueFields: ['label'],
    schema: z.object({
      label: baseString(80),
      approxDays: z.coerce.number().int().min(0).max(365).optional().nullable(),
      status: statusSchema
    }),
    seedValues: [
      { label: 'Immediate', approxDays: 0 },
      { label: '7 Days', approxDays: 7 },
      { label: '15 Days', approxDays: 15 },
      { label: '1 Month', approxDays: 30 },
      { label: '2 Months', approxDays: 60 },
      { label: '3 Months', approxDays: 90 },
      { label: 'Serving Notice', approxDays: null },
      { label: 'Other', approxDays: null }
    ]
  },
  {
    key: 'round-types',
    label: 'Round Types',
    delegate: 'hireRoundType',
    uniqueFields: ['name'],
    schema: z.object({
      name: baseString(120),
      status: statusSchema
    }),
    seedValues: [
      { name: 'Internal Screening' },
      { name: 'L1' },
      { name: 'L2' },
      { name: 'L3' },
      { name: 'Client Round' },
      { name: 'Assessment/Test' },
      { name: 'Final Round' }
    ]
  },
  {
    key: 'interview-modes',
    label: 'Interview Modes',
    delegate: 'hireInterviewMode',
    uniqueFields: ['mode'],
    schema: z.object({
      mode: baseString(80),
      extraFieldKind: nullableString(60),
      status: statusSchema
    }),
    seedValues: [
      { mode: 'Telephonic', extraFieldKind: null },
      { mode: 'Video', extraFieldKind: 'link' },
      { mode: 'In-Person', extraFieldKind: 'venue' },
      { mode: 'Online Test', extraFieldKind: 'link' }
    ]
  },
  {
    key: 'reasons',
    label: 'Reasons',
    delegate: 'hireReason',
    uniqueFields: ['reasonKind', 'value'],
    schema: z.object({
      category: baseString(120),
      value: baseString(180),
      reasonKind: reasonKindSchema,
      noteRequired: z.boolean().default(false),
      behaviorFlags: jsonObjectSchema,
      status: statusSchema
    }),
    seedValues: [
      { reasonKind: 'rejection', category: 'Compensation', value: 'Budget Mismatch - Candidate Expectation High', noteRequired: true },
      { reasonKind: 'rejection', category: 'Compensation', value: 'Budget Mismatch - Client Rate Rejection' },
      { reasonKind: 'rejection', category: 'Skills', value: 'Skill Gap - General', behaviorFlags: { auto_release_on_reopen: true } },
      { reasonKind: 'rejection', category: 'Skills', value: 'Skill Gap - Domain Specific' },
      { reasonKind: 'rejection', category: 'Skills', value: 'Wrong Role Match' },
      { reasonKind: 'rejection', category: 'Experience', value: 'Insufficient Experience' },
      { reasonKind: 'rejection', category: 'Experience', value: 'Overqualified' },
      { reasonKind: 'rejection', category: 'Communication', value: 'Communication Below Requirement' },
      { reasonKind: 'rejection', category: 'Fit', value: 'Culture / Values Misalignment' },
      { reasonKind: 'rejection', category: 'Fit', value: 'Professional Fit' },
      { reasonKind: 'rejection', category: 'Availability', value: 'Location Constraint' },
      { reasonKind: 'rejection', category: 'Availability', value: 'Shift / Work-Model Constraint' },
      { reasonKind: 'rejection', category: 'Availability', value: 'Notice Period Beyond Requirement' },
      { reasonKind: 'rejection', category: 'Availability', value: 'Personal Constraint' },
      { reasonKind: 'rejection', category: 'Process', value: 'No Show - Interview' },
      { reasonKind: 'rejection', category: 'Process', value: 'No Show - Joining' },
      { reasonKind: 'rejection', category: 'Process', value: 'Duplicate Candidate' },
      { reasonKind: 'rejection', category: 'External', value: 'Requirement On Hold' },
      { reasonKind: 'rejection', category: 'External', value: 'Accepted Competing Offer' },
      { reasonKind: 'hold', category: 'Hold', value: 'Awaiting Client Feedback', behaviorFlags: { escalates: true, escalate_after_days: 7 } },
      { reasonKind: 'hold', category: 'Hold', value: 'Requirement On Hold', behaviorFlags: { auto_release_on_reopen: true } },
      { reasonKind: 'hold', category: 'Hold', value: 'Panel Unavailable' },
      { reasonKind: 'hold', category: 'Hold', value: 'Candidate Requested Time' },
      { reasonKind: 'hold', category: 'Hold', value: 'Internal Decision Pending', behaviorFlags: { escalates: true, escalate_after_days: 5 } },
      { reasonKind: 'hold', category: 'Hold', value: 'Rate Re-negotiation' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Better Offer Elsewhere' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Compensation Below Expectation' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Location/Relocation' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Shift/Work-Model Mismatch' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Counter-offer Accepted' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Personal/Family' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Joining Date Conflict' },
      { reasonKind: 'offer_decline', category: 'Offer Decline', value: 'Unreachable Post-Offer' },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Contract End', behaviorFlags: { triggers_offboarding_path: true } },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Resignation', behaviorFlags: { triggers_offboarding_path: true } },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Termination - Performance', behaviorFlags: { triggers_offboarding_path: true } },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Termination - Conduct', behaviorFlags: { triggers_offboarding_path: true } },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Conversion to Client/Internal Payroll', behaviorFlags: { triggers_offboarding_path: true } },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Client Decision/Project End', behaviorFlags: { triggers_offboarding_path: true } },
      { reasonKind: 'offboarding', category: 'Offboarding', value: 'Absconding', behaviorFlags: { triggers_offboarding_path: true, flags_database_record: true } }
    ]
  },
  {
    key: 'document-types',
    label: 'Document Types',
    delegate: 'hireDocumentType',
    uniqueFields: ['name'],
    schema: z.object({
      name: baseString(120),
      validationKind: nullableString(60),
      supportsVersions: z.boolean().default(true),
      status: statusSchema
    }),
    seedValues: [
      { name: 'Resume', validationKind: null },
      { name: 'Photo', validationKind: null },
      { name: 'PAN', validationKind: 'pan' },
      { name: 'Aadhaar', validationKind: 'aadhaar' },
      { name: 'Bank', validationKind: 'bank' },
      { name: 'Address Proof', validationKind: null },
      { name: 'Education Certificates', validationKind: null },
      { name: 'Experience Certificate', validationKind: null },
      { name: 'Relieving Letter', validationKind: null },
      { name: 'Payslips', validationKind: null },
      { name: 'Contract Agreement', validationKind: null },
      { name: 'Client NDA', validationKind: null },
      { name: 'BGV Consent', validationKind: null },
      { name: 'Passport', validationKind: null }
    ]
  },
  {
    key: 'letter-templates',
    label: 'Letter Templates',
    delegate: 'hireLetterTemplate',
    uniqueFields: ['type', 'categoryVariant'],
    schema: z.object({
      type: baseString(80),
      categoryVariant: nullableString(80),
      bodyTemplate: z.string().trim().min(1).max(20000),
      mergeFields: jsonArraySchema,
      status: statusSchema
    }),
    seedValues: []
  },
  {
    key: 'asset-access-types',
    label: 'Asset & Access Types',
    delegate: 'hireAssetAccessType',
    uniqueFields: ['name'],
    schema: z.object({
      name: baseString(120),
      defaultProvidedBy: nullableString(40),
      status: statusSchema
    }),
    seedValues: [
      { name: 'Laptop/Desktop', defaultProvidedBy: 'agency' },
      { name: 'ID Card', defaultProvidedBy: 'agency' },
      { name: 'Access Card', defaultProvidedBy: 'agency' },
      { name: 'SIM', defaultProvidedBy: null },
      { name: 'Software License', defaultProvidedBy: 'agency' },
      { name: 'Email/AD/SSO', defaultProvidedBy: 'agency' },
      { name: 'Role-based apps', defaultProvidedBy: null }
    ]
  },
  {
    key: 'fee-types',
    label: 'Fee Types',
    delegate: 'hireFeeType',
    uniqueFields: ['type'],
    schema: z.object({
      type: baseString(120),
      calcRuleRef: nullableString(120),
      status: statusSchema
    }),
    seedValues: [
      { type: 'Placement Fee', calcRuleRef: 'placement_fee' },
      { type: 'Monthly Margin', calcRuleRef: 'monthly_margin' },
      { type: 'Conversion Fee', calcRuleRef: 'conversion_fee' },
      { type: 'Management Fee', calcRuleRef: 'management_fee' },
      { type: 'Replacement Guarantee credit', calcRuleRef: 'replacement_guarantee_credit' }
    ]
  },
  {
    key: 'tax-configs',
    label: 'Tax Configs',
    delegate: 'hireTaxConfig',
    uniqueFields: ['state'],
    schema: z.object({
      state: baseString(120),
      gstRate: z.coerce.number().min(0).max(100),
      gstSplitKind: z.enum(['cgst_sgst', 'igst']),
      tdsSection: nullableString(40),
      tdsRate: z.coerce.number().min(0).max(100).optional().nullable(),
      status: statusSchema
    }),
    seedValues: []
  },
  {
    key: 'payment-modes',
    label: 'Payment Modes',
    delegate: 'hirePaymentMode',
    uniqueFields: ['mode'],
    schema: z.object({
      mode: baseString(80),
      status: statusSchema
    }),
    seedValues: [
      { mode: 'NEFT' },
      { mode: 'RTGS' },
      { mode: 'IMPS' },
      { mode: 'UPI' },
      { mode: 'Cheque' }
    ]
  }
] as const satisfies HireMasterDefinition[];

const fieldLabels: Record<string, string> = {
  approxDays: 'Approx days',
  behaviorFlags: 'Behavior flags',
  bodyTemplate: 'Body template',
  calcRuleRef: 'Calculation rule reference',
  categoryVariant: 'Category / variant',
  defaultProvidedBy: 'Default provided by',
  extraFieldKind: 'Extra field kind',
  gstRate: 'GST rate',
  gstSplitKind: 'GST split',
  mergeFields: 'Merge fields',
  noteRequired: 'Note required',
  reasonKind: 'Reason kind',
  roleFamily: 'Role family',
  subFieldKind: 'Sub-field kind',
  supportsVersions: 'Supports versions',
  tdsRate: 'TDS rate',
  tdsSection: 'TDS section',
  validationKind: 'Validation kind'
};

const titleizeField = (field: string) =>
  fieldLabels[field] ??
  field
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (char) => char.toUpperCase());

const fieldOptions: Record<string, { label: string; value: string }[]> = {
  defaultProvidedBy: [
    { label: 'Agency', value: 'agency' },
    { label: 'Client', value: 'client' }
  ],
  extraFieldKind: [
    { label: 'Link', value: 'link' },
    { label: 'Venue', value: 'venue' }
  ],
  gstSplitKind: [
    { label: 'CGST + SGST', value: 'cgst_sgst' },
    { label: 'IGST', value: 'igst' }
  ],
  reasonKind: [
    { label: 'Rejection', value: 'rejection' },
    { label: 'Hold', value: 'hold' },
    { label: 'Offer decline', value: 'offer_decline' },
    { label: 'Offboarding', value: 'offboarding' }
  ],
  status: [
    { label: 'Active', value: 'active' },
    { label: 'Inactive', value: 'inactive' }
  ],
  subFieldKind: [
    { label: 'Platform', value: 'platform' },
    { label: 'Referrer', value: 'referrer' },
    { label: 'Agency', value: 'agency' },
    { label: 'Tool', value: 'tool' }
  ],
  validationKind: [
    { label: 'PAN', value: 'pan' },
    { label: 'Aadhaar', value: 'aadhaar' },
    { label: 'Bank', value: 'bank' }
  ]
};

const nullableFields = new Set([
  'approxDays',
  'categoryVariant',
  'calcRuleRef',
  'defaultProvidedBy',
  'extraFieldKind',
  'family',
  'subFieldKind',
  'tdsRate',
  'tdsSection',
  'validationKind'
]);

const getFieldDefinition = (
  definition: HireMasterDefinition,
  field: string
): HireMasterFieldDefinition => {
  if (field === 'status') {
    return {
      key: field,
      label: 'Status',
      type: 'select',
      required: true,
      options: fieldOptions.status
    };
  }

  if (field === 'behaviorFlags') {
    return { key: field, label: titleizeField(field), type: 'key_value' };
  }

  if (field === 'mergeFields') {
    return { key: field, label: titleizeField(field), type: 'csv' };
  }

  if (field === 'bodyTemplate') {
    return { key: field, label: titleizeField(field), type: 'textarea', required: true };
  }

  if (field === 'noteRequired' || field === 'supportsVersions') {
    return { key: field, label: titleizeField(field), type: 'checkbox' };
  }

  if (['approxDays', 'gstRate', 'tdsRate'].includes(field)) {
    return {
      key: field,
      label: titleizeField(field),
      type: 'number',
      required: !nullableFields.has(field)
    };
  }

  if (fieldOptions[field]) {
    return {
      key: field,
      label: titleizeField(field),
      type: 'select',
      required: !nullableFields.has(field),
      options: fieldOptions[field]
    };
  }

  return {
    key: field,
    label: titleizeField(field),
    type: 'text',
    required: !nullableFields.has(field)
  };
};

const getDefinition = (masterKey: string) => {
  const definition = masterDefinitions.find((item) => item.key === masterKey);

  if (!definition) {
    throw new NotFoundError('Hire master', masterKey);
  }

  return definition;
};

const getDelegate = (definition: HireMasterDefinition) =>
  (prisma as unknown as Record<string, unknown>)[definition.delegate] as {
    findMany: (args: Record<string, unknown>) => Promise<Record<string, unknown>[]>;
    findFirst: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    create: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    upsert: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };

const ensureMasterAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireMasters');
};

const normalizePayload = (definition: HireMasterDefinition, input: Record<string, unknown>) => {
  const payload = definition.schema.parse(input);

  if (definition.key === 'reasons') {
    rejectProtectedReasonLanguage(payload);
  }

  return payload;
};

const assertRoleFamilyForRole = async (tenantId: string, payload: Record<string, unknown>) => {
  const roleFamilyId = payload.roleFamilyId;
  if (typeof roleFamilyId !== 'string') return;
  const roleFamily = await prisma.hireDesignation.findFirst({
    where: { id: roleFamilyId, tenantId, status: 'active' },
    select: { id: true }
  });
  if (!roleFamily) throw new NotFoundError('Active role family', roleFamilyId);
};

const buildUniqueWhere = (
  definition: HireMasterDefinition,
  tenantId: string,
  payload: Record<string, unknown>
) => Object.fromEntries([
  ['tenantId', tenantId],
  ...definition.uniqueFields.map((field) => [field, payload[field]])
]);

const toJsonValue = (item: unknown): Prisma.InputJsonValue | null => {
  if (item === null || item === undefined) {
    return null;
  }

  if (item instanceof Prisma.Decimal) {
    return item.toNumber();
  }

  if (item instanceof Date) {
    return item.toISOString();
  }

  if (
    typeof item === 'string' ||
    typeof item === 'boolean' ||
    (typeof item === 'number' && Number.isFinite(item))
  ) {
    return item;
  }

  if (Array.isArray(item)) {
    return item.map(toJsonValue) as Prisma.InputJsonArray;
  }

  if (typeof item === 'object') {
    return Object.fromEntries(
      Object.entries(item).map(([key, value]) => [key, toJsonValue(value)])
    ) as Prisma.InputJsonObject;
  }

  return String(item as string | number | boolean | symbol);
};

const formatMasterValue = (value: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      toJsonValue(item)
    ])
  ) as Prisma.InputJsonObject;

export const listHireMasterRegistry = () => ({
  masters: masterDefinitions.map((definition) => ({
    key: definition.key,
    label: definition.label,
    uniqueFields: [...definition.uniqueFields],
    fields: Object.keys(definition.schema.shape),
    fieldDefinitions: Object.keys(definition.schema.shape).map((field) =>
      getFieldDefinition(definition, field)
    )
  }))
});

export const listHireMasterValues = async (
  tenantId: string,
  masterKey: string,
  ctx: HireContext,
  filters: { includeInactive?: boolean; reasonKind?: string } = {}
) => {
  await ensureMasterAccess(tenantId, ctx);
  const definition = getDefinition(masterKey);
  const delegate = getDelegate(definition);
  const where: Record<string, unknown> = {
    tenantId
  };

  if (!filters.includeInactive) {
    where.status = 'active';
  }

  if (definition.key === 'reasons' && filters.reasonKind) {
    where.reasonKind = reasonKindSchema.parse(filters.reasonKind);
  }

  const values = await delegate.findMany({
    where,
    orderBy: { createdAt: 'asc' }
  });

  const formattedValues = values.map(formatMasterValue);
  const valuesWithRoleFamily = definition.key === 'roles'
    ? await Promise.all(formattedValues.map(async (value) => {
        const roleFamilyId = value.roleFamilyId;
        const roleFamily = typeof roleFamilyId === 'string'
          ? await prisma.hireDesignation.findFirst({
              where: { id: roleFamilyId, tenantId },
              select: { code: true, roleFamily: true }
            })
          : null;
        return {
          ...value,
          roleFamilyName: roleFamily ? `${roleFamily.roleFamily} (${roleFamily.code})` : '-'
        };
      }))
    : formattedValues;

  return {
    master: {
      key: definition.key,
      label: definition.label
    },
    values: valuesWithRoleFamily
  };
};

export const createHireMasterValue = async (
  tenantId: string,
  masterKey: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureMasterAccess(tenantId, ctx);
  const definition = getDefinition(masterKey);
  const delegate = getDelegate(definition);
  const payload = normalizePayload(definition, input);
  if (definition.key === 'roles') await assertRoleFamilyForRole(tenantId, payload);
  const duplicate = await delegate.findFirst({
    where: buildUniqueWhere(definition, tenantId, payload)
  });

  if (duplicate) {
    throw new ConflictError(`${definition.label} value already exists`);
  }

  const value = await delegate.create({
    data: {
      ...payload,
      tenantId,
      systemSeeded: false
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: definition.key,
      entityId: String(value.id),
      eventType: 'hire_master_created',
      metadata: { masterKey: definition.key, value: formatMasterValue(value) }
    },
    ctx
  );
  await writeHireAudit(
    {
      tenantId,
      action: 'hire_master_created',
      entityType: definition.key,
      entityId: String(value.id),
      after: formatMasterValue(value)
    },
    ctx
  );

  return {
    value: formatMasterValue(value)
  };
};

export const updateHireMasterValue = async (
  tenantId: string,
  masterKey: string,
  valueId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureMasterAccess(tenantId, ctx);
  const definition = getDefinition(masterKey);
  const delegate = getDelegate(definition);
  const existing = await delegate.findFirst({
    where: {
      id: valueId,
      tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError(definition.label, valueId);
  }

  const payload = normalizePayload(definition, {
    ...existing,
    ...input
  });
  if (definition.key === 'roles') await assertRoleFamilyForRole(tenantId, payload);
  const duplicate = await delegate.findFirst({
    where: {
      ...buildUniqueWhere(definition, tenantId, payload),
      id: { not: valueId }
    }
  });

  if (duplicate) {
    throw new ConflictError(`${definition.label} value already exists`);
  }

  const value = await delegate.update({
    where: { id: valueId },
    data: payload
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: definition.key,
      entityId: valueId,
      eventType: 'hire_master_updated',
      metadata: {
        masterKey: definition.key,
        before: formatMasterValue(existing),
        after: formatMasterValue(value)
      }
    },
    ctx
  );
  await writeHireAudit(
    {
      tenantId,
      action: 'hire_master_updated',
      entityType: definition.key,
      entityId: valueId,
      before: formatMasterValue(existing),
      after: formatMasterValue(value)
    },
    ctx
  );

  return {
    value: formatMasterValue(value)
  };
};

export const deactivateHireMasterValue = async (
  tenantId: string,
  masterKey: string,
  valueId: string,
  ctx: HireContext
) => {
  await ensureMasterAccess(tenantId, ctx);
  const definition = getDefinition(masterKey);
  const delegate = getDelegate(definition);
  const existing = await delegate.findFirst({
    where: {
      id: valueId,
      tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError(definition.label, valueId);
  }

  const value = await delegate.update({
    where: { id: valueId },
    data: { status: 'inactive' }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: definition.key,
      entityId: valueId,
      eventType: 'hire_master_deactivated',
      metadata: { masterKey: definition.key }
    },
    ctx
  );

  return {
    value: formatMasterValue(value)
  };
};

export const seedHireMasters = async (tenantId: string, ctx: HireContext) => {
  await ensureMasterAccess(tenantId, ctx);
  let seededCount = 0;

  for (const definition of masterDefinitions) {
    const delegate = getDelegate(definition);

    for (const seedValue of definition.seedValues) {
      const payload = normalizePayload(definition, {
        ...seedValue,
        status: 'active'
      });
      const existing = await delegate.findFirst({
        where: buildUniqueWhere(definition, tenantId, payload)
      });

      if (existing) {
        await delegate.update({
          where: { id: existing.id },
          data: {
            ...payload,
            systemSeeded: true
          }
        });
      } else {
        await delegate.create({
          data: {
            ...payload,
            tenantId,
            systemSeeded: true
          }
        });
      }
      seededCount += 1;
    }
  }

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_masters',
      entityId: tenantId,
      eventType: 'hire_masters_seeded',
      metadata: { seededCount }
    },
    ctx
  );

  return {
    seededCount
  };
};

export const hireMastersUtils = {
  getDefinition,
  rejectProtectedReasonLanguage,
  listHireMasterRegistry
};
