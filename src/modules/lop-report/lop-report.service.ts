import { randomUUID } from 'node:crypto';
import { EmailTemplateCategory, EmailTemplateVariant, Prisma } from '@prisma/client';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { attendanceUtils, getTenantMonthlyAttendanceReportData } from '@/modules/attendance';
import { getSavedRowsForLopReport } from '@/modules/attendance/attendance-report-store.service';
import { sendConfiguredEmail } from '@/modules/email/emailjs-runtime';
import { getDefaultEmailTemplateContent } from '@/modules/email-templates';
import { getBusinessDateKey } from '@/modules/work-schedule-resolution/business-date';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { getEnv } from '@/shared/config/env';
import type { LopEmployeeDetail, LopManagerReport, LopReportTrigger } from './lop-report.types';

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const escapeHtml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const formatNumber = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(2);

const parseMonth = (month: string) => {
  if (!MONTH_KEY_PATTERN.test(month)) {
    throw new ValidationError('Month must use YYYY-MM format');
  }
  const [year, monthNumber] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 0));
  const nextCutoff = new Date(Date.UTC(year, monthNumber, 3));
  return { year, monthNumber, start, end, nextCutoff };
};

const formatDate = (value: Date) => new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'
}).format(value);

const formatMonth = (value: Date) => new Intl.DateTimeFormat('en-GB', {
  month: 'long', year: 'numeric', timeZone: 'UTC'
}).format(value);

const getLopReason = (cell: {
  code: string;
  lopLeaveFraction: number;
  isLateMarkPenalty: boolean;
}) => {
  if (cell.isLateMarkPenalty) return 'Late-mark penalty';
  if (cell.lopLeaveFraction > 0) return 'Unpaid leave';
  if (cell.code === 'A' || cell.code.endsWith('/A')) return 'Attendance not marked';
  if (cell.code === 'HD' || cell.code.startsWith('HD/')) return 'Half-day attendance';
  return 'Loss of pay';
};

const buildEmployeeDetail = (row: Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>['rows'][number]) => {
  const lopCells = row.cells.flatMap((cell) => {
    const lopDays = attendanceUtils.getAttendanceReportLopValue(cell);
    return lopDays > 0 ? [{ cell, lopDays }] : [];
  });
  if (row.accounting.lopDays <= 0 && lopCells.length === 0) return null;
  const reasons = Array.from(new Set(lopCells.map(({ cell }) => getLopReason(cell))));
  return {
    employeeId: row.employeeId,
    employeeCode: row.employeeCode,
    employeeName: row.displayName,
    lopDays: row.accounting.lopDays,
    lopDates: lopCells.map(({ cell, lopDays }) => `${cell.dateKey} (${formatNumber(lopDays)})`),
    reasons: reasons.length ? reasons : ['Loss of pay']
  } satisfies LopEmployeeDetail;
};

const buildEmployeeRowsHtml = (employees: LopEmployeeDetail[]) => employees.length
  ? employees.map((employee) => `<tr><td style="border:1px solid #cbd5e1;padding:8px;">${escapeHtml(employee.employeeCode ?? '--')}</td><td style="border:1px solid #cbd5e1;padding:8px;">${escapeHtml(employee.employeeName)}</td><td style="border:1px solid #cbd5e1;padding:8px;">${formatNumber(employee.lopDays)}</td><td style="border:1px solid #cbd5e1;padding:8px;">${escapeHtml(employee.lopDates.join(', '))}</td><td style="border:1px solid #cbd5e1;padding:8px;">${escapeHtml(employee.reasons.join(', '))}</td></tr>`).join('')
  : '<tr><td colspan="5" style="border:1px solid #cbd5e1;padding:8px;text-align:center;">No LOP recorded for this period.</td></tr>';

const buildEmployeeTableHtml = (employees: LopEmployeeDetail[]) =>
  `<table style="border-collapse:collapse;width:100%;"><thead><tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Emp ID</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Employee Name</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">LOP Days</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">LOP Dates</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Reason</th></tr></thead><tbody>${buildEmployeeRowsHtml(employees)}</tbody></table>`;

const ensureAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
};

