import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { getTenantAnnualLeaveReport } from '@/modules/leave-report';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const csv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    if (session.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) throw new ValidationError('Tenant context is required');
    const year = Number(request.nextUrl.searchParams.get('year') ?? new Date().getFullYear());
    const search = request.nextUrl.searchParams.get('search') ?? undefined;
    const department = request.nextUrl.searchParams.get('department') ?? undefined;
    const employmentStatus = request.nextUrl.searchParams.get('employmentStatus') ?? undefined;
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || (search?.length ?? 0) > 120 || (department?.length ?? 0) > 120 || (employmentStatus?.length ?? 0) > 80) throw new ValidationError('Invalid report export filter');
    const employees = await getTenantAnnualLeaveReport(tenant.tenantId, year, { search, department, employmentStatus });
    const header = ['Employee', 'Employee ID', 'Email', 'Department', 'Employment status', 'Opening and credits', 'Paid leave used', 'LOP days', 'Closing balance', 'Ledger net', 'Monthly split warning'];
    const rows = employees.map((employee) => [employee.displayName, employee.employeeCode, employee.email, employee.department?.name, employee.employmentStatus, employee.entitlement, employee.months.reduce((total, month) => total + month.paidDays, 0), employee.months.reduce((total, month) => total + month.lopDays, 0), employee.remaining, employee.ledgerNet, employee.hasUnsplitHistoricalAllocation ? 'Exact monthly split unavailable' : '']);
    return new NextResponse([header, ...rows].map((row) => row.map(csv).join(',')).join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="annual-leave-report-${year}.csv"` } });
  } catch (error) { return toErrorResponse(error); }
}
