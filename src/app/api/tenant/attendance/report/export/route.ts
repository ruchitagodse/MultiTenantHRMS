import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { buildAttendanceReportCsv, parseCsvDisplayOptions } from '@/modules/attendance/attendance-report-csv';
import { getAttendanceReportExportData } from '@/modules/attendance/attendance-report-store.service';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { prisma } from '@/shared/db/prisma';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

const querySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must use YYYY-MM format')
    .optional(),
  live: z.enum(['1']).optional(),
  q: z.string().trim().max(120).optional(),
  department: z.string().trim().max(120).optional(),
  fields: z.string().trim().max(200).optional()
});

const param = (request: NextRequest, name: string) => request.nextUrl.searchParams.get(name) ?? undefined;

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });
      const parsed = querySchema.safeParse({
        month: param(request, 'month'),
        live: param(request, 'live'),
        q: param(request, 'q'),
        department: param(request, 'department'),
        fields: param(request, 'fields')
      });

      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid request');
      }

      const { data, meta } = await getAttendanceReportExportData(session, {
        month: parsed.data.month,
        live: parsed.data.live === '1',
        q: parsed.data.q,
        department: parsed.data.department
      });
      const csv = buildAttendanceReportCsv(data, parseCsvDisplayOptions(parsed.data.fields));

      await writeAuditEvent(prisma, {
        tenantId: session.tenantId,
        module: 'attendance',
        action: 'report_export',
        entityType: 'attendance_report',
        entityId: data.filters.month,
        summary: `Attendance report exported for ${data.filters.month}`,
        actor: { userId: session.userId, membershipId: session.membershipId, role: session.role },
        metadata: {
          month: data.filters.month,
          source: meta.source,
          employees: data.rows.length,
          filtered: Boolean(parsed.data.q || parsed.data.department)
        }
      }).catch(() => {
        // An audit failure must not block a report the admin is allowed to download.
      });

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="attendance-report-${data.filters.month}.csv"`,
          'Cache-Control': 'no-store'
        }
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
