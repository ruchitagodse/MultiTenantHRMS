import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  addScrumProjectMember,
  assignScrumTask,
  blockScrumTask,
  createScrumEpic,
  createScrumProject,
  createScrumSprint,
  createScrumStory,
  createScrumStoryAttachment,
  createScrumStoryComment,
  createScrumTask,
  createScrumTaskComment,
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
  getScrumStoryDetail,
  getScrumSprintBurndown,
  listScrumStoryComments,
  listScrumTaskComments,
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
  removeScrumStoryAttachment,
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
  updateScrumStoryBoardStatus,
  updateScrumStoryComment,
  updateScrumStory,
  updateScrumTaskComment,
  updateScrumTask,
  updateScrumTaskStatus
} from '@/modules/scrum-task-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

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

const STORY_ATTACHMENT_MAX_SIZE_BYTES = 10 * 1024 * 1024;
const STORY_ATTACHMENT_ALLOWED_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/zip',
  'application/x-zip-compressed'
]);

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const getStoryAttachmentFile = (formData: FormData) => {
  const directEntry = formData.get('attachment');
  if (directEntry instanceof File) {
    return directEntry;
  }

  const fallbackEntry = formData.get('file');
  if (fallbackEntry instanceof File) {
    return fallbackEntry;
  }

  const multiEntry = [...formData.entries()].find(
    ([key, value]) =>
      (key === 'attachments' || key === 'attachments[]') && value instanceof File
  );

  return multiEntry?.[1] instanceof File ? multiEntry[1] : null;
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

    if (path[0] === 'stories' && path.length === 2) {
      return NextResponse.json(await getScrumStoryDetail(path[1], session));
    }

    if (path[0] === 'stories' && path[2] === 'comments') {
      return NextResponse.json(await listScrumStoryComments(path[1], session));
    }

    if (path[0] === 'tasks' && path[2] === 'comments') {
      return NextResponse.json(await listScrumTaskComments(path[1], session));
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

    if (path[0] === 'stories' && path[2] === 'attachments' && path.length === 3) {
      const formData = await request.formData();
      const fileEntry = getStoryAttachmentFile(formData);

      if (!(fileEntry instanceof File)) {
        throw new ValidationError('Attachment file is required');
      }

      if (fileEntry.size <= 0) {
        throw new ValidationError('Uploaded attachment is empty');
      }

      if (fileEntry.size > STORY_ATTACHMENT_MAX_SIZE_BYTES) {
        throw new ValidationError('Attachment size exceeds 10 MB limit');
      }

      if (
        fileEntry.type &&
        !STORY_ATTACHMENT_ALLOWED_TYPES.has(fileEntry.type)
      ) {
        throw new ValidationError('Unsupported attachment type');
      }

      const originalName = fileEntry.name || 'story-attachment';
      const safeName = sanitizeFileName(originalName) || 'story-attachment';
      const storagePath = `tenants/${tenantId}/scrum/stories/${path[1]}/attachments/${String(Date.now())}-${safeName}`;
      const bucket = getFirebaseAdminStorage().bucket();
      const storageFile = bucket.file(storagePath);
      const buffer = Buffer.from(await fileEntry.arrayBuffer());

      await storageFile.save(buffer, {
        resumable: false,
        metadata: {
          contentType: fileEntry.type || 'application/octet-stream'
        }
      });

      const [fileUrl] = await storageFile.getSignedUrl({
        action: 'read',
        expires: '03-01-2500'
      });

      try {
        return NextResponse.json(
          await createScrumStoryAttachment(
            path[1],
            {
              fileName: originalName,
              fileUrl,
              storagePath,
              mimeType: fileEntry.type || null,
              fileSizeBytes: fileEntry.size
            },
            session
          ),
          { status: 201 }
        );
      } catch (error) {
        await storageFile.delete({ ignoreNotFound: true }).catch(() => undefined);
        throw error;
      }
    }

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

    if (path[0] === 'stories' && path[2] === 'status') {
      return NextResponse.json(await updateScrumStoryBoardStatus(path[1], body, session));
    }

    if (path[0] === 'stories' && path[2] === 'tasks') {
      return NextResponse.json(
        await createScrumTask(path[1], body, session),
        { status: 201 }
      );
    }

    if (path[0] === 'stories' && path[2] === 'comments') {
      return NextResponse.json(
        await createScrumStoryComment(path[1], body, session),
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

    if (path[0] === 'tasks' && path[2] === 'comments') {
      return NextResponse.json(
        await createScrumTaskComment(path[1], body, session),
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

    if (path[0] === 'stories' && path[2] === 'comments' && path.length === 4) {
      return NextResponse.json(await updateScrumStoryComment(path[1], path[3], body, session));
    }

    if (path[0] === 'tasks' && path[2] === 'comments' && path.length === 4) {
      return NextResponse.json(await updateScrumTaskComment(path[1], path[3], body, session));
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

    if (path[0] === 'stories' && path[2] === 'attachments' && path.length === 4) {
      const response = await removeScrumStoryAttachment(path[1], path[3], session);
      if (response.attachment.storagePath) {
        await getFirebaseAdminStorage()
          .bucket()
          .file(response.attachment.storagePath)
          .delete({ ignoreNotFound: true })
          .catch(() => undefined);
      }
      return NextResponse.json(response);
    }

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
