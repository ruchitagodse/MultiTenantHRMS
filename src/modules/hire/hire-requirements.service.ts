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
  recordHireActivity
} from '@/modules/hire/hire-foundation.service';
import { createHireRequisition, transitionHireRequisition } from '@/modules/hire/hire-requisitions.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const nullableString = (max = 240) => z.string().trim().max(max).optional().nullable();
const requiredString = (max = 240) => z.string().trim().min(1).max(max);

const requirementInputSchema = z.object({
  kind: z.enum(['internal_department_need', 'external_client_requirement']),
  title: requiredString(180),
  clientId: nullableString(64),
  departmentId: nullableString(64),
  clientReference: nullableString(120),
  approvalChain: z.array(requiredString(80)).optional().default([]),
  requestPayload: z.record(z.unknown()).default({})
});

const requirementDecisionSchema = z.object({
  reason: nullableString(500)
});

const ensureRequirementAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const includeRequirement = {
  client: { select: { id: true, name: true, code: true, isInternalOrg: true } },
  createdBy: { select: { id: true, user: { select: { displayName: true, email: true } } } },
  reviewedBy: { select: { id: true, user: { select: { displayName: true, email: true } } } },
  requisition: { select: { id: true, requisitionCode: true, positionTitle: true, status: true } },
  approvals: {
    orderBy: { stepOrder: 'asc' as const },
    select: {
      id: true,
      stepOrder: true,
      approverRole: true,
      status: true,
      actedAt: true,
      remarks: true,
      actedBy: { select: { id: true, user: { select: { displayName: true, email: true } } } }
    }
  }
};

const asJsonObject = (value: Record<string, unknown>) => value as Prisma.InputJsonObject;
const defaultInternalApprovalChain = ['HR', 'Finance', 'Manager'];

const normalizeApprovalChain = (payload: z.infer<typeof requirementInputSchema>) => {
  if (payload.kind !== 'internal_department_need') {
    return [];
  }

  const chain = payload.approvalChain.length > 0 ? payload.approvalChain : defaultInternalApprovalChain;
  return [...new Set(chain.map((step) => step.trim()).filter(Boolean))];
};

const findRequirementOrThrow = async (tenantId: string, requirementId: string) => {
  const requirement = await prisma.hireRequirement.findFirst({
    where: { id: requirementId, tenantId },
    include: includeRequirement
  });

  if (!requirement) {
    throw new NotFoundError('Hire requirement', requirementId);
  }

  return requirement;
};

const validateRequirementPayload = async (
  tenantId: string,
  payload: z.infer<typeof requirementInputSchema>
) => {
  if (!payload.clientId) {
    throw new ValidationError('Requirement client is required');
  }

  const client = await prisma.hireClient.findFirst({
    where: { id: payload.clientId, tenantId, status: { not: 'archived' } },
    select: { id: true, isInternalOrg: true }
  });

  if (!client) {
    throw new NotFoundError('Hire client', payload.clientId);
  }

  if (payload.kind === 'internal_department_need' && !client.isInternalOrg) {
    throw new ValidationError('Department needs must use the internal organization client');
  }

  if (payload.kind === 'external_client_requirement' && client.isInternalOrg) {
    throw new ValidationError('Client requirements must use an external client');
  }
};

const toRequisitionInput = (requirement: Awaited<ReturnType<typeof findRequirementOrThrow>>) => {
  if (!requirement.requestPayload || typeof requirement.requestPayload !== 'object' || Array.isArray(requirement.requestPayload)) {
    throw new ValidationError('Requirement payload cannot be converted to a requisition');
  }

  return {
    ...(requirement.requestPayload as Record<string, unknown>),
    hiringStream: requirement.kind === 'internal_department_need' ? 'internal' : 'external',
    clientId: requirement.clientId,
    departmentId: requirement.departmentId,
    clientReference: requirement.clientReference,
    positionTitle: (requirement.requestPayload as Record<string, unknown>).positionTitle ?? requirement.title
  };
};

export const listHireRequirements = async (
  tenantId: string,
  ctx: HireContext,
  filters: { status?: string; kind?: string } = {}
) => {
  await ensureRequirementAccess(tenantId, ctx);

  const requirements = await prisma.hireRequirement.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status as never } : {}),
      ...(filters.kind ? { kind: filters.kind as never } : {})
    },
    include: includeRequirement,
    orderBy: { createdAt: 'desc' }
  });

  return { requirements };
};

