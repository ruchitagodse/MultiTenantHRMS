'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { FormLabel, InfoCard, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate, formatDisplayDateTime } from '@/shared/config/date-display';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';

type Actor = { id: string; user: { displayName: string | null; email: string } } | null;

type ReminderItem = { label: string; remindAt: string; status: string };
type DeferralItem = {
  deferredAt: string;
  previousJoiningDate: string | null;
  newJoiningDate: string;
  remarks: string;
  actorMembershipId: string | null;
};

type OnboardingDocument = {
  id: string;
  documentTypeId: string;
  requirementLevel: string;
  documentRef: string | null;
  originalFileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  documentNumber: string | null;
  version: number;
  verificationStatus: string;
  rejectionRemark: string | null;
  verifiedBy: Actor;
  documentType: {
    id: string;
    name: string;
    validationKind: string | null;
    supportsVersions: boolean;
  };
};

type JoiningRecord = {
  id: string;
  employeeId: string | null;
  joiningDate: string;
  generatedLetterRefs: unknown;
  ndaAcknowledgedAt: string | null;
  policyAcknowledgements: unknown;
  payrollEnrollmentTriggered: boolean;
  clientIssuedEmployeeId: string | null;
  clientIssuedEmail: string | null;
  placementFeeEventId: string | null;
  replacementGuaranteeStartDate: string | null;
  noShowGraceDays: number;
  status: string;
  employee: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
    designation: string | null;
    employmentType: string;
    workMode: string | null;
    joinDate: string | null;
  } | null;
};

type InductionRecord = {
  id: string;
  inductionType: string;
  scheduledAt: string | null;
  attendanceStatus: string;
  feedback: string | null;
  status: string;
};

type AssetAllocationRecord = {
  id: string;
  providedBy: string;
  assetRef: string | null;
  issuedAt: string | null;
  acknowledgedAt: string | null;
  status: string;
  assetAccessType: {
    id: string;
    name: string;
    defaultProvidedBy: string | null;
  };
};

type AssetAccessType = {
  id: string;
  name: string;
  defaultProvidedBy: string | null;
};

type CompletionRecord = {
  id: string;
  mandatoryDocsComplete: boolean;
  joinedComplete: boolean;
  inductionComplete: boolean;
  assetsAcknowledged: boolean;
  managerOrSpocConfirmed: boolean;
  hrClosed: boolean;
  status: string;
};

type OnboardingCase = {
  id: string;
  employeeCategory: string;
  track: 'full' | 'light';
  overallStatus: string;
  createdAt: string;
  startedBy: Actor;
  offer: {
    id: string;
    version: number;
    status: string;
    joiningDate: string | null;
    respondedAt: string | null;
    candidateCompMonthlyInr: string | null;
    candidateAnnualCtcInr: string | null;
    clientBillingRateMonthlyInr: string | null;
  };
  prejoining: {
    id: string;
    confirmedJoiningDate: string | null;
    checklistRef: string | null;
    bgvRequired: boolean;
    bgvVendor: string | null;
    bgvStatus: string;
    bgvTatDays: number | null;
    status: string;
    reminderSchedule: unknown;
    deferralHistory: unknown;
    withdrawnReason: { id: string; value: string; reasonKind: string } | null;
  } | null;
  documents: OnboardingDocument[];
  joining: JoiningRecord | null;
  inductions: InductionRecord[];
  assetAllocations: AssetAllocationRecord[];
  completion: CompletionRecord | null;
  candidateRequisition: {
    id: string;
    candidate: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      positionTitle: string | null;
      currentCity: { city: string; state: string } | null;
    };
    requisition: {
      id: string;
      requisitionCode: string;
      positionTitle: string;
      payrollRelationship: string;
      commercialModel: string;
      derivedEmployeeCategory: string;
      client: { id: string; name: string; code: string };
    };
  };
};

type ActivityEvent = {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actorMembership: Actor;
};

type OnboardingCaseDetail = OnboardingCase & {
  activityEvents: ActivityEvent[];
};

type HireReason = {
  id: string;
  value: string;
  category: string | null;
};

type InductionFormState = {
  inductionType: string;
  scheduledAt: string;
  attendanceStatus: string;
  feedback: string;
  status: string;
};

type AssetFormState = {
  assetAccessTypeId: string;
  providedBy: string;
  assetRef: string;
  issuedAt: string;
  acknowledgedAt: string;
  status: string;
};

type CompletionSnapshot = {
  mandatoryDocsComplete: boolean;
  joinedComplete: boolean;
  inductionComplete: boolean;
  assetsAcknowledged: boolean;
  managerOrSpocConfirmed: boolean;
  hrClosed: boolean;
  status: string;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    cache: init?.cache ?? 'no-store',
    ...init,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? (data as { error: { message: string } }).error.message
        : 'Request failed';
    throw new Error(message);
  }

  return data as T;
};

const humanize = (value: string | null | undefined) => value?.replace(/_/g, ' ') ?? '-';

const normalizeDocumentNumber = (value: string) => value.trim();

const documentNumberRule = (validationKind: string | null | undefined) => {
  if (validationKind === 'pan') {
    return {
      required: true,
      helper: 'Enter PAN in AAAAA9999A format.'
    };
  }

  if (validationKind === 'aadhaar') {
    return {
      required: true,
      helper: 'Enter a 12-digit Aadhaar number.'
    };
  }

  if (validationKind === 'bank') {
    return {
      required: true,
      helper: 'Enter the linked bank reference or account number.'
    };
  }

  return {
    required: false,
    helper: 'Optional for file-only documents.'
  };
};

const classifyDocumentUploadError = (
  message: string | null,
  validationKind: string | null | undefined
) => {
  if (!message) {
    return {
      fieldError: null as string | null,
      bannerMessage: null as string | null
    };
  }

  const normalized = message.toLowerCase();

  if (normalized.includes('document number is required')) {
    return {
      fieldError: 'This document needs its reference number before upload.',
      bannerMessage: 'Complete the required document number and try again.'
    };
  }

  if (validationKind === 'aadhaar' && normalized.includes('aadhaar')) {
    return {
      fieldError: 'Enter a valid 12-digit Aadhaar number, numbers only.',
      bannerMessage: 'Aadhaar format is invalid.'
    };
  }

  if (validationKind === 'pan' && normalized.includes('pan')) {
    return {
      fieldError: 'Enter PAN in AAAAA9999A format.',
      bannerMessage: 'PAN format is invalid.'
    };
  }

  if (validationKind === 'bank' && normalized.includes('bank')) {
    return {
      fieldError: 'Enter a valid bank reference with at least 8 characters.',
      bannerMessage: 'Bank reference format is invalid.'
    };
  }

  return {
    fieldError: null as string | null,
    bannerMessage: message
  };
};

const documentStatusTone = (status: string) => {
  if (status === 'approved') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-900';
  }
  if (status === 'under_verification') {
    return 'border-sky-200 bg-sky-50 text-sky-900';
  }
  if (status === 'submitted') {
    return 'border-amber-200 bg-amber-50 text-amber-900';
  }
  if (status === 'rejected') {
    return 'border-red-200 bg-red-50 text-red-900';
  }
  return 'border-slate-200 bg-slate-50 text-slate-700';
};

const documentStatusSummary = (status: string) => {
  if (status === 'approved') {
    return 'Verified and accepted for onboarding.';
  }
  if (status === 'under_verification') {
    return 'Uploaded and currently being reviewed.';
  }
  if (status === 'submitted') {
    return 'Uploaded and ready to be moved into verification.';
  }
  if (status === 'rejected') {
    return 'Rejected and waiting for corrected resubmission.';
  }
  return 'Waiting for the first upload.';
};

const fieldClass =
  'mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

const fieldErrorClass =
  'mt-2 min-h-11 w-full rounded-lg border border-red-300 bg-red-50/40 px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100';

const getControlClass = (hasError: boolean) => (hasError ? fieldErrorClass : fieldClass);

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-2 text-xs font-medium text-red-600">{message}</p> : null;

const panelClass = 'rounded-2xl border border-slate-200 bg-white p-5';

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

const formatDate = (value: string | null | undefined, includeTime = false) => {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: 'numeric', minute: '2-digit' } : {})
  }).format(date);
};

const formatMoney = (value: string | null | undefined) => {
  if (!value) {
    return '-';
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return '-';
  }
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
    style: 'currency',
    currency: 'INR'
  }).format(amount);
};

const actorLabel = (actor: Actor) => actor?.user.displayName || actor?.user.email || '-';

const trackLabel = (value: string) =>
  value === 'full' ? 'Full onboarding' : value === 'light' ? 'Light handoff' : humanize(value);

const trackClass = (value: string) =>
  value === 'full' ? 'status-pill-brand' : 'status-pill-neutral';

const requiresInductionForCategory = (employeeCategory: string) =>
  employeeCategory === 'internal_on_roll' || employeeCategory === 'managed_on_roll';

const supportsAssetAllocationForCategory = (employeeCategory: string) =>
  employeeCategory !== 'commission_placement';

const deriveCompletionSnapshotFromCase = (selectedCase: OnboardingCase | null): CompletionSnapshot => {
  if (!selectedCase) {
    return {
      mandatoryDocsComplete: false,
      joinedComplete: false,
      inductionComplete: false,
      assetsAcknowledged: false,
      managerOrSpocConfirmed: false,
      hrClosed: false,
      status: 'in_progress'
    };
  }

  const selectedCompletion = selectedCase.completion;
  const inductionApplicable = requiresInductionForCategory(selectedCase.employeeCategory);
  const assetsApplicable = supportsAssetAllocationForCategory(selectedCase.employeeCategory);

  const latestDocuments = new Map<string, OnboardingDocument>();
  for (const document of selectedCase.documents) {
    const previous = latestDocuments.get(document.documentTypeId);
    if (!previous || document.version > previous.version) {
      latestDocuments.set(document.documentTypeId, document);
    }
  }

  const mandatoryDocsComplete =
    selectedCase.track === 'light'
      ? true
      : Array.from(latestDocuments.values())
          .filter((document) => document.requirementLevel === 'mandatory')
          .every((document) => document.verificationStatus === 'approved');
  const joinedComplete = selectedCase.joining?.status === 'joined';
  const inductionComplete = inductionApplicable
    ? ['hr', 'functional', 'compliance'].every((type) =>
        selectedCase.inductions.some(
          (induction) => induction.inductionType === type && induction.status === 'completed'
        )
      )
    : true;
  const assetsAcknowledged = assetsApplicable
    ? selectedCase.assetAllocations.length > 0 &&
      selectedCase.assetAllocations.every(
        (asset) => asset.status === 'acknowledged'
      )
    : true;
  const managerOrSpocConfirmed =
    selectedCase.track === 'light' ? true : (selectedCompletion?.managerOrSpocConfirmed ?? false);
  const hrClosed = selectedCompletion?.hrClosed ?? false;
  const readyForClose =
    mandatoryDocsComplete &&
    joinedComplete &&
    inductionComplete &&
    assetsAcknowledged &&
    managerOrSpocConfirmed;
  const status = hrClosed
    ? 'closed'
    : readyForClose
      ? 'completed'
      : joinedComplete
        ? 'pending_activities'
        : 'in_progress';

  return {
    mandatoryDocsComplete,
    joinedComplete,
    inductionComplete,
    assetsAcknowledged,
    managerOrSpocConfirmed,
    hrClosed,
    status
  };
};

