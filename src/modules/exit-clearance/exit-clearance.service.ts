import { ExitCaseStatus, ExitClearanceStatus, EmployeeAssetAllocationStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { disableMembership } from '@/modules/memberships-users';
import { deallocateEmployeeAsset } from '@/modules/asset-management';
import { uploadDocumentFile } from '@/modules/document-management';
import { hasIncompleteMandatoryClearanceItem } from '@/modules/exit-clearance/exit-clearance-rules';

type ClearanceContext = TenantScopedSession;
// No-dues must be completed in the operational handover order. Keep this
// explicit instead of relying on alphabetical database ordering.
const defaultDepartments = ['reporting_manager', 'admin', 'finance', 'it', 'hr'];
const departmentClearanceOrder = ['reporting_manager', 'admin', 'finance', 'it', 'hr'];
// HRMS already owns attendance. Keep this as one required access control rather
// than asking the operator to clear the same tenant login twice. VPN is not
// created by default because it is an optional, organisation-specific service.
const defaultAccessSystems = [
  { systemKey: 'email', isMandatory: true },
  { systemKey: 'hrms_attendance', isMandatory: true },
  { systemKey: 'vpn', isMandatory: false },
  { systemKey: 'client_system_access', isMandatory: false },
  { systemKey: 'official_communication_groups', isMandatory: false }
];
const statusSchema = z.nativeEnum(ExitClearanceStatus).or(z.literal('not_applicable'));
const noteSchema = z.string().trim().max(2_000).nullable().optional();

const ensureAdmin = (ctx: ClearanceContext) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required for exit clearance management');
};

const findCase = async (exitCaseId: string, tenantId: string) => {
  const exitCase = await prisma.exitCase.findFirst({ where: { id: exitCaseId, tenantId }, select: { id: true, employeeId: true, exitReason: true, status: true, clientInvolved: true } });
  if (!exitCase) throw new NotFoundError('Exit case', exitCaseId);
  return exitCase;
};

const includeClearance = {
  assets: {
    include: {
      allocation: {
        include: {
          asset: {
            select: { id: true, assetName: true, assetCode: true, assetTag: true, serialNumber: true, ownership: true, conditionStatus: true }
          }
        }
      },
      document: {
        select: { id: true, fileName: true, fileUrl: true }
      },
      evidence: {
        include: { document: { select: { id: true, fileName: true, fileUrl: true } } },
        orderBy: { createdAt: 'asc' as const }
      }
    },
    orderBy: { createdAt: 'asc' as const }
  },
  departments: {
    include: {
      document: {
        select: { id: true, fileName: true, fileUrl: true }
      },
      evidence: {
        include: { document: { select: { id: true, fileName: true, fileUrl: true } } },
        orderBy: { createdAt: 'asc' as const }
      }
    },
    orderBy: { createdAt: 'asc' as const }
  },
  accessItems: {
    include: {
      document: {
        select: { id: true, fileName: true, fileUrl: true }
      },
      evidence: {
        include: { document: { select: { id: true, fileName: true, fileUrl: true } } },
        orderBy: { createdAt: 'asc' as const }
      }
    },
    orderBy: { systemKey: 'asc' as const }
  }
} satisfies Prisma.ExitClearanceInclude;

const audit = (tx: Prisma.TransactionClient, tenantId: string, action: string, exitCaseId: string, ctx: ClearanceContext, metadata?: Record<string, unknown>) =>
  writeAuditEvent(tx, { tenantId, module: 'exit-clearance-recovery', action, entityType: 'exit_case', entityId: exitCaseId, summary: action.replaceAll('.', ' '), actor: { userId: ctx.userId, membershipId: ctx.membershipId, role: ctx.role }, metadata });