export const prepareLopReports = async (tenantId: string, month: string) => {
  const period = parseMonth(month);
  // The saved report is used when there is one, so adjusted days match the report and payroll. Older
  // frozen months keep payroll's stored copy, and a month never saved falls back to the live calculation.
  const saved = await getSavedRowsForLopReport(tenantId, month);
  const attendance = saved ? null : await getTenantMonthlyAttendanceReportData({ tenantId }, { month });
  const attendanceRows = (saved?.rows ?? attendance?.rows ?? []) as Awaited<
    ReturnType<typeof getTenantMonthlyAttendanceReportData>
  >['rows'];
  const rowByEmployeeId = new Map(attendanceRows.map((row) => [row.employeeId, row]));
  const employees = await prisma.employee.findMany({
    where: { tenantId, id: { in: [...rowByEmployeeId.keys()] } },
    select: {
      id: true,
      managerEmployeeId: true,
      department: { select: { name: true } },
      manager: { select: { id: true, displayName: true, email: true, membership: { select: { status: true } } } }
    }
  });
  const groups = new Map<string, LopManagerReport>();
  const warnings: string[] = [];
  for (const employee of employees) {
    const row = rowByEmployeeId.get(employee.id);
    if (!row) continue;
    if (!employee.manager) {
      warnings.push(`${row.displayName} has no reporting manager.`);
      continue;
    }
    if (!employee.manager.email || employee.manager.membership?.status !== 'active') {
      warnings.push(`${employee.manager.displayName} has no active manager account/email.`);
      continue;
    }
    const existing = groups.get(employee.manager.id) ?? {
      managerEmployeeId: employee.manager.id,
      managerName: employee.manager.displayName,
      managerEmail: employee.manager.email,
      teamName: '',
      totalTeamMembers: 0,
      lopEmployeeCount: 0,
      totalLopDays: 0,
      employees: []
    };
    existing.totalTeamMembers += 1;
    const detail = buildEmployeeDetail(row);
    if (detail) existing.employees.push(detail);
    const departments = new Set(existing.teamName ? existing.teamName.split(', ') : []);
    if (employee.department?.name) departments.add(employee.department.name);
    existing.teamName = [...departments].filter(Boolean).join(', ') || `${employee.manager.displayName}'s Team`;
    groups.set(employee.manager.id, existing);
  }
  for (const report of groups.values()) {
    report.lopEmployeeCount = report.employees.length;
    report.totalLopDays = Number(report.employees.reduce((sum, employee) => sum + employee.lopDays, 0).toFixed(2));
  }
  return {
    month,
    monthLabel: formatMonth(period.start),
    startDate: formatDate(period.start),
    endDate: formatDate(period.end),
    cutOffDate: formatDate(period.nextCutoff),
    source: saved?.isFrozen || (attendance?.payrollFreeze && attendance.payrollFreeze.status !== 'open') ? 'payroll_frozen' : 'live',
    reports: [...groups.values()].sort((left, right) => left.managerName.localeCompare(right.managerName)),
    warnings
  } as const;
};

export const previewLopReports = async (month: string, session: TenantScopedSession) => {
  ensureAdmin(session);
  const prepared = await prepareLopReports(session.tenantId, month);
  const previous = await prisma.lopReportDelivery.findMany({
    where: { tenantId: session.tenantId, periodYear: parseMonth(month).year, periodMonth: parseMonth(month).monthNumber },
    orderBy: { createdAt: 'desc' },
    select: { managerEmployeeId: true, status: true, sentAt: true, createdAt: true }
  });
  return {
    ...prepared,
    reports: prepared.reports.map((report) => ({
      managerEmployeeId: report.managerEmployeeId,
      managerName: report.managerName,
      managerEmail: report.managerEmail,
      teamName: report.teamName,
      totalTeamMembers: report.totalTeamMembers,
      lopEmployeeCount: report.lopEmployeeCount,
      totalLopDays: report.totalLopDays
    })),
    previousDeliveries: previous.map((item) => ({ ...item, sentAt: item.sentAt?.toISOString() ?? null, createdAt: item.createdAt.toISOString() }))
  };
};

export const previewLopManagerReport = async (
  month: string,
  managerEmployeeId: string,
  session: TenantScopedSession
) => {
  ensureAdmin(session);
  const prepared = await prepareLopReports(session.tenantId, month);
  const report = prepared.reports.find((item) => item.managerEmployeeId === managerEmployeeId);

  if (!report) {
    throw new ValidationError('The selected reporting manager is not available for this month');
  }

  return {
    month: prepared.month,
    monthLabel: prepared.monthLabel,
    startDate: prepared.startDate,
    endDate: prepared.endDate,
    source: prepared.source,
    report
  };
};

