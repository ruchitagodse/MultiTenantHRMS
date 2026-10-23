import { WorkTaskPriority, WorkTaskStatus, WorkTaskType } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveWorkCategory,
  archiveWorkTask,
  addWorkTaskReviewComment,
  createWorkCategory,
  createWorkTask,
  createWorkTimeLog,
  deleteWorkTimeLog,
  getWorkManagementTenantData,
  getWorkManagementTenantTeamActivityData,
  getWorkManagementTenantTeamActivitySummaryData,
  getWorkTaskForTenant,
  listWorkTasksForTenant,
  reassignWorkTask,
  decideWorkTaskReview,
  submitWorkTaskForReview,
  updateWorkCategory,
  updateWorkTask,
  updateWorkTimeLog,
  updateWorkTaskStatus
} from '@/modules/work-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    path?: string[];
  }>;
};

const parseOptionalStatus = (value: string | null) =>
  value === WorkTaskStatus.pending ||
  value === WorkTaskStatus.in_progress ||
  value === WorkTaskStatus.awaiting_review ||
  value === WorkTaskStatus.completed ||
  value === WorkTaskStatus.on_hold ||
  value === WorkTaskStatus.cancelled
    ? value
    : undefined;

const parseOptionalPriority = (value: string | null) =>
  value === WorkTaskPriority.low ||
  value === WorkTaskPriority.medium ||
  value === WorkTaskPriority.high ||
  value === WorkTaskPriority.urgent
    ? value
    : undefined;

const parseCsv = (value: string | null) =>
  value
    ? value.split(',').map((item) => item.trim()).filter(Boolean)
    : [];

const parsePositiveInteger = (value: string | null, fallback: number) => {
  const parsed = Number(value ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

const parseStatusList = (value: string | null) =>
  parseCsv(value).filter((item): item is WorkTaskStatus => Boolean(parseOptionalStatus(item)));

const parsePriorityList = (value: string | null) =>
  parseCsv(value).filter((item): item is WorkTaskPriority => Boolean(parseOptionalPriority(item)));

const parseTaskTypeList = (value: string | null) =>
  parseCsv(value).filter((item): item is WorkTaskType => item === WorkTaskType.normal || item === WorkTaskType.bucket);

const parseEmptyFilterList = (value: string | null) =>
  parseCsv(value).filter((item): item is 'assignee' | 'category' | 'project' | 'status' | 'priority' | 'taskType' =>
    item === 'assignee' || item === 'category' || item === 'project' || item === 'status' || item === 'priority' || item === 'taskType'
  );

const parseQuickFilter = (value: string | null) =>
  value === 'active' ||
  value === 'hold' ||
  value === 'overdue' ||
  value === 'today' ||
  value === 'awaiting_review' ||
  value === 'completed' ||
  value === 'time_logged_today'
    ? value
    : 'all';

const parseTenantTaskFilters = (searchParams: URLSearchParams) => ({
  page: parsePositiveInteger(searchParams.get('page'), 1),
  pageSize: Math.min(100, Math.max(10, parsePositiveInteger(searchParams.get('pageSize'), 25))),
  search: searchParams.get('search') ?? undefined,
  titleSearch: searchParams.get('titleSearch') ?? undefined,
  categoryIds: parseCsv(searchParams.get('categoryIds')),
  clientIds: parseCsv(searchParams.get('clientIds')),
  projectIds: parseCsv(searchParams.get('projectIds')),
  statuses: parseStatusList(searchParams.get('statuses')),
  priorities: parsePriorityList(searchParams.get('priorities')),
  assigneeEmployeeIds: parseCsv(searchParams.get('assigneeEmployeeIds')),
  taskTypes: parseTaskTypeList(searchParams.get('taskTypes')),
  emptyFilters: parseEmptyFilterList(searchParams.get('emptyFilters')),
  startDate: searchParams.get('startDate') ?? undefined,
  endDate: searchParams.get('endDate') ?? undefined,
  workLogDate: searchParams.get('workLogDate') ?? undefined,
  timeLogEmployeeIds: parseCsv(searchParams.get('timeLogEmployeeIds')),
  workLogStartDate: searchParams.get('workLogStartDate') ?? undefined,
  workLogEndDate: searchParams.get('workLogEndDate') ?? undefined,
  quickFilter: parseQuickFilter(searchParams.get('quickFilter'))
});

const parseTeamActivityFilters = (searchParams: URLSearchParams) => ({
  workLogDate: searchParams.get('workLogDate') ?? undefined,
  search: searchParams.get('search') ?? undefined,
  projectIds: parseCsv(searchParams.get('projectIds'))
});

const parseTeamActivitySummaryFilters = (searchParams: URLSearchParams) => ({
  workLogStartDate: searchParams.get('workLogStartDate') ?? undefined,
  workLogEndDate: searchParams.get('workLogEndDate') ?? undefined,
  search: searchParams.get('search') ?? undefined,
  projectIds: parseCsv(searchParams.get('projectIds')),
  employeeIds: searchParams.has('employeeIds') ? parseCsv(searchParams.get('employeeIds')) : undefined,
  includeDetails: searchParams.get('includeDetails') !== 'false',
  employeeId: searchParams.get('employeeId') ?? undefined
});

const getRequestContext = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }

  const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
  if (!tenant) {
    throw new ValidationError('Tenant context is required');
  }

  return {
    session,
    tenantId: tenant.tenantId
  };
};

