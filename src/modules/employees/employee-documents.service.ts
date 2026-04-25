import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError } from '@/shared/errors';

const createCategorySchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(40),
  description: z.string().trim().max(240).optional().nullable(),
  visibleToEmployeeByDefault: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
});

const createDocumentSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  categoryId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  fileName: z.string().trim().max(160).optional().nullable(),
  fileUrl: z.string().url(),
  mimeType: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  visibleToEmployee: z.boolean().optional()
});

const createPayslipSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
  title: z.string().trim().min(2).max(120),
  fileName: z.string().trim().max(160).optional().nullable(),
  fileUrl: z.string().url(),
  visibleToEmployee: z.boolean().default(true)
});

const defaultCategories = [
  {
    name: 'Work History',
    code: 'work_history',
    description: 'Offer letters, experience records, and prior work history.',
    visibleToEmployeeByDefault: true,
    sortOrder: 10
  },
  {
    name: 'Education',
    code: 'education',
    description: 'Academic certificates, marksheets, and education proofs.',
    visibleToEmployeeByDefault: true,
    sortOrder: 20
  },
  {
    name: 'KYC',
    code: 'kyc',
    description: 'Identity and address verification documents.',
    visibleToEmployeeByDefault: false,
    sortOrder: 30
  }
] as const;

const ensureTenantAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const ensureEmployeeSession = (session: TenantScopedSession) => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }
};

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const ensureEmployeeInTenant = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      membershipId: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const ensureCategoryDefaults = async (tenantId: string) => {
  await prisma.employeeDocumentCategory.createMany({
    data: defaultCategories.map((category) => ({
      tenantId,
      ...category
    })),
    skipDuplicates: true
  });
};

export const listEmployeeDocumentCategories = async (
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureCategoryDefaults(tenantId);

  return prisma.employeeDocumentCategory.findMany({
    where: {
      tenantId,
      status: 'active'
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
  });
};

export const createEmployeeDocumentCategory = async (
  input: z.input<typeof createCategorySchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = createCategorySchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  return prisma.employeeDocumentCategory.create({
    data: {
      tenantId: parsed.tenantId,
      name: parsed.name.trim(),
      code: parsed.code.trim().toLowerCase().replace(/\s+/g, '_'),
      description: normalizeValue(parsed.description),
      visibleToEmployeeByDefault: parsed.visibleToEmployeeByDefault,
      sortOrder: parsed.sortOrder
    }
  });
};

export const listEmployeeDocuments = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(employeeId, tenantId);

  return prisma.employeeDocument.findMany({
    where: {
      tenantId,
      employeeId
    },
    include: {
      category: true
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { createdAt: 'desc' }]
  });
};

export const createEmployeeDocument = async (
  input: z.input<typeof createDocumentSchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = createDocumentSchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);
  const category = await prisma.employeeDocumentCategory.findFirst({
    where: {
      id: parsed.categoryId,
      tenantId: parsed.tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Employee document category');
  }

  return prisma.employeeDocument.create({
    data: {
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      categoryId: parsed.categoryId,
      title: parsed.title.trim(),
      fileName: normalizeValue(parsed.fileName),
      fileUrl: parsed.fileUrl,
      mimeType: normalizeValue(parsed.mimeType),
      notes: normalizeValue(parsed.notes),
      visibleToEmployee: parsed.visibleToEmployee ?? category.visibleToEmployeeByDefault
    },
    include: {
      category: true
    }
  });
};

export const listEmployeePayslips = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(employeeId, tenantId);

  return prisma.employeePayslip.findMany({
    where: {
      tenantId,
      employeeId
    },
    orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }]
  });
};

export const createEmployeePayslip = async (
  input: z.input<typeof createPayslipSchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = createPayslipSchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  return prisma.employeePayslip.upsert({
    where: {
      employeeId_payMonth_payYear: {
        employeeId: parsed.employeeId,
        payMonth: parsed.payMonth,
        payYear: parsed.payYear
      }
    },
    update: {
      title: parsed.title.trim(),
      fileName: normalizeValue(parsed.fileName),
      fileUrl: parsed.fileUrl,
      visibleToEmployee: parsed.visibleToEmployee
    },
    create: {
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      payMonth: parsed.payMonth,
      payYear: parsed.payYear,
      title: parsed.title.trim(),
      fileName: normalizeValue(parsed.fileName),
      fileUrl: parsed.fileUrl,
      visibleToEmployee: parsed.visibleToEmployee
    }
  });
};

const getEssEmployee = async (session: TenantScopedSession) => {
  ensureEmployeeSession(session);

  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

export const listEssEmployeeDocuments = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  return prisma.employeeDocument.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: employee.id,
      visibleToEmployee: true
    },
    include: {
      category: true
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { createdAt: 'desc' }]
  });
};

export const listEssEmployeePayslips = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  return prisma.employeePayslip.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: employee.id,
      visibleToEmployee: true
    },
    orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }]
  });
};
