import { randomUUID } from 'node:crypto';
import { EmailTemplateCategory, EmailTemplateVariant, Prisma } from '@prisma/client';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { attendanceUtils, getTenantMonthlyAttendanceReportData } from '@/modules/attendance';
import { getSavedReportFreshnessForMonth, getSavedRowsForLopReport } from '@/modules/attendance/attendance-report-store.service';
import { sendConfiguredEmail } from '@/modules/email/emailjs-runtime';
import { getDefaultEmailTemplateContent } from '@/modules/email-templates';
import { getBusinessDateKey } from '@/modules/work-schedule-resolution/business-date';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { getEnv } from '@/shared/config/env';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { logger } from '@/shared/logging/logger';
import type { LopEmployeeDetail, LopManagerReport, LopReportTrigger } from './lop-report.types';

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const DISPATCH_TIME_BUDGET_MS = 45_000;
const EMAILJS_MIN_REQUEST_INTERVAL_MS = 1_000;
const EMAILJS_429_MAX_RETRIES = 2;
const EMAILJS_429_RETRY_DELAY_MS = 1_000;
const SCHEDULED_RUN_LEASE_MS = 15 * 60_000;
// A manual send is one request, so it uses the same style of lease: a run still "running" after it is a dead run.
const MANUAL_RUN_LEASE_MS = 15 * 60_000;
// Manual send route has maxDuration 60 s; stop starting new emails well before that.
const MANUAL_SEND_TIME_BUDGET_MS = 50_000;
const MAX_SCHEDULED_DELIVERY_ATTEMPTS = 3;
// How far back an unfinished scheduled run still counts when ordering tenants in the daily job.
const UNFINISHED_RUN_LOOKBACK_MS = 40 * 24 * 60 * 60_000;
// Must match the schedule of /api/internal/attendance/monthly-lop-report in vercel.json. It lives here, not read from
// vercel.json at run time, because that file is not part of the deployed page. Change both together.
// 02:00 UTC = 07:30 to 08:29 IST. It runs after the attendance report sync (00:00 UTC = 05:30 to 06:29 IST) and before 09:00 IST.
export const LOP_REPORT_CRON_SCHEDULE = '0 2 * * *';

const sleep = (milliseconds: number) => new Promise<void>((resolve) => {
  setTimeout(resolve, milliseconds);
});

type EmailPacer = {
  lastRequestStartedAt: number | null;
};

const waitForEmailPacing = async (pacer: EmailPacer, deadline: number | null) => {
  const now = Date.now();
  const earliestStart = pacer.lastRequestStartedAt === null
    ? now
    : Math.max(now, pacer.lastRequestStartedAt + EMAILJS_MIN_REQUEST_INTERVAL_MS);

  if (deadline !== null && earliestStart >= deadline) {
    return false;
  }

  if (earliestStart > now) {
    await sleep(earliestStart - now);
  }

  pacer.lastRequestStartedAt = Date.now();
  return true;
};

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

/** "3 Nov 2026, 01:00 AM (IST)": the report's last sync time in the company's time zone. */
const formatSyncedAt = (value: string, timeZone: string) => {
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone }).format(instant);
  const time = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZoneName: 'short', timeZone
  }).formatToParts(instant);
  const part = (type: string) => time.find((item) => item.type === type)?.value ?? '';
  return `${date}, ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()} (${part('timeZoneName')})`;
};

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

// The "as of" line travels with the table so every template shows it, including ones tenants edited earlier.
const buildAsOfLineHtml = (syncedAtLabel: string | null) => syncedAtLabel
  ? `<p style="margin:8px 0 0;font-size:12px;color:#64748b;">Attendance data as of ${escapeHtml(syncedAtLabel)}.</p>`
  : '';

const buildEmployeeTableHtml = (employees: LopEmployeeDetail[], syncedAtLabel: string | null) =>
  `<table style="border-collapse:collapse;width:100%;"><thead><tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Emp ID</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Employee Name</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">LOP Days</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">LOP Dates</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Reason</th></tr></thead><tbody>${buildEmployeeRowsHtml(employees)}</tbody></table>${buildAsOfLineHtml(syncedAtLabel)}`;

const ensureAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
};

const actorOf = (session: TenantScopedSession) => ({
  userId: session.userId,
  membershipId: session.membershipId,
  role: session.role
});

