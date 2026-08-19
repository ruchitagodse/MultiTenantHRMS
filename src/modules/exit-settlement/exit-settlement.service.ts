import { ExitCaseStatus, ExitClearanceStatus, ExitSettlementStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError } from '@/shared/errors';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { exitSettlementAdjustmentTypes } from './exit-settlement-adjustments';

type Context = TenantScopedSession;
const ensureAdmin = (ctx: Context) => { if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required for exit settlement management'); };
const inputSchema = z.object({ adjustmentType: z.enum(exitSettlementAdjustmentTypes), amount: z.number().finite().min(-1_000_000_000).max(1_000_000_000), note: z.string().trim().min(2).max(2_000) }).superRefine((value, context) => {
  if (value.adjustmentType.trim().toLowerCase() === 'asset recovery' && value.amount >= 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'Approved asset recovery must be entered as a negative deduction amount' });
  }
});
const policySchema = z.object({ noticeLeaveAdjustmentDays: z.number().int().min(0).max(5), leaveEncashmentDays: z.number().int().min(0).max(7) });

const findCase = async (exitCaseId: string, tenantId: string) => {
  const item = await prisma.exitCase.findFirst({ where: { id: exitCaseId, tenantId }, select: { id: true, employeeId: true, confirmedLastWorkingDay: true, status: true } });
  if (!item) throw new NotFoundError('Exit case', exitCaseId);
  return item;
};
const audit = (tx: Prisma.TransactionClient, tenantId: string, action: string, exitCaseId: string, ctx: Context, metadata?: Record<string, unknown>) => writeAuditEvent(tx, { tenantId, module: 'exit-settlement-payroll', action, entityType: 'exit_case', entityId: exitCaseId, summary: action.replaceAll('.', ' '), actor: { userId: ctx.userId, membershipId: ctx.membershipId, role: ctx.role }, metadata });

export const getExitSettlement = async (exitCaseId: string, tenantId: string, ctx: Context) => { ensureAdmin(ctx); await findCase(exitCaseId, tenantId); const settlement = await prisma.exitSettlement.findFirst({ where: { exitCaseId, tenantId }, include: { adjustments: { orderBy: { createdAt: 'desc' } } } }); if (!settlement) throw new NotFoundError('Exit settlement', exitCaseId); return settlement; };

export const prepareExitFinalSettlement = async (exitCaseId: string, tenantId: string, ctx: Context) => {
  ensureAdmin(ctx); const exitCase = await findCase(exitCaseId, tenantId);
  if (!exitCase.confirmedLastWorkingDay) throw new ConflictError('Confirm last working day before preparing settlement');
  const clearance = await prisma.exitClearance.findFirst({ where: { exitCaseId, tenantId }, select: { status: true } });
  if (!clearance || clearance.status !== ExitClearanceStatus.completed) throw new ConflictError('Complete clearance before preparing settlement');
  const payroll = await prisma.payrollRunEmployee.findFirst({ where: { employeeId: exitCase.employeeId, payrollRun: { tenantId } }, orderBy: { updatedAt: 'desc' }, select: { earningsTotal: true, deductionsTotal: true, netPay: true } });
  if (!payroll) throw new ConflictError('Payroll data is required before preparing final settlement. Run or finalize payroll for this employee first.');
  const earnings = payroll.earningsTotal; const recoveries = payroll.deductionsTotal; const net = earnings.minus(recoveries);
  return prisma.$transaction(async (tx) => { const settlement = await tx.exitSettlement.upsert({ where: { exitCaseId }, create: { tenantId, exitCaseId, confirmedLastWorkingDay: exitCase.confirmedLastWorkingDay!, grossEarningsAmount: earnings, grossRecoveryAmount: recoveries, netSettlementAmount: net, status: ExitSettlementStatus.draft }, update: { confirmedLastWorkingDay: exitCase.confirmedLastWorkingDay!, grossEarningsAmount: earnings, grossRecoveryAmount: recoveries, netSettlementAmount: net, status: ExitSettlementStatus.draft }, include: { adjustments: true } }); await audit(tx, tenantId, 'exit.settlement.prepared', exitCaseId, ctx, { payrollSourceFound: true }); return settlement; });
};

export const recordExitSettlementAdjustment = async (exitCaseId: string, tenantId: string, input: z.input<typeof inputSchema>, ctx: Context) => { ensureAdmin(ctx); const parsed = inputSchema.parse(input); const settlement = await getExitSettlement(exitCaseId, tenantId, ctx); if (settlement.status === ExitSettlementStatus.approved || settlement.status === ExitSettlementStatus.paid) throw new ConflictError('Approved settlement requires a controlled reopen before edits'); return prisma.$transaction(async (tx) => { const adjustment = await tx.exitSettlementAdjustment.create({ data: { tenantId, exitSettlementId: settlement.id, adjustmentType: parsed.adjustmentType, amount: new Prisma.Decimal(parsed.amount), note: parsed.note, createdByMembershipId: ctx.membershipId } }); const sum = await tx.exitSettlementAdjustment.aggregate({ where: { exitSettlementId: settlement.id }, _sum: { amount: true } }); const net = settlement.grossEarningsAmount.minus(settlement.grossRecoveryAmount).plus(sum._sum.amount ?? 0); const updated = await tx.exitSettlement.update({ where: { id: settlement.id }, data: { netSettlementAmount: net, status: ExitSettlementStatus.under_review }, include: { adjustments: { orderBy: { createdAt: 'desc' } } } }); await audit(tx, tenantId, parsed.adjustmentType.trim().toLowerCase() === 'asset recovery' ? 'exit.settlement.asset_recovery_approved' : 'exit.settlement.adjustment_recorded', exitCaseId, ctx, { adjustmentId: adjustment.id, adjustmentType: parsed.adjustmentType, amount: parsed.amount, note: parsed.note }); return updated; }); };