const statusClass = (value: string) =>
  value === 'ready_to_join' || value === 'joined' || value === 'completed'
    ? 'status-pill-success'
    : value === 'deferred'
      ? 'status-pill-warning'
      : value === 'withdrawn'
        ? 'status-pill-danger'
        : 'status-pill-neutral';

const toDateInputValue = (value: string | null | undefined) => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const reminderItems = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (item): item is ReminderItem =>
          typeof item === 'object' && item !== null && 'label' in item && 'remindAt' in item
      )
    : [];

const deferralItems = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (item): item is DeferralItem =>
          typeof item === 'object' && item !== null && 'newJoiningDate' in item && 'remarks' in item
      )
    : [];

const joiningLetterItems = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (item): item is { type: string; generatedAt: string; reference: string } =>
          typeof item === 'object' &&
          item !== null &&
          'type' in item &&
          'generatedAt' in item &&
          'reference' in item
      )
    : [];

const policyItems = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

const activityTitle = (eventType: string) => {
  const labels: Record<string, string> = {
    hire_onboarding_case_started: 'Onboarding started',
    hire_onboarding_joining_date_confirmed: 'Joining date confirmed',
    hire_onboarding_bgv_updated: 'BGV updated',
    hire_onboarding_prejoining_updated: 'Pre-joining updated',
    hire_onboarding_deferred: 'Joining deferred',
    hire_onboarding_withdrawn: 'Candidate withdrawn before joining',
    hire_onboarding_document_submitted: 'Document submitted',
    hire_onboarding_document_approved: 'Document approved',
    hire_onboarding_document_rejected: 'Document rejected',
    hire_onboarding_document_under_verification: 'Document under verification',
    hire_joining_recorded: 'Joining recorded',
    hire_joining_no_show_recorded: 'No show recorded',
    hire_induction_scheduled: 'Induction scheduled',
    hire_induction_completed: 'Induction completed',
    hire_asset_requested: 'Asset requested',
    hire_asset_updated: 'Asset updated',
    hire_asset_acknowledged: 'Asset acknowledged',
    hire_onboarding_completion_evaluated: 'Completion evaluated',
    hire_onboarding_manager_or_spoc_confirmed: 'Manager or SPOC confirmed',
    hire_onboarding_closed: 'Onboarding closed'
  };

  return labels[eventType] ?? humanize(eventType);
};

const metadataText = (metadata: Record<string, unknown> | null, key: string) => {
  const value = metadata?.[key];
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
};

const activitySummary = (event: ActivityEvent) => {
  const actor = actorLabel(event.actorMembership);
  const when = formatDate(event.createdAt, true);

  if (event.eventType === 'hire_onboarding_joining_date_confirmed') {
    return `Joining date set to ${formatDate(metadataText(event.metadata, 'confirmedJoiningDate'))} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_bgv_updated') {
    const status = humanize(metadataText(event.metadata, 'bgvStatus'));
    const vendor = metadataText(event.metadata, 'bgvVendor');
    return `${status}${vendor ? ` via ${vendor}` : ''} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_deferred') {
    return `Joining moved to ${formatDate(metadataText(event.metadata, 'newJoiningDate'))} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_withdrawn') {
    return `${metadataText(event.metadata, 'withdrawnReason') ?? 'Withdrawal reason recorded'} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_case_started') {
    return `Case opened by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_document_submitted') {
    return `${metadataText(event.metadata, 'documentType') ?? 'Document'} V${metadataText(event.metadata, 'version') ?? '1'} submitted by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_document_approved') {
    return `${metadataText(event.metadata, 'documentType') ?? 'Document'} V${metadataText(event.metadata, 'version') ?? '1'} approved by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_document_rejected') {
    const remark = metadataText(event.metadata, 'rejectionRemark');
    return `${metadataText(event.metadata, 'documentType') ?? 'Document'} V${metadataText(event.metadata, 'version') ?? '1'} rejected by ${actor} on ${when}.${remark ? ` Remark: ${remark}.` : ''}`;
  }

  if (event.eventType === 'hire_onboarding_document_under_verification') {
    return `${metadataText(event.metadata, 'documentType') ?? 'Document'} V${metadataText(event.metadata, 'version') ?? '1'} moved to verification by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_joining_recorded') {
    return `Joining recorded for ${formatDate(metadataText(event.metadata, 'joiningDate'))} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_joining_no_show_recorded') {
    const payrollVoided = metadataText(event.metadata, 'voidedPayrollEnrollmentTriggered') === 'true';
    const placementFeeVoided = metadataText(event.metadata, 'voidedPlacementFeeEventId');
    const guaranteeVoided = metadataText(event.metadata, 'voidedReplacementGuaranteeStartDate');
    const routedStatus = humanize(metadataText(event.metadata, 'routedOverallStatus'));
    const reversals = [
      payrollVoided ? 'payroll trigger reversed' : null,
      placementFeeVoided ? 'placement fee marker cleared' : null,
      guaranteeVoided ? 'guarantee clock cleared' : null
    ].filter((value): value is string => Boolean(value));

    return `No show recorded by ${actor} on ${when}.${reversals.length > 0 ? ` ${reversals.join(', ')}.` : ''}${routedStatus && routedStatus !== '-' ? ` Case routed to ${routedStatus}.` : ''}`;
  }

  if (event.eventType === 'hire_induction_scheduled') {
    return `${humanize(metadataText(event.metadata, 'inductionType'))} induction set as ${humanize(metadataText(event.metadata, 'status'))} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_induction_completed') {
    return `${humanize(metadataText(event.metadata, 'inductionType'))} induction completed by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_asset_requested') {
    return `${metadataText(event.metadata, 'assetAccessType') ?? 'Asset'} requested with ${humanize(metadataText(event.metadata, 'providedBy'))} ownership by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_asset_updated') {
    return `${metadataText(event.metadata, 'assetAccessType') ?? 'Asset'} moved to ${humanize(metadataText(event.metadata, 'status'))} by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_asset_acknowledged') {
    return `${metadataText(event.metadata, 'assetAccessType') ?? 'Asset'} acknowledged by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_completion_evaluated') {
    return `Completion gate evaluated by ${actor} on ${when}. Status: ${humanize(metadataText(event.metadata, 'status'))}.`;
  }

  if (event.eventType === 'hire_onboarding_manager_or_spoc_confirmed') {
    return `Manager or SPOC confirmation recorded by ${actor} on ${when}.`;
  }

  if (event.eventType === 'hire_onboarding_closed') {
    return `Onboarding closed by ${actor} on ${when}.`;
  }

  return `${activityTitle(event.eventType)} by ${actor} on ${when}.`;
};

const emptyPrejoiningForm = {
  confirmedJoiningDate: '',
  bgvStatus: 'pending',
  bgvVendor: '',
  bgvTatDays: '',
  remarks: ''
};

const emptyDeferralForm = {
  newJoiningDate: '',
  remarks: ''
};

const emptyWithdrawForm = {
  withdrawnReasonId: '',
  remarks: ''
};

const emptyDocumentForm = {
  documentTypeId: '',
  documentNumber: '',
  file: null as File | null
};

const emptyJoiningForm = {
  joiningDate: '',
  ndaAccepted: false,
  policyAcknowledgementsText: '',
  clientIssuedEmployeeId: '',
  clientIssuedEmail: '',
  remarks: ''
};

const emptyInductionForm: InductionFormState = {
  inductionType: 'hr',
  scheduledAt: '',
  attendanceStatus: 'pending',
  feedback: '',
  status: 'pending'
};

const emptyAssetForm: AssetFormState = {
  assetAccessTypeId: '',
  providedBy: 'agency',
  assetRef: '',
  issuedAt: '',
  acknowledgedAt: '',
  status: 'requested'
};

const emptyNoShowForm = {
  remarks: '',
  eventDate: ''
};

const emptyDocumentRejectForm = {
  documentId: '',
  documentName: '',
  remark: ''
};