export const getLopReportSettings = async (session: TenantScopedSession) => {
  ensureAdmin(session);
  const [settings, lastScheduledRun, tenantSettings] = await Promise.all([
    prisma.lopReportSettings.findUnique({
      where: { tenantId: session.tenantId },
      include: { updatedBy: { select: { user: { select: { displayName: true, email: true } } } } }
    }),
    prisma.lopReportRun.findFirst({
      where: { tenantId: session.tenantId, triggerType: 'scheduled' },
      orderBy: { startedAt: 'desc' },
      select: { id: true, periodYear: true, periodMonth: true, status: true, startedAt: true, finishedAt: true }
    }),
    prisma.tenantSettings.findUnique({ where: { tenantId: session.tenantId }, select: { defaultTimezone: true } })
  ]);

  const timezone = tenantSettings?.defaultTimezone ?? 'Asia/Calcutta';
  const localParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  const localYear = Number(localParts.year);
  const localMonth = Number(localParts.month);
  const localDay = Number(localParts.day);
  const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dueDayFor = (year: number, month: number) => settings?.sendOnMonthEnd ? daysInMonth(year, month) : settings?.sendDayOfMonth ?? 1;
  // This month's date stays as the next due date while its send can still happen: before the due day, and during the
  // retry window until this month's scheduled run has finished. After that it moves to next month.
  const previousMonthYear = localMonth === 1 ? localYear - 1 : localYear;
  const previousMonthNumber = localMonth === 1 ? 12 : localMonth - 1;
  const thisDueDay = dueDayFor(localYear, localMonth);
  const thisWindowEndDay = settings?.sendOnMonthEnd ? thisDueDay : Math.min(thisDueDay + 2, daysInMonth(localYear, localMonth));
  const thisSendFinished = Boolean(
    lastScheduledRun
    && lastScheduledRun.periodYear === previousMonthYear
    && lastScheduledRun.periodMonth === previousMonthNumber
    && (lastScheduledRun.status === 'completed' || lastScheduledRun.status === 'no_recipients' || lastScheduledRun.status === 'finished_with_failures')
  );
  let nextDueYear = localYear;
  let nextDueMonth = localMonth;
  if (settings && settings.automaticDeliveryEnabled && (localDay > thisWindowEndDay || (localDay >= thisDueDay && thisSendFinished))) {
    nextDueMonth += 1;
    if (nextDueMonth === 13) { nextDueMonth = 1; nextDueYear += 1; }
  }

  return {
    configured: Boolean(settings),
    timezone,
    settings: settings ? {
      automaticDeliveryEnabled: settings.automaticDeliveryEnabled,
      sendDayOfMonth: settings.sendDayOfMonth,
      sendOnMonthEnd: settings.sendOnMonthEnd,
      updatedAt: settings.updatedAt.toISOString(),
      updatedBy: settings.updatedBy?.user ?? null
    } : null,
    nextDueDate: settings?.automaticDeliveryEnabled
      ? `${nextDueYear}-${String(nextDueMonth).padStart(2, '0')}-${String(dueDayFor(nextDueYear, nextDueMonth)).padStart(2, '0')}`
      : null,
    lastScheduledRun: lastScheduledRun ? {
      ...lastScheduledRun,
      startedAt: lastScheduledRun.startedAt.toISOString(),
      finishedAt: lastScheduledRun.finishedAt?.toISOString() ?? null
    } : null
  };
};

export const updateLopReportSettings = async (input: { automaticDeliveryEnabled: unknown; sendDayOfMonth: unknown; sendOnMonthEnd: unknown }, session: TenantScopedSession) => {
  ensureAdmin(session);
  if (typeof input.automaticDeliveryEnabled !== 'boolean') {
    throw new ValidationError('automaticDeliveryEnabled must be true or false');
  }
  if (typeof input.sendOnMonthEnd !== 'boolean') {
    throw new ValidationError('sendOnMonthEnd must be true or false');
  }
  const hasDay = input.sendDayOfMonth !== null && input.sendDayOfMonth !== undefined;
  if (input.sendOnMonthEnd && hasDay) {
    throw new ValidationError('Do not provide a send day when End of the month is selected');
  }
  if (!input.sendOnMonthEnd && (!hasDay || typeof input.sendDayOfMonth !== 'number' || !Number.isInteger(input.sendDayOfMonth) || input.sendDayOfMonth < 1 || input.sendDayOfMonth > 27)) {
    throw new ValidationError('Send day must be an integer between 1 and 27');
  }
  const before = await prisma.lopReportSettings.findUnique({ where: { tenantId: session.tenantId } });
  const saved = await prisma.lopReportSettings.upsert({
    where: { tenantId: session.tenantId },
    update: { automaticDeliveryEnabled: input.automaticDeliveryEnabled, sendDayOfMonth: input.sendOnMonthEnd ? null : input.sendDayOfMonth as number, sendOnMonthEnd: input.sendOnMonthEnd, updatedByMembershipId: session.membershipId },
    create: { tenantId: session.tenantId, automaticDeliveryEnabled: input.automaticDeliveryEnabled, sendDayOfMonth: input.sendOnMonthEnd ? null : input.sendDayOfMonth as number, sendOnMonthEnd: input.sendOnMonthEnd, updatedByMembershipId: session.membershipId }
  });
  await writeAuditEvent(prisma, { tenantId: session.tenantId, module: 'lop-report', action: 'settings_updated', entityType: 'lop_report_settings', entityId: saved.id, summary: 'LOP report settings updated', actor: actorOf(session), beforeData: before ? { automaticDeliveryEnabled: before.automaticDeliveryEnabled, sendDayOfMonth: before.sendDayOfMonth, sendOnMonthEnd: before.sendOnMonthEnd } : 'not set', afterData: { automaticDeliveryEnabled: saved.automaticDeliveryEnabled, sendDayOfMonth: saved.sendDayOfMonth, sendOnMonthEnd: saved.sendOnMonthEnd } });
  return saved;
};