export const updateExitSettlementPolicy = async (exitCaseId: string, tenantId: string, input: z.input<typeof policySchema>, ctx: Context) => { ensureAdmin(ctx); const parsed = policySchema.parse(input); const settlement = await getExitSettlement(exitCaseId, tenantId, ctx); if (settlement.status === ExitSettlementStatus.approved || settlement.status === ExitSettlementStatus.paid) throw new ConflictError('Approved settlement requires a controlled reopen before edits'); return prisma.$transaction(async (tx) => { const updated = await tx.exitSettlement.update({ where: { id: settlement.id }, data: { noticeLeaveAdjustmentDays: parsed.noticeLeaveAdjustmentDays, leaveEncashmentDays: parsed.leaveEncashmentDays, status: ExitSettlementStatus.under_review }, include: { adjustments: { orderBy: { createdAt: 'desc' } } } }); await audit(tx, tenantId, 'exit.settlement.leave_policy_recorded', exitCaseId, ctx, parsed); return updated; }); };

export const approveExitFinalSettlement = async (exitCaseId: string, tenantId: string, ctx: Context) => { ensureAdmin(ctx); const settlement = await getExitSettlement(exitCaseId, tenantId, ctx); if (settlement.status !== ExitSettlementStatus.draft && settlement.status !== ExitSettlementStatus.under_review) throw new ConflictError('Only a draft or reviewed settlement can be approved'); return prisma.$transaction(async (tx) => { const updated = await tx.exitSettlement.update({ where: { id: settlement.id }, data: { status: ExitSettlementStatus.approved, approvedAt: new Date(), approvedByMembershipId: ctx.membershipId }, include: { adjustments: { orderBy: { createdAt: 'desc' } } } }); await tx.exitCase.update({ where: { id: exitCaseId }, data: { status: ExitCaseStatus.pending_documents } }); await audit(tx, tenantId, 'exit.settlement.approved', exitCaseId, ctx); return updated; }); };

export const markExitSettlementPaid = async (exitCaseId: string, tenantId: string, paymentDate: string, paymentReference: string, ctx: Context) => { ensureAdmin(ctx); const settlement = await getExitSettlement(exitCaseId, tenantId, ctx); if (settlement.status !== ExitSettlementStatus.approved) throw new ConflictError('Settlement must be approved before payment'); const exitCase = await findCase(exitCaseId, tenantId); const date = z.string().date().parse(paymentDate); const reference = z.string().trim().min(2).max(160).parse(paymentReference); const paidAt = new Date(date); return prisma.$transaction(async (tx) => { const updated = await tx.exitSettlement.update({ where: { id: settlement.id }, data: { status: ExitSettlementStatus.paid, paymentDate: paidAt, paymentReference: reference }, include: { adjustments: { orderBy: { createdAt: 'desc' } } } }); await tx.employeeExitDetails.upsert({ where: { employeeId: exitCase.employeeId }, update: { fullAndFinalSettlementDate: paidAt }, create: { tenantId, employeeId: exitCase.employeeId, fullAndFinalSettlementDate: paidAt } }); await audit(tx, tenantId, 'exit.settlement.paid', exitCaseId, ctx, { paymentReference: reference, employeeExitDetailsSynchronized: true }); return updated; }); };

export const syncExitPayrollStatus = async (exitCaseId: string, tenantId: string, ctx: Context) => {
  ensureAdmin(ctx);
  const exitCase = await findCase(exitCaseId, tenantId);
  const settlement = await prisma.exitSettlement.findFirst({
    where: { exitCaseId, tenantId },
    include: { adjustments: true }
  });
  if (!settlement) throw new NotFoundError('Exit settlement', exitCaseId);
  if (settlement.status === ExitSettlementStatus.approved || settlement.status === ExitSettlementStatus.paid) {
    throw new ConflictError('Cannot sync payroll for an approved or paid settlement');
  }

  const payroll = await prisma.payrollRunEmployee.findFirst({
    where: { employeeId: exitCase.employeeId, payrollRun: { tenantId } },
    orderBy: { updatedAt: 'desc' },
    select: { earningsTotal: true, deductionsTotal: true }
  });
  if (!payroll) throw new ConflictError('Payroll data is required before syncing final settlement. Run or finalize payroll for this employee first.');
  const earnings = payroll.earningsTotal;
  const recoveries = payroll.deductionsTotal;

  const adjustmentSum = settlement.adjustments.reduce((acc, adj) => acc.plus(adj.amount), new Prisma.Decimal(0));
  const net = earnings.minus(recoveries).plus(adjustmentSum);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.exitSettlement.update({
      where: { id: settlement.id },
      data: {
        grossEarningsAmount: earnings,
        grossRecoveryAmount: recoveries,
        netSettlementAmount: net
      },
      include: { adjustments: { orderBy: { createdAt: 'desc' } } }
    });
    await audit(tx, tenantId, 'exit.settlement.synced_payroll', exitCaseId, ctx, { payrollSourceFound: true });
    return updated;
  });
};
