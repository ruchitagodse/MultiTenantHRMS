import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  addClientContact,
  addClientLocation,
  approveHireOffer,
  archiveHireClient,
  createHireCandidateSubmission,
  createHireCandidate,
  createHireClient,
  createHireOffer,
  createHireMasterValue,
  createHireRequirement,
  createHireRequisition,
  decideHireRequirement,
  deactivateHireMasterValue,
  ensureInternalOrgClient,
  getHireClient,
  getHireCandidate,
  getHireFoundationStatus,
  getHireRequisition,
  linkCandidateToRequisition,
  listHireCandidateReferenceData,
  listHireCandidates,
  listClientRoundConfigs,
  listHireClientReferenceData,
  listHireClients,
  listHireMasterRegistry,
  listHireMasterValues,
  listHireOnboardingCases,
  listHireRequirements,
  listHireRequisitionReferenceData,
  listHireRequisitions,
  listRequisitionCandidates,
  recordHireScreening,
  recordHireOfferResponse,
  recordHireSelection,
  recordInterviewOutcome,
  rescheduleInterviewRound,
  resolveHireCapabilities,
  releaseHireOffer,
  reviseHireOffer,
  scheduleInterviewRound,
  seedHireMasters,
  startOnboardingCaseForAcceptedOffer,
  submitHireOfferForApproval,
  transitionHireRequisition,
  updateClientContact,
  updateClientLocation,
  updateHireCandidate,
  updateHireCandidateSubmission,
  updateHireClient,
  updateHireMasterValue,
  updateHireRequisition,
  upsertClientBillingConfig,
  upsertClientRoundConfig
} from '@/modules/hire';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_RESUME_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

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

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path.length === 0 || path[0] === 'foundation') {
      return NextResponse.json(await getHireFoundationStatus(tenantId, session));
    }

    if (path[0] === 'capabilities') {
      return NextResponse.json(await resolveHireCapabilities(session));
    }

    if (path[0] === 'requisitions' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireRequisitions(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          clientId: url.searchParams.get('clientId') ?? undefined
        })
      );
    }

    if (path[0] === 'requirements' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireRequirements(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          kind: url.searchParams.get('kind') ?? undefined
        })
      );
    }

    if (path[0] === 'requisitions' && path[1] === 'reference-data' && path.length === 2) {
      return NextResponse.json(await listHireRequisitionReferenceData(tenantId, session));
    }

    if (path[0] === 'requisitions' && path[1] && path[2] === 'candidates' && path.length === 3) {
      return NextResponse.json(await listRequisitionCandidates(tenantId, path[1], session));
    }

    if (path[0] === 'requisitions' && path[1] && path.length === 2) {
      return NextResponse.json(await getHireRequisition(tenantId, path[1], session));
    }

    if (path[0] === 'candidates' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireCandidates(tenantId, session, {
          search: url.searchParams.get('search') ?? undefined,
          ownerMembershipId: url.searchParams.get('ownerMembershipId') ?? undefined,
          sourceChannelId: url.searchParams.get('sourceChannelId') ?? undefined,
          requisitionId: url.searchParams.get('requisitionId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
          position: url.searchParams.get('position') ?? undefined,
          cityId: url.searchParams.get('cityId') ?? undefined,
          skillId: url.searchParams.get('skillId') ?? undefined,
          dateFrom: url.searchParams.get('dateFrom') ?? undefined,
          dateTo: url.searchParams.get('dateTo') ?? undefined,
          flagged: url.searchParams.has('flagged')
            ? url.searchParams.get('flagged') === 'true'
            : undefined,
          includeFlagged: url.searchParams.get('includeFlagged') === 'true'
        })
      );
    }

    if (path[0] === 'candidates' && path[1] === 'reference-data' && path.length === 2) {
      return NextResponse.json(await listHireCandidateReferenceData(tenantId, session));
    }

    if (path[0] === 'candidates' && path[1] && path.length === 2) {
      return NextResponse.json(await getHireCandidate(tenantId, path[1], session));
    }

    if (path[0] === 'onboarding-cases' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireOnboardingCases(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          track: url.searchParams.get('track') ?? undefined,
          search: url.searchParams.get('search') ?? undefined
        })
      );
    }

    if (path[0] === 'clients' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireClients(tenantId, session, {
          includeArchived: url.searchParams.get('includeArchived') === 'true',
          search: url.searchParams.get('search') ?? undefined
        })
      );
    }

    if (path[0] === 'clients' && path[1] === 'reference-data' && path.length === 2) {
      return NextResponse.json(await listHireClientReferenceData(tenantId, session));
    }

    if (path[0] === 'clients' && path[1] && path.length === 2) {
      return NextResponse.json(await getHireClient(tenantId, path[1], session));
    }

    if (path[0] === 'clients' && path[1] && path[2] === 'round-configs' && path.length === 3) {
      return NextResponse.json(await listClientRoundConfigs(tenantId, path[1], session));
    }

    if (path[0] === 'masters' && path.length === 1) {
      return NextResponse.json(listHireMasterRegistry());
    }

    if (path[0] === 'masters' && path[1]) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireMasterValues(tenantId, path[1], session, {
          includeInactive: url.searchParams.get('includeInactive') === 'true',
          reasonKind: url.searchParams.get('reasonKind') ?? undefined
        })
      );
    }

    throw new NotFoundError('Hire API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path[0] === 'masters' && path[1] === 'seed') {
      return NextResponse.json(await seedHireMasters(tenantId, session));
    }

    if (path[0] === 'clients' && path[1] === 'internal-org' && path.length === 2) {
      return NextResponse.json(await ensureInternalOrgClient(tenantId, session));
    }

    if (path[0] === 'clients' && path.length === 1) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireClient(tenantId, body, session), {
        status: 201
      });
    }

    if (path[0] === 'clients' && path[1] && path[2] === 'locations' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await addClientLocation(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'clients' && path[1] && path[2] === 'contacts' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await addClientContact(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'requisitions' && path.length === 1) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireRequisition(tenantId, body, session), {
        status: 201
      });
    }

    if (path[0] === 'requirements' && path.length === 1) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireRequirement(tenantId, body, session), {
        status: 201
      });
    }

    if (
      path[0] === 'requirements' &&
      path[1] &&
      path[2] &&
      ['approve', 'accept', 'reject'].includes(path[2]) &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await decideHireRequirement(
          tenantId,
          path[1],
          path[2] as 'approve' | 'accept' | 'reject',
          body,
          session
        )
      );
    }

    if (path[0] === 'requisitions' && path[1] && path[2] === 'candidates' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await linkCandidateToRequisition(tenantId, body.candidateId, {
          ...body,
          requisitionId: path[1]
        }, session),
        { status: 201 }
      );
    }

    if (path[0] === 'candidates' && path.length === 1) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireCandidate(tenantId, body, session), {
        status: 201
      });
    }

    if (path[0] === 'candidates' && path[1] === 'resume' && path.length === 2) {
      const formData = await request.formData();
      const fileEntry = formData.get('file');

      if (!(fileEntry instanceof File)) {
        throw new ValidationError('Resume file is required');
      }

      if (fileEntry.size <= 0) {
        throw new ValidationError('Uploaded resume is empty');
      }

      if (fileEntry.size > MAX_RESUME_UPLOAD_SIZE_BYTES) {
        throw new ValidationError('Resume file size exceeds 10 MB limit');
      }

      const originalName = fileEntry.name || 'resume';
      const safeName = sanitizeFileName(originalName) || 'resume';
      const storagePath = `tenants/${tenantId}/hire/resumes/${String(Date.now())}-${safeName}`;
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      const storageFile = getFirebaseAdminStorage().bucket().file(storagePath);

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

      return NextResponse.json({
        resume: {
          fileName: originalName,
          fileUrl,
          storagePath,
          mimeType: fileEntry.type || null,
          fileSizeBytes: fileEntry.size,
          resumeFileRef: storagePath
        }
      }, { status: 201 });
    }

    if (path[0] === 'candidates' && path[1] && path[2] === 'requisitions' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await linkCandidateToRequisition(tenantId, path[1], body, session),
        { status: 201 }
      );
    }

    if (
      path[0] === 'candidate-requisitions' &&
      path[1] &&
      path[2] === 'offers' &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireOffer(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (
      path[0] === 'candidate-requisitions' &&
      path[1] &&
      path[2] === 'selection' &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordHireSelection(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (
      path[0] === 'candidate-requisitions' &&
      path[1] &&
      path[2] === 'screening' &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordHireScreening(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (
      path[0] === 'candidate-requisitions' &&
      path[1] &&
      path[2] === 'submissions' &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireCandidateSubmission(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (
      path[0] === 'candidate-requisitions' &&
      path[1] &&
      path[2] === 'interview-rounds' &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await scheduleInterviewRound(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'offers' && path[1] && path[2] === 'submit' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await submitHireOfferForApproval(tenantId, path[1], body, session));
    }

    if (path[0] === 'offers' && path[1] && path[2] === 'approve' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await approveHireOffer(tenantId, path[1], body, session));
    }

    if (path[0] === 'offers' && path[1] && path[2] === 'release' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await releaseHireOffer(tenantId, path[1], body, session));
    }

    if (path[0] === 'offers' && path[1] && path[2] === 'revise' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await reviseHireOffer(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'offers' && path[1] && path[2] === 'response' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordHireOfferResponse(tenantId, path[1], body, session));
    }

    if (path[0] === 'offers' && path[1] && path[2] === 'onboarding' && path.length === 3) {
      return NextResponse.json(await startOnboardingCaseForAcceptedOffer(tenantId, path[1], session), {
        status: 201
      });
    }

    if (path[0] === 'interview-rounds' && path[1] && path[2] === 'reschedule' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await rescheduleInterviewRound(tenantId, path[1], body, session));
    }

    if (
      path[0] === 'requisitions' &&
      path[1] &&
      path[2] &&
      ['open', 'hold', 'reopen', 'close', 'cancel'].includes(path[2]) &&
      path.length === 3
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await transitionHireRequisition(
          tenantId,
          path[1],
          path[2] as 'open' | 'hold' | 'reopen' | 'close' | 'cancel',
          body,
          session
        )
      );
    }

    if (path[0] === 'masters' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await createHireMasterValue(tenantId, path[1], body, session),
        { status: 201 }
      );
    }

    throw new NotFoundError('Hire API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path[0] === 'clients' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await updateHireClient(tenantId, path[1], body, session));
    }

    if (path[0] === 'requisitions' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await updateHireRequisition(tenantId, path[1], body, session));
    }

    if (path[0] === 'candidates' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await updateHireCandidate(tenantId, path[1], body, session));
    }

    if (path[0] === 'interview-rounds' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordInterviewOutcome(tenantId, path[1], body, session));
    }

    if (path[0] === 'candidate-submissions' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await updateHireCandidateSubmission(tenantId, path[1], body, session));
    }

    if (
      path[0] === 'clients' &&
      path[1] &&
      path[2] === 'locations' &&
      path[3] &&
      path.length === 4
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await updateClientLocation(tenantId, path[1], path[3], body, session)
      );
    }

    if (
      path[0] === 'clients' &&
      path[1] &&
      path[2] === 'contacts' &&
      path[3] &&
      path.length === 4
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await updateClientContact(tenantId, path[1], path[3], body, session)
      );
    }

    if (path[0] === 'masters' && path[1] && path[2] && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await updateHireMasterValue(tenantId, path[1], path[2], body, session)
      );
    }

    throw new NotFoundError('Hire API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path[0] === 'clients' && path[1] && path.length === 2) {
      return NextResponse.json(await archiveHireClient(tenantId, path[1], session));
    }

    if (path[0] === 'masters' && path[1] && path[2] && path.length === 3) {
      return NextResponse.json(
        await deactivateHireMasterValue(tenantId, path[1], path[2], session)
      );
    }

    throw new NotFoundError('Hire API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getRequestContext(request);
    const { path = [] } = await params;

    if (path[0] === 'clients' && path[1] && path[2] === 'billing-config' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await upsertClientBillingConfig(tenantId, path[1], body, session)
      );
    }

    if (path[0] === 'clients' && path[1] && path[2] === 'round-configs' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await upsertClientRoundConfig(tenantId, path[1], body, session));
    }

    throw new NotFoundError('Hire API route');
  } catch (error) {
    return toErrorResponse(error);
  }
}
