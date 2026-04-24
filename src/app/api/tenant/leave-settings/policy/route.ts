import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { upsertLeavePolicy } from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type LeavePolicyBody = {
  paidLeavesPerMonth?: number;
  accrualEnabled?: boolean;
  accrualStartsAfterProbation?: boolean;
  carryForwardEnabled?: boolean;
  carryForwardLimit?: number | null;
  yearlyBalanceCap?: number | null;
  probationLeaveAllowed?: boolean;
  paidLeaveDuringProbation?: boolean;
  minimumServiceDaysBeforeLeave?: number;
  allowLossOfPay?: boolean;
  warnWhenLopApplies?: boolean;
  blockRequestWhenBalanceZero?: boolean;
  excludeWeekends?: boolean;
  excludeHolidays?: boolean;
  autoCalculateDays?: boolean;
  sandwichRuleEnabled?: boolean;
  sandwichAppliesToWeekends?: boolean;
  sandwichAppliesToHolidays?: boolean;
  sandwichAdvanceNoticeExemptionDays?: number;
  sandwichMode?: 'warning_only' | 'count_as_leave';
  approvalMode?: 'manager_only' | 'hr_only' | 'manager_then_hr' | 'manager_and_hr_parallel';
  finalApprovalAuthority?: 'manager' | 'hr' | 'both';
};

export async function PUT(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as LeavePolicyBody;
    const policy = await upsertLeavePolicy(
      {
        tenantId: tenant.tenantId,
        paidLeavesPerMonth: body.paidLeavesPerMonth ?? 2,
        accrualEnabled: body.accrualEnabled ?? true,
        accrualStartsAfterProbation: body.accrualStartsAfterProbation ?? true,
        carryForwardEnabled: body.carryForwardEnabled ?? false,
        carryForwardLimit: body.carryForwardLimit ?? null,
        yearlyBalanceCap: body.yearlyBalanceCap ?? null,
        probationLeaveAllowed: body.probationLeaveAllowed ?? false,
        paidLeaveDuringProbation: body.paidLeaveDuringProbation ?? false,
        minimumServiceDaysBeforeLeave: body.minimumServiceDaysBeforeLeave ?? 0,
        allowLossOfPay: body.allowLossOfPay ?? true,
        warnWhenLopApplies: body.warnWhenLopApplies ?? true,
        blockRequestWhenBalanceZero: body.blockRequestWhenBalanceZero ?? false,
        excludeWeekends: body.excludeWeekends ?? true,
        excludeHolidays: body.excludeHolidays ?? true,
        autoCalculateDays: body.autoCalculateDays ?? true,
        sandwichRuleEnabled: body.sandwichRuleEnabled ?? true,
        sandwichAppliesToWeekends: body.sandwichAppliesToWeekends ?? true,
        sandwichAppliesToHolidays: body.sandwichAppliesToHolidays ?? false,
        sandwichAdvanceNoticeExemptionDays:
          body.sandwichAdvanceNoticeExemptionDays ?? 15,
        sandwichMode: body.sandwichMode ?? 'warning_only',
        approvalMode: body.approvalMode ?? 'manager_then_hr',
        finalApprovalAuthority: body.finalApprovalAuthority ?? 'hr'
      },
      session
    );

    return NextResponse.json({ policy });
  } catch (error) {
    return toErrorResponse(error);
  }
}