const readJson = async (request: NextRequest) => {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path.length === 0 || path[0] === 'workspace') {
      return NextResponse.json(await getWorkManagementTenantData(session, parseTenantTaskFilters(request.nextUrl.searchParams)));
    }

    if (path[0] === 'team-activity' && path.length === 1) {
      return NextResponse.json(
        await getWorkManagementTenantTeamActivityData(session, parseTeamActivityFilters(request.nextUrl.searchParams))
      );
    }

    if (path[0] === 'team-activity-summary' && path.length === 1) {
      return NextResponse.json(
        await getWorkManagementTenantTeamActivitySummaryData(
          session,
          parseTeamActivitySummaryFilters(request.nextUrl.searchParams)
        )
      );
    }

    if (path[0] === 'tasks' && path.length === 1) {
      return NextResponse.json(
        await listWorkTasksForTenant(
          parseTenantTaskFilters(request.nextUrl.searchParams),
          session
        )
      );
    }

    if (path[0] === 'tasks' && path.length === 2) {
      return NextResponse.json(await getWorkTaskForTenant(path[1], session));
    }

    throw new NotFoundError('Work management API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;
    const body = await readJson(request);

    if (path[0] === 'categories' && path.length === 1) {
      return NextResponse.json(await createWorkCategory(body, session), { status: 201 });
    }

    if (path[0] === 'tasks' && path.length === 1) {
      return NextResponse.json(await createWorkTask(body, session), { status: 201 });
    }

    if (path[0] === 'tasks' && path[2] === 'status') {
      return NextResponse.json(await updateWorkTaskStatus(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'reviews' && path.length === 3) {
      return NextResponse.json(await submitWorkTaskForReview(path[1], body, session), { status: 201 });
    }

    if (path[0] === 'tasks' && path[3] === 'comments') {
      return NextResponse.json(await addWorkTaskReviewComment(path[1], path[2], body, session), { status: 201 });
    }

    if (path[0] === 'tasks' && path[3] === 'approve') {
      return NextResponse.json(await decideWorkTaskReview(path[1], path[2], 'approved', body, session));
    }

    if (path[0] === 'tasks' && path[3] === 'request-changes') {
      return NextResponse.json(await decideWorkTaskReview(path[1], path[2], 'changes_requested', body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'reassign') {
      return NextResponse.json(await reassignWorkTask(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'time-logs') {
      return NextResponse.json(await createWorkTimeLog(path[1], body, session), {
        status: 201
      });
    }

    throw new NotFoundError('Work management API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;
    const body = await readJson(request);

    if (path[0] === 'categories' && path.length === 2) {
      return NextResponse.json(await updateWorkCategory(path[1], body, session));
    }

    if (path[0] === 'tasks' && path.length === 2) {
      return NextResponse.json(await updateWorkTask(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'time-logs' && path.length === 4) {
      return NextResponse.json(await updateWorkTimeLog(path[1], path[3], body, session));
    }

    throw new NotFoundError('Work management API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;
    const body = await readJson(request);

    if (path[0] === 'categories' && path.length === 2) {
      return NextResponse.json(await archiveWorkCategory(path[1], body, session));
    }

    if (path[0] === 'tasks' && path.length === 2) {
      return NextResponse.json(await archiveWorkTask(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'time-logs' && path.length === 4) {
      return NextResponse.json(await deleteWorkTimeLog(path[1], path[3], body, session));
    }

    throw new NotFoundError('Work management API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}
