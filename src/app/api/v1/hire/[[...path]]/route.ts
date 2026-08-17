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
  assessHireConversionFee,
  approveHireInvoice,
  backfillCommissionPlacementFees,
  backfillReplacementGuaranteeCredits,
  createHireInvoiceFromFeeEvents,
  dispatchHireInvoice,
  extendHireContract,
  generateHireConversionLetter,
  getHireContract,
  getHireInvoice,
  getHireInvoiceAging,
  createHireCandidateSubmission,
  createHireCandidate,
  createHireAssetAllocation,
  createHireClient,
  closeHireOnboarding,
  confirmHireOnboardingManagerOrSpoc,
  createHireOffer,
  createHireMasterValue,
  createHireRequirement,
  createHireRequisition,
  decideHireRequirement,
  deferHireOnboardingCase,
  deactivateHireMasterValue,
  ensureInternalOrgClient,
  exportHireReportsCsv,
  getHireClient,
  getHireCandidate,
  getHireFoundationStatus,
  getHireOnboardingCase,
  getHireOnboardingDocumentFile,
  getHireRequisition,
  listHireContracts,
  listHireFeeEvents,
  linkCandidateToRequisition,
  listHireCandidateReferenceData,
  listHireCandidates,
  listClientRoundConfigs,
  listHireClientReferenceData,
  listHireClients,
  listHireMasterRegistry,
  listHireMasterValues,
  listHireOnboardingCases,
  listHireOnboardingDocuments,
  listHireOnboardingReferenceData,
  listHireFinanceReferenceData,
  listHireInvoices,
  listHirePlacements,
  initiateHireOffboarding,
  evaluateHireOnboardingCompletion,
  listHireRequirements,
  listHireRequisitionReferenceData,
  listHireRequisitions,
  listHirePipelineReports,
  getHireDashboardSummary,
  getHireRevenueDashboardSummary,
  listRequisitionCandidates,
  initiateHireConversion,
  issueHireCreditNote,
  recordHirePayment,
  recordHireScreening,
  recordHireConversionTransition,
  recordHireOfferResponse,
  recordHireJoining,
  recordHireNoShow,
  recordHireSelection,
  recordHireContractLastWorkingDay,
  recordInterviewOutcome,
  rescheduleInterviewRound,
  runHireBillingCycle,
  runHireInvoiceDueAlerts,
  runHireInvoiceOverdueEscalation,
  resolveHireCapabilities,
  resumeHireContract,
  releaseHireOffer,
  reviseHireOffer,
  scheduleInterviewRound,
  seedHireMasters,
  startOnboardingCaseForAcceptedOffer,
  submitHireOfferForApproval,
  submitHireOnboardingDocument,
  terminateHireContract,
  transitionHireRequisition,
  updateHireOffboarding,
  updateClientContact,
  updateClientLocation,
  updateHireAssetAllocation,
  updateHireCandidate,
  updateHireCandidateSubmission,
  updateHireClient,
  updateHireMasterValue,
  updateHireInvoiceLine,
  updateHireOnboardingPrejoining,
  updateHireRequisition,
  upsertClientBillingConfig,
  upsertClientRoundConfig,
  upsertHireInduction,
  verifyHireOnboardingDocument,
  holdHireContract,
  withdrawHireOnboardingCase
} from '@/modules/hire';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { prisma } from '@/shared/db/prisma';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_RESUME_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_ONBOARDING_DOCUMENT_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;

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

    if (path[0] === 'onboarding' && path[1] === 'reference-data' && path.length === 2) {
      return NextResponse.json(await listHireOnboardingReferenceData(tenantId, session));
    }

    if (path[0] === 'onboarding-cases' && path[1] && path.length === 2) {
      return NextResponse.json(await getHireOnboardingCase(tenantId, path[1], session));
    }

    if (path[0] === 'contracts' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireContracts(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          search: url.searchParams.get('search') ?? undefined
        })
      );
    }

    if (path[0] === 'contracts' && path[1] && path.length === 2) {
      return NextResponse.json(await getHireContract(tenantId, path[1], session));
    }

    if (path[0] === 'fee-events' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireFeeEvents(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          clientId: url.searchParams.get('clientId') ?? undefined
        })
      );
    }

    if (path[0] === 'finance' && path[1] === 'reference-data' && path.length === 2) {
      return NextResponse.json(await listHireFinanceReferenceData(tenantId, session));
    }

    if (path[0] === 'finance' && path[1] === 'aging' && path.length === 2) {
      const url = new URL(request.url);

      return NextResponse.json(
        await getHireInvoiceAging(tenantId, session, {
          clientId: url.searchParams.get('clientId') ?? undefined
        })
      );
    }

    if (path[0] === 'invoices' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHireInvoices(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          clientId: url.searchParams.get('clientId') ?? undefined
        })
      );
    }

    if (path[0] === 'invoices' && path[1] && path.length === 2) {
      return NextResponse.json(await getHireInvoice(tenantId, path[1], session));
    }

    if (path[0] === 'placements' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHirePlacements(tenantId, session, {
          status: url.searchParams.get('status') ?? undefined,
          search: url.searchParams.get('search') ?? undefined
        })
      );
    }

    if (path[0] === 'dashboard' && path.length === 1) {
      return NextResponse.json(
        await getHireDashboardSummary(tenantId, session)
      );
    }

    if (path[0] === 'dashboard' && path[1] === 'revenue' && path.length === 2) {
      const url = new URL(request.url);
      return NextResponse.json(
        await getHireRevenueDashboardSummary(tenantId, session, {
          range: url.searchParams.get('range') ?? undefined,
          startDate: url.searchParams.get('startDate') ?? undefined,
          endDate: url.searchParams.get('endDate') ?? undefined
        })
      );
    }

    if (path[0] === 'reports' && path.length === 1) {
      const url = new URL(request.url);

      return NextResponse.json(
        await listHirePipelineReports(tenantId, session, {
          clientId: url.searchParams.get('clientId') ?? undefined,
          requisitionId: url.searchParams.get('requisitionId') ?? undefined,
          recruiterMembershipId: url.searchParams.get('recruiterMembershipId') ?? undefined,
          hiringStream:
            url.searchParams.get('hiringStream') === 'internal' ||
            url.searchParams.get('hiringStream') === 'external'
              ? (url.searchParams.get('hiringStream') as 'internal' | 'external')
              : undefined,
          scope:
            url.searchParams.get('scope') === 'ess' ||
            url.searchParams.get('scope') === 'tenant'
              ? (url.searchParams.get('scope') as 'ess' | 'tenant')
              : undefined
        })
      );
    }

    if (path[0] === 'reports' && path[1] === 'export' && path.length === 2) {
      const url = new URL(request.url);
      const result = await exportHireReportsCsv(
        tenantId,
        session,
        {
          clientId: url.searchParams.get('clientId') ?? undefined,
          requisitionId: url.searchParams.get('requisitionId') ?? undefined,
          recruiterMembershipId: url.searchParams.get('recruiterMembershipId') ?? undefined,
          hiringStream:
            url.searchParams.get('hiringStream') === 'internal' ||
            url.searchParams.get('hiringStream') === 'external'
              ? (url.searchParams.get('hiringStream') as 'internal' | 'external')
              : undefined,
          scope:
            url.searchParams.get('scope') === 'ess' ||
            url.searchParams.get('scope') === 'tenant'
              ? (url.searchParams.get('scope') as 'ess' | 'tenant')
              : undefined
        },
        (url.searchParams.get('section') as
          | 'pipeline'
          | 'contracts'
          | 'finance_clients'
          | 'finance_models'
          | 'requisition_health'
          | null) ?? 'pipeline'
      );

      return new NextResponse(result.csv, {
        status: 200,
        headers: {
          'Content-Type': result.contentType,
          'Content-Disposition': `attachment; filename=\"${result.fileName}\"`
        }
      });
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'documents' && path.length === 3) {
      return NextResponse.json(await listHireOnboardingDocuments(tenantId, path[1], session));
    }

    if (path[0] === 'onboarding-documents' && path[1] && path[2] === 'file' && path.length === 3) {
      const { document } = await getHireOnboardingDocumentFile(tenantId, path[1], session);
      if (!document.documentRef) {
        throw new ValidationError('No uploaded file is available for this onboarding document');
      }
      const storageFile = getFirebaseAdminStorage().bucket().file(document.documentRef);
      const [fileUrl] = await storageFile.getSignedUrl({
        action: 'read',
        expires: Date.now() + 1000 * 60 * 15
      });

      return NextResponse.redirect(fileUrl);
    }

    if (path[0] === 'conversions' && path[1] && path[2] === 'letter-file' && path.length === 3) {
      const conversion = await prisma.hireConversionEvent.findFirst({
        where: {
          tenantId,
          id: path[1]
        }
      });
      if (!conversion || !conversion.conversionLetterRef) {
        throw new NotFoundError('Conversion letter reference', path[1]);
      }

      return NextResponse.redirect(`${request.nextUrl.origin}/public/conversions/${path[1]}`);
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

    if (path[0] === 'invoices' && path[1] && path[2] === 'payments' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordHirePayment(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'invoices' && path[1] && path[2] === 'credit-notes' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await issueHireCreditNote(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'joining' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordHireJoining(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'no-show' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await recordHireNoShow(tenantId, path[1], body, session));
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'documents' && path.length === 3) {
      const formData = await request.formData();
      const fileEntry = formData.get('file');

      if (!(fileEntry instanceof File)) {
        throw new ValidationError('Document file is required');
      }

      if (fileEntry.size <= 0) {
        throw new ValidationError('Uploaded document is empty');
      }

      if (fileEntry.size > MAX_ONBOARDING_DOCUMENT_UPLOAD_SIZE_BYTES) {
        throw new ValidationError('Document file size exceeds 10 MB limit');
      }

      const documentTypeId = (formData.get('documentTypeId') as string ?? '').trim();
      if (!documentTypeId) {
        throw new ValidationError('Document type is required');
      }

      const documentNumber = (formData.get('documentNumber') as string ?? '').trim() || null;
      const originalName = fileEntry.name || 'document';
      const safeName = sanitizeFileName(originalName) || 'document';
      const storagePath = `tenants/${tenantId}/hire/onboarding-documents/${path[1]}/${String(Date.now())}-${safeName}`;
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      const storageFile = getFirebaseAdminStorage().bucket().file(storagePath);

      await storageFile.save(buffer, {
        resumable: false,
        metadata: {
          contentType: fileEntry.type || 'application/octet-stream'
        }
      });

      return NextResponse.json(
        await submitHireOnboardingDocument(
          tenantId,
          path[1],
          {
            documentTypeId,
            documentRef: storagePath,
            originalFileName: originalName,
            mimeType: fileEntry.type || null,
            fileSizeBytes: fileEntry.size,
            documentNumber
          },
          session
        ),
        { status: 201 }
      );
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'inductions' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await upsertHireInduction(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'assets' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await createHireAssetAllocation(tenantId, path[1], body, session),
        { status: 201 }
      );
    }

    if (
      path[0] === 'onboarding-cases' &&
      path[1] &&
      path[2] === 'completion' &&
      path[3] === 'evaluate' &&
      path.length === 4
    ) {
      return NextResponse.json(await evaluateHireOnboardingCompletion(tenantId, path[1], session));
    }

    if (
      path[0] === 'onboarding-cases' &&
      path[1] &&
      path[2] === 'completion' &&
      path[3] === 'confirm' &&
      path.length === 4
    ) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await confirmHireOnboardingManagerOrSpoc(tenantId, path[1], body, session)
      );
    }

    if (
      path[0] === 'onboarding-cases' &&
      path[1] &&
      path[2] === 'completion' &&
      path[3] === 'close' &&
      path.length === 4
    ) {
      return NextResponse.json(await closeHireOnboarding(tenantId, path[1], session));
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'defer' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await deferHireOnboardingCase(tenantId, path[1], body, session));
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'withdraw' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await withdrawHireOnboardingCase(tenantId, path[1], body, session));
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

    if (path[0] === 'contracts' && path[1] && path[2] === 'hold' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await holdHireContract(tenantId, path[1], body, session));
    }

    if (path[0] === 'contracts' && path[1] && path[2] === 'resume' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await resumeHireContract(tenantId, path[1], body, session));
    }

    if (path[0] === 'contracts' && path[1] && path[2] === 'extend' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await extendHireContract(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'contracts' && path[1] && path[2] === 'terminate' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await terminateHireContract(tenantId, path[1], body, session));
    }

    if (path[0] === 'contracts' && path[1] && path[2] === 'conversion' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await initiateHireConversion(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'placements' && path[1] && path[2] === 'offboarding' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await initiateHireOffboarding(tenantId, path[1], body, session), {
        status: 201
      });
    }

    if (path[0] === 'conversions' && path[1] && path[2] === 'assess' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await assessHireConversionFee(tenantId, path[1], body, session));
    }

    if (path[0] === 'conversions' && path[1] && path[2] === 'transition' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await recordHireConversionTransition(tenantId, path[1], body, session)
      );
    }

    if (path[0] === 'conversions' && path[1] && path[2] === 'letter' && path.length === 3) {
      return NextResponse.json(await generateHireConversionLetter(tenantId, path[1], session));
    }


    if (path[0] === 'invoices' && path.length === 1) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await createHireInvoiceFromFeeEvents(tenantId, body, session), {
        status: 201
      });
    }

    if (path[0] === 'finance' && path[1] === 'billing-cycle' && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await runHireBillingCycle(tenantId, body, session), {
        status: 201
      });
    }

    if (path[0] === 'finance' && path[1] === 'backfill-commission-fees' && path.length === 2) {
      return NextResponse.json(await backfillCommissionPlacementFees(tenantId, session), {
        status: 201
      });
    }

    if (path[0] === 'finance' && path[1] === 'backfill-replacement-credits' && path.length === 2) {
      return NextResponse.json(await backfillReplacementGuaranteeCredits(tenantId, session), {
        status: 201
      });
    }

    if (path[0] === 'finance' && path[1] === 'alerts' && path[2] === 'due' && path.length === 3) {
      return NextResponse.json(await runHireInvoiceDueAlerts(tenantId, session), {
        status: 201
      });
    }

    if (path[0] === 'finance' && path[1] === 'alerts' && path[2] === 'overdue-escalation' && path.length === 3) {
      return NextResponse.json(await runHireInvoiceOverdueEscalation(tenantId, session), {
        status: 201
      });
    }

    if (path[0] === 'invoices' && path[1] && path[2] === 'approve' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await approveHireInvoice(tenantId, path[1], body, session));
    }

    if (path[0] === 'invoices' && path[1] && path[2] === 'dispatch' && path.length === 3) {
      const body = await request.json().catch(() => ({}));
      const origin = request.nextUrl.origin;

      return NextResponse.json(await dispatchHireInvoice(tenantId, path[1], { ...body, origin }, session));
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

    if (path[0] === 'invoices' && path[1] && path[2] === 'lines' && path[3] && path.length === 4) {
      const body = await request.json().catch(() => ({}));
      return NextResponse.json(await updateHireInvoiceLine(tenantId, path[1], path[3], body, session));
    }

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

    if (path[0] === 'onboarding-documents' && path[1] && path[2] === 'verify' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await verifyHireOnboardingDocument(tenantId, path[1], body, session));
    }

    if (path[0] === 'onboarding-cases' && path[1] && path[2] === 'prejoining' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await updateHireOnboardingPrejoining(tenantId, path[1], body, session)
      );
    }

    if (path[0] === 'asset-allocations' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await updateHireAssetAllocation(tenantId, path[1], body, session));
    }

    if (path[0] === 'contracts' && path[1] && path[2] === 'last-working-day' && path.length === 3) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(
        await recordHireContractLastWorkingDay(tenantId, path[1], body, session)
      );
    }

    if (path[0] === 'offboardings' && path[1] && path.length === 2) {
      const body = await request.json().catch(() => ({}));

      return NextResponse.json(await updateHireOffboarding(tenantId, path[1], body, session));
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