export const listLopReportRuns = async (session: TenantScopedSession, input: {
  month?: string;
  page?: number;
  pageSize?: number;
  query?: string;
  status?: string;
} = {}) => {
  ensureAdmin(session);
  // A run still "running" after its lease expired never finished (the request died). Show it as failed.
  await prisma.lopReportRun.updateMany({
    where: { tenantId: session.tenantId, status: 'running', leaseExpiresAt: { lt: new Date() } },
    data: { status: 'failed', errorMessage: 'The run stopped before it finished.', finishedAt: new Date(), leaseExpiresAt: null }
  });
  const period = input.month ? parseMonth(input.month) : null;
  const pageSize = Math.min(Math.max(input.pageSize ?? 10, 1), 50);
  const page = Math.max(input.page ?? 1, 1);
  const query = input.query?.trim();
  const status = input.status?.trim();
  const where = {
    tenantId: session.tenantId,
    ...(period ? { periodYear: period.year, periodMonth: period.monthNumber } : {}),
    ...(status ? { status: status as never } : {}),
    ...(query ? { OR: [{ status: { contains: query, mode: 'insensitive' as const } }, { triggerType: { contains: query, mode: 'insensitive' as const } }] } : {})
  };
  const [total, runs] = await Promise.all([prisma.lopReportRun.count({ where }), prisma.lopReportRun.findMany({
    where,
    orderBy: { startedAt: 'desc' },
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: { id: true, periodYear: true, periodMonth: true, triggerType: true, recipientMode: true, status: true, recipientsTotal: true, recipientsSent: true, recipientsFailed: true, recipientsSkipped: true, startedAt: true, finishedAt: true }
  })]);
  return { runs, pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
};

export const listLopReportRunRecipients = async (runId: string, session: TenantScopedSession) => {
  ensureAdmin(session);
  const run = await prisma.lopReportRun.findFirst({ where: { id: runId, tenantId: session.tenantId }, select: { id: true } });
  if (!run) throw new ValidationError('LOP report run was not found');
  const recipients = await prisma.lopReportDelivery.findMany({
    where: { tenantId: session.tenantId, runId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      managerEmployeeId: true,
      manager: { select: { displayName: true } },
      managerEmail: true,
      triggerType: true,
      status: true,
      attemptCount: true,
      errorMessage: true,
      sentAt: true,
      createdAt: true
    }
  });

  return recipients.map((recipient) => ({
    ...recipient,
    managerName: recipient.manager.displayName,
    manager: undefined,
    sentAt: recipient.sentAt?.toISOString() ?? null,
    createdAt: recipient.createdAt.toISOString()
  }));
};

type TenantEmailContext = {
  companyName: string;
  adminEmail: string;
};

const loadTenantEmailContext = async (tenantId: string): Promise<TenantEmailContext> => {
  const [settings, admin] = await Promise.all([
    prisma.tenantSettings.findUnique({
      where: { tenantId },
      select: { legalCompanyName: true, brandingName: true }
    }),
    prisma.membership.findFirst({
      where: { tenantId, role: 'tenant_admin', status: 'active' },
      select: { user: { select: { email: true } } },
      orderBy: { createdAt: 'asc' }
    })
  ]);

  return {
    companyName: settings?.legalCompanyName ?? settings?.brandingName ?? 'Company',
    adminEmail: admin?.user.email ?? getEnv().EMAIL_FROM_ADDRESS
  };
};

const scheduledRunKey = (tenantId: string, month: string) => `scheduled:${tenantId}:${month}`;

// Any delivery (scheduled or manual) left in "processing" past the lease is a dead attempt. A manual one would
// otherwise block the manager in the scheduled run forever.
const markExpiredDeliveriesUnknown = async (tenantId: string, month: string, now: Date) => {
  const period = parseMonth(month);
  await prisma.lopReportDelivery.updateMany({
    where: {
      tenantId,
      periodYear: period.year,
      periodMonth: period.monthNumber,
      status: 'processing',
      updatedAt: { lt: new Date(now.getTime() - SCHEDULED_RUN_LEASE_MS) }
    },
    data: { status: 'outcome_unknown', errorMessage: 'Provider outcome is unknown after the delivery lease expired.' }
  });
};

const claimScheduledRun = async (tenantId: string, month: string, now = new Date()) => {
  const period = parseMonth(month);
  const key = scheduledRunKey(tenantId, month);
  const leaseExpiresAt = new Date(now.getTime() + SCHEDULED_RUN_LEASE_MS);
  const existing = await prisma.lopReportRun.findUnique({ where: { scheduleKey: key } });

  if (!existing) {
    try {
      return {
        kind: 'claimed' as const,
        run: await prisma.lopReportRun.create({
          data: {
            tenantId,
            periodYear: period.year,
            periodMonth: period.monthNumber,
            triggerType: 'scheduled',
            recipientMode: 'all',
            scheduleKey: key,
            status: 'running',
            leaseExpiresAt
          }
        })
      };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    }
  }

  const current = existing ?? await prisma.lopReportRun.findUniqueOrThrow({ where: { scheduleKey: key } });
  if (current.status === 'completed' || current.status === 'no_recipients' || current.status === 'finished_with_failures') {
    return { kind: 'finished' as const };
  }
  if (current.leaseExpiresAt && current.leaseExpiresAt > now) {
    return { kind: 'busy' as const };
  }

  const claimed = await prisma.lopReportRun.updateMany({
    where: {
      id: current.id,
      OR: [{ leaseExpiresAt: null }, { leaseExpiresAt: { lte: now } }]
    },
    data: {
      status: 'running',
      errorMessage: null,
      leaseExpiresAt,
      startedAt: now,
      finishedAt: null
    }
  });

  if (!claimed.count) return { kind: 'busy' as const };
  return { kind: 'claimed' as const, run: await prisma.lopReportRun.findUniqueOrThrow({ where: { id: current.id } }) };
};

const finishRun = async (runId: string, input: {
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  // finished_with_failures: some managers failed and none can be retried any more; the run is not claimed again.
  // waiting_for_sync: the saved attendance report is out of date, nothing was sent, and a later daily run checks again.
  status: 'running' | 'completed' | 'completed_with_failures' | 'finished_with_failures' | 'no_recipients' | 'failed' | 'waiting_for_sync';
  errorMessage?: string | null;
}) => prisma.lopReportRun.update({
  where: { id: runId },
  data: {
    status: input.status,
    recipientsTotal: input.total,
    recipientsSent: input.sent,
    recipientsFailed: input.failed,
    recipientsSkipped: input.skipped,
    errorMessage: input.errorMessage ?? null,
    leaseExpiresAt: null,
    ...(input.status === 'completed' || input.status === 'no_recipients' || input.status === 'completed_with_failures' || input.status === 'finished_with_failures' || input.status === 'failed'
      ? { finishedAt: new Date() }
      : {})
  }
});

export const prepareLopReports = async (tenantId: string, month: string) => {
  const period = parseMonth(month);
  // The saved report is used when there is one, so adjusted days match the report and payroll. Older
  // frozen months keep payroll's stored copy, and a month never saved falls back to the live calculation.
  const saved = await getSavedRowsForLopReport(tenantId, month);
  const attendance = saved ? null : await getTenantMonthlyAttendanceReportData({ tenantId }, { month });
  const attendanceRows = saved?.rows ?? attendance?.rows ?? [];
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
  // Only a saved report has a sync time; months read from payroll's older copy or calculated live show no line.
  let syncedAtLabel: string | null = null;
  if (saved?.lastSyncedAt) {
    const settings = await prisma.tenantSettings.findUnique({ where: { tenantId }, select: { defaultTimezone: true } });
    syncedAtLabel = formatSyncedAt(saved.lastSyncedAt, settings?.defaultTimezone ?? 'Asia/Calcutta');
  }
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
    syncedAtLabel,
    source: saved?.isFrozen || (attendance?.payrollFreeze && attendance.payrollFreeze.status !== 'open') ? 'payroll_frozen' : 'live',
    reports: [...groups.values()].sort((left, right) => left.managerName.localeCompare(right.managerName)),
    warnings
  } as const;
};