export function HireOnboardingManager() {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatDate = (value: string | null | undefined, includeTime = false) => {
    if (!value) return '-';
    return includeTime
      ? formatDisplayDateTime(value, '-', tenantDateTimeSettings)
      : formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const [cases, setCases] = useState<OnboardingCase[]>([]);
  const [withdrawalReasons, setWithdrawalReasons] = useState<HireReason[]>([]);
  const [assetAccessTypes, setAssetAccessTypes] = useState<AssetAccessType[]>([]);
  const [search, setSearch] = useState('');
  const [track, setTrack] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [selectedCase, setSelectedCase] = useState<OnboardingCaseDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'prejoining' | 'documents' | 'joining' | 'inductions' | 'assets' | 'completion' | 'activity'>('overview');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<'prejoining' | 'defer' | 'withdraw' | 'document-upload' | 'joining' | 'no-show' | 'induction' | 'asset' | 'completion-evaluate' | 'completion-confirm' | 'completion-close' | `verify:${string}` | `asset:${string}` | null>(null);
  const [prejoiningForm, setPrejoiningForm] = useState(emptyPrejoiningForm);
  const [deferralForm, setDeferralForm] = useState(emptyDeferralForm);
  const [withdrawForm, setWithdrawForm] = useState(emptyWithdrawForm);
  const [documentForm, setDocumentForm] = useState(emptyDocumentForm);
  const [documentRejectForm, setDocumentRejectForm] = useState(emptyDocumentRejectForm);
  const [documentToast, setDocumentToast] = useState<string | null>(null);
  const [joiningForm, setJoiningForm] = useState(emptyJoiningForm);
  const [inductionForm, setInductionForm] = useState<InductionFormState>(emptyInductionForm);
  const [assetForm, setAssetForm] = useState<AssetFormState>(emptyAssetForm);
  const [noShowForm, setNoShowForm] = useState(emptyNoShowForm);
  const [pending, startTransition] = useTransition();

  const updateJoiningFormValue = (field: keyof typeof emptyJoiningForm, value: string | boolean) => {
    setJoiningForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const loadCases = (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    startTransition(async () => {
      try {
        const params = new URLSearchParams();
        if (search.trim()) {
          params.set('search', search.trim());
        }
        if (track) {
          params.set('track', track);
        }
        if (status) {
          params.set('status', status);
        }
        const response = await requestJson<{ onboardingCases: OnboardingCase[] }>(
          '/api/v1/hire/onboarding-cases' + (params.size ? `?${params.toString()}` : '')
        );
        setCases(response.onboardingCases);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load onboarding cases');
      } finally {
        if (showSpinner) {
          setLoading(false);
        }
      }
    });
  };

  const loadReferenceData = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{
          withdrawalReasons: HireReason[];
          assetAccessTypes: AssetAccessType[];
        }>(
          '/api/v1/hire/onboarding/reference-data'
        );
        setWithdrawalReasons(response.withdrawalReasons);
        setAssetAccessTypes(response.assetAccessTypes);
      } catch {
        setWithdrawalReasons([]);
        setAssetAccessTypes([]);
      }
    });
  };

  const hydrateForms = (detail: OnboardingCaseDetail) => {
    setPrejoiningForm({
      confirmedJoiningDate: toDateInputValue(
        detail.prejoining?.confirmedJoiningDate ?? detail.offer.joiningDate
      ),
      bgvStatus: detail.prejoining?.bgvStatus ?? (detail.prejoining?.bgvRequired ? 'pending' : 'not_required'),
      bgvVendor: detail.prejoining?.bgvVendor ?? '',
      bgvTatDays:
        detail.prejoining?.bgvTatDays !== null && detail.prejoining?.bgvTatDays !== undefined
          ? String(detail.prejoining.bgvTatDays)
          : '',
      remarks: ''
    });
    setDeferralForm({
      newJoiningDate: '',
      remarks: ''
    });
    setWithdrawForm({
      withdrawnReasonId: detail.prejoining?.withdrawnReason?.id ?? '',
      remarks: ''
    });
    setDocumentForm({
      documentTypeId: detail.documents[0]?.documentTypeId ?? '',
      documentNumber: '',
      file: null
    });
    setJoiningForm({
      joiningDate: toDateInputValue(
        detail.joining?.joiningDate ??
          detail.prejoining?.confirmedJoiningDate ??
          detail.offer.joiningDate
      ),
      ndaAccepted: Boolean(detail.joining?.ndaAcknowledgedAt),
      policyAcknowledgementsText: policyItems(detail.joining?.policyAcknowledgements).join(', '),
      clientIssuedEmployeeId: detail.joining?.clientIssuedEmployeeId ?? '',
      clientIssuedEmail: detail.joining?.clientIssuedEmail ?? '',
      remarks: ''
    });
    setNoShowForm({
      remarks: '',
      eventDate: ''
    });
    setInductionForm({
      ...emptyInductionForm,
      inductionType: detail.inductions[0]?.inductionType ?? 'hr'
    });
    setAssetForm({
      ...emptyAssetForm,
      assetAccessTypeId: detail.assetAllocations[0]?.assetAccessType.id ?? ''
    });
  };

  const loadCaseDetail = async (onboardingCaseId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const detail = await requestJson<OnboardingCaseDetail>(
        `/api/v1/hire/onboarding-cases/${onboardingCaseId}`
      );
      setSelectedCase(detail);
      hydrateForms(detail);
    } catch (loadError) {
      setDetailError(loadError instanceof Error ? loadError.message : 'Unable to load onboarding case');
      setSelectedCase(null);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    loadCases(true);
    loadReferenceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const full = cases.filter((item) => item.track === 'full').length;
    const light = cases.filter((item) => item.track === 'light').length;
    const ready = cases.filter((item) => item.overallStatus === 'ready_to_join').length;
    return { full, light, ready };
  }, [cases]);

  const openDrawer = async (onboardingCaseId: string) => {
    setDrawerOpen(true);
    setSelectedCaseId(onboardingCaseId);
    setActiveTab('overview');
    setFormErrors({});
    await loadCaseDetail(onboardingCaseId);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setSelectedCaseId(null);
    setSelectedCase(null);
    setDetailError(null);
    setFormErrors({});
    setActionLoading(null);
    setDocumentRejectForm(emptyDocumentRejectForm);
    setDocumentToast(null);
  };

  const refreshAfterAction = async (onboardingCaseId: string) => {
    await loadCaseDetail(onboardingCaseId);
    loadCases(false);
  };

  const savePrejoining = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};

    if (!prejoiningForm.confirmedJoiningDate) {
      nextErrors.confirmedJoiningDate = 'Confirmed joining date is required.';
    }

    if (!prejoiningForm.bgvStatus) {
      nextErrors.bgvStatus = 'BGV status is required.';
    }

    if (prejoiningForm.bgvTatDays !== '') {
      const tatVal = Number(prejoiningForm.bgvTatDays);
      if (isNaN(tatVal) || tatVal < 0 || !Number.isInteger(tatVal)) {
        nextErrors.bgvTatDays = 'BGV TAT days must be a non-negative integer.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('prejoining');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(
        `/api/v1/hire/onboarding-cases/${selectedCaseId}/prejoining`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            confirmedJoiningDate: prejoiningForm.confirmedJoiningDate || null,
            bgvStatus: prejoiningForm.bgvStatus,
            bgvVendor: prejoiningForm.bgvVendor || null,
            bgvTatDays: prejoiningForm.bgvTatDays ? Number(prejoiningForm.bgvTatDays) : null,
            remarks: prejoiningForm.remarks || null
          })
        }
      );
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to update pre-joining';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const deferCase = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!deferralForm.newJoiningDate) {
      nextErrors.newJoiningDate = 'New joining date is required.';
    }
    if (!deferralForm.remarks?.trim()) {
      nextErrors.remarks = 'Remarks are required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('defer');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(
        `/api/v1/hire/onboarding-cases/${selectedCaseId}/defer`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(deferralForm)
        }
      );
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to defer onboarding case';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const withdrawCase = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!withdrawForm.withdrawnReasonId) {
      nextErrors.withdrawnReasonId = 'Withdrawal reason is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('withdraw');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(
        `/api/v1/hire/onboarding-cases/${selectedCaseId}/withdraw`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(withdrawForm)
        }
      );
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to withdraw onboarding case';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const uploadDocument = async () => {
    if (!selectedCaseId || !documentForm.documentTypeId || !documentForm.file) {
      return;
    }

    setActionLoading('document-upload');
    setDetailError(null);
    setDocumentToast(null);
    try {
      const formData = new FormData();
      formData.set('documentTypeId', documentForm.documentTypeId);
      formData.set('file', documentForm.file);
      if (documentForm.documentNumber.trim()) {
        formData.set('documentNumber', documentForm.documentNumber.trim());
      }

      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/documents`, {
        method: 'POST',
        body: formData
      });

      setDocumentForm({
        documentTypeId: documentForm.documentTypeId,
        documentNumber: '',
        file: null
      });
      setDocumentToast('Document uploaded successfully. Move it to verification or approve it after review.');
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      setDetailError(saveError instanceof Error ? saveError.message : 'Unable to upload document');
    } finally {
      setActionLoading(null);
    }
  };

  const verifyDocument = async (documentId: string, decision: 'approved' | 'rejected' | 'under_verification', rejectionRemark?: string | null) => {
    setActionLoading(`verify:${documentId}`);
    setDetailError(null);
    setDocumentToast(null);
    try {
      await requestJson(`/api/v1/hire/onboarding-documents/${documentId}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          rejectionRemark: rejectionRemark ?? null
        })
      });
      if (selectedCaseId) {
        setDocumentToast(
          decision === 'approved'
            ? 'Document approved.'
            : decision === 'rejected'
              ? 'Document rejected and sent back for correction.'
              : 'Document moved into verification.'
        );
        await refreshAfterAction(selectedCaseId);
      }
    } catch (saveError) {
      setDetailError(saveError instanceof Error ? saveError.message : 'Unable to update document verification');
    } finally {
      setActionLoading(null);
    }
  };

  const openDocumentRejectDialog = (documentId: string, documentName: string) => {
    setDocumentRejectForm({
      documentId,
      documentName,
      remark: ''
    });
  };

  const closeDocumentRejectDialog = () => {
    if (actionLoading === `verify:${documentRejectForm.documentId}`) {
      return;
    }
    setDocumentRejectForm(emptyDocumentRejectForm);
  };

  const submitDocumentReject = async () => {
    if (!documentRejectForm.documentId || !documentRejectForm.remark.trim()) {
      return;
    }

    await verifyDocument(
      documentRejectForm.documentId,
      'rejected',
      documentRejectForm.remark.trim()
    );
    setDocumentRejectForm(emptyDocumentRejectForm);
  };

  const saveJoining = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!joiningForm.joiningDate) {
      nextErrors.joiningDate = 'Joining date is required.';
    }
    if (!joiningForm.clientIssuedEmail) {
      nextErrors.clientIssuedEmail = 'Client-issued email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(joiningForm.clientIssuedEmail.trim())) {
      nextErrors.clientIssuedEmail = 'Enter a valid email address.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('joining');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/joining`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          joiningDate: joiningForm.joiningDate,
          ndaAccepted: joiningForm.ndaAccepted,
          policyAcknowledgements: joiningForm.policyAcknowledgementsText
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          clientIssuedEmployeeId: joiningForm.clientIssuedEmployeeId || null,
          clientIssuedEmail: joiningForm.clientIssuedEmail || null,
          remarks: joiningForm.remarks || null
        })
      });
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to record joining';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const saveNoShow = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!noShowForm.eventDate) {
      nextErrors.eventDate = 'Event date is required.';
    }
    if (!noShowForm.remarks?.trim()) {
      nextErrors.remarks = 'Remarks/reason is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('no-show');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/no-show`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remarks: noShowForm.remarks,
          eventDate: noShowForm.eventDate || null
        })
      });
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to record no show';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const saveInduction = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!inductionForm.inductionType) {
      nextErrors.inductionType = 'Induction type is required.';
    }
    if (!inductionForm.scheduledAt) {
      nextErrors.scheduledAt = 'Scheduled date and time is required.';
    }
    if (!inductionForm.status) {
      nextErrors.status = 'Status is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('induction');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/inductions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inductionType: inductionForm.inductionType,
          scheduledAt: inductionForm.scheduledAt || null,
          attendanceStatus: inductionForm.attendanceStatus,
          feedback: inductionForm.feedback || null,
          status: inductionForm.status
        })
      });
      setInductionForm((current) => ({ ...current, feedback: '' }));
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to save induction';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const createAssetAllocation = async () => {
    if (!selectedCaseId) {
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!assetForm.assetAccessTypeId) {
      nextErrors.assetAccessTypeId = 'Asset/Access type is required.';
    }
    if (!assetForm.providedBy) {
      nextErrors.providedBy = 'Provider is required.';
    }
    if (!assetForm.status) {
      nextErrors.status = 'Status is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setActionLoading('asset');
    setDetailError(null);
    setFormErrors({});
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetAccessTypeId: assetForm.assetAccessTypeId,
          providedBy: assetForm.providedBy,
          assetRef: assetForm.assetRef || null,
          issuedAt: assetForm.issuedAt || null,
          acknowledgedAt: assetForm.acknowledgedAt || null,
          status: assetForm.status
        })
      });
      setAssetForm((current) => ({
        ...emptyAssetForm,
        assetAccessTypeId: current.assetAccessTypeId
      }));
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to add asset allocation';
      const match = message.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (match) {
        const [, field, errMessage] = match;
        setFormErrors({ [field]: errMessage });
      } else {
        setDetailError(message);
      }
    } finally {
      setActionLoading(null);
    }
  };

  const updateAssetStatus = async (
    allocationId: string,
    payload: {
      status?: AssetFormState['status'];
      issuedAt?: string | null;
      acknowledgedAt?: string | null;
      providedBy?: AssetFormState['providedBy'];
    }
  ) => {
    setActionLoading(`asset:${allocationId}`);
    setDetailError(null);
    try {
      await requestJson(`/api/v1/hire/asset-allocations/${allocationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (selectedCaseId) {
        await refreshAfterAction(selectedCaseId);
      }
    } catch (saveError) {
      setDetailError(saveError instanceof Error ? saveError.message : 'Unable to update asset allocation');
    } finally {
      setActionLoading(null);
    }
  };

  const evaluateCompletion = async () => {
    if (!selectedCaseId) {
      return;
    }
    setActionLoading('completion-evaluate');
    setDetailError(null);
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/completion/evaluate`, {
        method: 'POST'
      });
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      setDetailError(saveError instanceof Error ? saveError.message : 'Unable to evaluate completion');
    } finally {
      setActionLoading(null);
    }
  };

  const confirmCompletion = async () => {
    if (!selectedCaseId) {
      return;
    }
    setActionLoading('completion-confirm');
    setDetailError(null);
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/completion/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks: null })
      });
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      setDetailError(saveError instanceof Error ? saveError.message : 'Unable to confirm manager or SPOC step');
    } finally {
      setActionLoading(null);
    }
  };

  const closeCompletion = async () => {
    if (!selectedCaseId) {
      return;
    }
    setActionLoading('completion-close');
    setDetailError(null);
    try {
      await requestJson(`/api/v1/hire/onboarding-cases/${selectedCaseId}/completion/close`, {
        method: 'POST'
      });
      await refreshAfterAction(selectedCaseId);
    } catch (saveError) {
      setDetailError(saveError instanceof Error ? saveError.message : 'Unable to close onboarding');
    } finally {
      setActionLoading(null);
    }
  };

  const selectedReminders = reminderItems(selectedCase?.prejoining?.reminderSchedule);
  const selectedDeferrals = deferralItems(selectedCase?.prejoining?.deferralHistory);
  const selectedLetters = joiningLetterItems(selectedCase?.joining?.generatedLetterRefs);
  const selectedInductions = selectedCase?.inductions ?? [];
  const selectedAssets = selectedCase?.assetAllocations ?? [];
  const inductionApplicable = selectedCase ? requiresInductionForCategory(selectedCase.employeeCategory) : true;
  const assetsApplicable = selectedCase ? supportsAssetAllocationForCategory(selectedCase.employeeCategory) : true;
  const selectedCompletionSnapshot = deriveCompletionSnapshotFromCase(selectedCase ?? null);
  const latestDocuments = useMemo(() => {
    if (!selectedCase) {
      return [] as OnboardingDocument[];
    }

    const grouped = new Map<string, OnboardingDocument>();
    for (const document of selectedCase.documents) {
      const existing = grouped.get(document.documentTypeId);
      if (!existing || document.version > existing.version) {
        grouped.set(document.documentTypeId, document);
      }
    }

    return Array.from(grouped.values()).sort((left, right) =>
      left.documentType.name.localeCompare(right.documentType.name)
    );
  }, [selectedCase]);
  const documentGroups = useMemo(() => {
    if (!selectedCase) {
      return [] as Array<{ latest: OnboardingDocument; versions: OnboardingDocument[] }>;
    }

    const grouped = new Map<string, OnboardingDocument[]>();
    for (const document of selectedCase.documents) {
      const versions = grouped.get(document.documentTypeId) ?? [];
      versions.push(document);
      grouped.set(document.documentTypeId, versions);
    }

    return Array.from(grouped.values())
      .map((versions) => ({
        latest: versions.slice().sort((left, right) => right.version - left.version)[0],
        versions: versions.slice().sort((left, right) => right.version - left.version)
      }))
      .sort((left, right) => left.latest.documentType.name.localeCompare(right.latest.documentType.name));
  }, [selectedCase]);
  const requiredDocumentGroups = documentGroups.filter(
    (group) => group.latest.requirementLevel === 'mandatory' || group.latest.requirementLevel === 'per_client'
  );
  const pendingRequiredDocumentGroups = requiredDocumentGroups.filter(
    (group) => group.latest.verificationStatus !== 'approved'
  );
  const selectedDocumentMeta = latestDocuments.find(
    (document) => document.documentTypeId === documentForm.documentTypeId
  );
  const selectedDocumentRule = documentNumberRule(selectedDocumentMeta?.documentType.validationKind);
  const normalizedDocumentNumber = normalizeDocumentNumber(documentForm.documentNumber);
  const documentUploadErrorState = classifyDocumentUploadError(
    activeTab === 'documents' ? detailError : null,
    selectedDocumentMeta?.documentType.validationKind
  );
  const documentNumberInlineError =
    selectedDocumentRule.required && !normalizedDocumentNumber
      ? `${selectedDocumentMeta?.documentType.name ?? 'Document'} number is required before upload.`
      : documentUploadErrorState.fieldError
        ? documentUploadErrorState.fieldError
      : null;
  const completionChecklist = [
    {
      label: 'Mandatory documents approved',
      done: selectedCompletionSnapshot.mandatoryDocsComplete,
      applicable: selectedCase?.track !== 'light'
    },
    {
      label: 'Joining recorded',
      done: selectedCompletionSnapshot.joinedComplete,
      applicable: true
    },
    {
      label: 'Induction complete',
      done: selectedCompletionSnapshot.inductionComplete,
      applicable: inductionApplicable
    },
    {
      label: 'Assets allocated',
      done: selectedCompletionSnapshot.assetsAcknowledged,
      applicable: assetsApplicable
    },
    {
      label: 'Manager / SPOC confirmed',
      done: selectedCompletionSnapshot.managerOrSpocConfirmed,
      applicable: selectedCase?.track === 'full'
    },
    {
      label: 'HR closed',
      done: selectedCompletionSnapshot.hrClosed,
      applicable: true
    }
  ];
  const completionBlockers = completionChecklist
    .filter((item) => item.applicable && !item.done)
    .map((item) => {
      switch (item.label) {
        case 'Mandatory documents approved':
          return 'Mandatory documents are still pending approval';
        case 'Joining recorded':
          return 'Joining is not recorded yet';
        case 'Induction complete':
          return 'Required induction is not complete yet';
        case 'Assets allocated':
          return 'Assets or access are not fully allocated';
        case 'Manager / SPOC confirmed':
          return 'Manager or SPOC confirmation is still pending';
        case 'HR closed':
          return 'HR closure has not been recorded yet';
        default:
          return item.label;
      }
    });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Cases" value={cases.length} hint="Accepted offers handed to onboarding." />
        <StatCard label="Full track" value={stats.full} hint="Our payroll cases needing full onboarding." tone="brand" />
        <StatCard label="Light track" value={stats.light} hint="Client payroll placement handoffs." tone="neutral" />
      </div>

      <SectionCard
        title="Onboarding"
        actions={
          <button type="button" onClick={() => { loadCases(true); }} className="btn-secondary" disabled={loading || pending}>
            Refresh
          </button>
        }
      >
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:p-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm text-[color:var(--text-muted)]">
              <FormLabel>Search</FormLabel>
              <input
                value={search}
                onChange={(event) => { setSearch(event.target.value); }}
                placeholder="Candidate, requisition, client"
                className={fieldClass}
              />
            </label>
            <label className="text-sm text-[color:var(--text-muted)]">
              <FormLabel>Track</FormLabel>
              <select value={track} onChange={(event) => { setTrack(event.target.value); }} className={fieldClass}>
                <option value="">All tracks</option>
                <option value="full">Full onboarding</option>
                <option value="light">Light handoff</option>
              </select>
            </label>
            <label className="text-sm text-[color:var(--text-muted)]">
              <FormLabel>Status</FormLabel>
              <select value={status} onChange={(event) => { setStatus(event.target.value); }} className={fieldClass}>
                <option value="">All statuses</option>
                <option value="initiated">Initiated</option>
                <option value="pre_joining">Pre joining</option>
                <option value="ready_to_join">Ready to join</option>
                <option value="deferred">Deferred</option>
                <option value="withdrawn">Withdrawn</option>
              </select>
            </label>
            <div className="flex items-end gap-3">
              <button type="button" onClick={() => { loadCases(true); }} className="btn-primary" disabled={loading || pending}>
                Apply
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTrack('');
                  setStatus('');
                  setTimeout(() => { loadCases(true); }, 0);
                }}
                className="btn-secondary"
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {error ? (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-sm animate-fadeIn">
            <div className="flex items-center gap-3">
              <svg className="h-5 w-5 text-red-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="font-semibold">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => { setError(null); }}
              className="ml-3 shrink-0 rounded-lg p-1 text-red-500 hover:bg-red-100 hover:text-red-700 transition"
              aria-label="Dismiss error"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        ) : null}

        <div className="table-shell mt-5 overflow-x-auto">
          <div className="table-grid-header sticky top-0 z-10 bg-white lg:grid-cols-[1.15fr_1.05fr_0.85fr_0.95fr_7rem]">
            <span>Candidate</span>
            <span>Requisition</span>
            <span>Track</span>
            <span>Pre-joining</span>
            <span>Action</span>
          </div>
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="table-grid-row lg:grid-cols-[1.15fr_1.05fr_0.85fr_0.95fr_7rem]">
                <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-44 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
              </div>
            ))
          ) : cases.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No onboarding cases yet. Accept an offer to create the first case.
            </div>
          ) : (
            cases.map((item) => (
              <div key={item.id} className="table-grid-row items-start lg:grid-cols-[1.15fr_1.05fr_0.85fr_0.95fr_7rem]">
                <div>
                  <p className="font-semibold text-slate-900">{item.candidateRequisition.candidate.fullName}</p>
                  <p className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                    {[item.candidateRequisition.candidate.email, item.candidateRequisition.candidate.phone]
                      .filter(Boolean)
                      .join(' / ') || 'No contact'}
                  </p>
                  <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                    Started by {actorLabel(item.startedBy)}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{item.candidateRequisition.requisition.requisitionCode}</p>
                  <p className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                    {item.candidateRequisition.requisition.positionTitle}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-slate-600">
                    {item.candidateRequisition.requisition.client.name}
                  </p>
                </div>
                <div className="space-y-2">
                  <span className={trackClass(item.track)}>{trackLabel(item.track)}</span>
                  <p className="text-xs text-[color:var(--text-muted)]">{humanize(item.employeeCategory)}</p>
                  <span className={statusClass(item.overallStatus)}>{humanize(item.overallStatus)}</span>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">
                  <p>
                    <span className="font-semibold text-slate-700">Joining:</span>{' '}
                    {formatDate(
                      item.joining?.joiningDate ??
                        item.prejoining?.confirmedJoiningDate ??
                        item.offer.joiningDate
                    )}
                  </p>
                  <p className="mt-1">
                    <span className="font-semibold text-slate-700">BGV:</span>{' '}
                    {humanize(item.prejoining?.bgvStatus)}
                  </p>
                  <p className="mt-1">
                    <span className="font-semibold text-slate-700">Offer:</span> V{item.offer.version}
                  </p>
                </div>
                <div>
                  <button type="button" onClick={() => openDrawer(item.id)} className="btn-secondary w-full">
                    View
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button type="button" aria-label="Close onboarding drawer" className="app-drawer-backdrop" onClick={closeDrawer} />
          <aside className="app-drawer-panel max-w-4xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Onboarding</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {selectedCase?.candidateRequisition.candidate.fullName ?? 'Onboarding case'}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {selectedCase
                    ? `${selectedCase.candidateRequisition.requisition.requisitionCode} / ${selectedCase.candidateRequisition.requisition.positionTitle}`
                    : 'Loading case details'}
                </p>
              </div>
              <button type="button" onClick={closeDrawer} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            {detailError && (!drawerOpen || activeTab !== 'documents' || documentUploadErrorState.bannerMessage) ? (
              <div className="mt-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-sm animate-fadeIn">
                <div className="flex items-center gap-3">
                  <svg className="h-5 w-5 text-red-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="font-semibold">
                    {activeTab === 'documents' ? documentUploadErrorState.bannerMessage ?? detailError : detailError}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => { setDetailError(null); }}
                  className="ml-3 shrink-0 rounded-lg p-1 text-red-500 hover:bg-red-100 hover:text-red-700 transition"
                  aria-label="Dismiss error"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ) : null}

            {detailLoading && !selectedCase ? (
              <div className="mt-8 flex items-center gap-3 text-sm text-[color:var(--text-muted)]">
                <InlineSpinner />
                Loading onboarding case...
              </div>
            ) : null}

            {selectedCase ? (
              <>
                <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={trackClass(selectedCase.track)}>{trackLabel(selectedCase.track)}</span>
                    <span className={statusClass(selectedCase.overallStatus)}>{humanize(selectedCase.overallStatus)}</span>
                    <span className="status-pill-neutral">{selectedCase.candidateRequisition.requisition.client.name}</span>
                  </div>
                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                    {[selectedCase.candidateRequisition.candidate.email, selectedCase.candidateRequisition.candidate.phone]
                      .filter(Boolean)
                      .join(' / ') || 'No contact'}
                  </p>
                  {selectedCase.joining?.status === 'no_show' ? (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      Joining was marked as no show. Downstream joining effects were reversed and this case has been routed back to deferred follow-up.
                    </div>
                  ) : null}
                </div>

                <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Onboarding details">
                  {[
                    { value: 'overview', label: 'Overview' },
                    { value: 'prejoining', label: 'Pre-joining' },
                    { value: 'documents', label: 'Documents' },
                    { value: 'joining', label: 'Joining' },
                    { value: 'inductions', label: 'Inductions' },
                    { value: 'assets', label: 'Assets & access' },
                    { value: 'completion', label: 'Completion' },
                    { value: 'activity', label: 'Activity log' }
                  ].map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.value}
                      onClick={() => {
                        setActiveTab(tab.value as typeof activeTab);
                        setFormErrors({});
                        setDetailError(null);
                      }}
                      className={`tab-button ${activeTab === tab.value ? 'tab-button-active' : ''}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {activeTab === 'overview' ? (
                  <div className="mt-6 space-y-5">
                    <div className="grid gap-4 md:grid-cols-2">
                      <InfoCard label="Candidate">
                        <p><span className="font-semibold text-slate-900">Name:</span> {selectedCase.candidateRequisition.candidate.fullName}</p>
                        <p><span className="font-semibold text-slate-900">Position:</span> {selectedCase.candidateRequisition.candidate.positionTitle || selectedCase.candidateRequisition.requisition.positionTitle}</p>
                        <p><span className="font-semibold text-slate-900">City:</span> {selectedCase.candidateRequisition.candidate.currentCity ? `${selectedCase.candidateRequisition.candidate.currentCity.city}, ${selectedCase.candidateRequisition.candidate.currentCity.state}` : '-'}</p>
                        <p><span className="font-semibold text-slate-900">Employee category:</span> {humanize(selectedCase.employeeCategory)}</p>
                      </InfoCard>
                      <InfoCard label="Requisition">
                        <p><span className="font-semibold text-slate-900">Requirement:</span> {selectedCase.candidateRequisition.requisition.requisitionCode}</p>
                        <p><span className="font-semibold text-slate-900">Client:</span> {selectedCase.candidateRequisition.requisition.client.name}</p>
                        <p><span className="font-semibold text-slate-900">Commercial model:</span> {humanize(selectedCase.candidateRequisition.requisition.commercialModel)}</p>
                        <p><span className="font-semibold text-slate-900">Payroll:</span> {humanize(selectedCase.candidateRequisition.requisition.payrollRelationship)}</p>
                      </InfoCard>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <InfoCard label="Offer">
                        <p><span className="font-semibold text-slate-900">Version:</span> V{selectedCase.offer.version}</p>
                        <p><span className="font-semibold text-slate-900">Accepted:</span> {formatDate(selectedCase.offer.respondedAt)}</p>
                        <p><span className="font-semibold text-slate-900">Candidate comp:</span> {formatMoney(selectedCase.offer.candidateCompMonthlyInr)}</p>
                        <p><span className="font-semibold text-slate-900">Client billing:</span> {formatMoney(selectedCase.offer.clientBillingRateMonthlyInr)}</p>
                      </InfoCard>
                      <InfoCard label="Pre-joining">
                        <p><span className="font-semibold text-slate-900">Joining date:</span> {formatDate(selectedCase.prejoining?.confirmedJoiningDate ?? selectedCase.offer.joiningDate)}</p>
                        <p><span className="font-semibold text-slate-900">BGV status:</span> {humanize(selectedCase.prejoining?.bgvStatus)}</p>
                        <p><span className="font-semibold text-slate-900">BGV vendor:</span> {selectedCase.prejoining?.bgvVendor || '-'}</p>
                        <p><span className="font-semibold text-slate-900">Checklist ref:</span> {selectedCase.prejoining?.checklistRef || '-'}</p>
                      </InfoCard>
                    </div>
                  </div>
                ) : null}

                {activeTab === 'prejoining' ? (
                  <div className="mt-6 space-y-5">
                    <section className={panelClass}>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="section-label">Pre-joining</p>
                          <h3 className="mt-2 text-xl font-semibold text-slate-900">Confirm joining and BGV</h3>
                        </div>
                        {actionLoading === 'prejoining' ? <InlineSpinner /> : null}
                      </div>
                      <div className="mt-5 grid gap-4 md:grid-cols-2">
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>Confirmed joining date</FormLabel>
                          <FormattedDateInput
                            value={prejoiningForm.confirmedJoiningDate}
                            onChange={(event) =>
                              { setPrejoiningForm({ ...prejoiningForm, confirmedJoiningDate: event.target.value }); }
                            }
                            className={getControlClass(Boolean(formErrors.confirmedJoiningDate))}
                          />
                          <FieldError message={formErrors.confirmedJoiningDate} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>BGV status</FormLabel>
                          <select
                            value={prejoiningForm.bgvStatus}
                            onChange={(event) => { setPrejoiningForm({ ...prejoiningForm, bgvStatus: event.target.value }); }}
                            className={getControlClass(Boolean(formErrors.bgvStatus))}
                          >
                            <option value="not_required">Not required</option>
                            <option value="pending">Pending</option>
                            <option value="in_progress">In progress</option>
                            <option value="cleared">Cleared</option>
                            <option value="failed">Failed</option>
                          </select>
                          <FieldError message={formErrors.bgvStatus} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel>BGV vendor</FormLabel>
                          <input
                            value={prejoiningForm.bgvVendor}
                            onChange={(event) => { setPrejoiningForm({ ...prejoiningForm, bgvVendor: event.target.value }); }}
                            placeholder="Vendor name"
                            className={getControlClass(Boolean(formErrors.bgvVendor))}
                          />
                          <FieldError message={formErrors.bgvVendor} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel>BGV TAT days</FormLabel>
                          <input
                            type="number"
                            min="0"
                            value={prejoiningForm.bgvTatDays}
                            onChange={(event) => { setPrejoiningForm({ ...prejoiningForm, bgvTatDays: event.target.value }); }}
                            placeholder="Turnaround days"
                            className={getControlClass(Boolean(formErrors.bgvTatDays))}
                          />
                          <FieldError message={formErrors.bgvTatDays} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                          <FormLabel>Remarks</FormLabel>
                          <textarea
                            value={prejoiningForm.remarks}
                            onChange={(event) => { setPrejoiningForm({ ...prejoiningForm, remarks: event.target.value }); }}
                            rows={3}
                            placeholder="Optional note for the update"
                            className={fieldClass}
                          />
                        </label>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-3">
                        <button type="button" onClick={savePrejoining} disabled={actionLoading !== null} className="btn-primary inline-flex items-center gap-2">
                          {actionLoading === 'prejoining' ? <InlineSpinner /> : null}
                          {selectedCase.prejoining ? 'Update pre-joining' : 'Save pre-joining'}
                        </button>
                      </div>
                    </section>

                    <section className={panelClass}>
                      <p className="section-label">Deferral</p>
                      <h3 className="mt-2 text-xl font-semibold text-slate-900">Defer joining</h3>
                      <div className="mt-5 grid gap-4 md:grid-cols-2">
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>New joining date</FormLabel>
                          <FormattedDateInput
                            value={deferralForm.newJoiningDate}
                            onChange={(event) => { setDeferralForm({ ...deferralForm, newJoiningDate: event.target.value }); }}
                            className={getControlClass(Boolean(formErrors.newJoiningDate))}
                          />
                          <FieldError message={formErrors.newJoiningDate} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                          <FormLabel required>Deferral remarks</FormLabel>
                          <textarea
                            value={deferralForm.remarks}
                            onChange={(event) => { setDeferralForm({ ...deferralForm, remarks: event.target.value }); }}
                            rows={3}
                            placeholder="Why is joining being deferred?"
                            className={getControlClass(Boolean(formErrors.remarks))}
                          />
                          <FieldError message={formErrors.remarks} />
                        </label>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={deferCase}
                          disabled={actionLoading !== null || !deferralForm.newJoiningDate || !deferralForm.remarks.trim()}
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'defer' ? <InlineSpinner /> : null}
                          Defer joining
                        </button>
                      </div>
                      {selectedDeferrals.length > 0 ? (
                        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="text-sm font-semibold text-slate-900">Deferral history</p>
                          <div className="mt-3 space-y-3 text-sm text-[color:var(--text-muted)]">
                            {selectedDeferrals.map((item, index) => (
                              <div key={`${item.deferredAt}-${index}`} className="rounded-lg border border-slate-200 bg-white p-3">
                                <p className="font-semibold text-slate-900">
                                  {formatDate(item.previousJoiningDate)} to {formatDate(item.newJoiningDate)}
                                </p>
                                <p className="mt-1">{item.remarks}</p>
                                <p className="mt-2 text-xs">Recorded {formatDate(item.deferredAt, true)}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </section>

                    <section className={panelClass}>
                      <p className="section-label">Withdrawal</p>
                      <h3 className="mt-2 text-xl font-semibold text-slate-900">Withdraw before joining</h3>
                      <div className="mt-5 grid gap-4 md:grid-cols-2">
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>Withdrawal reason</FormLabel>
                          <select
                            value={withdrawForm.withdrawnReasonId}
                            onChange={(event) => { setWithdrawForm({ ...withdrawForm, withdrawnReasonId: event.target.value }); }}
                            className={getControlClass(Boolean(formErrors.withdrawnReasonId))}
                          >
                            <option value="">Select reason</option>
                            {withdrawalReasons.map((reason) => (
                              <option key={reason.id} value={reason.id}>
                                {reason.value}
                              </option>
                            ))}
                          </select>
                          <FieldError message={formErrors.withdrawnReasonId} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                          <FormLabel required>Remarks</FormLabel>
                          <textarea
                            value={withdrawForm.remarks}
                            onChange={(event) => { setWithdrawForm({ ...withdrawForm, remarks: event.target.value }); }}
                            rows={3}
                            placeholder="Capture the withdrawal context"
                            className={getControlClass(Boolean(formErrors.remarks))}
                          />
                          <FieldError message={formErrors.remarks} />
                        </label>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={withdrawCase}
                          disabled={
                            actionLoading !== null ||
                            !withdrawForm.withdrawnReasonId ||
                            !withdrawForm.remarks.trim()
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
                        >
                          {actionLoading === 'withdraw' ? <InlineSpinner /> : null}
                          Withdraw case
                        </button>
                      </div>
                    </section>

                    <section className={panelClass}>
                      <p className="section-label">Reminders</p>
                      <div className="mt-4 grid gap-3 md:grid-cols-3">
                        {selectedReminders.length > 0 ? (
                          selectedReminders.map((item) => (
                            <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-[color:var(--text-muted)]">
                              <p className="font-semibold text-slate-900">{item.label}</p>
                              <p className="mt-1">{formatDate(item.remindAt)}</p>
                              <p className="mt-2">{humanize(item.status)}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-sm text-[color:var(--text-muted)]">No reminder schedule is active yet.</p>
                        )}
                      </div>
                    </section>
                  </div>
                ) : null}

                {activeTab === 'documents' ? (
                  <div className="mt-6 space-y-5">
                    {documentToast ? (
                      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
                        <p className="text-sm font-semibold text-emerald-900">{documentToast}</p>
                      </section>
                    ) : null}
                    {pendingRequiredDocumentGroups.length > 0 ? (
                      <section className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
                          Closure blockers
                        </p>
                        <p className="mt-2 text-sm text-amber-900">
                          {pendingRequiredDocumentGroups.length} required document
                          {pendingRequiredDocumentGroups.length === 1 ? '' : 's'} still need upload or approval before onboarding can close.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {pendingRequiredDocumentGroups.map((group) => (
                            <span key={group.latest.documentTypeId} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                              {group.latest.documentType.name} / {humanize(group.latest.verificationStatus)}
                            </span>
                          ))}
                        </div>
                      </section>
                    ) : null}

                    <section className={panelClass}>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="section-label">Documentation</p>
                          <h3 className="mt-2 text-xl font-semibold text-slate-900">Upload onboarding documents</h3>
                        </div>
                        {actionLoading === 'document-upload' ? <InlineSpinner /> : null}
                      </div>
                      <div className="mt-5 grid gap-4 md:grid-cols-2">
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>Document type</FormLabel>
                          <select
                            value={documentForm.documentTypeId}
                            onChange={(event) => { setDocumentForm({ ...documentForm, documentTypeId: event.target.value }); }}
                            className={fieldClass}
                          >
                            <option value="">Select document</option>
                            {latestDocuments.map((document) => (
                              <option key={document.documentTypeId} value={document.documentTypeId}>
                                {document.documentType.name} ({humanize(document.requirementLevel)})
                              </option>
                            ))}
                          </select>
                        </label>
                        {selectedDocumentMeta?.documentType.validationKind ? (
                          <label className="text-sm text-[color:var(--text-muted)]">
                            <FormLabel required={selectedDocumentRule.required}>Document number</FormLabel>
                            <input
                              value={documentForm.documentNumber}
                              onChange={(event) => { setDocumentForm({ ...documentForm, documentNumber: event.target.value }); }}
                              placeholder={
                                selectedDocumentMeta.documentType.validationKind === 'pan'
                                  ? 'AAAAA9999A'
                                  : selectedDocumentMeta.documentType.validationKind === 'aadhaar'
                                    ? '12-digit Aadhaar number'
                                    : 'Bank reference / account number'
                              }
                              className={fieldClass}
                              aria-invalid={Boolean(documentNumberInlineError)}
                            />
                            <p className={`mt-2 text-xs ${documentNumberInlineError ? 'font-semibold text-red-700' : 'text-[color:var(--text-muted)]'}`}>
                              {documentNumberInlineError ?? selectedDocumentRule.helper}
                            </p>
                          </label>
                        ) : null}
                        <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                          <FormLabel required>File</FormLabel>
                          <input
                            type="file"
                            onChange={(event) =>
                              { setDocumentForm({
                                ...documentForm,
                                file: event.target.files?.[0] ?? null
                              }); }
                            }
                            className={fieldClass}
                          />
                        </label>
                      </div>
                      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                        {selectedDocumentMeta?.documentType.validationKind === 'aadhaar' ? (
                          <p>Aadhaar uploads need a matching 12-digit Aadhaar number before the file can be saved.</p>
                        ) : selectedDocumentMeta?.documentType.validationKind === 'pan' ? (
                          <p>PAN uploads need the PAN value in AAAAA9999A format before the file can be saved.</p>
                        ) : selectedDocumentMeta?.documentType.validationKind === 'bank' ? (
                          <p>Bank uploads need a reference or account number before the file can be saved.</p>
                        ) : (
                          <p>Choose a checklist document, attach the file, then move it into verification after upload.</p>
                        )}
                      </div>
                      <div className="mt-5 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={uploadDocument}
                            disabled={
                              actionLoading !== null ||
                              !documentForm.documentTypeId ||
                              !documentForm.file ||
                              Boolean(documentNumberInlineError)
                            }
                            className="btn-primary inline-flex items-center gap-2"
                          >
                          {actionLoading === 'document-upload' ? <InlineSpinner /> : null}
                          Upload document
                        </button>
                      </div>
                    </section>

                    <section className={panelClass}>
                      <p className="section-label">Checklist</p>
                      <div className="mt-4 space-y-3">
                        {documentGroups.length === 0 ? (
                          <p className="text-sm text-[color:var(--text-muted)]">No onboarding document checklist is available for this case.</p>
                        ) : (
                          documentGroups.map(({ latest, versions }) => {
                            const document = latest;
                            const showMarkUnderVerification =
                              latest.documentRef !== null &&
                              latest.verificationStatus === 'submitted';
                            const showApprove =
                              latest.documentRef !== null &&
                              (latest.verificationStatus === 'submitted' ||
                                latest.verificationStatus === 'under_verification');
                            const showReject =
                              latest.documentRef !== null &&
                              (latest.verificationStatus === 'submitted' ||
                                latest.verificationStatus === 'under_verification');
                            return (
                            <div key={latest.documentTypeId} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="font-semibold text-slate-900">{latest.documentType.name}</p>
                                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                    Requirement: {humanize(document.requirementLevel)} · Version {document.version}
                                  </p>
                                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                    Validation: {humanize(latest.documentType.validationKind) || 'File only'}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={statusClass(latest.verificationStatus)}>{humanize(latest.verificationStatus)}</span>
                                  {latest.documentRef ? (
                                    <a
                                      href={`/api/v1/hire/onboarding-documents/${latest.id}/file`}
                                      className="btn-secondary"
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      Open file
                                    </a>
                                  ) : null}
                                </div>
                              </div>
                              <div className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)] md:grid-cols-2">
                                <p><span className="font-semibold text-slate-700">File:</span> {latest.originalFileName || 'Not uploaded'}</p>
                                <p><span className="font-semibold text-slate-700">Number:</span> {latest.documentNumber || '-'}</p>
                                <p><span className="font-semibold text-slate-700">Verified by:</span> {actorLabel(latest.verifiedBy)}</p>
                                <p><span className="font-semibold text-slate-700">Remark:</span> {latest.rejectionRemark || '-'}</p>
                              </div>
                              <div className={`mt-4 rounded-xl border px-4 py-3 text-sm ${documentStatusTone(latest.verificationStatus)}`}>
                                <p className="font-semibold">{humanize(latest.verificationStatus)}</p>
                                <p className="mt-1">{documentStatusSummary(latest.verificationStatus)}</p>
                              </div>
                              {latest.documentRef ? (
                                <div className="mt-4 flex flex-wrap gap-3">
                                  {showMarkUnderVerification ? (
                                    <button
                                      type="button"
                                      onClick={() => verifyDocument(latest.id, 'under_verification')}
                                      disabled={actionLoading !== null}
                                      className="btn-secondary inline-flex items-center gap-2"
                                    >
                                      {actionLoading === `verify:${latest.id}` ? <InlineSpinner /> : null}
                                      Mark under verification
                                    </button>
                                  ) : null}
                                  {showApprove ? (
                                    <button
                                      type="button"
                                      onClick={() => verifyDocument(latest.id, 'approved')}
                                      disabled={actionLoading !== null}
                                      className="btn-primary inline-flex items-center gap-2"
                                    >
                                      {actionLoading === `verify:${latest.id}` ? <InlineSpinner /> : null}
                                      Approve
                                    </button>
                                  ) : null}
                                  {showReject ? (
                                    <button
                                      type="button"
                                      onClick={() => { openDocumentRejectDialog(latest.id, latest.documentType.name); }}
                                      disabled={actionLoading !== null}
                                      className="inline-flex items-center gap-2 rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                                    >
                                      {actionLoading === `verify:${latest.id}` ? <InlineSpinner /> : null}
                                      Reject
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                              {versions.length > 1 ? (
                                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
                                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                                    Version history
                                  </p>
                                  <div className="mt-3 space-y-2">
                                    {versions.map((version) => (
                                      <div key={version.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm">
                                        <div className="min-w-0">
                                          <p className="font-medium text-slate-900">
                                            V{version.version}{version.originalFileName ? ` · ${version.originalFileName}` : ''}
                                          </p>
                                          <p className="mt-1 text-[color:var(--text-muted)]">
                                            {humanize(version.verificationStatus)}
                                            {version.documentNumber ? ` · ${version.documentNumber}` : ''}
                                            {version.rejectionRemark ? ` · ${version.rejectionRemark}` : ''}
                                          </p>
                                        </div>
                                        {version.documentRef ? (
                                          <a
                                            href={`/api/v1/hire/onboarding-documents/${version.id}/file`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="btn-secondary"
                                          >
                                            Open
                                          </a>
                                        ) : (
                                          <span className="text-xs text-[color:var(--text-muted)]">No file</span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                            </div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  </div>
                ) : null}

                {activeTab === 'joining' ? (
                  <div className="mt-6 space-y-5">
                    <section className={panelClass}>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="section-label">Joining</p>
                          <h3 className="mt-2 text-xl font-semibold text-slate-900">Record joining and employee handoff</h3>
                        </div>
                        {actionLoading === 'joining' ? <InlineSpinner /> : null}
                      </div>
                      <div className="mt-5 grid gap-4 md:grid-cols-2">
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>Joining date</FormLabel>
                          <FormattedDateInput
                            value={joiningForm.joiningDate}
                            onChange={(event) => { updateJoiningFormValue('joiningDate', event.target.value); }}
                            className={getControlClass(Boolean(formErrors.joiningDate))}
                          />
                          <FieldError message={formErrors.joiningDate} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel>Client-issued employee ID</FormLabel>
                          <input
                            value={joiningForm.clientIssuedEmployeeId}
                            onChange={(event) =>
                              { updateJoiningFormValue('clientIssuedEmployeeId', event.target.value); }
                            }
                            placeholder="For client payroll placements"
                            className={getControlClass(Boolean(formErrors.clientIssuedEmployeeId))}
                          />
                          <FieldError message={formErrors.clientIssuedEmployeeId} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)]">
                          <FormLabel required>Client-issued email</FormLabel>
                          <input
                            type="email"
                            value={joiningForm.clientIssuedEmail}
                            onChange={(event) =>
                              { updateJoiningFormValue('clientIssuedEmail', event.target.value); }
                            }
                            placeholder="Example: employee@client.com"
                            className={getControlClass(Boolean(formErrors.clientIssuedEmail))}
                          />
                          <FieldError message={formErrors.clientIssuedEmail} />
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                          <FormLabel>Policy acknowledgements</FormLabel>
                          <input
                            value={joiningForm.policyAcknowledgementsText}
                            onChange={(event) =>
                              { updateJoiningFormValue('policyAcknowledgementsText', event.target.value); }
                            }
                            placeholder="NDA, Code of Conduct, IT Policy"
                            className={getControlClass(Boolean(formErrors.policyAcknowledgementsText))}
                          />
                          <FieldError message={formErrors.policyAcknowledgementsText} />
                        </label>
                        <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
                          <input
                            type="checkbox"
                            checked={joiningForm.ndaAccepted}
                            onChange={(event) =>
                              { updateJoiningFormValue('ndaAccepted', event.target.checked); }
                            }
                            className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                          />
                          NDA acknowledged
                        </label>
                        <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                          <FormLabel>Remarks</FormLabel>
                          <textarea
                            value={joiningForm.remarks}
                            onChange={(event) => { updateJoiningFormValue('remarks', event.target.value); }}
                            rows={3}
                            placeholder="Optional note for the joining handoff"
                            className={fieldClass}
                          />
                        </label>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={saveJoining}
                          disabled={actionLoading !== null || !joiningForm.joiningDate || !joiningForm.clientIssuedEmail}
                          className="btn-primary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'joining' ? <InlineSpinner /> : null}
                          {selectedCase.joining ? 'Update joining' : 'Record joining'}
                        </button>
                      </div>
                    </section>

                    <section className={panelClass}>
                      <p className="section-label">Joining snapshot</p>
                      {selectedCase.joining ? (
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <div className="space-y-2 text-sm text-[color:var(--text-muted)]">
                            <p><span className="font-semibold text-slate-900">Status:</span> {humanize(selectedCase.joining.status)}</p>
                            <p><span className="font-semibold text-slate-900">Employee:</span> {selectedCase.joining.employee?.displayName || '-'}</p>
                            <p><span className="font-semibold text-slate-900">Employee code:</span> {selectedCase.joining.employee?.employeeCode || '-'}</p>
                            <p><span className="font-semibold text-slate-900">Payroll trigger:</span> {selectedCase.joining.payrollEnrollmentTriggered ? 'Yes' : 'No'}</p>
                            <p><span className="font-semibold text-slate-900">Placement fee event:</span> {selectedCase.joining.placementFeeEventId || '-'}</p>
                          </div>
                          <div className="space-y-2 text-sm text-[color:var(--text-muted)]">
                            <p><span className="font-semibold text-slate-900">Joining date:</span> {formatDate(selectedCase.joining.joiningDate)}</p>
                            <p><span className="font-semibold text-slate-900">Guarantee start:</span> {formatDate(selectedCase.joining.replacementGuaranteeStartDate)}</p>
                            <p><span className="font-semibold text-slate-900">Client ID:</span> {selectedCase.joining.clientIssuedEmployeeId || '-'}</p>
                            <p><span className="font-semibold text-slate-900">Client email:</span> {selectedCase.joining.clientIssuedEmail || '-'}</p>
                            <p><span className="font-semibold text-slate-900">Policies:</span> {policyItems(selectedCase.joining.policyAcknowledgements).join(', ') || '-'}</p>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-[color:var(--text-muted)]">Joining has not been recorded yet.</p>
                      )}
                      {selectedLetters.length > 0 ? (
                        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="text-sm font-semibold text-slate-900">Generated letters</p>
                          <div className="mt-3 space-y-2 text-sm text-[color:var(--text-muted)]">
                            {selectedLetters.map((letter) => (
                              <div key={letter.reference} className="rounded-lg border border-slate-200 bg-white p-3">
                                <p className="font-semibold text-slate-900">{humanize(letter.type)}</p>
                                <p className="mt-1">{letter.reference}</p>
                                <p className="mt-1 text-xs">Generated {formatDate(letter.generatedAt, true)}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </section>

                    {selectedCase.joining?.status === 'joined' ? (
                      <section className={panelClass}>
                        <p className="section-label">No show</p>
                        <h3 className="mt-2 text-xl font-semibold text-slate-900">Void joining within grace period</h3>
                        <div className="mt-5 grid gap-4 md:grid-cols-2">
                          <label className="text-sm text-[color:var(--text-muted)]">
                            <FormLabel>No show date</FormLabel>
                            <FormattedDateInput
                              value={noShowForm.eventDate}
                              onChange={(event) => { setNoShowForm({ ...noShowForm, eventDate: event.target.value }); }}
                              className={getControlClass(Boolean(formErrors.eventDate))}
                            />
                            <FieldError message={formErrors.eventDate} />
                          </label>
                          <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                            <FormLabel required>Remarks</FormLabel>
                            <textarea
                              value={noShowForm.remarks}
                              onChange={(event) => { setNoShowForm({ ...noShowForm, remarks: event.target.value }); }}
                              rows={3}
                              placeholder={`Reason for no show within ${String(selectedCase.joining.noShowGraceDays)} day grace`}
                              className={getControlClass(Boolean(formErrors.remarks))}
                            />
                            <FieldError message={formErrors.remarks} />
                          </label>
                        </div>
                        <div className="mt-5 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={saveNoShow}
                            disabled={actionLoading !== null || !noShowForm.remarks.trim()}
                            className="inline-flex items-center gap-2 rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                          >
                            {actionLoading === 'no-show' ? <InlineSpinner /> : null}
                            Mark no show
                          </button>
                        </div>
                      </section>
                    ) : null}
                  </div>
                ) : null}

                {activeTab === 'inductions' ? (
                  <div className="mt-6 space-y-5">
                    {selectedCase.track === 'light' ? (
                      <section className={panelClass}>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Light-track onboarding skips induction. Joining confirmation is the main closure step for this placement.
                        </p>
                      </section>
                    ) : (
                      <>
                        <section className={panelClass}>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="section-label">Induction</p>
                              <h3 className="mt-2 text-xl font-semibold text-slate-900">Schedule and complete induction</h3>
                            </div>
                            {actionLoading === 'induction' ? <InlineSpinner /> : null}
                          </div>
                          <div className="mt-5 grid gap-4 md:grid-cols-2">
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel required>Induction type</FormLabel>
                              <select
                                value={inductionForm.inductionType}
                                onChange={(event) => { setInductionForm({ ...inductionForm, inductionType: event.target.value }); }}
                                className={getControlClass(Boolean(formErrors.inductionType))}
                              >
                                <option value="hr">HR</option>
                                <option value="functional">Functional</option>
                                <option value="compliance">Compliance</option>
                              </select>
                              <FieldError message={formErrors.inductionType} />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel required>Scheduled at</FormLabel>
                              <FormattedDateInput
                                value={inductionForm.scheduledAt}
                                onChange={(event) => { setInductionForm({ ...inductionForm, scheduledAt: event.target.value }); }}
                                className={getControlClass(Boolean(formErrors.scheduledAt))}
                              />
                              <FieldError message={formErrors.scheduledAt} />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel>Attendance</FormLabel>
                              <select
                                value={inductionForm.attendanceStatus}
                                onChange={(event) => { setInductionForm({ ...inductionForm, attendanceStatus: event.target.value }); }}
                                className={fieldClass}
                              >
                                <option value="pending">Pending</option>
                                <option value="attended">Attended</option>
                                <option value="missed">Missed</option>
                              </select>
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel required>Status</FormLabel>
                              <select
                                value={inductionForm.status}
                                onChange={(event) => { setInductionForm({ ...inductionForm, status: event.target.value }); }}
                                className={getControlClass(Boolean(formErrors.status))}
                              >
                                <option value="pending">Pending</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="in_progress">In progress</option>
                                <option value="completed">Completed</option>
                              </select>
                              <FieldError message={formErrors.status} />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)] md:col-span-2">
                              <FormLabel>Feedback</FormLabel>
                              <textarea
                                value={inductionForm.feedback}
                                onChange={(event) => { setInductionForm({ ...inductionForm, feedback: event.target.value }); }}
                                rows={3}
                                placeholder="Attendance notes, induction feedback, trainer summary"
                                className={fieldClass}
                              />
                            </label>
                          </div>
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={saveInduction}
                              disabled={actionLoading !== null || !inductionForm.inductionType}
                              className="btn-primary inline-flex items-center gap-2"
                            >
                              {actionLoading === 'induction' ? <InlineSpinner /> : null}
                              Save induction
                            </button>
                          </div>
                        </section>

                        <section className={panelClass}>
                          <p className="section-label">Scheduled inductions</p>
                          <div className="mt-4 space-y-3">
                            {selectedInductions.length === 0 ? (
                              <p className="text-sm text-[color:var(--text-muted)]">No induction records added yet.</p>
                            ) : (
                              selectedInductions.map((induction) => (
                                <div key={induction.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                      <p className="font-semibold text-slate-900">{humanize(induction.inductionType)}</p>
                                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                        Scheduled: {formatDate(induction.scheduledAt)}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <span className={statusClass(induction.status)}>{humanize(induction.status)}</span>
                                      <span className="status-pill-neutral">{humanize(induction.attendanceStatus)}</span>
                                    </div>
                                  </div>
                                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                                    {induction.feedback || 'No feedback captured yet.'}
                                  </p>
                                </div>
                              ))
                            )}
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                ) : null}

                {activeTab === 'assets' ? (
                  <div className="mt-6 space-y-5">
                    {selectedCase.track === 'light' ? (
                      <section className={panelClass}>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Light-track onboarding skips asset and access allocation because the candidate joins the client payroll directly.
                        </p>
                      </section>
                    ) : (
                      <>
                        <section className={panelClass}>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="section-label">Assets & access</p>
                              <h3 className="mt-2 text-xl font-semibold text-slate-900">Provision equipment and access</h3>
                            </div>
                            {actionLoading === 'asset' ? <InlineSpinner /> : null}
                          </div>
                          <div className="mt-5 grid gap-4 md:grid-cols-2">
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel required>Asset / access type</FormLabel>
                              <select
                                value={assetForm.assetAccessTypeId}
                                onChange={(event) => { setAssetForm({ ...assetForm, assetAccessTypeId: event.target.value }); }}
                                className={getControlClass(Boolean(formErrors.assetAccessTypeId))}
                              >
                                <option value="">Select type</option>
                                {assetAccessTypes.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.name}
                                  </option>
                                ))}
                              </select>
                              <FieldError message={formErrors.assetAccessTypeId} />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel required>Provided by</FormLabel>
                              <select
                                value={assetForm.providedBy}
                                onChange={(event) => { setAssetForm({ ...assetForm, providedBy: event.target.value }); }}
                                className={getControlClass(Boolean(formErrors.providedBy))}
                              >
                                <option value="agency">Agency</option>
                                <option value="client">Client</option>
                              </select>
                              <FieldError message={formErrors.providedBy} />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel>Asset reference</FormLabel>
                              <input
                                value={assetForm.assetRef}
                                onChange={(event) => { setAssetForm({ ...assetForm, assetRef: event.target.value }); }}
                                placeholder="Inventory tag, access ticket, asset ID"
                                className={fieldClass}
                              />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel required>Status</FormLabel>
                              <select
                                value={assetForm.status}
                                onChange={(event) => { setAssetForm({ ...assetForm, status: event.target.value }); }}
                                className={getControlClass(Boolean(formErrors.status))}
                              >
                                <option value="requested">Requested</option>
                                <option value="approved">Approved</option>
                                <option value="provisioned">Provisioned</option>
                                <option value="allocated">Allocated</option>
                              </select>
                              <FieldError message={formErrors.status} />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel>Issued at</FormLabel>
                              <FormattedDateInput
                                value={assetForm.issuedAt}
                                onChange={(event) => { setAssetForm({ ...assetForm, issuedAt: event.target.value }); }}
                                className={fieldClass}
                              />
                            </label>
                            <label className="text-sm text-[color:var(--text-muted)]">
                              <FormLabel>Acknowledged at</FormLabel>
                              <FormattedDateInput
                                value={assetForm.acknowledgedAt}
                                onChange={(event) => { setAssetForm({ ...assetForm, acknowledgedAt: event.target.value }); }}
                                className={fieldClass}
                              />
                            </label>
                          </div>
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={createAssetAllocation}
                              disabled={actionLoading !== null || !assetForm.assetAccessTypeId}
                              className="btn-primary inline-flex items-center gap-2"
                            >
                              {actionLoading === 'asset' ? <InlineSpinner /> : null}
                              Add asset record
                            </button>
                          </div>
                        </section>

                        <section className={panelClass}>
                          <p className="section-label">Allocation tracker</p>
                          <div className="mt-4 space-y-3">
                            {selectedAssets.length === 0 ? (
                              <p className="text-sm text-[color:var(--text-muted)]">No asset or access allocations recorded yet.</p>
                            ) : (
                              selectedAssets.map((asset, index) => (
                                <div key={asset.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                      <p className="font-semibold text-slate-900">
                                        {asset.assetAccessType.name} <span className="text-sm font-normal text-slate-500">/ Allocation #{index + 1}</span>
                                      </p>
                                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                        {humanize(asset.providedBy)} provided · Ref: {asset.assetRef || 'Not set'}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <span className={statusClass(asset.status)}>{humanize(asset.status)}</span>
                                    </div>
                                  </div>
                                  <div className="mt-3 grid gap-2 text-sm text-[color:var(--text-muted)] md:grid-cols-2">
                                    <p><span className="font-semibold text-slate-700">Issued:</span> {formatDate(asset.issuedAt)}</p>
                                    <p><span className="font-semibold text-slate-700">Acknowledged:</span> {formatDate(asset.acknowledgedAt)}</p>
                                  </div>
                                  <div className="mt-4 flex flex-wrap gap-3">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateAssetStatus(asset.id, {
                                          status: 'provisioned',
                                          issuedAt: null,
                                          acknowledgedAt: null
                                        })
                                      }
                                      disabled={actionLoading !== null}
                                      className="btn-secondary inline-flex items-center gap-2"
                                    >
                                      {actionLoading === `asset:${asset.id}` ? <InlineSpinner /> : null}
                                      Mark provisioned
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateAssetStatus(asset.id, {
                                          status: 'allocated',
                                          issuedAt: toDateInputValue(asset.issuedAt) || toDateInputValue(new Date().toISOString()),
                                          acknowledgedAt: null
                                        })
                                      }
                                      disabled={actionLoading !== null}
                                      className="btn-secondary inline-flex items-center gap-2"
                                    >
                                      {actionLoading === `asset:${asset.id}` ? <InlineSpinner /> : null}
                                      Mark allocated
                                    </button>
                                    {asset.status !== 'acknowledged' ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (asset.status !== 'allocated') {
                                            setDetailError('Mark the asset as allocated before recording acknowledgement.');
                                            return;
                                          }
                                          updateAssetStatus(asset.id, {
                                            status: 'acknowledged',
                                            issuedAt: toDateInputValue(asset.issuedAt) || toDateInputValue(new Date().toISOString()),
                                            acknowledgedAt: toDateInputValue(new Date().toISOString())
                                          });
                                        }}
                                        disabled={actionLoading !== null}
                                        className="btn-secondary inline-flex items-center gap-2"
                                      >
                                        {actionLoading === `asset:${asset.id}` ? <InlineSpinner /> : null}
                                        Mark acknowledged
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                ) : null}

                {activeTab === 'completion' ? (
                  <div className="mt-6 space-y-5">
                    {completionBlockers.length > 0 ? (
                      <section className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
                          Pending before closure
                        </p>
                        <div className="mt-3 space-y-2">
                          {completionBlockers.map((blocker) => (
                            <p key={blocker} className="text-sm text-amber-900">
                              {blocker}
                            </p>
                          ))}
                        </div>
                      </section>
                    ) : null}
                    <section className={panelClass}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="section-label">Completion gate</p>
                          <h3 className="mt-2 text-xl font-semibold text-slate-900">Evaluate onboarding closure</h3>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            {selectedCase.track === 'light'
                              ? 'Light-track placements move to completed once joining is recorded. HR then closes the case.'
                              : 'Full-track onboarding moves to completed after documents, joining, induction, assets, and manager or SPOC confirmation are done. HR then closes the case.'}
                          </p>
                        </div>
                        <span className={statusClass(selectedCompletionSnapshot.status)}>
                          {humanize(selectedCompletionSnapshot.status)}
                        </span>
                      </div>

                      <div className="mt-5 grid gap-3 md:grid-cols-2">
                        {completionChecklist.map((item) => (
                          <div
                            key={item.label}
                            className={`rounded-xl border px-4 py-3 text-sm ${
                              !item.applicable
                                ? 'border-slate-200 bg-slate-50 text-slate-500'
                                : item.done
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                : 'border-amber-200 bg-amber-50 text-amber-900'
                            }`}
                          >
                            <span className="font-semibold">
                              {!item.applicable ? 'Not needed' : item.done ? 'Done' : 'Pending'}
                            </span>
                            <span className="ml-2">{item.label}</span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={evaluateCompletion}
                          disabled={actionLoading !== null}
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'completion-evaluate' ? <InlineSpinner /> : null}
                          Evaluate gate
                        </button>
                        {selectedCase.track === 'full' ? (
                          <button
                            type="button"
                            onClick={confirmCompletion}
                            disabled={actionLoading !== null || selectedCompletionSnapshot.managerOrSpocConfirmed}
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            {actionLoading === 'completion-confirm' ? <InlineSpinner /> : null}
                            {selectedCompletionSnapshot.managerOrSpocConfirmed ? 'Manager / SPOC confirmed' : 'Confirm manager / SPOC'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={closeCompletion}
                          disabled={actionLoading !== null || selectedCompletionSnapshot.status !== 'completed'}
                          className="btn-primary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'completion-close' ? <InlineSpinner /> : null}
                          Close onboarding
                        </button>
                      </div>
                    </section>
                  </div>
                ) : null}

                {activeTab === 'activity' ? (
                  <div className="mt-6 space-y-4">
                    {selectedCase.activityEvents.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm text-[color:var(--text-muted)]">
                        No onboarding activity recorded yet.
                      </div>
                    ) : (
                      selectedCase.activityEvents.map((event) => (
                        <div key={event.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-base font-semibold text-slate-900">{activityTitle(event.eventType)}</p>
                              <p className="mt-1 text-sm text-[color:var(--text-muted)]">{activitySummary(event)}</p>
                            </div>
                            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                              {formatDate(event.createdAt, true)}
                            </p>
                          </div>
                          <div className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)] md:grid-cols-2">
                            {metadataText(event.metadata, 'confirmedJoiningDate') ? (
                              <p><span className="font-semibold text-slate-700">Joining date:</span> {formatDate(metadataText(event.metadata, 'confirmedJoiningDate'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'bgvStatus') ? (
                              <p><span className="font-semibold text-slate-700">BGV:</span> {humanize(metadataText(event.metadata, 'bgvStatus'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'bgvVendor') ? (
                              <p><span className="font-semibold text-slate-700">Vendor:</span> {metadataText(event.metadata, 'bgvVendor')}</p>
                            ) : null}
                            {metadataText(event.metadata, 'inductionType') ? (
                              <p><span className="font-semibold text-slate-700">Induction:</span> {humanize(metadataText(event.metadata, 'inductionType'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'attendanceStatus') ? (
                              <p><span className="font-semibold text-slate-700">Attendance:</span> {humanize(metadataText(event.metadata, 'attendanceStatus'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'assetAccessType') ? (
                              <p><span className="font-semibold text-slate-700">Asset / access:</span> {metadataText(event.metadata, 'assetAccessType')}</p>
                            ) : null}
                            {metadataText(event.metadata, 'providedBy') ? (
                              <p><span className="font-semibold text-slate-700">Provided by:</span> {humanize(metadataText(event.metadata, 'providedBy'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'status') ? (
                              <p><span className="font-semibold text-slate-700">Status:</span> {humanize(metadataText(event.metadata, 'status'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'newJoiningDate') ? (
                              <p><span className="font-semibold text-slate-700">Deferred to:</span> {formatDate(metadataText(event.metadata, 'newJoiningDate'))}</p>
                            ) : null}
                            {metadataText(event.metadata, 'withdrawnReason') ? (
                              <p><span className="font-semibold text-slate-700">Reason:</span> {metadataText(event.metadata, 'withdrawnReason')}</p>
                            ) : null}
                            {metadataText(event.metadata, 'remarks') ? (
                              <p className="md:col-span-2"><span className="font-semibold text-slate-700">Remarks:</span> {metadataText(event.metadata, 'remarks')}</p>
                            ) : null}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </>
            ) : null}
          </aside>
          {documentRejectForm.documentId ? (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/35 px-4">
              <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Document review</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-900">
                      Reject {documentRejectForm.documentName}
                    </h3>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Add a clear reason so the recruiter or HR owner knows what needs to be corrected before resubmission.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeDocumentRejectDialog}
                    className="btn-secondary !px-4 !py-2"
                    disabled={actionLoading === `verify:${documentRejectForm.documentId}`}
                  >
                    Close
                  </button>
                </div>
                <div className="mt-5">
                  <label className="text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Rejection remark</FormLabel>
                    <textarea
                      value={documentRejectForm.remark}
                      onChange={(event) =>
                        { setDocumentRejectForm((current) => ({ ...current, remark: event.target.value })); }
                      }
                      rows={4}
                      placeholder="Example: Aadhaar number does not match the uploaded copy."
                      className={fieldClass}
                    />
                  </label>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={closeDocumentRejectDialog}
                    className="btn-secondary"
                    disabled={actionLoading === `verify:${documentRejectForm.documentId}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={submitDocumentReject}
                    disabled={
                      actionLoading === `verify:${documentRejectForm.documentId}` ||
                      !documentRejectForm.remark.trim()
                    }
                    className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
                  >
                    {actionLoading === `verify:${documentRejectForm.documentId}` ? <InlineSpinner /> : null}
                    Save rejection
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
