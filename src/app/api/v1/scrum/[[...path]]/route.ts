import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  addScrumProjectMember,
  assignScrumTask,
  blockScrumTask,
  createScrumEpic,
  createScrumProject,
  createScrumSprint,
  createScrumStory,
  createScrumTask,
  estimateScrumStory,
  getScrumProject,
  getScrumProjectDashboard,
  getScrumGovernanceProject,
  getScrumProjectVelocity,
  exportScrumGovernanceReports,
  getScrumGovernanceReports,
  listScrumGovernanceAudit,
  listScrumGovernanceProjects,
  getScrumGovernanceOverview,
  getScrumSettings,
  getScrumSprintBurndown,
  getScrumTaskDetail,
  getScrumProjectWorkspace,
  getSprintBoard,
  listAssignableEmployees,
  listScrumBacklog,
  listScrumEpics,
  listScrumProjectMembers,
  listScrumProjects,
  listScrumSprints,
  logScrumTaskTime,
  moveStoryToSprint,
  reorderScrumStories,
  removeScrumProjectMember,
  removeStoryFromSprint,
  archiveScrumProject,
  startScrumSprint,
  completeScrumSprint,
  unblockScrumTask,
  updateScrumEpic,
  updateScrumProject,
  updateScrumProjectMember,
  updateScrumSettings,
  updateScrumSprint,
  updateScrumStory,
  updateScrumTask,
  updateScrumTaskStatus
} from '@/modules/scrum-task-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    path?: string[];
  }>;
};