export const previewLopReports = async (
  month: string,
  session: TenantScopedSession,
  options: { page?: number; pageSize?: number } = {}
) => {
  ensureAdmin(session);
  const prepared = await prepareLopReports(session.tenantId, month);
  const previous = await prisma.lopReportDelivery.findMany({
    where: { tenantId: session.tenantId, periodYear: parseMonth(month).year, periodMonth: parseMonth(month).monthNumber },
    orderBy: { createdAt: 'desc' },
    select: { managerEmployeeId: true, status: true, sentAt: true, createdAt: true }
  });
  const pageSize = [10, 25, 50].includes(options.pageSize ?? 25) ? options.pageSize ?? 25 : 25;
  const total = prepared.reports.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(options.page ?? 1, 1), totalPages);
  const reports = prepared.reports.slice((page - 1) * pageSize, page * pageSize);

  return {
    ...prepared,
    reports: reports.map((report) => ({
      managerEmployeeId: report.managerEmployeeId,
      managerName: report.managerName,
      managerEmail: report.managerEmail,
      teamName: report.teamName,
      totalTeamMembers: report.totalTeamMembers,
      lopEmployeeCount: report.lopEmployeeCount,
      totalLopDays: report.totalLopDays
    })),
    pagination: { page, pageSize, total, totalPages },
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

type DeliveryOutcome = {
  managerEmployeeId: string;
  managerName: string;
  status: 'sent' | 'failed' | 'skipped' | 'deferred';
  message: string | null;
  // Only meaningful for "failed": true when a later scheduled run may still try this manager again.
  retryable: boolean;
};

const deliverReport = async (input: {
  tenantId: string;
  month: string;
  report: LopManagerReport;
  trigger: LopReportTrigger;
  requestedByMembershipId?: string | null;
  source: string;
  prepared: Awaited<ReturnType<typeof prepareLopReports>>;
  emailContext: TenantEmailContext;
  pacer: EmailPacer;
  runId?: string | null;
  deadline?: number | null;
}): Promise<DeliveryOutcome> => {
  const period = parseMonth(input.month);
  const deadline = input.deadline ?? null;
  const outcome = (status: DeliveryOutcome['status'], message: string | null, retryable = false): DeliveryOutcome => ({
    managerEmployeeId: input.report.managerEmployeeId,
    managerName: input.report.managerName,
    status,
    message,
    retryable
  });

  if (input.trigger === 'scheduled') {
    const existingScheduled = await prisma.lopReportDelivery.findUnique({
      where: { idempotencyKey: `scheduled:${input.tenantId}:${input.month}:${input.report.managerEmployeeId}` },
      select: { status: true, attemptCount: true }
    });

    // A manager the schedule gave up on is a failure the admin must see, not a quiet skip.
    if (existingScheduled?.status === 'failed' && (existingScheduled.attemptCount ?? 1) >= MAX_SCHEDULED_DELIVERY_ATTEMPTS) {
      return outcome('failed', 'Scheduled retry limit reached. Send this manager manually.');
    }
    if (existingScheduled?.status === 'outcome_unknown') {
      return outcome('failed', 'The provider outcome is unknown, so the schedule will not resend. Check and send this manager manually if needed.');
    }

    const alreadyHandled = await prisma.lopReportDelivery.findFirst({
      where: {
        tenantId: input.tenantId,
        managerEmployeeId: input.report.managerEmployeeId,
        periodYear: period.year,
        periodMonth: period.monthNumber,
        status: { in: ['sent', 'processing'] }
      },
      select: { id: true }
    });

    if (alreadyHandled) {
      return outcome('skipped', 'Already sent or processing.');
    }
  }

  if (!await waitForEmailPacing(input.pacer, deadline)) {
    return outcome('deferred', 'Time budget reached before the provider request.');
  }

  // attemptNumber: which try this is for the manager. createdNow: this call made the row (so nothing existed before).
  let attemptNumber = 1;
  let createdNow = true;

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
      totalLopDays: new Prisma.Decimal(input.report.totalLopDays),
      runId: input.runId ?? null,
      attemptCount: 1
    }});
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.lopReportDelivery.findUnique({
        where: { idempotencyKey },
        select: { status: true, attemptCount: true }
      });
      if (input.trigger === 'scheduled' && existing?.status === 'failed') {
        attemptNumber = (existing.attemptCount ?? 1) + 1;
        createdNow = false;
        await prisma.lopReportDelivery.update({
          where: { idempotencyKey },
          data: {
            status: 'processing',
            errorMessage: null,
            runId: input.runId ?? null,
            attemptCount: attemptNumber
          }
        });
      } else {
        return outcome('skipped', 'Already sent or processing.');
      }
    } else {
      throw error;
    }
  }
  const defaults = getDefaultEmailTemplateContent('attendance');
  const send = () => sendConfiguredEmail({
    tenantId: input.tenantId, category: EmailTemplateCategory.attendance,
    variant: EmailTemplateVariant.manager, toEmail: input.report.managerEmail,
    subjectFallback: defaults.subject, bodyFallbackHtml: defaults.bodyHtml,
    templateData: {
      manager_name: input.report.managerName, month_year: input.prepared.monthLabel,
      start_date: input.prepared.startDate, end_date: input.prepared.endDate,
      team_name: input.report.teamName, total_count: input.report.totalTeamMembers,
      lop_employee_count: input.report.lopEmployeeCount, total_lop_days: formatNumber(input.report.totalLopDays),
      employee_lop_table: buildEmployeeTableHtml(input.report.employees, input.prepared.syncedAtLabel), cut_off_date: input.prepared.cutOffDate,
      salary_month: input.prepared.monthLabel, company_name: input.emailContext.companyName,
      hr_email: input.emailContext.adminEmail
    }
  });

  let result = await send();
  let retryCount = 0;
  while (result.status === 'failed' && result.statusCode === 429 && retryCount < EMAILJS_429_MAX_RETRIES) {
    retryCount += 1;
    await sleep(EMAILJS_429_RETRY_DELAY_MS);
    if (!await waitForEmailPacing(input.pacer, deadline)) {
      // The provider refused this email for rate reasons and the time budget is gone. Nothing was sent, so this
      // try must not count: put the row back as it was before this call.
      if (createdNow) {
        await prisma.lopReportDelivery.delete({ where: { idempotencyKey } });
      } else {
        await prisma.lopReportDelivery.update({
          where: { idempotencyKey },
          data: { status: 'failed', attemptCount: attemptNumber - 1, errorMessage: 'Not retried: time budget reached after a provider rate limit.' }
        });
      }
      return outcome('deferred', 'Time budget reached after a provider rate limit. Nothing was sent for this manager.');
    }
    result = await send();
  }
  await prisma.lopReportDelivery.update({ where: { idempotencyKey }, data: result.status === 'sent'
    ? { status: 'sent', sentAt: new Date(), errorMessage: null }
    : { status: 'failed', errorMessage: result.errorMessage ?? 'Email delivery failed' }
  });
  if (result.status === 'sent') return outcome('sent', null);
  return outcome('failed', result.errorMessage ?? null, input.trigger === 'scheduled' && attemptNumber < MAX_SCHEDULED_DELIVERY_ATTEMPTS);
};