const deliverReport = async (input: {
  tenantId: string;
  month: string;
  report: LopManagerReport;
  trigger: LopReportTrigger;
  requestedByMembershipId?: string | null;
  source: string;
  prepared: Awaited<ReturnType<typeof prepareLopReports>>;
}) => {
  const period = parseMonth(input.month);
  const idempotencyKey = input.trigger === 'scheduled'
    ? `scheduled:${input.tenantId}:${input.month}:${input.report.managerEmployeeId}`
    : `manual:${input.tenantId}:${input.month}:${input.report.managerEmployeeId}:${randomUUID()}`;
  try {
    await prisma.lopReportDelivery.create({ data: {
      tenantId: input.tenantId, managerEmployeeId: input.report.managerEmployeeId,
      requestedByMembershipId: input.requestedByMembershipId ?? null,
      periodYear: period.year, periodMonth: period.monthNumber, triggerType: input.trigger,
      reportSource: input.source, status: 'processing', idempotencyKey,
      managerEmail: input.report.managerEmail, teamName: input.report.teamName,
      totalTeamMembers: input.report.totalTeamMembers, lopEmployeeCount: input.report.lopEmployeeCount,
      totalLopDays: new Prisma.Decimal(input.report.totalLopDays)
    }});
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.lopReportDelivery.findUnique({
        where: { idempotencyKey },
        select: { status: true }
      });
      if (input.trigger === 'scheduled' && existing?.status === 'failed') {
        await prisma.lopReportDelivery.update({
          where: { idempotencyKey },
          data: { status: 'processing', errorMessage: null }
        });
      } else {
        return { managerEmployeeId: input.report.managerEmployeeId, managerName: input.report.managerName, status: 'skipped' as const, message: 'Already sent or processing.' };
      }
    } else {
      throw error;
    }
  }
  const settings = await prisma.tenantSettings.findUnique({ where: { tenantId: input.tenantId }, select: { legalCompanyName: true, brandingName: true } });
  const admin = await prisma.membership.findFirst({
    where: { tenantId: input.tenantId, role: 'tenant_admin', status: 'active' },
    select: { user: { select: { email: true } } }, orderBy: { createdAt: 'asc' }
  });
  const defaults = getDefaultEmailTemplateContent('attendance');
  const result = await sendConfiguredEmail({
    tenantId: input.tenantId, category: EmailTemplateCategory.attendance,
    variant: EmailTemplateVariant.manager, toEmail: input.report.managerEmail,
    subjectFallback: defaults.subject, bodyFallbackHtml: defaults.bodyHtml,
    templateData: {
      manager_name: input.report.managerName, month_year: input.prepared.monthLabel,
      start_date: input.prepared.startDate, end_date: input.prepared.endDate,
      team_name: input.report.teamName, total_count: input.report.totalTeamMembers,
      lop_employee_count: input.report.lopEmployeeCount, total_lop_days: formatNumber(input.report.totalLopDays),
      employee_lop_table: buildEmployeeTableHtml(input.report.employees), cut_off_date: input.prepared.cutOffDate,
      salary_month: input.prepared.monthLabel, company_name: settings?.legalCompanyName ?? settings?.brandingName ?? 'Company',
      hr_email: admin?.user.email ?? getEnv().EMAIL_FROM_ADDRESS
    }
  });
  await prisma.lopReportDelivery.update({ where: { idempotencyKey }, data: result.status === 'sent'
    ? { status: 'sent', sentAt: new Date(), errorMessage: null }
    : { status: 'failed', errorMessage: result.errorMessage ?? 'Email delivery failed' }
  });
  return { managerEmployeeId: input.report.managerEmployeeId, managerName: input.report.managerName, status: result.status, message: result.errorMessage ?? null };
};

export const sendLopReports = async (input: { month: string; managerEmployeeIds?: string[] }, session: TenantScopedSession) => {
  ensureAdmin(session);
  const prepared = await prepareLopReports(session.tenantId, input.month);
  const selected = input.managerEmployeeIds
    ? prepared.reports.filter((report) => input.managerEmployeeIds?.includes(report.managerEmployeeId))
    : prepared.reports;
  const results = [];
  for (const report of selected) results.push(await deliverReport({ tenantId: session.tenantId, month: input.month, report, trigger: 'manual', requestedByMembershipId: session.membershipId, source: prepared.source, prepared }));
  return { month: input.month, source: prepared.source, results, warnings: prepared.warnings };
};

export const runMonthlyLopReportJob = async (now = new Date()) => {
  const tenants = await prisma.tenant.findMany({ where: { status: 'active' }, select: { id: true, settings: { select: { defaultTimezone: true } } } });
  const results = [];
  for (const tenant of tenants) {
    const localDate = getBusinessDateKey(now, tenant.settings?.defaultTimezone ?? 'Asia/Calcutta');
    const localDay = Number(localDate.slice(8, 10));
    if (localDay < 1 || localDay > 3) { results.push({ tenantId: tenant.id, status: 'not_due' }); continue; }
    const current = parseMonth(localDate.slice(0, 7));
    const previousDate = new Date(Date.UTC(current.year, current.monthNumber - 2, 1));
    const month = `${previousDate.getUTCFullYear()}-${String(previousDate.getUTCMonth() + 1).padStart(2, '0')}`;
    const prepared = await prepareLopReports(tenant.id, month);
    const deliveries = [];
    for (const report of prepared.reports) deliveries.push(await deliverReport({ tenantId: tenant.id, month, report, trigger: 'scheduled', source: prepared.source, prepared }));
    results.push({ tenantId: tenant.id, status: 'processed', month, deliveries, warnings: prepared.warnings });
  }
  return { processedAt: now.toISOString(), results };
};
