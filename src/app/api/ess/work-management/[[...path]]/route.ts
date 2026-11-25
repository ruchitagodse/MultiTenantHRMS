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
  completeWorkTask,
  deleteWorkTimeLog,
  getWorkManagementWorkspaceData,
  getWorkManagementTeamData,
  getWorkManagementTenantTeamActivityData,
  getWorkManagementTenantTeamActivitySummaryData,
  getWorkTask,
  listWorkCategories,
  listWorkTasks,
  listTimeLoggedTasks,
  listWorkTimeLogs,
  reassignWorkTask,
  decideWorkTaskReview,
  submitWorkTaskForReview,
  updateWorkCategory,
  updateWorkTask,
  updateWorkTimeLog,
  updateWorkTaskStatus
} from '@/modules/work-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { NotFoundError, ValidationError } from '@/shared/errors';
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

const parseOptionalTaskType = (value: string | null) =>
  value === WorkTaskType.bucket || value === WorkTaskType.normal
    ? value
    : undefined;

const getRequestContext = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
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

const parseCsv = (value: string | null) =>
  value ? value.split(',').map((item) => item.trim()).filter(Boolean) : [];

const parseTeamWorkspaceInput = (searchParams: URLSearchParams) => ({
  page: Number(searchParams.get('page') ?? '1'),
  pageSize: Number(searchParams.get('pageSize') ?? '25'),
  projectIds: parseCsv(searchParams.get('projectIds')),
  categoryIds: parseCsv(searchParams.get('categoryIds')),
  assigneeEmployeeIds: parseCsv(searchParams.get('assigneeEmployeeIds')),
  timeLogEmployeeIds: parseCsv(searchParams.get('timeLogEmployeeIds')),
  startDate: searchParams.get('startDate') ?? undefined,
  endDate: searchParams.get('endDate') ?? undefined,
  workLogDate: searchParams.get('workLogDate') ?? undefined,
  workLogStartDate: searchParams.get('workLogStartDate') ?? undefined,
  workLogEndDate: searchParams.get('workLogEndDate') ?? undefined,
  search: searchParams.get('search') ?? undefined,
  filterMode: searchParams.get('filterMode') === 'work_date' ? 'work_date' : 'work_log',
  quickFilter: searchParams.get('quickFilter') === 'hold' ? 'hold' : 'all'
});

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path.length === 0 || path[0] === 'workspace') {
      return NextResponse.json(
        request.nextUrl.searchParams.get('scope') === 'team'
          ? await getWorkManagementTeamData(session, parseTeamWorkspaceInput(request.nextUrl.searchParams))
          : await getWorkManagementWorkspaceData(session, {
              taskPage: Number(request.nextUrl.searchParams.get('taskPage') ?? '1'),
              taskPageSize: Number(request.nextUrl.searchParams.get('taskPageSize') ?? '10'),
              timeLogPage: Number(request.nextUrl.searchParams.get('timeLogPage') ?? '1'),
              timeLogPageSize: Number(request.nextUrl.searchParams.get('timeLogPageSize') ?? '10')
            })
      );
    }

    if (path[0] === 'team-activity' && path.length === 1) {
      if (request.nextUrl.searchParams.get('scope') !== 'team') {
        throw new NotFoundError('Work management API route');
      }
      const teamData = await getWorkManagementTeamData(session, {
        ...parseTeamWorkspaceInput(request.nextUrl.searchParams),
        workLogDate: request.nextUrl.searchParams.get('workLogDate') ?? undefined,
        workLogStartDate: request.nextUrl.searchParams.get('workLogStartDate') ?? request.nextUrl.searchParams.get('workLogDate') ?? undefined,
        workLogEndDate: request.nextUrl.searchParams.get('workLogEndDate') ?? request.nextUrl.searchParams.get('workLogDate') ?? undefined,
        page: 1,
        pageSize: 10000,
        includeCurrentTeamTasksForActivity: true
      });
      return NextResponse.json({
        employees: teamData.employees,
        workspaceProjects: teamData.workspaceProjects,
        tasks: teamData.tasks
      });
    }

    if (path[0] === 'team-activity-summary' && path.length === 1) {
      if (request.nextUrl.searchParams.get('scope') !== 'team') {
        throw new NotFoundError('Work management API route');
      }
      return NextResponse.json(
        await getWorkManagementTenantTeamActivitySummaryData(session, {
          workLogStartDate: request.nextUrl.searchParams.get('workLogStartDate'),
          workLogEndDate: request.nextUrl.searchParams.get('workLogEndDate'),
           projectIds: parseCsv(request.nextUrl.searchParams.get('projectIds')),
           search: request.nextUrl.searchParams.get('search') ?? undefined,
           employeeIds: request.nextUrl.searchParams.has('employeeIds')
            ? parseCsv(request.nextUrl.searchParams.get('employeeIds'))
            : undefined,
          includeDetails: request.nextUrl.searchParams.get('includeDetails') !== 'false',
          employeeId: request.nextUrl.searchParams.get('employeeId') ?? undefined
        }, { allowReportingManagers: true })
      );
    }

    if (path[0] === 'my-activity' && path.length === 1) {
      return NextResponse.json(
        await getWorkManagementTenantTeamActivityData(
          session,
          {
            workLogDate: request.nextUrl.searchParams.get('workLogDate'),
            projectIds: parseCsv(request.nextUrl.searchParams.get('projectIds'))
          },
          { selfOnly: true }
        )
      );
    }

    if (path[0] === 'my-activity-summary' && path.length === 1) {
      return NextResponse.json(
        await getWorkManagementTenantTeamActivitySummaryData(
          session,
          {
            workLogStartDate: request.nextUrl.searchParams.get('workLogStartDate'),
            workLogEndDate: request.nextUrl.searchParams.get('workLogEndDate'),
            projectIds: parseCsv(request.nextUrl.searchParams.get('projectIds')),
            includeDetails: request.nextUrl.searchParams.get('includeDetails') !== 'false'
          },
          { selfOnly: true }
        )
      );
    }

    if (path[0] === 'categories') {
      return NextResponse.json(await listWorkCategories(session));
    }

    if (path[0] === 'tasks' && path.length === 1) {
      if (request.nextUrl.searchParams.get('timeLogged') === 'true') {
        return NextResponse.json(await listTimeLoggedTasks(session, {
          page: Number(request.nextUrl.searchParams.get('page') ?? '1'),
          pageSize: Number(request.nextUrl.searchParams.get('pageSize') ?? '10'),
          workLogStartDate: request.nextUrl.searchParams.get('workLogStartDate') ?? undefined,
          workLogEndDate: request.nextUrl.searchParams.get('workLogEndDate') ?? undefined
        }));
      }
      return NextResponse.json(
        await listWorkTasks(
          {
            view:
              request.nextUrl.searchParams.get('view') === 'team' ? 'team' : 'my',
            taskType: parseOptionalTaskType(request.nextUrl.searchParams.get('taskType')),
            search: request.nextUrl.searchParams.get('search') ?? undefined,
            categoryId: request.nextUrl.searchParams.get('categoryId') ?? undefined,
            status: parseOptionalStatus(request.nextUrl.searchParams.get('status')),
            priority: parseOptionalPriority(request.nextUrl.searchParams.get('priority')),
            kpi: ['today_overdue', 'review_pending', 'priority', 'active', 'hold', 'completed'].includes(request.nextUrl.searchParams.get('kpi') ?? '')
              ? (request.nextUrl.searchParams.get('kpi') as 'today_overdue' | 'review_pending' | 'priority' | 'active' | 'hold' | 'completed')
              : undefined,
            assigneeEmployeeId:
              request.nextUrl.searchParams.get('assigneeEmployeeId') ?? undefined,
            includeArchived: request.nextUrl.searchParams.get('includeArchived') === 'true',
            activeFirst: request.nextUrl.searchParams.get('activeFirst') === 'true',
            page: request.nextUrl.searchParams.has('page')
              ? Number(request.nextUrl.searchParams.get('page'))
              : undefined,
            pageSize: request.nextUrl.searchParams.has('pageSize')
              ? Number(request.nextUrl.searchParams.get('pageSize'))
              : undefined,
            dueState:
              request.nextUrl.searchParams.get('dueState') === 'today' ||
              request.nextUrl.searchParams.get('dueState') === 'overdue' ||
              request.nextUrl.searchParams.get('dueState') === 'upcoming' ||
              request.nextUrl.searchParams.get('dueState') === 'none'
                ? (request.nextUrl.searchParams.get('dueState') as
                    | 'today'
                    | 'overdue'
                    | 'upcoming'
                    | 'none')
                : 'all'
          },
          session
        )
      );
    }

    if (path[0] === 'tasks' && path.length === 2) {
      return NextResponse.json(await getWorkTask(path[1], session));
    }

    if (path[0] === 'tasks' && path[2] === 'time-logs') {
      return NextResponse.json(await listWorkTimeLogs(path[1], session));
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

    if (path[0] === 'tasks' && path[2] === 'complete') {
      return NextResponse.json(await completeWorkTask(path[1], body, session));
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