const reopenCompletedClearanceWhenNeeded = async (tx: Prisma.TransactionClient, exitCaseId: string, tenantId: string, ctx: ClearanceContext) => {
  const clearance = await tx.exitClearance.findFirst({
    where: { exitCaseId, tenantId },
    include: {
      assets: { select: { isMandatory: true, status: true } },
      departments: { select: { status: true } },
      accessItems: { select: { isMandatory: true, status: true } }
    }
  });
  if (!clearance || clearance.status !== ExitClearanceStatus.completed) return;
  const mandatoryItems = [
    ...clearance.assets,
    ...clearance.departments.map((item) => ({ ...item, isMandatory: true })),
    ...clearance.accessItems
  ];
  if (!hasIncompleteMandatoryClearanceItem(mandatoryItems)) return;
  await tx.exitClearance.update({
    where: { id: clearance.id },
    data: { status: ExitClearanceStatus.in_progress, blockedReason: null, completedAt: null, completedByMembershipId: null }
  });
  await tx.exitCase.update({ where: { id: exitCaseId }, data: { status: ExitCaseStatus.pending_clearance } });
  await audit(tx, tenantId, 'exit.clearance.reopened_after_item_change', exitCaseId, ctx);
};

const findClearance = async (exitCaseId: string, tenantId: string) => {
  const exitCase = await findCase(exitCaseId, tenantId);
  const clearance = await prisma.exitClearance.findFirst({ where: { exitCaseId, tenantId }, include: includeClearance });
  if (!clearance) throw new NotFoundError('Exit clearance', exitCaseId);
  const normalizeEvidence = <T extends { evidence: Array<{ id: string; fileName: string | null; fileUrl: string | null; document: { id: string; fileName: string; fileUrl: string } | null }> }>(items: T[]) =>
    items.map((item) => ({
      ...item,
      // The UI keeps one stable shape while old TenantDocument-linked evidence
      // is being backfilled. New files already live directly on this Exit row.
      evidence: item.evidence.flatMap((entry) => {
        const fileName = entry.fileName ?? entry.document?.fileName;
        const fileUrl = entry.fileUrl ?? entry.document?.fileUrl;
        return fileName && fileUrl ? [{ ...entry, document: { id: entry.id, fileName, fileUrl } }] : [];
      })
    }));

  return {
    ...clearance,
    assets: normalizeEvidence(clearance.assets),
    departments: [...clearance.departments].sort(
      (left, right) =>
        departmentClearanceOrder.indexOf(left.departmentKey) -
        departmentClearanceOrder.indexOf(right.departmentKey)
    ).map((item) => normalizeEvidence([item])[0]),
    accessItems: normalizeEvidence(clearance.accessItems),
    employeeId: exitCase.employeeId,
    exitReason: exitCase.exitReason
  };
};