export const sendLopReports = async (input: { month: string; managerEmployeeIds?: string[] }, session: TenantScopedSession) => {
  ensureAdmin(session);
  const period = parseMonth(input.month);
  const startedAtMs = Date.now();
  const deadline = startedAtMs + MANUAL_SEND_TIME_BUDGET_MS;
  await markExpiredDeliveriesUnknown(session.tenantId, input.month, new Date(startedAtMs));
  const run = await prisma.lopReportRun.create({
    data: {
      tenantId: session.tenantId,
      periodYear: period.year,
      periodMonth: period.monthNumber,
      triggerType: 'manual',
      recipientMode: input.managerEmployeeIds ? 'selected' : 'all',
      requestedByMembershipId: session.membershipId,
      status: 'running',
      leaseExpiresAt: new Date(startedAtMs + MANUAL_RUN_LEASE_MS)
    }
  });

  let prepared: Awaited<ReturnType<typeof prepareLopReports>>;
  try {
    prepared = await prepareLopReports(session.tenantId, input.month);
  } catch (error) {
    await finishRun(run.id, {
      total: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Unable to prepare LOP report'
    });
    throw error;
  }
  const selected = input.managerEmployeeIds
    ? prepared.reports.filter((report) => input.managerEmployeeIds?.includes(report.managerEmployeeId))
    : prepared.reports;
  const results: DeliveryOutcome[] = [];
  const countResults = () => ({
    sent: results.filter((item) => item.status === 'sent').length,
    failed: results.filter((item) => item.status === 'failed').length,
    skipped: results.filter((item) => item.status === 'skipped').length,
    deferred: results.filter((item) => item.status === 'deferred').length
  });
  try {
    const emailContext = await loadTenantEmailContext(session.tenantId);
    const pacer: EmailPacer = { lastRequestStartedAt: null };
    for (let index = 0; index < selected.length; index += 1) {
      const report = selected[index];
      const delivery = await deliverReport({
        tenantId: session.tenantId, month: input.month, report, trigger: 'manual',
        requestedByMembershipId: session.membershipId, source: prepared.source, prepared, emailContext, pacer, runId: run.id, deadline
      });
      results.push(delivery);
      if (delivery.status === 'deferred') {
        // Out of time: every manager not yet tried is reported as not sent so the admin can send them again.
        for (const rest of selected.slice(index + 1)) {
          results.push({ managerEmployeeId: rest.managerEmployeeId, managerName: rest.managerName, status: 'deferred', message: 'Not sent: the time limit was reached. Send this manager again.', retryable: false });
        }
        break;
      }
    }
  } catch (error) {
    // Keep what was already sent in the run's counts, then let the error out.
    const partial = countResults();
    await finishRun(run.id, {
      total: selected.length,
      sent: partial.sent,
      failed: partial.failed,
      skipped: partial.skipped,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Manual LOP send failed'
    });
    throw error;
  }

  const { sent, failed, skipped, deferred } = countResults();
  await finishRun(run.id, {
    total: selected.length,
    sent,
    failed,
    skipped,
    status: selected.length === 0 ? 'no_recipients' : failed > 0 || deferred > 0 ? 'completed_with_failures' : 'completed',
    errorMessage: deferred > 0 ? `${deferred} manager${deferred === 1 ? ' was' : 's were'} not sent because the time limit was reached.` : null
  });

  await writeAuditEvent(prisma, {
    tenantId: session.tenantId,
    module: 'lop-report',
    action: 'manual_send',
    entityType: 'lop_report_delivery',
    entityId: input.month,
    summary: `Manual LOP report send requested for ${input.month}`,
    actor: actorOf(session),
    metadata: {
      month: input.month,
      mode: input.managerEmployeeIds ? 'selected' : 'all',
      sent,
      failed,
      skipped,
      deferred
    }
  });

  return { month: input.month, source: prepared.source, results, warnings: prepared.warnings };
};

