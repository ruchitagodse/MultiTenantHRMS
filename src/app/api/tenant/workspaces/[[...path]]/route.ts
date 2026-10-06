import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  addWorkspaceProjectMember,
  archiveWorkspaceProjectCategory,
  createWorkspaceClient,
  createWorkspaceClientContact,
  createWorkspaceProject,
  createWorkspaceProjectCategory,
  copyWorkspaceProjectCategories,
  getWorkspaceClient,
  getWorkspaceProject,
  getWorkspaceDashboardView,
  getWorkspaceProjectPageView,
  getWorkspaceProjectsView,
  getWorkspaceProjectMemberTaskView,
  getWorkspaceProjectMemberView,
  getWorkspaceClientPageView,
  listWorkspaceAssignableEmployees,
  removeWorkspaceProjectMember,
  updateWorkspaceClient,
  updateWorkspaceClientContact,
  updateWorkspaceProject,
  updateWorkspaceProjectCategory,
  updateWorkspaceProjectMember
} from '@/modules/workspaces';
import { ForbiddenError, NotFoundError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type Params = { params: Promise<{ path?: string[] }> };

const readBody = async (request: NextRequest) => request.json().catch(() => ({})) as Promise<unknown>;

const getContext = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  if (session.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
  return session;
};

const parsePageNumber = (value: string | null, fallback: number) => {
  const parsed = Number(value ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

const parseTaskView = (value: string | null) =>
  value === 'completed' || value === 'all' || value === 'archived' ? value : 'assigned';

const parseClientStatus = (value: string | null) =>
  value === 'prospect' || value === 'active' || value === 'inactive' || value === 'archived'
    ? value
    : 'all';

const parseClientType = (value: string | null) => value === 'prospect' || value === 'customer' ? value : 'all';

const parseClientSort = (value: string | null) =>
  value === 'name_desc' || value === 'updated_desc' || value === 'updated_asc' ? value : 'name_asc';

const parseHasActiveProjects = (value: string | null) => value === 'yes' || value === 'no' ? value : 'all';

const parseUpdatedWithin = (value: string | null) =>
  value === '7d' || value === '30d' || value === '90d' ? value : 'all';

const parseProjectStatus = (value: string | null) =>
  value === 'planned' || value === 'active' || value === 'completed' || value === 'on_hold' ? value : 'all';

const parseActivityAction = (value: string | null) =>
  value === 'created' || value === 'updated' ? value : undefined;

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const ctx = await getContext(request);
    const { path = [] } = await params;

    if (path[0] === 'clients' && path.length === 1) {
      return NextResponse.json(await getWorkspaceClientPageView(ctx, {
        page: parsePageNumber(request.nextUrl.searchParams.get('page'), 1),
        pageSize: parsePageNumber(request.nextUrl.searchParams.get('pageSize'), 25),
        search: request.nextUrl.searchParams.get('search') || undefined,
        status: parseClientStatus(request.nextUrl.searchParams.get('status')),
        clientType: parseClientType(request.nextUrl.searchParams.get('clientType')),
        hasActiveProjects: parseHasActiveProjects(request.nextUrl.searchParams.get('hasActiveProjects')),
        updatedWithin: parseUpdatedWithin(request.nextUrl.searchParams.get('updatedWithin')),
        sort: parseClientSort(request.nextUrl.searchParams.get('sort'))
      }));
    }

    if (path[0] === 'clients' && path.length === 2) {
      return NextResponse.json({ data: await getWorkspaceClient(path[1], ctx) });
    }

    if (path[0] === 'employees' && path.length === 1) {
      return NextResponse.json({ data: await listWorkspaceAssignableEmployees(ctx) });
    }

    if (path[0] === 'dashboard' && path.length === 1) {
      return NextResponse.json(await getWorkspaceDashboardView(ctx, {
        activityPage: parsePageNumber(request.nextUrl.searchParams.get('activityPage'), 1),
        activityAction: parseActivityAction(request.nextUrl.searchParams.get('activityAction')),
        projectStatus: parseProjectStatus(request.nextUrl.searchParams.get('projectStatus'))
      }));
    }

    if (path[0] === 'projects' && path.length === 1) {
      return NextResponse.json(await getWorkspaceProjectsView(ctx, {
        page: parsePageNumber(request.nextUrl.searchParams.get('page'), 1),
        pageSize: parsePageNumber(request.nextUrl.searchParams.get('pageSize'), 25),
        search: request.nextUrl.searchParams.get('search') || undefined,
        memberIds: (request.nextUrl.searchParams.get('members') || '').split(',').filter(Boolean),
        status: parseProjectStatus(request.nextUrl.searchParams.get('status'))
      }));
    }

    if (path[0] === 'projects' && path.length === 2) {
      return NextResponse.json({ data: await getWorkspaceProject(path[1], ctx) });
    }

    if (path[0] === 'projects' && path[2] === 'tasks' && path.length === 3) {
      return NextResponse.json(
        await getWorkspaceProjectPageView(path[1], ctx, {
          page: parsePageNumber(request.nextUrl.searchParams.get('page'), 1),
          pageSize: parsePageNumber(request.nextUrl.searchParams.get('pageSize'), 10),
          view: parseTaskView(request.nextUrl.searchParams.get('view')),
          employeeId: request.nextUrl.searchParams.get('employeeId') || undefined,
          startDate: request.nextUrl.searchParams.get('startDate') || undefined,
          endDate: request.nextUrl.searchParams.get('endDate') || undefined,
          search: request.nextUrl.searchParams.get('search') || undefined
        })
      );
    }

    if (path[0] === 'projects' && path[2] === 'members' && path[4] === 'tasks' && path.length === 5) {
      return NextResponse.json(
        await getWorkspaceProjectMemberView(path[1], path[3], ctx, {
          page: parsePageNumber(request.nextUrl.searchParams.get('page'), 1),
          pageSize: parsePageNumber(request.nextUrl.searchParams.get('pageSize'), 10),
          search: request.nextUrl.searchParams.get('search') || undefined
        })
      );
    }

    if (path[0] === 'projects' && path[2] === 'members' && path[4] === 'tasks' && path.length === 6) {
      return NextResponse.json(await getWorkspaceProjectMemberTaskView(path[1], path[3], path[5], ctx));
    }

    throw new NotFoundError('Workspaces API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const ctx = await getContext(request);
    const { path = [] } = await params;
    const input = await readBody(request);

    if (path[0] === 'clients' && path.length === 1) {
      return NextResponse.json({ data: await createWorkspaceClient(input, ctx) }, { status: 201 });
    }

    if (path[0] === 'clients' && path[2] === 'contacts' && path.length === 3) {
      return NextResponse.json({ data: await createWorkspaceClientContact(path[1], input, ctx) }, { status: 201 });
    }

    if (path[0] === 'projects' && path.length === 1) {
      return NextResponse.json({ data: await createWorkspaceProject(input, ctx) }, { status: 201 });
    }

    if (path[0] === 'projects' && path[2] === 'members' && path.length === 3) {
      return NextResponse.json({ data: await addWorkspaceProjectMember(path[1], input, ctx) }, { status: 201 });
    }

    if (path[0] === 'projects' && path[2] === 'categories' && path.length === 3) {
      return NextResponse.json({ data: await createWorkspaceProjectCategory(path[1], input, ctx) }, { status: 201 });
    }

    if (path[0] === 'projects' && path[2] === 'categories' && path[3] === 'copy' && path.length === 4) {
      return NextResponse.json({ data: await copyWorkspaceProjectCategories(path[1], input, ctx) }, { status: 201 });
    }

    throw new NotFoundError('Workspaces API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const ctx = await getContext(request);
    const { path = [] } = await params;
    const input = await readBody(request);

    if (path[0] === 'clients' && path.length === 2) {
      return NextResponse.json({ data: await updateWorkspaceClient(path[1], input, ctx) });
    }

    if (path[0] === 'clients' && path[2] === 'contacts' && path.length === 4) {
      return NextResponse.json({ data: await updateWorkspaceClientContact(path[1], path[3], input, ctx) });
    }

    if (path[0] === 'projects' && path.length === 2) {
      return NextResponse.json({ data: await updateWorkspaceProject(path[1], input, ctx) });
    }

    if (path[0] === 'projects' && path[2] === 'members' && path.length === 4) {
      return NextResponse.json({ data: await updateWorkspaceProjectMember(path[1], path[3], input, ctx) });
    }

    if (path[0] === 'projects' && path[2] === 'categories' && path.length === 4) {
      return NextResponse.json({ data: await updateWorkspaceProjectCategory(path[1], path[3], input, ctx) });
    }

    throw new NotFoundError('Workspaces API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const ctx = await getContext(request);
    const { path = [] } = await params;

    if (path[0] === 'projects' && path[2] === 'members' && path.length === 4) {
      return NextResponse.json({ data: await removeWorkspaceProjectMember(path[1], path[3], ctx) });
    }

    if (path[0] === 'projects' && path[2] === 'categories' && path.length === 4) {
      return NextResponse.json({ data: await archiveWorkspaceProjectCategory(path[1], path[3], ctx) });
    }

    throw new NotFoundError('Workspaces API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}