export const generateExitClearanceChecklist = async (exitCaseId: string, tenantId: string, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const exitCase = await findCase(exitCaseId, tenantId);
  if (exitCase.status === ExitCaseStatus.completed || exitCase.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  await prisma.$transaction(async (tx) => {
    const clearance = await tx.exitClearance.upsert({
      where: { exitCaseId },
      create: { tenantId, exitCaseId, status: ExitClearanceStatus.in_progress },
      update: { status: ExitClearanceStatus.in_progress }
    });
    const allocations = await tx.employeeAssetAllocation.findMany({
      where: { tenantId, employeeId: exitCase.employeeId, status: EmployeeAssetAllocationStatus.active },
      include: { asset: { select: { ownership: true } } }
    });
    await tx.exitClearanceAsset.createMany({
      data: allocations.map((allocation) => ({ tenantId, exitClearanceId: clearance.id, allocationId: allocation.id, isMandatory: allocation.asset.ownership !== 'client' })),
      skipDuplicates: true
    });
    await tx.exitClearanceDepartment.createMany({ data: defaultDepartments.map((departmentKey) => ({ tenantId, exitClearanceId: clearance.id, departmentKey })), skipDuplicates: true });
    await tx.exitClearanceAccess.createMany({ data: defaultAccessSystems.map(({ systemKey, isMandatory }) => ({ tenantId, exitClearanceId: clearance.id, systemKey, isMandatory: systemKey === 'client_system_access' ? exitCase.clientInvolved : isMandatory })), skipDuplicates: true });
    await tx.exitClearanceAccess.updateMany({ where: { exitClearanceId: clearance.id, systemKey: 'client_system_access' }, data: { isMandatory: exitCase.clientInvolved } });
    await tx.exitCase.update({ where: { id: exitCaseId }, data: { status: ExitCaseStatus.pending_clearance } });
    await audit(tx, tenantId, 'exit.clearance.checklist_generated', exitCaseId, ctx, { activeAllocationCount: allocations.length });
  });
  // Always return the same normalized evidence shape as GET. New Exit-owned
  // evidence has file fields directly on the evidence record, while older
  // records are TenantDocument-linked.
  return findClearance(exitCaseId, tenantId);
};

export const getExitClearance = async (exitCaseId: string, tenantId: string, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  return findClearance(exitCaseId, tenantId);
};

export const recordExitAssetRecovery = async (exitCaseId: string, tenantId: string, input: { clearanceAssetId: string; status: z.input<typeof statusSchema>; note?: string | null }, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const parsed = z.object({ clearanceAssetId: z.string().min(1), status: statusSchema, note: noteSchema }).parse(input);
  const notApplicable = parsed.status === 'not_applicable';
  const persistedStatus =
    parsed.status === 'not_applicable' ? ExitClearanceStatus.completed : parsed.status;
  const exitCase = await findCase(exitCaseId, tenantId);
  if (notApplicable && exitCase.exitReason.toLowerCase() !== 'absconding') throw new ConflictError('Not applicable is available only for absconding cases');
  if (notApplicable && !parsed.note?.trim()) throw new ValidationError('A reason is required when marking an item not applicable');
  const clearance = await findClearance(exitCaseId, tenantId);
  const item = clearance.assets.find((asset) => asset.id === parsed.clearanceAssetId);
  if (!item) throw new NotFoundError('Exit clearance asset', parsed.clearanceAssetId);
  if (parsed.status === ExitClearanceStatus.completed && item.allocation.status === EmployeeAssetAllocationStatus.active) {
    await deallocateEmployeeAsset({
      tenantId,
      employeeId: clearance.employeeId,
      allocationId: item.allocationId,
      returnDate: new Date().toISOString(),
      notes: parsed.note ?? 'Returned through Exit clearance',
      idempotencyKey: `exit-clearance-return-${item.id}`,
      nextAssetStatus: 'available'
    }, ctx);
  } else if ((item.status as string) === 'completed') {
    await prisma.$transaction(async (tx) => {
      await tx.employeeAssetAllocation.update({
        where: { id: item.allocationId },
        data: { status: 'active', actualReturnDate: null }
      });
      await tx.asset.update({
        where: { id: item.allocation.assetId },
        data: { status: 'allocated' }
      });
      await tx.employeeAssetEvent.create({
        data: {
          tenantId,
          assetId: item.allocation.assetId,
          employeeId: clearance.employeeId,
          allocationId: item.allocationId,
          eventType: 'allocated',
          actorMembershipId: ctx.membershipId,
          payloadJson: { source: 'exit_clearance_recovery_revert', exitCaseId }
        }
      });
    });
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.exitClearanceAsset.update({ where: { id: item.id }, data: { status: persistedStatus, isMandatory: notApplicable ? false : undefined, recoveryNote: parsed.note === undefined ? undefined : parsed.note?.trim() || null, recoveredAt: parsed.status === ExitClearanceStatus.completed ? new Date() : null, recoveredByMembershipId: parsed.status === ExitClearanceStatus.completed ? ctx.membershipId : null } });
    await reopenCompletedClearanceWhenNeeded(tx, exitCaseId, tenantId, ctx);
    await audit(tx, tenantId, notApplicable ? 'exit.clearance.asset_not_applicable' : 'exit.clearance.asset_recorded', exitCaseId, ctx, { clearanceAssetId: item.id, status: parsed.status, reason: parsed.note?.trim() || null, mandatory: item.isMandatory });
    return updated;
  });
};