export const runMonthlyLopReportJob = async (now = new Date()) => {
  const deadline = Date.now() + DISPATCH_TIME_BUDGET_MS;
  const pacer: EmailPacer = { lastRequestStartedAt: null };
  const tenants = await prisma.tenant.findMany({ where: { status: 'active' }, select: { id: true, settings: { select: { defaultTimezone: true } }, lopReportSettings: { select: { automaticDeliveryEnabled: true, sendDayOfMonth: true, sendOnMonthEnd: true } } } });
  // Fair order: tenants that were served least recently go first. Tenants with an unfinished scheduled run were
  // served on their run's start time, so a big tenant that used up a whole night waits behind tenants that were not
  // reached yet. Tenants with no unfinished run are cheap (skipped quickly), so they sit at the front in a fixed order.
  const unfinishedRuns = await prisma.lopReportRun.findMany({
    where: {
      triggerType: 'scheduled',
      status: { in: ['running', 'completed_with_failures', 'failed', 'waiting_for_sync'] },
      startedAt: { gte: new Date(now.getTime() - UNFINISHED_RUN_LOOKBACK_MS) }
    },
    select: { tenantId: true, startedAt: true, status: true, periodYear: true, periodMonth: true },
    orderBy: { startedAt: 'desc' }
  });
  const lastServedAt = new Map<string, number>();
  // Tenants whose report was held back because the saved attendance report was not current. They are checked again
  // each day until the end of the month, longer than the three-day window that is for failed sends.
  const waitingForSync = new Set<string>();
  for (const run of unfinishedRuns) {
    if (!lastServedAt.has(run.tenantId)) lastServedAt.set(run.tenantId, run.startedAt.getTime());
    if (run.status === 'waiting_for_sync') waitingForSync.add(`${run.tenantId}:${run.periodYear}-${String(run.periodMonth).padStart(2, '0')}`);
  }
  tenants.sort((left, right) => {
    const leftServed = lastServedAt.get(left.id);
    const rightServed = lastServedAt.get(right.id);
    if (leftServed === undefined && rightServed === undefined) return left.id.localeCompare(right.id);
    if (leftServed === undefined) return -1;
    if (rightServed === undefined) return 1;
    return leftServed - rightServed;
  });
  const results: Array<Record<string, unknown>> = [];
  for (let tenantIndex = 0; tenantIndex < tenants.length; tenantIndex += 1) {
    if (Date.now() >= deadline) {
      const tenantIdsLeft = tenants.slice(tenantIndex).map((item) => item.id);
      logger.warn({ tenantsLeft: tenantIdsLeft.length, tenantIdsLeft }, 'LOP report job stopped on its time budget with tenants left');
      results.push({ status: 'time_budget_reached', tenantsLeft: tenantIdsLeft.length, tenantIdsLeft });
      break;
    }

    const tenant = tenants[tenantIndex];
    const localDate = getBusinessDateKey(now, tenant.settings?.defaultTimezone ?? 'Asia/Calcutta');
    const localDay = Number(localDate.slice(8, 10));
    if (!tenant.lopReportSettings) {
      results.push({ tenantId: tenant.id, status: 'not_set' });
      continue;
    }
    const daysInMonth = new Date(Date.UTC(Number(localDate.slice(0, 4)), Number(localDate.slice(5, 7)), 0)).getUTCDate();
    const configuredDay = tenant.lopReportSettings.sendOnMonthEnd
      ? daysInMonth
      : tenant.lopReportSettings.sendDayOfMonth ?? 1;
    const reportMonthDate = new Date(Date.UTC(Number(localDate.slice(0, 4)), Number(localDate.slice(5, 7)) - 2, 1));
    const reportMonthKey = `${reportMonthDate.getUTCFullYear()}-${String(reportMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;
    const windowEndDay = waitingForSync.has(`${tenant.id}:${reportMonthKey}`)
      ? daysInMonth
      : tenant.lopReportSettings.sendOnMonthEnd
        ? configuredDay
        : Math.min(configuredDay + 2, daysInMonth);
    if (!tenant.lopReportSettings.automaticDeliveryEnabled || localDay < configuredDay || localDay > windowEndDay) { results.push({ tenantId: tenant.id, status: 'not_due' }); continue; }
    let claimedRunId: string | null = null;
    const deliveries: DeliveryOutcome[] = [];
    try {
      const current = parseMonth(localDate.slice(0, 7));
      const previousDate = new Date(Date.UTC(current.year, current.monthNumber - 2, 1));
      const month = `${previousDate.getUTCFullYear()}-${String(previousDate.getUTCMonth() + 1).padStart(2, '0')}`;
      await markExpiredDeliveriesUnknown(tenant.id, month, now);
      const claim = await claimScheduledRun(tenant.id, month, now);
      if (claim.kind !== 'claimed') {
        results.push({ tenantId: tenant.id, status: claim.kind === 'finished' ? 'already_finished' : 'already_processing', month });
        continue;
      }
      claimedRunId = claim.run.id;
      // The schedule never sends an out-of-date or never-synced report. It sends nothing, records why, and the next
      // daily run checks again (the morning sync normally brings the report up to date in between).
      const freshness = await getSavedReportFreshnessForMonth(tenant.id, month);
      await prisma.lopReportRun.update({ where: { id: claim.run.id }, data: { freshness: freshness.state } });
      if (freshness.state === 'never_synced' || freshness.state === 'out_of_date') {
        await finishRun(claim.run.id, { total: 0, sent: 0, failed: 0, skipped: 0, status: 'waiting_for_sync', errorMessage: freshness.reason });
        logger.warn({ tenantId: tenant.id, month, freshness: freshness.state }, 'LOP report held back: the saved attendance report is not current');
        results.push({ tenantId: tenant.id, status: 'waiting_for_sync', month, freshness: freshness.state, reason: freshness.reason });
        continue;
      }
      const [prepared, emailContext] = await Promise.all([
        prepareLopReports(tenant.id, month),
        loadTenantEmailContext(tenant.id)
      ]);
      let timeBudgetReached = false;
      for (const report of prepared.reports) {
        if (Date.now() >= deadline) {
          timeBudgetReached = true;
          break;
        }
        const delivery = await deliverReport({
          tenantId: tenant.id, month, report, trigger: 'scheduled', source: prepared.source,
          prepared, emailContext, pacer, deadline, runId: claim.run.id
        });
        deliveries.push(delivery);
        if (delivery.status === 'deferred') {
          timeBudgetReached = true;
          break;
        }
      }
      const sent = deliveries.filter((item) => item.status === 'sent').length;
      const failed = deliveries.filter((item) => item.status === 'failed').length;
      const skipped = deliveries.filter((item) => item.status === 'skipped').length;
      // Failures a later run may still retry keep the run open (completed_with_failures). When nothing is left that
      // can be retried, the run is finished (finished_with_failures) and is not claimed or rebuilt again.
      const retryableFailures = deliveries.filter((item) => item.status === 'failed' && item.retryable).length;
      const status = timeBudgetReached
        ? 'running'
        : prepared.reports.length === 0
          ? 'no_recipients'
          : failed > 0
            ? retryableFailures > 0 ? 'completed_with_failures' : 'finished_with_failures'
            : 'completed';
      await finishRun(claim.run.id, {
        total: prepared.reports.length,
        sent,
        failed,
        skipped,
        status
      });
      results.push({
        tenantId: tenant.id,
        status: timeBudgetReached ? 'time_budget_reached' : 'processed',
        month,
        deliveries,
        managersLeft: timeBudgetReached
          ? prepared.reports.length - deliveries.filter((delivery) => delivery.status !== 'deferred').length
          : 0,
        warnings: prepared.warnings
      });
      if (timeBudgetReached) {
        const tenantIdsLeft = tenants.slice(tenantIndex + 1).map((item) => item.id);
        logger.warn({ tenantsLeft: tenantIdsLeft.length, tenantIdsLeft, partialTenantId: tenant.id }, 'LOP report job stopped on its time budget with tenants left');
        results.push({ status: 'time_budget_reached', tenantsLeft: tenantIdsLeft.length, tenantIdsLeft });
        break;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown LOP report job error';
      if (claimedRunId) {
        // Keep what was already sent or failed before the error; do not reset the run's counts to zero.
        await finishRun(claimedRunId, {
          total: deliveries.length,
          sent: deliveries.filter((item) => item.status === 'sent').length,
          failed: deliveries.filter((item) => item.status === 'failed').length,
          skipped: deliveries.filter((item) => item.status === 'skipped').length,
          status: 'failed',
          errorMessage: message
        });
      }
      results.push({
        tenantId: tenant.id,
        status: 'failed',
        message
      });
    }
  }
  return { processedAt: now.toISOString(), results };
};