const getRequestContext = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

  if (!tenant) {
    throw new ValidationError('Tenant context is required');
  }

  return { session, tenantId: tenant.tenantId };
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
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path.length === 0 || path[0] === 'projects') {
      if (path.length === 0 || path.length === 1) {
        return NextResponse.json(await listScrumProjects(tenantId, session));
      }

      const projectId = path[1];
      if (path.length === 2) {
        return NextResponse.json(
          path[0] === 'projects' ? await getScrumProjectWorkspace(projectId, session) : await getScrumProject(projectId, session)
        );
      }

      if (path[2] === 'employees') {
        return NextResponse.json(await listAssignableEmployees(projectId, session));
      }

      if (path[2] === 'members') {
        return NextResponse.json(await listScrumProjectMembers(projectId, session));
      }

      if (path[2] === 'dashboard') {
        return NextResponse.json(await getScrumProjectDashboard(projectId, session));
      }

      if (path[2] === 'epics') {
        return NextResponse.json(await listScrumEpics(projectId, session));
      }

      if (path[2] === 'stories') {
        return NextResponse.json(await listScrumBacklog(projectId, session));
      }

      if (path[2] === 'sprints') {
        return NextResponse.json(await listScrumSprints(projectId, session));
      }

      if (path[2] === 'velocity') {
        return NextResponse.json(await getScrumProjectVelocity(projectId, session));
      }
    }

    if (path[0] === 'sprints' && path[2] === 'board') {
      return NextResponse.json(await getSprintBoard(path[1], session));
    }

    if (path[0] === 'sprints' && path[2] === 'burndown') {
      return NextResponse.json(await getScrumSprintBurndown(path[1], session));
    }

    if (path[0] === 'tasks' && path.length === 2) {
      return NextResponse.json(await getScrumTaskDetail(path[1], session));
    }

    if (path[0] === 'governance') {
      if (path.length === 1) {
        return NextResponse.json(await getScrumGovernanceOverview(tenantId, session));
      }

      if (path[1] === 'projects' && path.length === 2) {
        return NextResponse.json(await listScrumGovernanceProjects(tenantId, session));
      }

      if (path[1] === 'projects' && path.length === 3) {
        return NextResponse.json(await getScrumGovernanceProject(path[2], session));
      }

      if (path[1] === 'projects' && path[3] === 'audit') {
        return NextResponse.json(await listScrumGovernanceAudit(path[2], session));
      }

      if (path[1] === 'reports') {
        return NextResponse.json(await getScrumGovernanceReports(tenantId, session));
      }

      if (path[1] === 'settings') {
        return NextResponse.json(await getScrumSettings(tenantId, session));
      }

      return NextResponse.json(await getScrumGovernanceOverview(tenantId, session));
    }

    throw new NotFoundError('Scrum API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;
    const body = await readJson(request);

    if (path[0] === 'projects' && path.length === 1) {
      return NextResponse.json(
        await createScrumProject(tenantId, body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'projects' && path[2] === 'members') {
      return NextResponse.json(
        await addScrumProjectMember(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'projects' && path[2] === 'epics') {
      return NextResponse.json(
        await createScrumEpic(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'projects' && path[2] === 'stories') {
      return NextResponse.json(
        await createScrumStory(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'projects' && path[2] === 'sprints') {
      return NextResponse.json(
        await createScrumSprint(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'stories' && path[2] === 'move-to-sprint') {
      const sprintId = typeof body.sprintId === 'string' ? body.sprintId : '';
      return NextResponse.json(await moveStoryToSprint(path[1], sprintId, session));
    }

    if (path[0] === 'stories' && path[2] === 'remove-from-sprint') {
      return NextResponse.json(await removeStoryFromSprint(path[1], session));
    }

    if (path[0] === 'stories' && path[2] === 'estimate') {
      return NextResponse.json(await estimateScrumStory(path[1], body, session));
    }

    if (path[0] === 'stories' && path[2] === 'tasks') {
      return NextResponse.json(
        await createScrumTask(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'projects' && path[2] === 'stories' && path[3] === 'reorder') {
      return NextResponse.json(await reorderScrumStories(path[1], body, session));
    }

    if (path[0] === 'sprints' && path[2] === 'start') {
      return NextResponse.json(await startScrumSprint(path[1], session));
    }

    if (path[0] === 'sprints' && path[2] === 'complete') {
      return NextResponse.json(await completeScrumSprint(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'status') {
      return NextResponse.json(await updateScrumTaskStatus(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'assign') {
      return NextResponse.json(await assignScrumTask(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'block') {
      return NextResponse.json(await blockScrumTask(path[1], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'unblock') {
      return NextResponse.json(await unblockScrumTask(path[1], session));
    }

    if (path[0] === 'tasks' && path[2] === 'time-logs') {
      return NextResponse.json(
        await logScrumTaskTime(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'governance' && path[1] === 'reports' && path[2] === 'export') {
      return NextResponse.json(await exportScrumGovernanceReports(tenantId, session));
    }

    throw new NotFoundError('Scrum API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;
    const body = await readJson(request);

    if (path[0] === 'stories' && path.length === 2) {
      return NextResponse.json(await updateScrumStory(path[1], body, session));
    }

    if (path[0] === 'projects' && path.length === 2) {
      return NextResponse.json(await updateScrumProject(path[1], body, session));
    }

    if (path[0] === 'project-members' && path.length === 2) {
      return NextResponse.json(await updateScrumProjectMember(path[1], body, session));
    }

    if (path[0] === 'epics' && path.length === 2) {
      return NextResponse.json(await updateScrumEpic(path[1], body, session));
    }

    if (path[0] === 'sprints' && path.length === 2) {
      return NextResponse.json(await updateScrumSprint(path[1], body, session));
    }

    if (path[0] === 'tasks' && path.length === 2) {
      return NextResponse.json(await updateScrumTask(path[1], body, session));
    }

    if (path[0] === 'governance' && path[1] === 'settings') {
      return NextResponse.json(await updateScrumSettings(session.tenantId, body, session));
    }

    throw new NotFoundError('Scrum API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await getRequestContext(request);
    const { path = [] } = await params;
    const body = await readJson(request);

    if (path[0] === 'projects' && path.length === 2) {
      return NextResponse.json(await archiveScrumProject(path[1], body, session));
    }

    if (path[0] === 'project-members' && path.length === 2) {
      return NextResponse.json(await removeScrumProjectMember(path[1], body, session));
    }

    throw new NotFoundError('Scrum API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}