const recordCheckpoint = async (kind: 'department' | 'access', exitCaseId: string, tenantId: string, input: { id: string; status: z.input<typeof statusSchema>; note?: string | null }, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const parsed = z.object({ id: z.string().min(1), status: statusSchema, note: noteSchema }).parse(input);
  const notApplicable = parsed.status === 'not_applicable';
  const persistedStatus =
    parsed.status === 'not_applicable' ? ExitClearanceStatus.completed : parsed.status;
  const exitCase = await findCase(exitCaseId, tenantId);
  if (notApplicable && exitCase.exitReason.toLowerCase() !== 'absconding') throw new ConflictError('Not applicable is available only for absconding cases');
  if (notApplicable && !parsed.note?.trim()) throw new ValidationError('A reason is required when marking an item not applicable');
  const clearance = await findClearance(exitCaseId, tenantId);
  const collection = kind === 'department' ? clearance.departments : clearance.accessItems;
  if (!collection.some((item) => item.id === parsed.id)) throw new NotFoundError(`Exit clearance ${kind}`, parsed.id);
  const data = { status: persistedStatus, note: parsed.note === undefined ? undefined : parsed.note?.trim() || null, completedAt: parsed.status === ExitClearanceStatus.completed ? new Date() : null, completedByMembershipId: parsed.status === ExitClearanceStatus.completed ? ctx.membershipId : null };
  const updated = await prisma.$transaction(async (tx) => {
    const updated = kind === 'department' ? await tx.exitClearanceDepartment.update({ where: { id: parsed.id }, data }) : await tx.exitClearanceAccess.update({ where: { id: parsed.id }, data });
    await reopenCompletedClearanceWhenNeeded(tx, exitCaseId, tenantId, ctx);
    await audit(tx, tenantId, notApplicable ? `exit.clearance.${kind}_not_applicable` : `exit.clearance.${kind}_recorded`, exitCaseId, ctx, { id: parsed.id, status: parsed.status, reason: parsed.note?.trim() || null });
    return updated;
  });

  // Completing the combined HRMS/attendance checkpoint must remove live tenant
  // access, not merely mark a checklist row complete. Membership disabling also
  // updates the session access state used by authentication.
  if (kind === 'access' && parsed.status === ExitClearanceStatus.completed) {
    const accessItem = clearance.accessItems.find((item) => item.id === parsed.id);
    if (accessItem?.systemKey === 'hrms_attendance') {
      const exitCase = await findCase(exitCaseId, tenantId);
      const employee = await prisma.employee.findFirst({
        where: { id: exitCase.employeeId, tenantId },
        select: { membershipId: true }
      });
      if (employee?.membershipId) await disableMembership(employee.membershipId, tenantId, ctx);
    }
  }

  return updated;
};

export const recordDepartmentClearance = (exitCaseId: string, tenantId: string, input: { id: string; status: z.input<typeof statusSchema>; note?: string | null }, ctx: ClearanceContext) => recordCheckpoint('department', exitCaseId, tenantId, input, ctx);
export const recordAccessDeprovision = (exitCaseId: string, tenantId: string, input: { id: string; status: z.input<typeof statusSchema>; note?: string | null }, ctx: ClearanceContext) => recordCheckpoint('access', exitCaseId, tenantId, input, ctx);

export const completeExitClearance = async (exitCaseId: string, tenantId: string, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const clearance = await findClearance(exitCaseId, tenantId);
  const incomplete = [
    ...clearance.assets.filter((item) => item.isMandatory && item.status !== ExitClearanceStatus.completed).map((item) => `asset:${item.id}`),
    ...clearance.departments.filter((item) => item.status !== ExitClearanceStatus.completed).map((item) => `department:${item.departmentKey}`),
    ...clearance.accessItems.filter((item) => item.isMandatory && item.status !== ExitClearanceStatus.completed).map((item) => `access:${item.systemKey}`)
  ];
  if (incomplete.length) throw new ConflictError(`Clearance has unresolved mandatory items: ${incomplete.join(', ')}`);
  await prisma.$transaction(async (tx) => {
    await tx.exitClearance.update({ where: { id: clearance.id }, data: { status: ExitClearanceStatus.completed, blockedReason: null, completedAt: new Date(), completedByMembershipId: ctx.membershipId } });
    await tx.exitCase.update({ where: { id: exitCaseId }, data: { status: ExitCaseStatus.pending_settlement } });
    await audit(tx, tenantId, 'exit.clearance.completed', exitCaseId, ctx);
  });
  return findClearance(exitCaseId, tenantId);
};