export const createHireRequirement = async (
  tenantId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureRequirementAccess(tenantId, ctx);
  const payload = requirementInputSchema.parse(input);
  await validateRequirementPayload(tenantId, payload);

  const requirement = await prisma.hireRequirement.create({
    data: {
      tenantId,
      kind: payload.kind,
      status: 'submitted',
      title: payload.title,
      clientId: payload.clientId,
      departmentId: payload.departmentId,
      clientReference: payload.clientReference,
      requestPayload: asJsonObject(payload.requestPayload),
      createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      approvals: {
        create: normalizeApprovalChain(payload).map((approverRole, index) => ({
          tenantId,
          stepOrder: index + 1,
          approverRole
        }))
      }
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_requirement',
      entityId: requirement.id,
      eventType: 'hire_requirement_submitted',
      metadata: { kind: requirement.kind, title: requirement.title }
    },
    ctx
  );

  return { requirement: await findRequirementOrThrow(tenantId, requirement.id) };
};

const checkIfReportingManager = async (
  tenantId: string,
  creatorMembershipId: string,
  deciderMembershipId: string
) => {
  const creatorEmployee = await prisma.employee.findFirst({
    where: { tenantId, membershipId: creatorMembershipId },
    select: { managerEmployeeId: true }
  });

  if (!creatorEmployee?.managerEmployeeId) {
    return false;
  }

  const managerEmployee = await prisma.employee.findFirst({
    where: { tenantId, id: creatorEmployee.managerEmployeeId },
    select: { membershipId: true }
  });

  return managerEmployee?.membershipId === deciderMembershipId;
};

export const decideHireRequirement = async (
  tenantId: string,
  requirementId: string,
  action: 'approve' | 'accept' | 'reject',
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureRequirementAccess(tenantId, ctx);
  const requirement = await findRequirementOrThrow(tenantId, requirementId);
  const payload = requirementDecisionSchema.parse(input);

  if (requirement.status === 'converted' || requirement.status === 'rejected') {
    throw new ConflictError('Requirement has already reached a terminal state');
  }

  if (ctx.scope === 'tenant' && requirement.createdByMembershipId) {
    if (requirement.createdByMembershipId === ctx.membershipId) {
      throw new ValidationError('Creator cannot approve, accept, or reject their own intake request');
    }

    const creatorRoles = (
      await prisma.moduleRoleAssignment.findMany({
        where: {
          tenantId,
          membershipId: requirement.createdByMembershipId,
          moduleKey: 'hire',
          status: 'active'
        },
        select: { roleKey: true }
      })
    ).map((r) => r.roleKey);

    const deciderCapabilities = await resolveHireCapabilities(ctx);
    const deciderRoles = deciderCapabilities.roles;
    const isDeciderAdmin = deciderCapabilities.isTenantAdmin;

    const isHr = deciderRoles.includes('hr_manager') || isDeciderAdmin;

    if (creatorRoles.includes('recruiter') && !creatorRoles.includes('hiring_manager') && !creatorRoles.includes('ta_lead')) {
      const isReportingManager = await checkIfReportingManager(
        tenantId,
        requirement.createdByMembershipId,
        ctx.membershipId
      );

      if (!isHr && !isReportingManager) {
        throw new ValidationError(
          'Only HR managers, Tenant Administrators, or the reporting manager of the creator can decide on this request'
        );
      }
    } else {
      if (!isHr) {
        throw new ValidationError(
          'Only HR managers or Tenant Administrators can decide on this request'
        );
      }
    }
  }

  if (action === 'approve' && requirement.kind !== 'internal_department_need') {
    throw new ValidationError('Only department needs can be approved');
  }

  if (action === 'accept' && requirement.kind !== 'external_client_requirement') {
    throw new ValidationError('Only client requirements can be accepted');
  }

  if (action === 'reject') {
    const rejected = await prisma.hireRequirement.update({
      where: { id: requirementId },
      data: {
        status: 'rejected',
        rejectionReason: payload.reason,
        reviewedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        reviewedAt: new Date()
      }
    });

    await recordHireActivity(
      {
        tenantId,
        entityType: 'hire_requirement',
        entityId: requirementId,
        eventType: 'hire_requirement_rejected',
        metadata: { reason: payload.reason }
      },
      ctx
    );

    return { requirement: await findRequirementOrThrow(tenantId, rejected.id) };
  }

  if (action === 'approve') {
    const pendingStep = requirement.approvals.find((approval) => approval.status === 'pending');

    if (!pendingStep) {
      throw new ConflictError('No pending approval step is available');
    }

    await prisma.hireRequirementApproval.update({
      where: { id: pendingStep.id },
      data: {
        status: 'approved',
        actedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        actedAt: new Date(),
        remarks: payload.reason
      }
    });

    await recordHireActivity(
      {
        tenantId,
        entityType: 'hire_requirement',
        entityId: requirementId,
        eventType: 'hire_requirement_approval_step_approved',
        metadata: { stepOrder: pendingStep.stepOrder, approverRole: pendingStep.approverRole }
      },
      ctx
    );

    const remainingPending = await prisma.hireRequirementApproval.count({
      where: { tenantId, requirementId, status: 'pending' }
    });

    if (remainingPending > 0) {
      return { requirement: await findRequirementOrThrow(tenantId, requirementId) };
    }
  }

  await prisma.hireRequirement.update({
    where: { id: requirementId },
    data: {
      status: action === 'approve' ? 'approved' : 'accepted',
      reviewedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      reviewedAt: new Date()
    }
  });

  const requisitionResult = await createHireRequisition(tenantId, toRequisitionInput(requirement), ctx);
  let requisition = requisitionResult.requisition;

  if (requirement.kind === 'internal_department_need' && requisition.status !== 'open') {
    requisition = (await transitionHireRequisition(
      tenantId,
      requisition.id,
      'open',
      { reason: 'Approved department need' },
      ctx
    )).requisition;
  }

  await prisma.hireRequirement.update({
    where: { id: requirementId },
    data: {
      status: 'converted',
      requisitionId: requisition.id
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_requirement',
      entityId: requirementId,
      eventType: action === 'approve' ? 'hire_department_need_approved' : 'hire_client_requirement_accepted',
      metadata: { requisitionId: requisition.id, requisitionCode: requisition.requisitionCode }
    },
    ctx
  );

  return {
    requirement: await findRequirementOrThrow(tenantId, requirementId),
    requisition
  };
};

export const hireRequirementUtils = {
  requirementInputSchema,
  requirementDecisionSchema
};