export const setExitClearanceBlocked = async (exitCaseId: string, tenantId: string, blockedReason: string, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const reason = z.string().trim().min(2).max(2_000).parse(blockedReason);
  const clearance = await findClearance(exitCaseId, tenantId);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.exitClearance.update({ where: { id: clearance.id }, data: { status: ExitClearanceStatus.blocked, blockedReason: reason, completedAt: null, completedByMembershipId: null } });
    await tx.exitCase.update({ where: { id: exitCaseId }, data: { status: ExitCaseStatus.pending_clearance } });
    await audit(tx, tenantId, 'exit.clearance.blocked', exitCaseId, ctx, { blockedReason: reason });
    return updated;
  });
};

export const attachClearanceEvidence = async (
  exitCaseId: string,
  tenantId: string,
  input: { itemType: 'asset' | 'department' | 'access'; itemId: string; documentId: string },
  ctx: ClearanceContext
) => {
  ensureAdmin(ctx);
  const parsed = z.object({
    itemType: z.enum(['asset', 'department', 'access']),
    itemId: z.string().min(1),
    documentId: z.string().min(1)
  }).parse(input);

  const clearance = await findClearance(exitCaseId, tenantId);

  const document = await prisma.tenantDocument.findFirst({
    where: { id: parsed.documentId, tenantId },
    select: { id: true }
  });
  if (!document) throw new NotFoundError('Document', parsed.documentId);

  if (parsed.itemType === 'asset') {
    const item = clearance.assets.find((asset) => asset.id === parsed.itemId);
    if (!item) throw new NotFoundError('Exit clearance asset', parsed.itemId);
    await deallocateEmployeeAsset({
      tenantId,
      employeeId: clearance.employeeId,
      allocationId: item.allocationId,
      returnDate: new Date().toISOString(),
      notes: 'Returned through Exit clearance evidence attachment',
      idempotencyKey: `exit-clearance-return-${item.id}`,
      nextAssetStatus: 'available'
    }, ctx);
  }

  return prisma.$transaction(async (tx) => {
    let updated: unknown;
    if (parsed.itemType === 'asset') {
      const item = clearance.assets.find((asset) => asset.id === parsed.itemId);
      if (!item) throw new NotFoundError('Exit clearance asset', parsed.itemId);
      updated = await tx.exitClearanceAsset.update({
        where: { id: item.id },
        data: {
          documentId: parsed.documentId,
          status: ExitClearanceStatus.completed,
          recoveredAt: new Date(),
          recoveredByMembershipId: ctx.membershipId
        }
      });
    } else if (parsed.itemType === 'department') {
      const item = clearance.departments.find((d) => d.id === parsed.itemId);
      if (!item) throw new NotFoundError('Exit clearance department', parsed.itemId);
      updated = await tx.exitClearanceDepartment.update({
        where: { id: item.id },
        data: {
          documentId: parsed.documentId,
          status: ExitClearanceStatus.completed,
          completedAt: new Date(),
          completedByMembershipId: ctx.membershipId
        }
      });
    } else {
      const item = clearance.accessItems.find((a) => a.id === parsed.itemId);
      if (!item) throw new NotFoundError('Exit clearance access', parsed.itemId);
      updated = await tx.exitClearanceAccess.update({
        where: { id: item.id },
        data: {
          documentId: parsed.documentId,
          status: ExitClearanceStatus.completed,
          completedAt: new Date(),
          completedByMembershipId: ctx.membershipId
        }
      });
    }

    await audit(tx, tenantId, `exit.clearance.${parsed.itemType}_evidence_attached`, exitCaseId, ctx, { itemId: parsed.itemId, documentId: parsed.documentId });
    return updated;
  });
};

export const addExitClearanceEvidence = async (exitCaseId: string, tenantId: string, input: { itemType: 'asset' | 'department' | 'access'; itemId: string; documentId: string }, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const parsed = z.object({ itemType: z.enum(['asset', 'department', 'access']), itemId: z.string().min(1), documentId: z.string().min(1) }).parse(input);
  const clearance = await findClearance(exitCaseId, tenantId);
  const exists = parsed.itemType === 'asset' ? clearance.assets.some((item) => item.id === parsed.itemId) : parsed.itemType === 'department' ? clearance.departments.some((item) => item.id === parsed.itemId) : clearance.accessItems.some((item) => item.id === parsed.itemId);
  if (!exists) throw new NotFoundError(`Exit clearance ${parsed.itemType}`, parsed.itemId);
  const document = await prisma.tenantDocument.findFirst({ where: { id: parsed.documentId, tenantId }, select: { id: true } });
  if (!document) throw new NotFoundError('Document', parsed.documentId);
  return prisma.$transaction(async (tx) => {
    const evidence = await tx.exitClearanceEvidence.create({ data: parsed.itemType === 'asset' ? { tenantId, documentId: parsed.documentId, assetId: parsed.itemId } : parsed.itemType === 'department' ? { tenantId, documentId: parsed.documentId, departmentId: parsed.itemId } : { tenantId, documentId: parsed.documentId, accessId: parsed.itemId } });
    await audit(tx, tenantId, `exit.clearance.${parsed.itemType}_evidence_attached`, exitCaseId, ctx, { itemId: parsed.itemId, documentId: parsed.documentId });
    return evidence;
  });
};

export const uploadExitClearanceEvidence = async (
  exitCaseId: string,
  tenantId: string,
  input: { itemType: 'asset' | 'department' | 'access'; itemId: string; file: File },
  ctx: ClearanceContext
) => {
  ensureAdmin(ctx);
  const parsed = z.object({ itemType: z.enum(['asset', 'department', 'access']), itemId: z.string().min(1) }).parse(input);
  const clearance = await findClearance(exitCaseId, tenantId);
  const exists = parsed.itemType === 'asset'
    ? clearance.assets.some((item) => item.id === parsed.itemId)
    : parsed.itemType === 'department'
      ? clearance.departments.some((item) => item.id === parsed.itemId)
      : clearance.accessItems.some((item) => item.id === parsed.itemId);
  if (!exists) throw new NotFoundError(`Exit clearance ${parsed.itemType}`, parsed.itemId);

  const uploaded = await uploadDocumentFile({
    tenantId,
    scope: `exit-clearance/${exitCaseId}/${parsed.itemType}/${parsed.itemId}`,
    file: input.file,
    fallbackName: 'clearance-evidence'
  });

  return prisma.$transaction(async (tx) => {
    const evidence = await tx.exitClearanceEvidence.create({
      data: {
        tenantId,
        fileName: uploaded.fileName,
        fileUrl: uploaded.fileUrl,
        storagePath: uploaded.storagePath,
        mimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.fileSizeBytes,
        ...(parsed.itemType === 'asset'
          ? { assetId: parsed.itemId }
          : parsed.itemType === 'department'
            ? { departmentId: parsed.itemId }
            : { accessId: parsed.itemId })
      }
    });
    await audit(tx, tenantId, `exit.clearance.${parsed.itemType}_evidence_uploaded`, exitCaseId, ctx, {
      itemId: parsed.itemId,
      evidenceId: evidence.id,
      fileName: uploaded.fileName
    });
    return evidence;
  });
};

export const deallocateExitClearanceAsset = async (exitCaseId: string, tenantId: string, input: { clearanceAssetId: string; note?: string | null }, ctx: ClearanceContext) => {
  ensureAdmin(ctx);
  const parsed = z.object({ clearanceAssetId: z.string().min(1), note: noteSchema }).parse(input);
  const clearance = await findClearance(exitCaseId, tenantId);
  const item = clearance.assets.find((asset) => asset.id === parsed.clearanceAssetId);
  if (!item) throw new NotFoundError('Exit clearance asset', parsed.clearanceAssetId);
  if (item.allocation.status === EmployeeAssetAllocationStatus.active) {
    await deallocateEmployeeAsset({ tenantId, employeeId: clearance.employeeId, allocationId: item.allocationId, returnDate: new Date().toISOString(), notes: parsed.note ?? 'Deallocated through Exit clearance', idempotencyKey: `exit-clearance-deallocate-${item.id}`, nextAssetStatus: 'available' }, ctx);
    await audit(prisma, tenantId, 'exit.clearance.asset_deallocated', exitCaseId, ctx, { clearanceAssetId: item.id });
  }
  return findClearance(exitCaseId, tenantId);
};
