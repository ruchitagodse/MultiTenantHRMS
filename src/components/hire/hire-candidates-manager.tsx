'use client';

import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate, formatDisplayDateTime } from '@/shared/config/date-display';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { FormattedDateTimeInput } from '@/components/shared/formatted-date-time-input';

type City = { id: string; city: string; state: string };
type NoticePeriod = { id: string; label: string; approxDays: number | null };
type SourceChannel = { id: string; channel: string; subFieldKind: string | null };
type SkillOption = { id: string; name: string; family: string | null };
type HireReason = { id: string; category: string; value: string; noteRequired: boolean };
type RoundType = { id: string; name: string };
type InterviewMode = { id: string; mode: string; extraFieldKind: string | null };
type ClientContact = { id: string; clientId: string; name: string; roleTitle: string | null; email: string | null };
type MembershipOption = { id: string; user: { displayName: string | null; email: string } };
type RequisitionOption = {
  id: string;
  requisitionCode: string;
  positionTitle: string;
  status: string;
  numberOfPositions?: number;
  positionsFilled?: number;
  hiringStream?: string | null;
  shift?: string | null;
  workModel?: string | null;
  targetJoiningDate?: string | null;
  budgetOrRateMonthlyInr?: string | null;
  payrollRelationship?: string | null;
  commercialModel?: string | null;
  derivedEmployeeCategory?: string | null;
  conversionClause?: Record<string, unknown> | null;
  contractTerm?: string | null;
  roleFamilyId?: string | null;
  skills?: Array<{ skill: SkillOption }>;
  rounds?: Array<{
    id: string;
    sequence: number;
    roundType: RoundType;
    conductor: string;
    isCustom: boolean;
    customLabel: string | null;
  }>;
  client: {
    id: string;
    name: string;
    code: string;
    roundConfigs?: Array<{
      id: string;
      roleFamilyId: string | null;
      orderedRounds: unknown;
    }>;
  };
};
type ActivityEvent = {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actorMembership: { id: string; user: { displayName: string | null; email: string } } | null;
};
type CandidateLink = {
  id: string;
  status: string;
  applicationDate: string;
  sourceSubValue: string | null;
  requisition: RequisitionOption;
  sourceChannel: SourceChannel | null;
  owner: { id: string; user: { displayName: string | null; email: string } } | null;
  activityEvents: ActivityEvent[];
  selection: {
    id: string;
    decision: 'recommended' | 'approved' | 'not_approved';
    clientConfirmationStatus: 'not_required' | 'pending' | 'confirmed' | 'rejected';
    recommendedCompMonthlyInr: string | null;
    recommendationRemarks: string | null;
    decisionRemarks: string | null;
    clientConfirmationRemarks: string | null;
    recommendedAt: string;
    approvedAt: string | null;
    notApprovedAt: string | null;
    clientConfirmedAt: string | null;
    recommendedBy: { id: string; user: { displayName: string | null; email: string } } | null;
    approvedBy: { id: string; user: { displayName: string | null; email: string } } | null;
  } | null;
  offers: Array<{
    id: string;
    version: number;
    status: 'draft' | 'pending_approval' | 'approved' | 'released' | 'accepted' | 'declined' | 'expired' | 'superseded';
    candidateCompMonthlyInr: string | null;
    candidateAnnualCtcInr: string | null;
    clientBillingRateMonthlyInr: string | null;
    joiningDate: string | null;
    expiryAt: string | null;
    releaseRemarks: string | null;
    approvalRemarks: string | null;
    responseRemarks: string | null;
    revisionReason: string | null;
    declineReasonId: string | null;
    approvedAt: string | null;
    releasedAt: string | null;
    respondedAt: string | null;
    createdAt: string;
    createdBy: { id: string; user: { displayName: string | null; email: string } } | null;
    approvedBy: { id: string; user: { displayName: string | null; email: string } } | null;
    releasedBy: { id: string; user: { displayName: string | null; email: string } } | null;
    respondedBy: { id: string; user: { displayName: string | null; email: string } } | null;
    onboardingCase: {
      id: string;
      employeeCategory: string;
      track: 'full' | 'light';
      overallStatus: string;
      createdAt: string;
      startedBy: { id: string; user: { displayName: string | null; email: string } } | null;
      prejoining: {
        id: string;
        confirmedJoiningDate: string | null;
        bgvRequired: boolean;
        bgvStatus: string;
        status: string;
      } | null;
    } | null;
  }>;
  submissions: Array<{
    id: string;
    submittedAt: string;
    externalPortalSubmitted: boolean;
    externalPortalReference: string | null;
    externalPortalSubmittedAt: string | null;
    fourthDayFollowUpAt: string | null;
    eighthDayFollowUpAt: string | null;
    nextFollowUpAt: string | null;
    clientFeedback: string | null;
    clientFeedbackAt: string | null;
    candidateFeedback: string | null;
    candidateFeedbackAt: string | null;
    status: string;
    remarks: string | null;
    clientContact: ClientContact | null;
    submittedBy: { id: string; user: { displayName: string | null; email: string } } | null;
  }>;
  screenings: Array<{
    id: string;
    outcome: string;
    score: number;
    skillFit: string | null;
    locationFit: string | null;
    shiftFit: string | null;
    reason: HireReason | null;
    confirmedCtcMonthlyInr: string | null;
    confirmedNoticePeriodId: string | null;
    confirmedAvailabilityDate: string | null;
    confirmedAvailabilityEndDate: string | null;
    remarks: string | null;
  }>;
  interviewRounds: Array<{
    id: string;
    sequence: number;
    conductor: 'internal' | 'client';
    status: string;
    scheduledAt: string | null;
    modeLinkOrVenue: string | null;
    internalInterviewerMembershipIds: string[];
    clientPanelContactIds: string[];
    outcomeReason: HireReason | null;
    rating: number | null;
    panelOrClientFeedback: string | null;
    candidateExperienceFeedback: string | null;
    clientFeedbackDate: string | null;
    externalPortalSubmitted: boolean;
    externalPortalReference: string | null;
    externalPortalSubmittedDate: string | null;
    followUpDate: string | null;
    rescheduleHistory: unknown;
    scheduledBy: { id: string; user: { displayName: string | null; email: string } } | null;
    activityEvents: ActivityEvent[];
    roundType: RoundType;
    mode: InterviewMode | null;
  }>;
};
type Candidate = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  positionTitle: string | null;
  candidateDate: string;
  defaultSourceChannel: SourceChannel | null;
  remarks: string | null;
  currentCity: City | null;
  noticePeriod: NoticePeriod | null;
  currentCtcMonthlyInr: string | null;
  expectedCtcMonthlyInr: string | null;
  totalExperienceYears: string | null;
  relevantExperienceYears: string | null;
  resumeFileRef: string | null;
  skills: Array<{ skillId: string; isPrimary: boolean; skill: SkillOption }>;
  isFlagged: boolean;
  owner: { id: string; user: { displayName: string | null; email: string } } | null;
  createdBy: { id: string; user: { displayName: string | null; email: string } } | null;
  updatedBy: { id: string; user: { displayName: string | null; email: string } } | null;
  createdAt: string;
  updatedAt: string;
  activityEvents: ActivityEvent[];
  requisitionLinks: CandidateLink[];
  _count?: { requisitionLinks: number };
};
type ReferenceData = {
  cities: City[];
  noticePeriods: NoticePeriod[];
  sourceChannels: SourceChannel[];
  skills: SkillOption[];
  requisitions: RequisitionOption[];
  rejectionReasons: HireReason[];
  holdReasons: HireReason[];
  roundTypes: RoundType[];
  interviewModes: InterviewMode[];
  clientContacts: ClientContact[];
  memberships: MembershipOption[];
};

const emptyCandidateForm = {
  fullName: '',
  phone: '',
  email: '',
  positionTitle: '',
  candidateDate: new Date().toISOString().slice(0, 10),
  defaultSourceChannelId: '',
  remarks: '',
  ownerMembershipId: '',
  currentCityId: '',
  currentCtcMonthlyInr: '',
  expectedCtcMonthlyInr: '',
  totalExperienceYears: '',
  relevantExperienceYears: '',
  noticePeriodId: '',
  resumeFileRef: '',
  skillIds: [] as string[],
  isFlagged: false,
  allowDuplicate: false,
  duplicateOverrideJustification: ''
};

const emptyCandidateFilters = {
  sourceChannelId: '',
  ownerMembershipId: '',
  requisitionId: '',
  status: '',
  cityId: '',
  skillId: '',
  dateFrom: '',
  dateTo: '',
  flagged: 'all'
};

const hasCandidateFilters = (filters: typeof emptyCandidateFilters, search: string) =>
  Boolean(
    search.trim() ||
      filters.sourceChannelId ||
      filters.ownerMembershipId ||
      filters.requisitionId ||
      filters.status ||
      filters.cityId ||
      filters.skillId ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.flagged !== 'all'
  );

const emptyLinkForm = {
  requisitionId: '',
  sourceChannelId: '',
  sourceSubValue: ''
};

const emptyScreeningForm = {
  candidateRequisitionId: '',
  score: '3',
  confirmedCtcMonthlyInr: '',
  confirmedNoticePeriodId: '',
  confirmedAvailabilityDate: '',
  confirmedAvailabilityEndDate: '',
  skillFit: 'unknown',
  locationFit: 'unknown',
  shiftFit: 'unknown',
  outcome: 'shortlisted',
  reasonId: '',
  remarks: ''
};

const emptyInterviewForm = {
  candidateRequisitionId: '',
  sequence: '1',
  roundTypeId: '',
  conductor: 'internal',
  scheduledAt: '',
  modeId: '',
  modeLinkOrVenue: '',
  internalInterviewerMembershipIds: [] as string[],
  clientPanelContactId: ''
};

const emptyInterviewOutcomeForm = {
  roundId: '',
  status: 'cleared',
  outcomeReasonId: '',
  rating: '',
  panelOrClientFeedback: '',
  candidateExperienceFeedback: '',
  clientFeedbackDate: '',
  externalPortalSubmitted: false,
  externalPortalReference: '',
  externalPortalSubmittedDate: '',
  followUpDate: ''
};

const emptyInterviewRescheduleForm = {
  roundId: '',
  scheduledAt: '',
  reason: '',
  modeId: '',
  modeLinkOrVenue: ''
};

const emptySubmissionForm = {
  submissionId: '',
  candidateRequisitionId: '',
  submittedAt: '',
  clientContactId: '',
  externalPortalSubmitted: false,
  externalPortalReference: '',
  externalPortalSubmittedAt: '',
  fourthDayFollowUpAt: '',
  eighthDayFollowUpAt: '',
  nextFollowUpAt: '',
  clientFeedback: '',
  clientFeedbackAt: '',
  candidateFeedback: '',
  candidateFeedbackAt: '',
  status: 'submitted',
  remarks: ''
};

const todayIsoDate = () => new Date().toISOString().slice(0, 10);
const isFutureDate = (value: string) => Boolean(value) && value > todayIsoDate();
const isBeforeDate = (value: string, earlierValue: string) => Boolean(value && earlierValue) && value < earlierValue;

const emptySelectionForm = {
  candidateRequisitionId: '',
  decision: 'recommended',
  recommendedCompMonthlyInr: '',
  clientConfirmationStatus: 'not_required',
  recommendationRemarks: '',
  decisionRemarks: '',
  clientConfirmationRemarks: ''
};

const emptyOfferForm = {
  offerId: '',
  candidateRequisitionId: '',
  action: 'create' as 'create' | 'submit' | 'approve' | 'release' | 'revise' | 'accepted' | 'declined',
  candidateCompMonthlyInr: '',
  candidateAnnualCtcInr: '',
  clientBillingRateMonthlyInr: '',
  joiningDate: '',
  expiryAt: '',
  remarks: '',
  revisionReason: ''
};

type OfferAction = typeof emptyOfferForm.action;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown) => {
  if (!isRecord(body)) {
    return 'Request failed';
  }
  const error = body.error;
  return isRecord(error) && typeof error.message === 'string'
    ? error.message
    : 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    cache: init?.cache ?? 'no-store',
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    body: formData,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const fieldClass =
  'mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

const fieldErrorClass =
  'mt-2 min-h-11 w-full rounded-lg border border-red-300 bg-red-50/40 px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100';

const getControlClass = (hasError: boolean) => (hasError ? fieldErrorClass : fieldClass);

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-2 text-xs font-medium text-red-600">{message}</p> : null;

const FormSection = ({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">{title}</h3>
    <div className="mt-4 grid gap-4 md:grid-cols-2">{children}</div>
  </section>
);

const fitOptions = [
  { value: 'fit', label: 'Fit' },
  { value: 'concern', label: 'Concern' },
  { value: 'not_fit', label: 'Not fit' },
  { value: 'unknown', label: 'Unknown' }
];

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

const formatMoney = (value: string | null) => {
  if (!value) {
    return '-';
  }

  const amount = Number(value);
  if (Number.isNaN(amount)) {
    return '-';
  }

  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
    style: 'currency',
    currency: 'INR'
  }).format(amount);
};

const toDateInputValue = (value: string | null | undefined) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

const toDateTimeInputValue = (value: string | null | undefined) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 16);
};

const formatShortDate = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(date);
};



const formatDateTime = (value: string | null | undefined) => {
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
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

const LinkOrVenueValue = ({ value }: { value: string | null | undefined }) => {
  const displayValue = value?.trim();
  const [expanded, setExpanded] = useState(false);

  if (!displayValue) {
    return <>-</>;
  }

  if (/^https?:\/\//i.test(displayValue)) {
    return (
      <a
        href={displayValue}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-blue-700 underline underline-offset-2"
        aria-label="Open interview link in a new tab"
      >
        View more
      </a>
    );
  }

  const isLongValue = displayValue.length > 96;
  return (
    <div className="min-w-0">
      <span className="whitespace-pre-wrap break-all">
        {isLongValue && !expanded ? `${displayValue.slice(0, 96)}…` : displayValue}
      </span>
      {isLongValue ? (
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          className="mt-1 block text-xs font-semibold text-[color:var(--brand)] hover:underline"
        >
          {expanded ? 'Less' : 'More'}
        </button>
      ) : null}
    </div>
  );
};

const humanize = (value: string | null | undefined) => value?.replace(/_/g, ' ') ?? '-';

const commercialLabels: Record<string, string> = {
  none: 'No commercial billing',
  commission_placement: 'Commission placement',
  contract_margin: 'Contract margin',
  contract_plus_conversion: 'Contract plus conversion',
  management_fee: 'Management fee'
};

const payrollLabels: Record<string, string> = {
  internal: 'Internal payroll',
  agency_payroll_at_client: 'Agency payroll at client',
  client_payroll: 'Client payroll'
};

const commercialLabel = (value: string | null | undefined) =>
  value ? commercialLabels[value] ?? humanize(value) : '-';

const payrollLabel = (value: string | null | undefined) =>
  value ? payrollLabels[value] ?? humanize(value) : '-';

const actorLabel = (
  actor: { user: { displayName: string | null; email: string } } | null | undefined
) => actor?.user.displayName || actor?.user.email || '-';

const membershipNames = (memberships: MembershipOption[], ids: unknown) => {
  const values = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  if (values.length === 0) {
    return '-';
  }
  return values
    .map((id) => {
      const membership = memberships.find((item) => item.id === id);
      return membership?.user.displayName || membership?.user.email || id;
    })
    .join(', ');
};

const clientContactNames = (contacts: ClientContact[], ids: unknown) => {
  const values = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  if (values.length === 0) {
    return '-';
  }
  return values
    .map((id) => contacts.find((contact) => contact.id === id)?.name ?? id)
    .join(', ');
};

const roundCanChange = (status: string) => status !== 'cleared' && status !== 'rejected';

const allInterviewRoundsCompleted = (rounds: CandidateLink['interviewRounds']) =>
  rounds.length > 0 && rounds.every((round) => ['cleared', 'rejected'].includes(round.status));

const selectionDecisionLabel = (value: string | null | undefined) =>
  value === 'not_approved'
    ? 'Not approved'
    : value === 'approved'
      ? 'Approved'
      : value === 'recommended'
        ? 'Recommended'
        : '-';

const selectionClientConfirmationLabel = (value: string | null | undefined) =>
  value === 'not_required'
    ? 'Not required'
    : value === 'confirmed'
      ? 'Confirmed'
      : value === 'rejected'
        ? 'Rejected'
        : value === 'pending'
          ? 'Pending'
          : '-';

const selectionDecisionChipClass = (value: string | null | undefined) =>
  value === 'approved'
    ? 'status-pill-success'
    : value === 'not_approved'
      ? 'status-pill-danger'
      : 'status-pill-warning';

const offerStatusLabel = (value: string | null | undefined) =>
  value ? humanize(value) : 'No offer';

const offerStatusChipClass = (value: string | null | undefined) =>
  value === 'accepted'
    ? 'status-pill-success'
    : value === 'declined' || value === 'expired'
      ? 'status-pill-danger'
      : value === 'released' || value === 'approved'
        ? 'status-pill-warning'
    : 'status-pill-neutral';

const requisitionSeatSummary = (
  requisition: Pick<RequisitionOption, 'numberOfPositions' | 'positionsFilled'>
) => {
  const openings = requisition.numberOfPositions ?? 0;
  const filled = requisition.positionsFilled ?? 0;
  const remaining = Math.max(openings - filled, 0);

  return {
    openings,
    filled,
    remaining
  };
};

const onboardingTrackLabel = (value: string | null | undefined) =>
  value === 'full' ? 'Full onboarding' : value === 'light' ? 'Light handoff' : 'Not started';

const applicationLabel = (link: CandidateLink) =>
  `${link.requisition.requisitionCode} / ${link.requisition.positionTitle}`;

const applicationMetaLabel = (link: CandidateLink) =>
  [
    link.requisition.client.name,
    humanize(link.status),
    link.sourceChannel?.channel ? `Source: ${link.sourceChannel.channel}` : null,
    `Recruiter: ${actorLabel(link.owner)}`
  ]
    .filter(Boolean)
    .join(' / ');

const linkStatusAtLeast = (
  link: CandidateLink | null | undefined,
  statuses: string[]
) => Boolean(link && statuses.includes(link.status));

const screeningStageLabel = (link: CandidateLink | null | undefined) => {
  const screening = link?.screenings[0];
  if (screening) {
    return humanize(screening.outcome);
  }

  if (
    linkStatusAtLeast(link, [
      'submitted_to_client',
      'in_interview',
      'selected',
      'offer',
      'joined',
      'rejected',
      'withdrawn'
    ])
  ) {
    return 'done';
  }

  return 'pending';
};

const submissionStageLabel = (link: CandidateLink | null | undefined) => {
  const submission = link?.submissions[0];
  if (submission) {
    return humanize(submission.status);
  }

  if (
    linkStatusAtLeast(link, [
      'in_interview',
      'selected',
      'offer',
      'joined',
      'rejected',
      'withdrawn'
    ])
  ) {
    return 'done';
  }

  return 'pending';
};

const interviewStageLabel = (link: CandidateLink | null | undefined) => {
  const interview = link?.interviewRounds[0];
  if (interview) {
    return `R${interview.sequence}`;
  }

  if (linkStatusAtLeast(link, ['selected', 'offer', 'joined'])) {
    return 'done';
  }

  return 'pending';
};

const selectionStageLabel = (link: CandidateLink | null | undefined) => {
  if (link?.selection) {
    return selectionDecisionLabel(link.selection.decision);
  }

  if (linkStatusAtLeast(link, ['offer', 'joined'])) {
    return 'done';
  }

  return 'pending';
};

const offerStageLabel = (link: CandidateLink | null | undefined) => {
  const offer = link?.offers[0];
  if (offer) {
    return offerStatusLabel(offer.status);
  }

  if (linkStatusAtLeast(link, ['joined'])) {
    return 'done';
  }

  return 'pending';
};

const isStageComplete = (
  label: string,
  pendingValue: string
) => label !== pendingValue;

const latestApplication = (candidate: Candidate) => candidate.requisitionLinks[0] ?? null;

const isExternalRequisition = (link: CandidateLink | null | undefined) =>
  link?.requisition.hiringStream === 'external';

type ClientRoundConfigEntry = {
  roundTypeId: string;
  conductor: 'internal' | 'client';
};

const isClientRoundConfigEntry = (value: unknown): value is ClientRoundConfigEntry =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { roundTypeId?: unknown }).roundTypeId === 'string' &&
  ['internal', 'client'].includes((value as { conductor?: unknown }).conductor as string);

const configuredClientInterviewRounds = (link: CandidateLink | null | undefined) => {
  const requisitionRounds = link?.requisition.rounds ?? [];
  if (requisitionRounds.length > 0) {
    return requisitionRounds
      .filter((round) => round.roundType?.id && ['internal', 'client'].includes(round.conductor))
      .sort((left, right) => left.sequence - right.sequence)
      .map((round) => ({
        roundTypeId: round.roundType.id,
        conductor: round.conductor as ClientRoundConfigEntry['conductor']
      }));
  }

  const configs = link?.requisition.client.roundConfigs ?? [];
  const roleFamilyId = link?.requisition.roleFamilyId ?? null;
  const config = configs.find((item) => item.roleFamilyId === roleFamilyId) ??
    configs.find((item) => item.roleFamilyId === null);
  return Array.isArray(config?.orderedRounds)
    ? config.orderedRounds.filter(isClientRoundConfigEntry)
    : [];
};

const selectionStepLabel = (link: CandidateLink | null | undefined) =>
  isExternalRequisition(link) ? 'Selection & client approval' : 'Selection';

const activityEventLabel = (event: ActivityEvent) => {
  const labels: Record<string, string> = {
    hire_candidate_created: 'Candidate created',
    hire_candidate_updated: 'Candidate updated',
    hire_candidate_linked_to_requisition: 'Linked to requisition',
    hire_screening_recorded: 'Screening recorded',
    hire_candidate_submitted_to_client: 'Submitted to client',
    hire_candidate_submission_updated: 'Submission updated',
    hire_interview_round_scheduled: 'Interview scheduled',
    hire_interview_round_rescheduled: 'Interview rescheduled',
    hire_interview_outcome_recorded: 'Interview outcome recorded',
    hire_selection_recommended: 'Selection recommended',
    hire_selection_approved: 'Selection approved',
    hire_selection_not_approved: 'Selection not approved',
    hire_offer_created: 'Offer created',
    hire_offer_submitted: 'Offer submitted',
    hire_offer_approved: 'Offer approved',
    hire_offer_released: 'Offer released',
    hire_offer_revised: 'Offer revised',
    hire_offer_accepted: 'Offer accepted',
    hire_offer_declined: 'Offer declined',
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

  return labels[event.eventType] ?? humanize(event.eventType);
};

type CandidateTimelineItem = {
  event: ActivityEvent;
  link: CandidateLink | null;
  round: CandidateLink['interviewRounds'][number] | null;
};

const linkTimelineEvents = (candidate: Candidate): CandidateTimelineItem[] =>
  [
    ...(candidate.activityEvents ?? []).map((event) => ({ event, link: null, round: null })),
    ...candidate.requisitionLinks.flatMap((link) => [
      ...(link.activityEvents ?? []).map((event) => ({ event, link, round: null })),
      ...link.interviewRounds.flatMap((round) =>
        (round.activityEvents ?? []).map((event) => ({ event, link, round }))
      )
    ])
  ].sort(
    (left, right) =>
      new Date(right.event.createdAt).getTime() - new Date(left.event.createdAt).getTime()
  );

const metadataText = (metadata: Record<string, unknown> | null, key: string) => {
  const value = metadata?.[key];
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
};

const metadataList = (metadata: Record<string, unknown> | null, key: string) => {
  const value = metadata?.[key];
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value.join(', ') : null;
};

const readableActivityEntry = (
  item: CandidateTimelineItem,
  candidate: Candidate,
  referenceData: ReferenceData
): { title: string; summary: string; details: Array<{ label: string; value: ReactNode }> } => {
  const { event, link, round } = item;
  const actor = actorLabel(event.actorMembership);
  const when = new Date(event.createdAt).toLocaleString('en-IN');
  const application = link ? applicationLabel(link) : null;
  const fromStatus = metadataText(event.metadata, 'from');
  const toStatus = metadataText(event.metadata, 'to');

  if (event.eventType === 'hire_candidate_created') {
    return {
      title: 'Candidate profile created',
      summary: `${candidate.fullName} was added to the candidate database.`,
      details: [
        { label: 'Candidate', value: candidate.fullName },
        { label: 'Position', value: candidate.positionTitle },
        { label: 'Source', value: candidate.defaultSourceChannel?.channel },
        { label: 'Recruiter', value: actorLabel(candidate.owner) },
        { label: 'Changed fields', value: metadataList(event.metadata, 'changedFields') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_candidate_updated') {
    return {
      title: 'Candidate profile updated',
      summary: `${candidate.fullName}'s profile details were updated.`,
      details: [
        { label: 'Candidate', value: candidate.fullName },
        { label: 'Position', value: candidate.positionTitle },
        { label: 'Source', value: candidate.defaultSourceChannel?.channel },
        { label: 'Recruiter', value: actorLabel(candidate.owner) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_candidate_linked_to_requisition' && link) {
    return {
      title: 'Candidate linked to requisition',
      summary: `${candidate.fullName} was linked to ${link.requisition.requisitionCode} for ${link.requisition.positionTitle}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Client', value: link.requisition.client.name },
        { label: 'Application status', value: humanize(link.status) },
        { label: 'Source', value: link.sourceChannel?.channel },
        { label: 'Owner', value: actorLabel(link.owner) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_screening_recorded' && link) {
    const screening = link.screenings[0];
    const outcome = metadataText(event.metadata, 'outcome') ?? screening?.outcome ?? null;
    const score = metadataText(event.metadata, 'score') ?? (screening ? String(screening.score) : null);
    return {
      title: 'Screening recorded',
      summary: `${candidate.fullName} was screened for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Outcome', value: humanize(outcome) },
        { label: 'Score', value: score },
        { label: 'Skill fit', value: humanize(metadataText(event.metadata, 'skillFit')) },
        { label: 'Location fit', value: humanize(metadataText(event.metadata, 'locationFit')) },
        { label: 'Shift fit', value: humanize(metadataText(event.metadata, 'shiftFit')) },
        { label: 'Reason', value: screening?.reason?.value },
        { label: 'Remarks', value: metadataText(event.metadata, 'remarks') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_onboarding_case_started' && link) {
    return {
      title: 'Onboarding started',
      summary: `${candidate.fullName}'s accepted offer moved into onboarding for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Track', value: humanize(metadataText(event.metadata, 'track')) },
        { label: 'Employee category', value: humanize(metadataText(event.metadata, 'employeeCategory')) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_onboarding_joining_date_confirmed' && link) {
    return {
      title: 'Joining date confirmed',
      summary: `${candidate.fullName}'s joining date was confirmed for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Joining date', value: metadataText(event.metadata, 'confirmedJoiningDate') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_onboarding_bgv_updated' && link) {
    return {
      title: 'BGV updated',
      summary: `${candidate.fullName}'s background verification details were updated.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'BGV status', value: humanize(metadataText(event.metadata, 'bgvStatus')) },
        { label: 'Vendor', value: metadataText(event.metadata, 'bgvVendor') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_onboarding_deferred' && link) {
    return {
      title: 'Joining deferred',
      summary: `${candidate.fullName}'s joining plan was deferred for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Previous joining', value: metadataText(event.metadata, 'previousJoiningDate') },
        { label: 'New joining', value: metadataText(event.metadata, 'newJoiningDate') },
        { label: 'Remarks', value: metadataText(event.metadata, 'remarks') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_onboarding_withdrawn' && link) {
    return {
      title: 'Candidate withdrawn before joining',
      summary: `${candidate.fullName} was withdrawn during pre-joining for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Reason', value: metadataText(event.metadata, 'withdrawnReason') },
        { label: 'Remarks', value: metadataText(event.metadata, 'remarks') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (
    [
      'hire_onboarding_document_submitted',
      'hire_onboarding_document_approved',
      'hire_onboarding_document_rejected',
      'hire_onboarding_document_under_verification'
    ].includes(event.eventType) &&
    link
  ) {
    return {
      title: activityEventLabel(event),
      summary: `${metadataText(event.metadata, 'documentType') ?? 'Document'} activity was recorded for ${candidate.fullName}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Document', value: metadataText(event.metadata, 'documentType') },
        { label: 'Version', value: metadataText(event.metadata, 'version') },
        { label: 'Decision', value: humanize(metadataText(event.metadata, 'decision')) },
        { label: 'Remarks', value: metadataText(event.metadata, 'rejectionRemark') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_joining_recorded' && link) {
    return {
      title: 'Joining recorded',
      summary: `${candidate.fullName}'s joining was recorded for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Joining date', value: metadataText(event.metadata, 'joiningDate') },
        { label: 'Employee ID', value: metadataText(event.metadata, 'employeeId') },
        { label: 'Payroll triggered', value: metadataText(event.metadata, 'payrollEnrollmentTriggered') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_joining_no_show_recorded' && link) {
    return {
      title: 'No show recorded',
      summary: `${candidate.fullName} was marked as no show after joining for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Event date', value: metadataText(event.metadata, 'eventDate') },
        { label: 'Remarks', value: metadataText(event.metadata, 'remarks') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (
    ['hire_induction_scheduled', 'hire_induction_completed'].includes(event.eventType) &&
    link
  ) {
    return {
      title: activityEventLabel(event),
      summary: `${humanize(metadataText(event.metadata, 'inductionType'))} induction was updated for ${candidate.fullName}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Induction type', value: humanize(metadataText(event.metadata, 'inductionType')) },
        { label: 'Status', value: humanize(metadataText(event.metadata, 'status')) },
        { label: 'Attendance', value: humanize(metadataText(event.metadata, 'attendanceStatus')) },
        { label: 'Scheduled at', value: metadataText(event.metadata, 'scheduledAt') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (
    ['hire_asset_requested', 'hire_asset_updated', 'hire_asset_acknowledged'].includes(event.eventType) &&
    link
  ) {
    return {
      title: activityEventLabel(event),
      summary: `${metadataText(event.metadata, 'assetAccessType') ?? 'Asset'} activity was recorded for ${candidate.fullName}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Asset / access', value: metadataText(event.metadata, 'assetAccessType') },
        { label: 'Provided by', value: humanize(metadataText(event.metadata, 'providedBy')) },
        { label: 'Status', value: humanize(metadataText(event.metadata, 'status')) },
        { label: 'Asset ref', value: metadataText(event.metadata, 'assetRef') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (
    [
      'hire_onboarding_completion_evaluated',
      'hire_onboarding_manager_or_spoc_confirmed',
      'hire_onboarding_closed'
    ].includes(event.eventType) &&
    link
  ) {
    return {
      title: activityEventLabel(event),
      summary: `Onboarding completion activity was recorded for ${candidate.fullName}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Status', value: humanize(metadataText(event.metadata, 'status')) },
        { label: 'Documents complete', value: metadataText(event.metadata, 'mandatoryDocsComplete') },
        { label: 'Joined', value: metadataText(event.metadata, 'joinedComplete') },
        { label: 'Manager / SPOC', value: metadataText(event.metadata, 'managerOrSpocConfirmed') },
        { label: 'HR closed', value: metadataText(event.metadata, 'hrClosed') },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_candidate_submitted_to_client' && link) {
    const submission = link.submissions[0];
    return {
      title: 'Candidate submitted to client',
      summary: `${candidate.fullName} was submitted to ${link.requisition.client.name} for ${link.requisition.positionTitle}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Submission status', value: submission ? humanize(submission.status) : null },
        { label: 'Submitted on', value: formatDateTime(submission?.submittedAt) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_candidate_submission_updated' && link) {
    return {
      title: 'Client submission updated',
      summary: `Submission details were updated for ${candidate.fullName} on ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Current status', value: humanize(link.submissions[0]?.status) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_interview_round_scheduled' && link && round) {
    return {
      title: `R${round.sequence} interview scheduled`,
      summary: `${round.roundType.name} was scheduled for ${candidate.fullName}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Round', value: `R${round.sequence} / ${round.roundType.name}` },
        { label: 'Scheduled for', value: formatDateTime(round.scheduledAt) },
        { label: 'Mode', value: round.mode?.mode },
        { label: 'Link or venue', value: round.modeLinkOrVenue ? <LinkOrVenueValue value={round.modeLinkOrVenue} /> : null },
        { label: 'Panel', value: round.conductor === 'client'
          ? clientContactNames(referenceData.clientContacts, round.clientPanelContactIds)
          : membershipNames(referenceData.memberships, round.internalInterviewerMembershipIds) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if ((event.eventType === 'hire_selection_recommended' || event.eventType === 'hire_selection_approved' || event.eventType === 'hire_selection_not_approved') && link) {
    const selectionDecision =
      metadataText(event.metadata, 'decision') ??
      link.selection?.decision ??
      null;
    const selectionClientConfirmation =
      metadataText(event.metadata, 'clientConfirmationStatus') ??
      link.selection?.clientConfirmationStatus ??
      null;
    const recommendedComp =
      metadataText(event.metadata, 'recommendedCompMonthlyInr') ??
      link.selection?.recommendedCompMonthlyInr ??
      null;

    return {
      title:
        event.eventType === 'hire_selection_approved'
          ? 'Selection approved'
          : event.eventType === 'hire_selection_not_approved'
            ? 'Selection not approved'
            : 'Selection recommended',
      summary:
        event.eventType === 'hire_selection_approved'
          ? `${candidate.fullName} moved to offer stage for ${link.requisition.positionTitle}.`
          : event.eventType === 'hire_selection_not_approved'
            ? `${candidate.fullName} was not approved after interviews for ${link.requisition.positionTitle}.`
            : `${candidate.fullName} was recommended for selection on ${link.requisition.positionTitle}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Decision', value: selectionDecisionLabel(selectionDecision) },
        { label: 'Client confirmation', value: selectionClientConfirmationLabel(selectionClientConfirmation) },
        { label: 'Recommended comp', value: formatMoney(recommendedComp) },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_interview_round_rescheduled' && link && round) {
    return {
      title: `R${round.sequence} interview rescheduled`,
      summary: `${round.roundType.name} was moved to a new schedule.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Previous schedule', value: formatDateTime(metadataText(event.metadata, 'previousScheduledAt')) },
        { label: 'New schedule', value: formatDateTime(metadataText(event.metadata, 'nextScheduledAt') ?? round.scheduledAt) },
        { label: 'Mode', value: round.mode?.mode },
        { label: 'Link or venue', value: round.modeLinkOrVenue ? <LinkOrVenueValue value={round.modeLinkOrVenue} /> : null },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  if (event.eventType === 'hire_interview_outcome_recorded' && link && round) {
    return {
      title: `R${round.sequence} interview outcome recorded`,
      summary: `${candidate.fullName} was marked ${humanize(toStatus ?? round.status)} for ${round.roundType.name}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Round', value: `R${round.sequence} / ${round.roundType.name}` },
        { label: 'Status change', value: fromStatus && toStatus ? `${humanize(fromStatus)} -> ${humanize(toStatus)}` : humanize(round.status) },
        { label: 'Rating', value: round.rating ? `${round.rating}/5` : null },
        { label: 'Reason', value: round.outcomeReason?.value },
        { label: 'Feedback', value: round.panelOrClientFeedback },
        { label: 'Done by', value: actor },
        { label: 'Time', value: when }
      ]
    };
  }

  return {
    title: activityEventLabel(event),
    summary: link
      ? `${activityEventLabel(event)} for ${application}.`
      : `${activityEventLabel(event)} for ${candidate.fullName}.`,
    details: [
      { label: 'Entity', value: link ? application : candidate.fullName },
      { label: 'Done by', value: actor },
      { label: 'Time', value: when }
    ]
  };
};

const conversionSummary = (clause: Record<string, unknown> | null | undefined) => {
  if (!clause || clause.eligible !== true) {
    return 'No conversion clause';
  }

  const windowDays = typeof clause.windowDays === 'number' || typeof clause.windowDays === 'string'
    ? String(clause.windowDays)
    : '-';
  const feeValue = typeof clause.feeValue === 'number' || typeof clause.feeValue === 'string'
    ? String(clause.feeValue)
    : '-';
  return `${windowDays} days / fee ${feeValue}`;
};

const renderRequisitionCommercialContext = (requisition: RequisitionOption | null | undefined) => {
  if (!requisition) return null;

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-red-50 px-2 py-1 font-semibold text-red-700">
          Model: {commercialLabel(requisition.commercialModel)}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
          Payroll: {payrollLabel(requisition.payrollRelationship)}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
          Category: {humanize(requisition.derivedEmployeeCategory)}
        </span>
        {requisition.contractTerm ? (
          <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
            Term: {requisition.contractTerm}
          </span>
        ) : null}
      </div>
      {requisition.conversionClause && conversionSummary(requisition.conversionClause) !== 'No conversion clause' ? (
        <div className="mt-2 text-xs text-[color:var(--text-muted)]">
          <span className="font-semibold text-slate-700">Conversion:</span>{' '}
          {conversionSummary(requisition.conversionClause)}
        </div>
      ) : null}
    </div>
  );
};

const InterviewTimeline = ({
  link,
  memberships,
  clientContacts,
  onSchedule,
  onOutcome,
  onReschedule
}: {
  link: CandidateLink;
  memberships: MembershipOption[];
  clientContacts: ClientContact[];
  onSchedule: () => void;
  onOutcome: (round: CandidateLink['interviewRounds'][number]) => void;
  onReschedule: (round: CandidateLink['interviewRounds'][number]) => void;
}) => {
  const scheduleComplete = allInterviewRoundsCompleted(link.interviewRounds);

  return (
  <div className="mt-4 space-y-3">
    {link.interviewRounds.length === 0 ? (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-[color:var(--text-muted)]">
        No interview round scheduled yet.
      </div>
    ) : (
      link.interviewRounds.map((round) => (
        <div key={round.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                R{round.sequence} / {round.roundType.name}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className={round.status === 'cleared' ? 'status-pill-success' : round.status === 'rejected' ? 'status-pill-danger' : round.status === 'hold' ? 'status-pill-warning' : 'status-pill-neutral'}>
                  {humanize(round.status)}
                </span>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-600">
                  {humanize(round.conductor)}
                </span>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-600">
                  {round.mode?.mode ?? 'Mode not set'}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {roundCanChange(round.status) ? (
                <>
                  <button type="button" onClick={() => { onOutcome(round); }} className="btn-secondary !px-3 !py-2">
                    Record outcome
                  </button>
                  <button type="button" onClick={() => { onReschedule(round); }} className="btn-secondary !px-3 !py-2">
                    Reschedule
                  </button>
                </>
              ) : null}
            </div>
          </div>
          <dl className="mt-4 grid gap-2 text-sm md:grid-cols-2">
            <div><dt className="text-slate-500">Scheduled</dt><dd className="font-semibold text-slate-900">{formatDateTime(round.scheduledAt)}</dd></div>
            <div><dt className="text-slate-500">Scheduled by</dt><dd className="font-semibold text-slate-900">{actorLabel(round.scheduledBy)}</dd></div>
            <div><dt className="text-slate-500">Link or venue</dt><dd className="font-semibold text-slate-900"><LinkOrVenueValue value={round.modeLinkOrVenue} /></dd></div>
            <div><dt className="text-slate-500">Panel</dt><dd className="font-semibold text-slate-900">{round.conductor === 'client' ? clientContactNames(clientContacts, round.clientPanelContactIds) : membershipNames(memberships, round.internalInterviewerMembershipIds)}</dd></div>
            <div><dt className="text-slate-500">Rating</dt><dd className="font-semibold text-slate-900">{round.rating ? `${round.rating}/5` : '-'}</dd></div>
            <div><dt className="text-slate-500">Reason</dt><dd className="font-semibold text-slate-900">{round.outcomeReason?.value ?? '-'}</dd></div>
            <div><dt className="text-slate-500">Follow-up</dt><dd className="font-semibold text-slate-900">{formatShortDate(round.followUpDate) ?? '-'}</dd></div>
            <div><dt className="text-slate-500">Client feedback date</dt><dd className="font-semibold text-slate-900">{formatShortDate(round.clientFeedbackDate) ?? '-'}</dd></div>
          </dl>
          {round.panelOrClientFeedback || round.candidateExperienceFeedback ? (
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
              {round.panelOrClientFeedback ? (
                <div className="rounded-lg bg-white p-3">
                  <p className="font-semibold text-slate-900">Panel/client feedback</p>
                  <p className="mt-1 text-[color:var(--text-muted)]">{round.panelOrClientFeedback}</p>
                </div>
              ) : null}
              {round.candidateExperienceFeedback ? (
                <div className="rounded-lg bg-white p-3">
                  <p className="font-semibold text-slate-900">Candidate feedback</p>
                  <p className="mt-1 text-[color:var(--text-muted)]">{round.candidateExperienceFeedback}</p>
                </div>
              ) : null}
            </div>
          ) : null}
          {round.activityEvents.length > 0 ? (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">History</p>
              <div className="mt-2 space-y-2">
                {round.activityEvents.map((event) => (
                  <div key={event.id} className="flex flex-col gap-1 rounded-lg bg-white p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <span className="font-semibold text-slate-800">{activityEventLabel(event)} / {actorLabel(event.actorMembership)}</span>
                    <span className="text-[color:var(--text-muted)]">{new Date(event.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ))
    )}
    <button
      type="button"
      onClick={onSchedule}
      disabled={scheduleComplete}
      title={scheduleComplete ? 'All interview rounds are complete.' : undefined}
      className="btn-secondary"
    >
      Schedule next round
    </button>
    {scheduleComplete ? (
      <p className="text-xs text-[color:var(--text-muted)]">All interview rounds are complete.</p>
    ) : null}
  </div>
  );
};

const pipelineChipClass = (isDone: boolean) =>
  isDone
    ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700'
    : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500';

const stageDotClass = (isDone: boolean) =>
  isDone ? 'h-2 w-2 rounded-full bg-emerald-500' : 'h-2 w-2 rounded-full bg-slate-300';

export function HireCandidatesManager() {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return null;
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const formatDate = (value: string | null | undefined) => {
    if (!value) return '-';
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const formatDateTime = (value: string | null | undefined) => {
    if (!value) return '-';
    return formatDisplayDateTime(value, '-', tenantDateTimeSettings);
  };

  type FormErrors = Record<string, string>;
  const [referenceData, setReferenceData] = useState<ReferenceData>({
    cities: [],
    noticePeriods: [],
    sourceChannels: [],
    skills: [],
    requisitions: [],
    rejectionReasons: [],
    holdReasons: [],
    roundTypes: [],
    interviewModes: [],
    clientContacts: [],
    memberships: []
  });
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candidateForm, setCandidateForm] = useState(emptyCandidateForm);
  const [resumeUploadLabel, setResumeUploadLabel] = useState<string | null>(null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [linkForm, setLinkForm] = useState(emptyLinkForm);
  const [screeningForm, setScreeningForm] = useState(emptyScreeningForm);
  const [interviewForm, setInterviewForm] = useState(emptyInterviewForm);
  const [interviewOutcomeForm, setInterviewOutcomeForm] = useState(emptyInterviewOutcomeForm);
  const [interviewRescheduleForm, setInterviewRescheduleForm] = useState(emptyInterviewRescheduleForm);
  const [submissionForm, setSubmissionForm] = useState(emptySubmissionForm);
  const [selectionForm, setSelectionForm] = useState(emptySelectionForm);
  const [offerForm, setOfferForm] = useState(emptyOfferForm);
  const [candidateFilters, setCandidateFilters] = useState(emptyCandidateFilters);
  const [candidateViewTab, setCandidateViewTab] = useState<'profile' | 'requisitions' | 'screening' | 'submissions' | 'interviews' | 'selection' | 'offers' | 'audit'>('profile');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [selectedPipelineLinkId, setSelectedPipelineLinkId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<'candidate' | 'view' | 'link' | 'pipeline' | 'screening' | 'submission' | 'interview' | 'interview-outcome' | 'interview-reschedule' | 'selection' | 'offer' | null>(null);
  const [search, setSearch] = useState('');
  const [skillSearchQuery, setSkillSearchQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();

  const updateInterviewFormValue = (field: keyof typeof emptyInterviewForm, value: string) => {
    setInterviewForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const updateInterviewOutcomeFormValue = (
    field: keyof typeof emptyInterviewOutcomeForm,
    value: string | boolean
  ) => {
    setInterviewOutcomeForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const updateInterviewRescheduleFormValue = (
    field: keyof typeof emptyInterviewRescheduleForm,
    value: string
  ) => {
    setInterviewRescheduleForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const updateOfferFormValue = (field: keyof typeof emptyOfferForm, value: string) => {
    setOfferForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const selectedCandidate = candidates.find((candidate) => candidate.id === selectedCandidateId);
  const selectedLinkRequisition = referenceData.requisitions.find(
    (requisition) => requisition.id === linkForm.requisitionId
  );
  const selectedSourceChannel = referenceData.sourceChannels.find(
    (channel) => channel.id === linkForm.sourceChannelId
  );
  const selectedScreeningLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === screeningForm.candidateRequisitionId
  );
  const selectedInterviewLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === interviewForm.candidateRequisitionId
  );
  const configuredInterviewRounds = configuredClientInterviewRounds(selectedInterviewLink);
  const selectedConfiguredInterviewRound = configuredInterviewRounds.find(
    (round) => round.roundTypeId === interviewForm.roundTypeId
  );
  const selectedInterviewOutcomeRound = selectedCandidate?.requisitionLinks
    .flatMap((link) => link.interviewRounds.map((round) => ({ link, round })))
    .find((item) => item.round.id === interviewOutcomeForm.roundId);
  const selectedInterviewRescheduleRound = selectedCandidate?.requisitionLinks
    .flatMap((link) => link.interviewRounds.map((round) => ({ link, round })))
    .find((item) => item.round.id === interviewRescheduleForm.roundId);
  const selectedSubmissionLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === submissionForm.candidateRequisitionId
  );
  const feedbackSourceLabel = isExternalRequisition(selectedSubmissionLink) ? 'Client' : 'Management';
  const selectedSelectionLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === selectionForm.candidateRequisitionId
  );
  const selectedOfferLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === offerForm.candidateRequisitionId
  );
  const selectedPipelineLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === selectedPipelineLinkId
  );
  const flaggedCount = candidates.filter((candidate) => candidate.isFlagged).length;
  const linkedCount = candidates.reduce(
    (total, candidate) => total + (candidate._count?.requisitionLinks ?? candidate.requisitionLinks.length),
    0
  );
  const unlinkedCount = candidates.filter(
    (candidate) => (candidate._count?.requisitionLinks ?? candidate.requisitionLinks.length) === 0
  ).length;

  const visibleCandidates = useMemo(() => {
    const term = search.trim().toLowerCase();
    return candidates.filter((candidate) =>
      (!term || [
        candidate.fullName,
        candidate.email ?? '',
        candidate.phone ?? '',
        candidate.positionTitle ?? '',
        candidate.defaultSourceChannel?.channel ?? '',
        candidate.owner?.user.displayName ?? '',
        candidate.owner?.user.email ?? '',
        candidate.remarks ?? '',
        candidate.currentCity?.city ?? '',
        candidate.requisitionLinks.map((link) => link.requisition.positionTitle).join(' '),
        candidate.requisitionLinks.map((link) => link.requisition.requisitionCode).join(' '),
        candidate.skills.map((candidateSkill) => candidateSkill.skill.name).join(' ')
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)) &&
      (!candidateFilters.sourceChannelId || candidate.defaultSourceChannel?.id === candidateFilters.sourceChannelId) &&
      (!candidateFilters.ownerMembershipId || candidate.owner?.id === candidateFilters.ownerMembershipId) &&
      (!candidateFilters.requisitionId ||
        candidate.requisitionLinks.some((link) => link.requisition.id === candidateFilters.requisitionId)) &&
      (!candidateFilters.status ||
        candidate.requisitionLinks.some((link) => link.status === candidateFilters.status)) &&
      (!candidateFilters.cityId || candidate.currentCity?.id === candidateFilters.cityId) &&
      (!candidateFilters.skillId ||
        candidate.skills.some((candidateSkill) => candidateSkill.skillId === candidateFilters.skillId)) &&
      (candidateFilters.flagged === 'all' ||
        (candidateFilters.flagged === 'yes' ? candidate.isFlagged : !candidate.isFlagged)) &&
      (!candidateFilters.dateFrom ||
        new Date(candidate.candidateDate).getTime() >= new Date(candidateFilters.dateFrom).getTime()) &&
      (!candidateFilters.dateTo ||
        new Date(candidate.candidateDate).getTime() <= new Date(candidateFilters.dateTo + 'T23:59:59').getTime())
    );
  }, [candidateFilters, candidates, search]);

  const loadData = (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    startTransition(async () => {
      try {
        const [referenceResponse, candidateResponse] = await Promise.all([
          requestJson<ReferenceData>('/api/v1/hire/candidates/reference-data'),
          requestJson<{ candidates: Candidate[] }>('/api/v1/hire/candidates')
        ]);
        setReferenceData(referenceResponse);
        setCandidates(candidateResponse.candidates);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load candidates');
      } finally {
        if (showSpinner) {
          setLoading(false);
        }
      }
    });
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const query = params.get('search');
      if (query) {
        setSearch(query);
      }
    }
    loadData(true);
  }, []);

  const openCandidateDrawer = () => {
    setSelectedCandidateId(null);
    setCandidateForm({ ...emptyCandidateForm, candidateDate: new Date().toISOString().slice(0, 10) });
    setResumeUploadLabel(null);
    setStatusMessage(null);
    setError(null);
    setFormErrors({});
    setDrawerMode('candidate');
  };

  const openCandidateEdit = (candidate: Candidate) => {
    setSelectedCandidateId(candidate.id);
    setCandidateForm({
      ...emptyCandidateForm,
      fullName: candidate.fullName,
      phone: candidate.phone ?? '',
      email: candidate.email ?? '',
      positionTitle: candidate.positionTitle ?? '',
      candidateDate: toDateInputValue(candidate.candidateDate) || new Date().toISOString().slice(0, 10),
      defaultSourceChannelId: candidate.defaultSourceChannel?.id ?? '',
      remarks: candidate.remarks ?? '',
      ownerMembershipId: candidate.owner?.id ?? '',
      currentCityId: candidate.currentCity?.id ?? '',
      currentCtcMonthlyInr: candidate.currentCtcMonthlyInr ?? '',
      expectedCtcMonthlyInr: candidate.expectedCtcMonthlyInr ?? '',
      totalExperienceYears: candidate.totalExperienceYears ?? '',
      relevantExperienceYears: candidate.relevantExperienceYears ?? '',
      noticePeriodId: candidate.noticePeriod?.id ?? '',
      resumeFileRef: candidate.resumeFileRef ?? '',
      skillIds: candidate.skills.map((candidateSkill) => candidateSkill.skillId),
      isFlagged: candidate.isFlagged,
      allowDuplicate: false,
      duplicateOverrideJustification: ''
    });
    setResumeUploadLabel(candidate.resumeFileRef ? 'Existing resume attached' : null);
    setStatusMessage(null);
    setError(null);
    setFormErrors({});
    setDrawerMode('candidate');
  };

  const openCandidateView = (candidate: Candidate) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(candidate.requisitionLinks[0]?.id ?? null);
    setCandidateViewTab('profile');
    setStatusMessage(null);
    setError(null);
    setDrawerMode('view');
  };

  const toggleCandidateSkill = (skillId: string) => {
    setCandidateForm((current) => ({
      ...current,
      skillIds: current.skillIds.includes(skillId)
        ? current.skillIds.filter((id) => id !== skillId)
        : [...current.skillIds, skillId]
    }));
  };

  const handleCreateSkillFromForm = async () => {
    const name = skillSearchQuery.trim();
    if (!name) return;
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const response = await requestJson<{ value: { id: string; name: string } }>(
        '/api/v1/hire/masters/skills',
        {
          method: 'POST',
          body: JSON.stringify({ name, family: 'Engineering', status: 'active' })
        }
      );
      setStatusMessage(`Skill "${name}" added to master list.`);
      setCandidateForm((current) => ({
        ...current,
        skillIds: [...current.skillIds, response.value.id]
      }));
      setSkillSearchQuery('');
      loadData(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to create skill');
    } finally {
      setLoading(false);
    }
  };

  const toggleInternalInterviewer = (membershipId: string) => {
    setInterviewForm((current) => ({
      ...current,
      internalInterviewerMembershipIds: current.internalInterviewerMembershipIds.includes(membershipId)
        ? current.internalInterviewerMembershipIds.filter((id) => id !== membershipId)
        : [...current.internalInterviewerMembershipIds, membershipId]
    }));
  };

  const uploadResume = (file: File | null) => {
    if (!file) {
      return;
    }

    setResumeUploading(true);
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('file', file);
        const response = await requestForm<{
          resume: { fileName: string; resumeFileRef: string; storagePath: string; fileSizeBytes: number };
        }>('/api/v1/hire/candidates/resume', formData);

        setCandidateForm((current) => ({
          ...current,
          resumeFileRef: response.resume.resumeFileRef
        }));
        setResumeUploadLabel(response.resume.fileName);
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload resume');
      } finally {
        setResumeUploading(false);
      }
    });
  };

  const openLinkDrawer = (candidate: Candidate) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(null);
    setLinkForm({
      ...emptyLinkForm,
      requisitionId: referenceData.requisitions[0]?.id ?? '',
      sourceChannelId: candidate.defaultSourceChannel?.id ?? referenceData.sourceChannels[0]?.id ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('link');
  };

  const openScreeningDrawer = (candidate: Candidate, link: CandidateLink) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    
    const latestScreening = link.screenings[0];
    if (latestScreening) {
      setScreeningForm({
        candidateRequisitionId: link.id,
        score: String(latestScreening.score),
        confirmedCtcMonthlyInr: latestScreening.confirmedCtcMonthlyInr ?? '',
        confirmedNoticePeriodId: latestScreening.confirmedNoticePeriodId ?? '',
        confirmedAvailabilityDate: latestScreening.confirmedAvailabilityDate
          ? latestScreening.confirmedAvailabilityDate.slice(0, 10)
          : '',
        confirmedAvailabilityEndDate: latestScreening.confirmedAvailabilityEndDate
          ? latestScreening.confirmedAvailabilityEndDate.slice(0, 10)
          : '',
        skillFit: latestScreening.skillFit ?? 'unknown',
        locationFit: latestScreening.locationFit ?? 'unknown',
        shiftFit: latestScreening.shiftFit ?? 'unknown',
        outcome: latestScreening.outcome,
        reasonId: latestScreening.reason?.id ?? '',
        remarks: latestScreening.remarks ?? ''
      });
    } else {
      setScreeningForm({
        ...emptyScreeningForm,
        candidateRequisitionId: link.id,
        confirmedCtcMonthlyInr: candidate.expectedCtcMonthlyInr ?? '',
        confirmedNoticePeriodId: candidate.noticePeriod?.id ?? ''
      });
    }
    
    setStatusMessage(null);
    setError(null);
    setDrawerMode('screening');
  };

  const openInterviewDrawer = (candidate: Candidate, link: CandidateLink) => {
    const nextSequence =
      link.interviewRounds.length > 0
        ? Math.max(...link.interviewRounds.map((round) => round.sequence)) + 1
        : 1;
    const configuredRounds = configuredClientInterviewRounds(link);
    const firstConfiguredRound = configuredRounds[0];
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setInterviewForm({
      ...emptyInterviewForm,
      candidateRequisitionId: link.id,
      sequence: String(nextSequence),
      roundTypeId: firstConfiguredRound?.roundTypeId ?? referenceData.roundTypes[0]?.id ?? '',
      conductor: firstConfiguredRound?.conductor ?? 'internal',
      modeId: referenceData.interviewModes[0]?.id ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('interview');
  };

  const openInterviewOutcomeDrawer = (
    candidate: Candidate,
    link: CandidateLink,
    round: CandidateLink['interviewRounds'][number]
  ) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setInterviewOutcomeForm({
      ...emptyInterviewOutcomeForm,
      roundId: round.id,
      status: round.status === 'hold' ? 'hold' : round.status === 'rejected' ? 'rejected' : 'cleared',
      outcomeReasonId: round.outcomeReason?.id ?? '',
      rating: round.rating ? String(round.rating) : '',
      panelOrClientFeedback: round.panelOrClientFeedback ?? '',
      candidateExperienceFeedback: round.candidateExperienceFeedback ?? '',
      clientFeedbackDate: toDateInputValue(round.clientFeedbackDate),
      externalPortalSubmitted: round.externalPortalSubmitted,
      externalPortalReference: round.externalPortalReference ?? '',
      externalPortalSubmittedDate: toDateInputValue(round.externalPortalSubmittedDate),
      followUpDate: toDateInputValue(round.followUpDate)
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('interview-outcome');
  };

  const openInterviewRescheduleDrawer = (
    candidate: Candidate,
    link: CandidateLink,
    round: CandidateLink['interviewRounds'][number]
  ) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setInterviewRescheduleForm({
      ...emptyInterviewRescheduleForm,
      roundId: round.id,
      scheduledAt: toDateTimeInputValue(round.scheduledAt),
      modeId: round.mode?.id ?? '',
      modeLinkOrVenue: round.modeLinkOrVenue ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('interview-reschedule');
  };

  const openSubmissionDrawer = (candidate: Candidate, link: CandidateLink) => {
    const latestSubmission = link.submissions[0];
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setSubmissionForm({
      ...emptySubmissionForm,
      submissionId: latestSubmission?.id ?? '',
      candidateRequisitionId: link.id,
      submittedAt: toDateInputValue(latestSubmission?.submittedAt) || new Date().toISOString().slice(0, 10),
      clientContactId: latestSubmission?.clientContact?.id ?? '',
      externalPortalSubmitted: latestSubmission?.externalPortalSubmitted ?? false,
      externalPortalReference: latestSubmission?.externalPortalReference ?? '',
      externalPortalSubmittedAt: toDateInputValue(latestSubmission?.externalPortalSubmittedAt),
      fourthDayFollowUpAt: toDateInputValue(latestSubmission?.fourthDayFollowUpAt),
      eighthDayFollowUpAt: toDateInputValue(latestSubmission?.eighthDayFollowUpAt),
      nextFollowUpAt: toDateInputValue(latestSubmission?.nextFollowUpAt),
      clientFeedback: latestSubmission?.clientFeedback ?? '',
      clientFeedbackAt: toDateInputValue(latestSubmission?.clientFeedbackAt),
      candidateFeedback: latestSubmission?.candidateFeedback ?? '',
      candidateFeedbackAt: toDateInputValue(latestSubmission?.candidateFeedbackAt),
      status: latestSubmission?.status ?? 'submitted',
      remarks: latestSubmission?.remarks ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('submission');
  };

  const openSelectionDrawer = (candidate: Candidate, link: CandidateLink) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setSelectionForm({
      ...emptySelectionForm,
      candidateRequisitionId: link.id,
      decision: link.selection?.decision ?? 'recommended',
      recommendedCompMonthlyInr: link.selection?.recommendedCompMonthlyInr ?? '',
      clientConfirmationStatus:
        link.selection?.clientConfirmationStatus ??
        (link.requisition.payrollRelationship === 'internal' ? 'not_required' : 'pending'),
      recommendationRemarks: link.selection?.recommendationRemarks ?? '',
      decisionRemarks: link.selection?.decisionRemarks ?? '',
      clientConfirmationRemarks: link.selection?.clientConfirmationRemarks ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('selection');
  };

  const openOfferDrawer = (
    candidate: Candidate,
    link: CandidateLink,
    action: OfferAction = link.offers[0] ? 'submit' : 'create'
  ) => {
    const latestOffer = link.offers?.[0];
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);

    const initialMonthly = latestOffer?.candidateCompMonthlyInr ?? link.selection?.recommendedCompMonthlyInr ?? '';
    const initialAnnual = latestOffer?.candidateAnnualCtcInr ?? '';

    let finalMonthly = initialMonthly;
    let finalAnnual = initialAnnual;

    if (finalMonthly && !finalAnnual) {
      const numMonthly = parseFloat(finalMonthly);
      if (!isNaN(numMonthly)) {
        finalAnnual = String(Math.round(numMonthly * 12));
      }
    } else if (!finalMonthly && finalAnnual) {
      const numAnnual = parseFloat(finalAnnual);
      if (!isNaN(numAnnual)) {
        finalMonthly = String(Math.round(numAnnual / 12));
      }
    }

    setOfferForm({
      ...emptyOfferForm,
      offerId: latestOffer?.id ?? '',
      candidateRequisitionId: link.id,
      action,
      candidateCompMonthlyInr: finalMonthly,
      candidateAnnualCtcInr: finalAnnual,
      clientBillingRateMonthlyInr:
        latestOffer?.clientBillingRateMonthlyInr ??
        link.requisition.budgetOrRateMonthlyInr ??
        '',
      joiningDate: toDateInputValue(latestOffer?.joiningDate ?? link.requisition.targetJoiningDate),
      expiryAt: toDateInputValue(latestOffer?.expiryAt),
      remarks: '',
      revisionReason: ''
    });
    setStatusMessage(null);
    setError(null);
    setFormErrors({});
    setDrawerMode('offer');
  };

  const runOfferAction = async (
    input: typeof emptyOfferForm,
    options?: {
      onSuccess?: (message: string) => void;
    }
  ) => {
    if (input.action === 'create') {
      await requestJson('/api/v1/hire/candidate-requisitions/' + input.candidateRequisitionId + '/offers', {
        method: 'POST',
        body: JSON.stringify({
          candidateCompMonthlyInr: input.candidateCompMonthlyInr || null,
          candidateAnnualCtcInr: input.candidateAnnualCtcInr || null,
          clientBillingRateMonthlyInr: input.clientBillingRateMonthlyInr || null,
          joiningDate: input.joiningDate || null,
          expiryAt: input.expiryAt || null,
          releaseRemarks: input.remarks || null
        })
      });
      options?.onSuccess?.('Offer draft created');
      return;
    }

    if (input.action === 'revise') {
      await requestJson('/api/v1/hire/offers/' + input.offerId + '/revise', {
        method: 'POST',
        body: JSON.stringify({
          candidateCompMonthlyInr: input.candidateCompMonthlyInr || null,
          candidateAnnualCtcInr: input.candidateAnnualCtcInr || null,
          clientBillingRateMonthlyInr: input.clientBillingRateMonthlyInr || null,
          joiningDate: input.joiningDate || null,
          expiryAt: input.expiryAt || null,
          releaseRemarks: input.remarks || null,
          revisionReason: input.revisionReason
        })
      });
      options?.onSuccess?.('Offer revised with a new version');
      return;
    }

    if (input.action === 'accepted' || input.action === 'declined') {
      await requestJson('/api/v1/hire/offers/' + input.offerId + '/response', {
        method: 'POST',
        body: JSON.stringify({
          response: input.action,
          responseRemarks: input.remarks || null
        })
      });
      options?.onSuccess?.(input.action === 'accepted' ? 'Offer accepted' : 'Offer declined');
      return;
    }

    const endpoint =
      input.action === 'submit'
        ? 'submit'
        : input.action === 'approve'
          ? 'approve'
          : 'release';
    await requestJson('/api/v1/hire/offers/' + input.offerId + '/' + endpoint, {
      method: 'POST',
      body: JSON.stringify({ remarks: input.remarks || null })
    });
    options?.onSuccess?.(
      input.action === 'submit'
        ? 'Offer submitted for approval'
        : input.action === 'approve'
          ? 'Offer approved'
          : 'Offer released'
    );
  };

  const triggerOfferShortcut = (candidate: Candidate, link: CandidateLink, action: OfferAction) => {
    if (action === 'create' || action === 'revise' || action === 'declined') {
      openOfferDrawer(candidate, link, action);
      return;
    }

    const latestOffer = link.offers?.[0];
    if (!latestOffer) {
      openOfferDrawer(candidate, link, 'create');
      return;
    }

    const offerPayload = {
      ...emptyOfferForm,
      offerId: latestOffer.id,
      candidateRequisitionId: link.id,
      action,
      candidateCompMonthlyInr:
        latestOffer.candidateCompMonthlyInr ??
        link.selection?.recommendedCompMonthlyInr ??
        '',
      candidateAnnualCtcInr: latestOffer.candidateAnnualCtcInr ?? '',
      clientBillingRateMonthlyInr:
        latestOffer.clientBillingRateMonthlyInr ??
        link.requisition.budgetOrRateMonthlyInr ??
        '',
      joiningDate: toDateInputValue(latestOffer.joiningDate ?? link.requisition.targetJoiningDate),
      expiryAt: toDateInputValue(latestOffer.expiryAt),
      remarks: '',
      revisionReason: ''
    };

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await runOfferAction(offerPayload, {
          onSuccess: (message) => { setStatusMessage(message); }
        });
        setDrawerMode('view');
        loadData(false);
      } catch (offerError) {
        setError(offerError instanceof Error ? offerError.message : 'Unable to update offer');
      } finally {
        setLoading(false);
      }
    });
  };



  const closeDrawer = () => {
    setFormErrors({});
    const stageModes = ['screening', 'submission', 'interview', 'interview-outcome', 'interview-reschedule', 'selection', 'offer'];
    if (drawerMode && stageModes.includes(drawerMode) && selectedPipelineLinkId) {
      setDrawerMode('view');
      return;
    }

    if (drawerMode === 'candidate' && selectedCandidateId) {
      setDrawerMode('view');
      return;
    }

    setDrawerMode(null);
  };

  const saveCandidate = () => {
    const nextErrors: FormErrors = {};

    if (!candidateForm.fullName.trim()) {
      nextErrors.fullName = 'Full name is required.';
    }

    if (!candidateForm.email.trim() && !candidateForm.phone.trim()) {
      nextErrors.email = 'At least one contact detail is required: email or phone.';
      nextErrors.phone = 'At least one contact detail is required: email or phone.';
    }

    if (candidateForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateForm.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (candidateForm.phone.trim() && !/^\+?[0-9\s\-()]{7,}$/.test(candidateForm.phone.trim())) {
      nextErrors.phone = 'Enter a valid phone number (at least 7 digits).';
    }

    if (candidateForm.currentCtcMonthlyInr !== '' && Number(candidateForm.currentCtcMonthlyInr) < 0) {
      nextErrors.currentCtcMonthlyInr = 'Current CTC must be non-negative.';
    }

    if (candidateForm.expectedCtcMonthlyInr !== '' && Number(candidateForm.expectedCtcMonthlyInr) < 0) {
      nextErrors.expectedCtcMonthlyInr = 'Expected CTC must be non-negative.';
    }

    if (candidateForm.totalExperienceYears !== '' && Number(candidateForm.totalExperienceYears) < 0) {
      nextErrors.totalExperienceYears = 'Total experience must be non-negative.';
    }

    if (candidateForm.relevantExperienceYears !== '' && Number(candidateForm.relevantExperienceYears) < 0) {
      nextErrors.relevantExperienceYears = 'Relevant experience must be non-negative.';
    }

    if (
      candidateForm.totalExperienceYears !== '' &&
      candidateForm.relevantExperienceYears !== '' &&
      Number(candidateForm.relevantExperienceYears) > Number(candidateForm.totalExperienceYears)
    ) {
      nextErrors.relevantExperienceYears = 'Relevant experience cannot exceed total experience.';
    }

    if (candidateForm.allowDuplicate && !candidateForm.duplicateOverrideJustification.trim()) {
      nextErrors.duplicateOverrideJustification = 'Justification is required for duplicate candidate.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const editingCandidateId = selectedCandidateId;
        const isEditing = Boolean(editingCandidateId);
        await requestJson<{ candidate: Candidate }>(
          editingCandidateId ? '/api/v1/hire/candidates/' + editingCandidateId : '/api/v1/hire/candidates',
          {
          method: isEditing ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...candidateForm,
            phone: candidateForm.phone || null,
            email: candidateForm.email || null,
            positionTitle: candidateForm.positionTitle || null,
            candidateDate: candidateForm.candidateDate || null,
            defaultSourceChannelId: candidateForm.defaultSourceChannelId || null,
            remarks: candidateForm.remarks || null,
            ownerMembershipId: candidateForm.ownerMembershipId || null,
            currentCityId: candidateForm.currentCityId || null,
            currentCtcMonthlyInr: candidateForm.currentCtcMonthlyInr || null,
            expectedCtcMonthlyInr: candidateForm.expectedCtcMonthlyInr || null,
            totalExperienceYears: candidateForm.totalExperienceYears || null,
            relevantExperienceYears: candidateForm.relevantExperienceYears || null,
            noticePeriodId: candidateForm.noticePeriodId || null,
            resumeFileRef: candidateForm.resumeFileRef || null,
            skillIds: candidateForm.skillIds,
            duplicateOverrideJustification:
              candidateForm.duplicateOverrideJustification || null
          })
          }
        );
        setStatusMessage(isEditing ? 'Candidate profile updated' : 'Candidate added');
        setDrawerMode(isEditing ? 'view' : null);
        loadData(false);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save candidate');
      } finally {
        setLoading(false);
      }
    });
  };

  const linkCandidate = () => {
    if (!selectedCandidateId) {
      return;
    }

    const nextErrors: FormErrors = {};
    if (!linkForm.requisitionId) {
      nextErrors.requisitionId = 'Selecting a requisition is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please select a requisition before linking.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson('/api/v1/hire/candidates/' + selectedCandidateId + '/requisitions', {
          method: 'POST',
          body: JSON.stringify({
            requisitionId: linkForm.requisitionId,
            sourceChannelId: linkForm.sourceChannelId || null,
            sourceSubValue: linkForm.sourceSubValue || null
          })
        });
        setStatusMessage('Candidate linked to requisition');
        setDrawerMode(null);
        loadData(false);
      } catch (linkError) {
        setError(linkError instanceof Error ? linkError.message : 'Unable to link candidate');
      } finally {
        setLoading(false);
      }
    });
  };

  const saveScreening = () => {
    if (!screeningForm.candidateRequisitionId) {
      return;
    }

    const nextErrors: FormErrors = {};

    if (screeningForm.score !== '' && (Number(screeningForm.score) < 1 || Number(screeningForm.score) > 5)) {
      nextErrors.score = 'Score must be between 1 and 5.';
    }

    if (screeningForm.confirmedCtcMonthlyInr !== '' && Number(screeningForm.confirmedCtcMonthlyInr) < 0) {
      nextErrors.confirmedCtcMonthlyInr = 'Confirmed CTC must be non-negative.';
    }

    if (!screeningForm.outcome) {
      nextErrors.outcome = 'Outcome is required.';
    }

    if (screeningForm.outcome === 'rejected' && !screeningForm.reasonId) {
      nextErrors.reasonId = 'Rejection reason is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson('/api/v1/hire/candidate-requisitions/' + screeningForm.candidateRequisitionId + '/screening', {
          method: 'POST',
          body: JSON.stringify({
            score: screeningForm.score,
            confirmedCtcMonthlyInr: screeningForm.confirmedCtcMonthlyInr || null,
            confirmedNoticePeriodId: screeningForm.confirmedNoticePeriodId || null,
            confirmedAvailabilityDate: screeningForm.confirmedAvailabilityDate || null,
            confirmedAvailabilityEndDate: screeningForm.confirmedAvailabilityEndDate || null,
            skillFit: screeningForm.skillFit,
            locationFit: screeningForm.locationFit,
            shiftFit: screeningForm.shiftFit,
            outcome: screeningForm.outcome,
            reasonId: screeningForm.reasonId || null,
            remarks: screeningForm.remarks || null
          })
        });
        setStatusMessage('Screening recorded');
        setDrawerMode('view');
        loadData(false);
      } catch (screeningError) {
        setError(screeningError instanceof Error ? screeningError.message : 'Unable to save screening');
      } finally {
        setLoading(false);
      }
    });
  };

  const scheduleInterview = () => {
    if (!interviewForm.candidateRequisitionId) {
      return;
    }

    const nextErrors: FormErrors = {};

    if (!interviewForm.sequence || Number(interviewForm.sequence) < 1) {
      nextErrors.sequence = 'Sequence must be at least 1.';
    }

    if (!interviewForm.roundTypeId) {
      nextErrors.roundTypeId = 'Round type is required.';
    }

    if (!interviewForm.scheduledAt) {
      nextErrors.scheduledAt = 'Scheduled date and time is required.';
    } else if (new Date(interviewForm.scheduledAt) <= new Date()) {
      nextErrors.scheduledAt = 'Schedule the interview for a future date and time.';
    }

    if (interviewForm.conductor === 'internal') {
      if (!interviewForm.internalInterviewerMembershipIds || interviewForm.internalInterviewerMembershipIds.length === 0) {
        nextErrors.internalInterviewerMembershipIds = 'Select at least one internal interviewer.';
      }
    } else if (interviewForm.conductor === 'client') {
      if (!interviewForm.clientPanelContactId) {
        nextErrors.clientPanelContactId = 'Client panel SPOC contact is required.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson(
          '/api/v1/hire/candidate-requisitions/' + interviewForm.candidateRequisitionId + '/interview-rounds',
          {
            method: 'POST',
            body: JSON.stringify({
              sequence: interviewForm.sequence,
              roundTypeId: interviewForm.roundTypeId,
              conductor: interviewForm.conductor,
              scheduledAt: interviewForm.scheduledAt ? new Date(interviewForm.scheduledAt).toISOString() : null,
              modeId: interviewForm.modeId || null,
              modeLinkOrVenue: interviewForm.modeLinkOrVenue || null,
              internalInterviewerMembershipIds:
                interviewForm.conductor === 'internal' ? interviewForm.internalInterviewerMembershipIds : [],
              clientPanelContactIds:
                interviewForm.conductor === 'client' && interviewForm.clientPanelContactId
                  ? [interviewForm.clientPanelContactId]
                  : []
            })
          }
        );
        setStatusMessage('Interview round scheduled');
        setDrawerMode('view');
        loadData(false);
      } catch (interviewError) {
        setError(interviewError instanceof Error ? interviewError.message : 'Unable to schedule interview');
      } finally {
        setLoading(false);
      }
    });
  };

  const saveSelection = () => {
    if (!selectionForm.candidateRequisitionId) {
      return;
    }

    const nextErrors: FormErrors = {};

    if (selectionForm.recommendedCompMonthlyInr !== '' && Number(selectionForm.recommendedCompMonthlyInr) < 0) {
      nextErrors.recommendedCompMonthlyInr = 'Recommended compensation must be non-negative.';
    }

    const selectionSeatSummary = selectedSelectionLink
      ? requisitionSeatSummary(selectedSelectionLink.requisition)
      : null;
    const alreadyApproved = selectedSelectionLink?.selection?.decision === 'approved';

    if (
      selectedSelectionLink?.requisition.hiringStream === 'external' &&
      selectionForm.decision === 'approved' &&
      selectionForm.clientConfirmationStatus !== 'confirmed'
    ) {
      nextErrors.clientConfirmationStatus = 'Mark client confirmation as confirmed before approving selection for an external requisition.';
    }

    if (
      selectionForm.decision === 'approved' &&
      !alreadyApproved &&
      selectionSeatSummary &&
      selectionSeatSummary.remaining === 0
    ) {
      setError('No remaining openings for this requisition. Another approved hire path has already consumed the available seat.');
      return;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson('/api/v1/hire/candidate-requisitions/' + selectionForm.candidateRequisitionId + '/selection', {
          method: 'POST',
          body: JSON.stringify({
            decision: selectionForm.decision,
            recommendedCompMonthlyInr: selectionForm.recommendedCompMonthlyInr || null,
            clientConfirmationStatus: selectionForm.clientConfirmationStatus,
            recommendationRemarks: selectionForm.recommendationRemarks || null,
            decisionRemarks: selectionForm.decisionRemarks || null,
            clientConfirmationRemarks: selectionForm.clientConfirmationRemarks || null
          })
        });
        setStatusMessage(
          selectionForm.decision === 'approved'
            ? 'Selection approved and moved to offer stage'
            : selectionForm.decision === 'not_approved'
              ? 'Selection marked as not approved'
              : 'Selection recommendation recorded'
        );
        setDrawerMode('view');
        loadData(false);
      } catch (selectionError) {
        const message = selectionError instanceof Error ? selectionError.message : 'Unable to save selection';
        setError(
          message.includes('All approved positions are already filled for this requisition')
            ? 'No remaining openings for this requisition. Another approved hire path has already consumed the available seat.'
            : message
        );
      } finally {
        setLoading(false);
      }
    });
  };

  const saveOffer = () => {
    if (!offerForm.candidateRequisitionId) {
      return;
    }

    const nextErrors: FormErrors = {};
    const requiresPricing = offerForm.action === 'create' || offerForm.action === 'revise';
    const needsClientBilling =
      selectedOfferLink?.requisition.commercialModel === 'contract_margin' ||
      selectedOfferLink?.requisition.commercialModel === 'contract_plus_conversion' ||
      selectedOfferLink?.requisition.commercialModel === 'management_fee';

    if (requiresPricing && !offerForm.candidateCompMonthlyInr && !offerForm.candidateAnnualCtcInr) {
      nextErrors.candidateCompMonthlyInr = 'Enter monthly compensation or annual CTC.';
      nextErrors.candidateAnnualCtcInr = 'Enter annual CTC or monthly compensation.';
    }

    if (requiresPricing && needsClientBilling && !offerForm.clientBillingRateMonthlyInr) {
      nextErrors.clientBillingRateMonthlyInr = 'Client billing rate is required for this commercial model.';
    }

    if (requiresPricing && offerForm.joiningDate && offerForm.expiryAt) {
      const join = new Date(offerForm.joiningDate);
      const expire = new Date(offerForm.expiryAt);
      if (expire < join) {
        nextErrors.expiryAt = 'Offer expiry date must be on or after joining date.';
        nextErrors.joiningDate = 'Joining date must be on or before offer expiry date.';
      }
    }

    if (offerForm.action === 'revise' && !offerForm.revisionReason.trim()) {
      nextErrors.revisionReason = 'Revision reason is required.';
    }

    if (offerForm.action === 'declined' && !offerForm.remarks.trim()) {
      nextErrors.remarks = 'Decline remarks are required.';
    }

    if (offerForm.action !== 'create' && !offerForm.offerId) {
      nextErrors.offerId = 'Create an offer draft before taking this action.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError(
        nextErrors.offerId
          ? nextErrors.offerId
          : 'Please fix the highlighted offer fields before saving.'
      );
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await runOfferAction(offerForm, {
          onSuccess: (message) => { setStatusMessage(message); }
        });
        setDrawerMode('view');
        loadData(false);
      } catch (offerError) {
        const message = offerError instanceof Error ? offerError.message : 'Unable to save offer';
        const nextErrors: FormErrors = {};

        if (message.includes('Candidate monthly compensation or annual CTC is required')) {
          nextErrors.candidateCompMonthlyInr = 'Enter monthly compensation or annual CTC.';
          nextErrors.candidateAnnualCtcInr = 'Enter annual CTC or monthly compensation.';
        }

        if (message.includes('Client billing rate is required')) {
          nextErrors.clientBillingRateMonthlyInr = 'Client billing rate is required for this commercial model.';
        }

        if (message.includes('Decline reason or response remarks are required')) {
          nextErrors.remarks = 'Decline remarks are required.';
        }

        if (message.includes('active offer')) {
          nextErrors.offerId = 'This candidate already has an active offer. Use Revise instead of Create draft.';
        }

        if (message.includes('All openings for this requisition are already consumed by accepted hire paths')) {
          nextErrors.offerId = 'This requisition has no remaining openings. Close or decline another accepted path before moving this candidate ahead.';
        }

        setFormErrors(nextErrors);
        setError(
          message.includes('All openings for this requisition are already consumed by accepted hire paths')
            ? 'No remaining openings for this requisition. Another accepted hire path has already consumed the available seat.'
            : message
        );
      } finally {
        setLoading(false);
      }
    });
  };

  const startOnboarding = (offerId: string) => {
    setLoading(true);
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson('/api/v1/hire/offers/' + offerId + '/onboarding', {
          method: 'POST'
        });
        setStatusMessage('Onboarding case started');
        loadData(false);
      } catch (onboardingError) {
        const message =
          onboardingError instanceof Error ? onboardingError.message : 'Unable to start onboarding';
        setError(
          message.includes('All openings for this requisition are already consumed by accepted hire paths')
            ? 'No remaining openings for this requisition. Another accepted hire path has already consumed the available seat.'
            : message
        );
      } finally {
        setLoading(false);
      }
    });
  };

  const saveInterviewOutcome = () => {
    if (!interviewOutcomeForm.roundId) {
      return;
    }

    const nextErrors: FormErrors = {};

    if ((interviewOutcomeForm.status === 'failed' || interviewOutcomeForm.status === 'hold') && !interviewOutcomeForm.outcomeReasonId) {
      nextErrors.outcomeReasonId = 'Outcome reason is required.';
    }

    if (interviewOutcomeForm.rating !== '' && (Number(interviewOutcomeForm.rating) < 1 || Number(interviewOutcomeForm.rating) > 5)) {
      nextErrors.rating = 'Rating must be between 1 and 5.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson('/api/v1/hire/interview-rounds/' + interviewOutcomeForm.roundId, {
          method: 'PATCH',
          body: JSON.stringify({
            status: interviewOutcomeForm.status,
            outcomeReasonId: interviewOutcomeForm.outcomeReasonId || null,
            rating: interviewOutcomeForm.rating || null,
            panelOrClientFeedback: interviewOutcomeForm.panelOrClientFeedback || null,
            candidateExperienceFeedback: interviewOutcomeForm.candidateExperienceFeedback || null,
            clientFeedbackDate: interviewOutcomeForm.clientFeedbackDate || null,
            externalPortalSubmitted: interviewOutcomeForm.externalPortalSubmitted,
            externalPortalReference: interviewOutcomeForm.externalPortalReference || null,
            externalPortalSubmittedDate: interviewOutcomeForm.externalPortalSubmittedDate || null,
            followUpDate: interviewOutcomeForm.followUpDate || null
          })
        });
        setStatusMessage('Interview outcome recorded');
        setDrawerMode('view');
        loadData(false);
      } catch (outcomeError) {
        setError(outcomeError instanceof Error ? outcomeError.message : 'Unable to record interview outcome');
      } finally {
        setLoading(false);
      }
    });
  };

  const saveInterviewReschedule = () => {
    const nextErrors: FormErrors = {};
    if (!interviewRescheduleForm.roundId) {
      return;
    }

    if (!interviewRescheduleForm.scheduledAt) {
      nextErrors.scheduledAt = 'Scheduled date and time is required.';
    } else if (new Date(interviewRescheduleForm.scheduledAt) <= new Date()) {
      nextErrors.scheduledAt = 'Reschedule for a future date and time.';
    } else {
      const currentRound = selectedCandidate?.requisitionLinks
        .flatMap((link) => link.interviewRounds)
        .find((round) => round.id === interviewRescheduleForm.roundId);
      if (currentRound?.scheduledAt && new Date(interviewRescheduleForm.scheduledAt) <= new Date(currentRound.scheduledAt)) {
        nextErrors.scheduledAt = 'Rescheduled time must be after the current scheduled time.';
      }
    }

    if (!interviewRescheduleForm.reason?.trim()) {
      nextErrors.reason = 'Reschedule reason is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson('/api/v1/hire/interview-rounds/' + interviewRescheduleForm.roundId + '/reschedule', {
          method: 'POST',
          body: JSON.stringify({
            scheduledAt: new Date(interviewRescheduleForm.scheduledAt).toISOString(),
            reason: interviewRescheduleForm.reason || null,
            modeId: interviewRescheduleForm.modeId || null,
            modeLinkOrVenue: interviewRescheduleForm.modeLinkOrVenue || null
          })
        });
        setStatusMessage('Interview rescheduled');
        setDrawerMode('view');
        loadData(false);
      } catch (rescheduleError) {
        setError(rescheduleError instanceof Error ? rescheduleError.message : 'Unable to reschedule interview');
      } finally {
        setLoading(false);
      }
    });
  };

  const saveSubmission = () => {
    if (!submissionForm.candidateRequisitionId) {
      return;
    }

    const nextErrors: FormErrors = {};

    if (!submissionForm.submittedAt) {
      nextErrors.submittedAt = 'Submission date is required.';
    } else if (isFutureDate(submissionForm.submittedAt)) {
      nextErrors.submittedAt = 'Submission date cannot be in the future.';
    }

    if (!submissionForm.clientContactId) {
      nextErrors.clientContactId = 'Client SPOC is required.';
    }

    if (submissionForm.externalPortalSubmitted) {
      if (!submissionForm.externalPortalReference?.trim()) {
        nextErrors.externalPortalReference = 'Portal reference is required.';
      }
      if (!submissionForm.externalPortalSubmittedAt) {
        nextErrors.externalPortalSubmittedAt = 'Portal submission date is required.';
      } else if (isFutureDate(submissionForm.externalPortalSubmittedAt) || isBeforeDate(submissionForm.externalPortalSubmittedAt, submissionForm.submittedAt)) {
        nextErrors.externalPortalSubmittedAt = 'Portal submission date must be between the submission date and today.';
      }
    }
    for (const [field, label] of [
      ['clientFeedbackAt', `${feedbackSourceLabel} feedback date`],
      ['candidateFeedbackAt', 'Candidate feedback date']
    ] as const) {
      const value = submissionForm[field];
      if (value && (isFutureDate(value) || isBeforeDate(value, submissionForm.submittedAt))) {
        nextErrors[field] = `${label} must be between the submission date and today.`;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setLoading(true);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const body = {
          submittedAt: submissionForm.submittedAt || null,
          clientContactId: submissionForm.clientContactId || null,
          externalPortalSubmitted: submissionForm.externalPortalSubmitted,
          externalPortalReference: submissionForm.externalPortalReference || null,
          externalPortalSubmittedAt: submissionForm.externalPortalSubmittedAt || null,
          fourthDayFollowUpAt: submissionForm.fourthDayFollowUpAt || null,
          eighthDayFollowUpAt: submissionForm.eighthDayFollowUpAt || null,
          nextFollowUpAt: submissionForm.nextFollowUpAt || null,
          clientFeedback: submissionForm.clientFeedback || null,
          clientFeedbackAt: submissionForm.clientFeedbackAt || null,
          candidateFeedback: submissionForm.candidateFeedback || null,
          candidateFeedbackAt: submissionForm.candidateFeedbackAt || null,
          status: submissionForm.status,
          remarks: submissionForm.remarks || null
        };

        if (submissionForm.submissionId) {
          await requestJson('/api/v1/hire/candidate-submissions/' + submissionForm.submissionId, {
            method: 'PATCH',
            body: JSON.stringify(body)
          });
        } else {
          const response = await requestJson<{ emailDelivery?: { status: 'sent' | 'failed'; errorMessage?: string } }>(
            '/api/v1/hire/candidate-requisitions/' + submissionForm.candidateRequisitionId + '/submissions',
            {
              method: 'POST',
              body: JSON.stringify(body)
            }
          );
          if (response.emailDelivery?.status === 'failed') {
            setStatusMessage('Candidate submission was saved, but the client email could not be delivered. Check email settings and retry the submission.');
            setDrawerMode('view');
            loadData(false);
            return;
          }
        }

        setStatusMessage(submissionForm.submissionId ? 'Submission updated' : 'Candidate submitted to client');
        setDrawerMode('view');
        loadData(false);
      } catch (submissionError) {
        setError(submissionError instanceof Error ? submissionError.message : 'Unable to save submission');
      } finally {
        setLoading(false);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Candidates"
          value={candidates.length}
          hint="Central candidate database for Hire sourcing."
        />
        <StatCard
          label="Linked"
          value={linkedCount}
          hint="Candidate-to-requisition applications currently recorded."
          tone="success"
        />
        <StatCard
          label="Attention"
          value={flaggedCount + unlinkedCount}
          hint="Flagged candidates plus profiles not yet linked to a requisition."
          tone="warning"
        />
      </div>

      <SectionCard
        title="Candidate database"
        actions={
          <button type="button" onClick={openCandidateDrawer} className="btn-primary">
            Add candidate
          </button>
        }
      >
        <div className="filter-bar">
          <div className="control-input min-w-[16rem]">
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); }}
              placeholder="Name, email, phone, position"
              className="w-full bg-transparent outline-none"
            />
          </div>
          <div className="control-input min-w-[11rem]">
            <select
              value={candidateFilters.sourceChannelId}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, sourceChannelId: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="">All sources</option>
              {referenceData.sourceChannels.map((channel) => (
                <option key={channel.id} value={channel.id}>{channel.channel}</option>
              ))}
            </select>
          </div>
          <div className="control-input min-w-[12rem]">
            <select
              value={candidateFilters.ownerMembershipId}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, ownerMembershipId: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="">All recruiters</option>
              {referenceData.memberships.map((membership) => (
                <option key={membership.id} value={membership.id}>
                  {membership.user.displayName || membership.user.email}
                </option>
              ))}
            </select>
          </div>
          <div className="control-input min-w-[11rem]">
            <select
              value={candidateFilters.status}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, status: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="">All statuses</option>
              <option value="sourced">Sourced</option>
              <option value="screening">Screening</option>
              <option value="submitted_to_client">Submitted</option>
              <option value="in_interview">Interviewing</option>
              <option value="selected">Selected</option>
              <option value="offer">Offer</option>
              <option value="joined">Joined</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="on_hold">On hold</option>
            </select>
          </div>
          <div className="control-input min-w-[14rem]">
            <select
              value={candidateFilters.requisitionId}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, requisitionId: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="">All requisitions</option>
              {referenceData.requisitions.map((requisition) => (
                <option key={requisition.id} value={requisition.id}>
                  {requisition.requisitionCode} / {requisition.positionTitle}
                </option>
              ))}
            </select>
          </div>
          <div className="control-input min-w-[10rem]">
            <select
              value={candidateFilters.cityId}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, cityId: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="">All cities</option>
              {referenceData.cities.map((city) => (
                <option key={city.id} value={city.id}>{city.city}, {city.state}</option>
              ))}
            </select>
          </div>
          <div className="control-input min-w-[10rem]">
            <select
              value={candidateFilters.skillId}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, skillId: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="">All skills</option>
              {referenceData.skills.map((skill) => (
                <option key={skill.id} value={skill.id}>{skill.name}</option>
              ))}
            </select>
          </div>
          <div className="control-input min-w-[9rem]">
            <select
              value={candidateFilters.flagged}
              onChange={(event) => { setCandidateFilters({ ...candidateFilters, flagged: event.target.value }); }}
              className="w-full bg-transparent outline-none"
            >
              <option value="all">All</option>
              <option value="yes">Flagged only</option>
              <option value="no">Not flagged</option>
            </select>
          </div>
          <FormattedDateInput
            value={candidateFilters.dateFrom}
            onChange={(event) => { setCandidateFilters({ ...candidateFilters, dateFrom: event.target.value }); }}
            className="control-input min-w-[9rem]"
            aria-label="Date from"
          />
          <FormattedDateInput
            value={candidateFilters.dateTo}
            onChange={(event) => { setCandidateFilters({ ...candidateFilters, dateTo: event.target.value }); }}
            className="control-input min-w-[9rem]"
            aria-label="Date to"
          />
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCandidateFilters(emptyCandidateFilters);
            }}
            className="btn-secondary"
          >
            Reset
          </button>
          {(loading || pending) && (
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[color:var(--text-muted)]">
              <InlineSpinner /> Loading
            </span>
          )}
        </div>

        {statusMessage && !drawerMode ? (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
            {statusMessage}
          </div>
        ) : null}
        {error && !drawerMode ? (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-sm animate-fadeIn">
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
          <div className="table-grid-header sticky top-0 z-20 bg-white lg:grid-cols-[1.35fr_0.9fr_0.85fr_0.9fr_1.55fr]">
            <span>Candidate</span>
            <span>Tracker</span>
            <span>Experience</span>
            <span>Compensation</span>
            <span>Applications</span>
          </div>
          {loading ? (
            Array.from({ length: 5 }).map((_, rowIndex) => (
              <div
                key={'candidate-skeleton-' + String(rowIndex)}
                className="table-grid-row lg:grid-cols-[1.35fr_0.9fr_0.85fr_0.9fr_1.55fr]"
              >
                <div className="space-y-2">
                  <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-48 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
              </div>
            ))
          ) : visibleCandidates.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              {candidates.length === 0
                ? 'No candidates loaded. Refresh the page or check access if this tenant has candidate records.'
                : hasCandidateFilters(candidateFilters, search)
                  ? 'No candidates match your current filters.'
                  : 'No candidates found.'}
            </div>
          ) : (
            visibleCandidates.map((candidate) => (
              <div
                key={candidate.id}
                className="table-grid-row items-start lg:grid-cols-[1.35fr_0.9fr_0.85fr_0.9fr_1.55fr]"
              >
                <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{candidate.fullName}</div>
                    <div className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                      {[candidate.email, candidate.phone, candidate.currentCity?.city]
                        .filter(Boolean)
                        .join(' / ') || 'Internal source'}
                    </div>
                    {candidate.positionTitle ? (
                      <div className="mt-2 text-xs font-semibold text-slate-700">{candidate.positionTitle}</div>
                    ) : null}
                    {candidate.isFlagged ? (
                      <span className="mt-2 inline-flex rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                        Flagged
                      </span>
                    ) : null}
                    {candidate.skills.length > 0 ? (
                      <div className="mt-3 flex max-w-md flex-wrap gap-1.5">
                        {candidate.skills.slice(0, 4).map((candidateSkill) => (
                          <span
                            key={candidateSkill.skillId}
                            className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700"
                          >
                            {candidateSkill.skill.name}
                          </span>
                        ))}
                        {candidate.skills.length > 4 ? (
                          <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-500">
                            +{candidate.skills.length - 4}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">
                    <div className="font-semibold text-slate-800">
                      {formatShortDate(candidate.candidateDate) ?? '-'}
                    </div>
                    <div className="mt-1">Source: {candidate.defaultSourceChannel?.channel ?? '-'}</div>
                    <div>Recruiter: {actorLabel(candidate.owner)}</div>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">
                    <div>{candidate.totalExperienceYears ?? '-'} yrs total</div>
                    <div>{candidate.relevantExperienceYears ?? '-'} yrs relevant</div>
                    <div>{candidate.noticePeriod?.label ?? 'Notice not set'}</div>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">
                    <div>Current {formatMoney(candidate.currentCtcMonthlyInr)}</div>
                    <div>Expected {formatMoney(candidate.expectedCtcMonthlyInr)}</div>
                </div>
                <div>
                  {latestApplication(candidate) ? (
                    ((link) => {
                      const screeningLabel = screeningStageLabel(link);
                      const submissionLabel = submissionStageLabel(link);
                      const interviewLabel = interviewStageLabel(link);
                      const selectionLabel = selectionStageLabel(link);
                      const offerLabel = offerStageLabel(link);
                      const clientInterview = link.interviewRounds.find(
                        (round) =>
                          round.conductor === 'client' &&
                          !['cleared', 'rejected', 'cancelled'].includes(round.status)
                      );
                      return (
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                                {candidate.requisitionLinks.length} application{candidate.requisitionLinks.length === 1 ? '' : 's'}
                              </div>
                              <p className="mt-1 text-sm font-semibold leading-5 text-slate-900">
                                {applicationLabel(link)}
                              </p>
                              <p className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                                {applicationMetaLabel(link)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => { openCandidateView(candidate); }}
                              className="btn-secondary shrink-0 !rounded-full !px-4 !py-2"
                            >
                              View
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[color:var(--text-muted)]">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(isStageComplete(screeningLabel, 'pending'))} />
                              Screen {screeningLabel}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(isStageComplete(submissionLabel, 'pending'))} />
                              Submit {submissionLabel}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(isStageComplete(interviewLabel, 'pending'))} />
                              Interview {interviewLabel}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(isStageComplete(selectionLabel, 'pending'))} />
                              Selection {selectionLabel}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(isStageComplete(offerLabel, 'pending'))} />
                              Offer {offerLabel}
                            </span>
                          </div>
                          {clientInterview ? (
                            <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
                              <span className="font-semibold">Client interview:</span>{' '}
                              {clientInterview.roundType.name} / {formatDateTime(clientInterview.scheduledAt)}
                            </div>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <span className="font-semibold text-slate-600">
                              {commercialLabel(link.requisition.commercialModel)}
                            </span>
                            {candidate.requisitionLinks.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  openCandidateView(candidate);
                                  setCandidateViewTab('requisitions');
                                }}
                                className="font-semibold text-red-600 hover:text-red-700"
                              >
                                +{candidate.requisitionLinks.length - 1} previous
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })(latestApplication(candidate))
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-[color:var(--text-muted)]">No requisition linked</span>
                      <button
                        type="button"
                        onClick={() => { openCandidateView(candidate); }}
                        className="btn-secondary shrink-0 !rounded-full !px-4 !py-2"
                      >
                        View
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      {drawerMode ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !loading && !pending) {
              closeDrawer();
            }
          }}
        >
          <div className="h-full w-full max-w-4xl overflow-y-auto rounded-lg bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Candidate sourcing</p>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900">
                  {drawerMode === 'candidate'
                    ? selectedCandidateId ? 'Edit candidate' : 'Add candidate'
                    : drawerMode === 'view'
                      ? selectedCandidate?.fullName ?? 'Candidate details'
                    : drawerMode === 'link'
                      ? 'Link candidate'
                      : drawerMode === 'pipeline'
                        ? 'Candidate pipeline'
                        : drawerMode === 'screening'
                          ? 'Record screening'
                    : drawerMode === 'submission'
                      ? 'Client submission'
                      : drawerMode === 'selection'
                        ? 'Record selection'
                        : drawerMode === 'offer'
                          ? 'Manage offer'
                        : drawerMode === 'interview-outcome'
                          ? 'Record interview outcome'
                        : drawerMode === 'interview-reschedule'
                          ? 'Reschedule interview'
                          : 'Schedule interview'}
                </h2>
              </div>
              <button type="button" onClick={closeDrawer} className="btn-secondary">
                  {drawerMode === 'screening' || drawerMode === 'submission' || drawerMode === 'selection' || drawerMode === 'offer' || drawerMode === 'interview' || drawerMode === 'interview-outcome' || drawerMode === 'interview-reschedule' || (drawerMode === 'candidate' && selectedCandidateId)
                  ? 'Back'
                  : 'Close'}
              </button>
            </div>

            {statusMessage ? (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                {statusMessage}
              </div>
            ) : null}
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

            {drawerMode === 'candidate' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Profile">
                  <label>
                    <FormLabel>Full name *</FormLabel>
                    <input
                      value={candidateForm.fullName}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, fullName: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.fullName))}
                    />
                    <FieldError message={formErrors.fullName} />
                  </label>
                  <label>
                    <FormLabel>Phone</FormLabel>
                    <input
                      value={candidateForm.phone}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, phone: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.phone))}
                      placeholder="10-digit mobile number"
                    />
                    <FieldError message={formErrors.phone} />
                  </label>
                  <label>
                    <FormLabel>Email</FormLabel>
                    <input
                      type="email"
                      value={candidateForm.email}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, email: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.email))}
                      placeholder="candidate@example.com"
                    />
                    <FieldError message={formErrors.email} />
                  </label>
                  <label>
                    <FormLabel>Current city</FormLabel>
                    <select
                      value={candidateForm.currentCityId}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, currentCityId: event.target.value }); }}
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.cities.map((city) => (
                        <option key={city.id} value={city.id}>
                          {city.city}, {city.state}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="md:col-span-2 text-xs font-semibold text-slate-500">
                    At least one contact detail is required: email or phone.
                  </p>
                </FormSection>

                <FormSection title="Tracker details">
                  <label>
                    <FormLabel>Candidate&apos;s target position</FormLabel>
                    <input
                      value={candidateForm.positionTitle}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, positionTitle: event.target.value }); }}
                      className={fieldClass}
                      placeholder="Role discussed with candidate"
                    />
                  </label>
                  <label>
                    <FormLabel>Candidate added to tracker on</FormLabel>
                    <FormattedDateInput
                      value={candidateForm.candidateDate}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, candidateDate: event.target.value }); }}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Source</FormLabel>
                    <select
                      value={candidateForm.defaultSourceChannelId}
                      onChange={(event) =>
                        { setCandidateForm({ ...candidateForm, defaultSourceChannelId: event.target.value }); }
                      }
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.sourceChannels.map((channel) => (
                        <option key={channel.id} value={channel.id}>{channel.channel}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FormLabel>Recruiter name</FormLabel>
                    <select
                      value={candidateForm.ownerMembershipId}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, ownerMembershipId: event.target.value }); }}
                      className={fieldClass}
                    >
                      <option value="">Logged-in recruiter</option>
                      {referenceData.memberships.map((membership) => (
                        <option key={membership.id} value={membership.id}>
                          {membership.user.displayName || membership.user.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Remarks</FormLabel>
                    <textarea
                      value={candidateForm.remarks}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, remarks: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                      placeholder="Recruiter notes, discussion summary, availability caveats"
                    />
                  </label>
                </FormSection>

                <FormSection title="Skill set">
                  <div className="md:col-span-2 space-y-4">
                    <div className="flex gap-2 items-end">
                      <div className="flex-1">
                        <FormLabel>Search / Add Skill</FormLabel>
                        <input
                          type="text"
                          value={skillSearchQuery}
                          onChange={(e) => { setSkillSearchQuery(e.target.value); }}
                          className={`${fieldClass} mt-1`}
                          placeholder="Type to search or add a skill..."
                        />
                      </div>
                      {skillSearchQuery.trim() && !referenceData.skills.some(
                        (s) => s.name.toLowerCase() === skillSearchQuery.trim().toLowerCase()
                      ) ? (
                        <button
                          type="button"
                          onClick={handleCreateSkillFromForm}
                          className="btn-primary !py-2.5"
                        >
                          Add to Master
                        </button>
                      ) : null}
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)] mb-2">Selected Skills</p>
                      <div className="flex flex-wrap gap-2">
                        {candidateForm.skillIds.map((id) => {
                          const skill = referenceData.skills.find((s) => s.id === id);
                          if (!skill) return null;
                          return (
                            <span
                              key={id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-red-500 bg-red-50 px-3 py-1 text-sm font-semibold text-red-700 shadow-sm"
                            >
                              {skill.name}
                              <button
                                type="button"
                                onClick={() => { toggleCandidateSkill(id); }}
                                className="text-red-500 hover:text-red-700 text-xs font-bold font-mono focus:outline-none"
                                aria-label={`Remove skill ${skill.name}`}
                              >
                                &times;
                              </button>
                            </span>
                          );
                        })}
                        {candidateForm.skillIds.length === 0 ? (
                          <span className="text-sm text-[color:var(--text-muted)] italic">No skills selected.</span>
                        ) : null}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)] mb-2">
                        {skillSearchQuery.trim() ? 'Search Results' : 'Suggested Skills'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {(skillSearchQuery.trim()
                          ? referenceData.skills.filter((skill) =>
                              skill.name.toLowerCase().includes(skillSearchQuery.toLowerCase())
                            )
                          : referenceData.skills.slice(0, 15)
                        ).map((skill) => {
                          const selected = candidateForm.skillIds.includes(skill.id);
                          if (selected) return null;
                          return (
                            <button
                              key={skill.id}
                              type="button"
                              onClick={() => { toggleCandidateSkill(skill.id); }}
                              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-slate-400"
                            >
                              + {skill.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </FormSection>

                <FormSection title="Experience and compensation">
                  <label>
                    <FormLabel>Total experience</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={candidateForm.totalExperienceYears}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, totalExperienceYears: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.totalExperienceYears))}
                    />
                    <FieldError message={formErrors.totalExperienceYears} />
                  </label>
                  <label>
                    <FormLabel>Relevant experience</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={candidateForm.relevantExperienceYears}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, relevantExperienceYears: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.relevantExperienceYears))}
                    />
                    <FieldError message={formErrors.relevantExperienceYears} />
                  </label>
                  <label>
                    <FormLabel>Current CTC monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={candidateForm.currentCtcMonthlyInr}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, currentCtcMonthlyInr: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.currentCtcMonthlyInr))}
                    />
                    <FieldError message={formErrors.currentCtcMonthlyInr} />
                  </label>
                  <label>
                    <FormLabel>Expected CTC monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={candidateForm.expectedCtcMonthlyInr}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, expectedCtcMonthlyInr: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.expectedCtcMonthlyInr))}
                    />
                    <FieldError message={formErrors.expectedCtcMonthlyInr} />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Notice period</FormLabel>
                    <select
                      value={candidateForm.noticePeriodId}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, noticePeriodId: event.target.value }); }}
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.noticePeriods.map((noticePeriod) => (
                        <option key={noticePeriod.id} value={noticePeriod.id}>
                          {noticePeriod.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </FormSection>

                <FormSection title="Resume">
                  <div className="md:col-span-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {resumeUploadLabel ?? (candidateForm.resumeFileRef ? 'Resume attached' : 'Attach candidate resume')}
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          PDF, DOC, or DOCX up to 10 MB.
                        </p>
                      </div>
                      <input
                        id="hire-resume-upload"
                        type="file"
                        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        className="sr-only"
                        onChange={(event) => {
                          uploadResume(event.target.files?.[0] ?? null);
                          event.currentTarget.value = '';
                        }}
                      />
                      <label
                        htmlFor="hire-resume-upload"
                        className={`btn-secondary cursor-pointer text-center ${resumeUploading ? 'pointer-events-none opacity-60' : ''}`}
                      >
                        {resumeUploading ? 'Uploading...' : candidateForm.resumeFileRef ? 'Replace resume' : 'Upload resume'}
                      </label>
                    </div>
                  </div>
                  <label className="md:col-span-2">
                    <FormLabel>Resume reference</FormLabel>
                    <input
                      value={candidateForm.resumeFileRef}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, resumeFileRef: event.target.value.slice(0, 500) }); }}
                      className={fieldClass}
                      placeholder="Resume storage reference"
                    />
                  </label>
                </FormSection>

                <FormSection title="Review controls">
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4">
                    <input
                      type="checkbox"
                      checked={candidateForm.isFlagged}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, isFlagged: event.target.checked }); }}
                    />
                    <span className="text-sm font-semibold text-slate-800">Flag this candidate for review</span>
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4">
                    <input
                      type="checkbox"
                      checked={candidateForm.allowDuplicate}
                      onChange={(event) => { setCandidateForm({ ...candidateForm, allowDuplicate: event.target.checked }); }}
                    />
                    <span className="text-sm font-semibold text-slate-800">Allow duplicate override</span>
                  </label>
                  {candidateForm.allowDuplicate ? (
                    <label className="md:col-span-2">
                      <FormLabel>Override justification</FormLabel>
                      <textarea
                        value={candidateForm.duplicateOverrideJustification}
                        onChange={(event) =>
                          { setCandidateForm({
                            ...candidateForm,
                            duplicateOverrideJustification: event.target.value
                          }); }
                        }
                        className={`${fieldClass} min-h-24`}
                      />
                    </label>
                  ) : null}
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveCandidate} disabled={loading || resumeUploading} className="btn-primary">
                    {loading ? 'Saving...' : selectedCandidateId ? 'Update candidate' : 'Save candidate'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'view' ? (
              <div className="mt-6 space-y-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.positionTitle ?? 'Position not set'}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {[selectedCandidate?.email, selectedCandidate?.phone, selectedCandidate?.currentCity?.city]
                          .filter(Boolean)
                          .join(' / ') || 'No contact details'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full bg-white px-2 py-1 font-semibold text-slate-700">
                          Source: {selectedCandidate?.defaultSourceChannel?.channel ?? 'Not set'}
                        </span>
                        <span className="rounded-full bg-white px-2 py-1 font-semibold text-slate-700">
                          Added to tracker: {formatShortDate(selectedCandidate?.candidateDate) ?? '-'}
                        </span>
                        <span className="rounded-full bg-white px-2 py-1 font-semibold text-slate-700">
                          Recruiter: {actorLabel(selectedCandidate?.owner)}
                        </span>
                        {selectedCandidate?.requisitionLinks && selectedCandidate.requisitionLinks.length > 0 ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-800 border border-emerald-200">
                            Linked: {selectedCandidate.requisitionLinks.length} {selectedCandidate.requisitionLinks.length === 1 ? 'requisition' : 'requisitions'}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-600">
                            Not linked
                          </span>
                        )}
                        {selectedCandidate?.isFlagged ? (
                          <span className="rounded-full bg-amber-50 px-2 py-1 font-semibold text-amber-800">
                            Flagged
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => { if (selectedCandidate ) openCandidateEdit(selectedCandidate) ; }}
                        className="btn-secondary"
                      >
                        Edit profile
                      </button>
                      <button
                        type="button"
                        onClick={() => { if (selectedCandidate ) openLinkDrawer(selectedCandidate) ; }}
                        className="btn-primary"
                      >
                        Link requisition
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto border-b border-slate-200">
                  {[
                    ['profile', 'Profile'],
                    ['requisitions', `Requisitions (${selectedCandidate?.requisitionLinks?.length ?? 0})`],
                    ['screening', 'Screening'],
                    ['submissions', 'Submissions'],
                    ['interviews', 'Interviews'],
                    ['selection', 'Selection'],
                    ['offers', 'Offers'],
                    ['audit', 'Activity log']
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setCandidateViewTab(key as typeof candidateViewTab); }}
                      className={
                        candidateViewTab === key
                          ? 'border-b-2 border-red-600 px-3 py-2 text-sm font-semibold text-red-700'
                          : 'px-3 py-2 text-sm font-semibold text-slate-500 hover:text-slate-900'
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {candidateViewTab === 'profile' ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <p className="section-label">Profile</p>
                      <dl className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Full name</dt><dd className="font-semibold text-slate-900">{selectedCandidate?.fullName}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Position</dt><dd className="font-semibold text-slate-900">{selectedCandidate?.positionTitle ?? '-'}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">City</dt><dd className="font-semibold text-slate-900">{selectedCandidate?.currentCity ? `${selectedCandidate.currentCity.city}, ${selectedCandidate.currentCity.state}` : '-'}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Notice</dt><dd className="font-semibold text-slate-900">{selectedCandidate?.noticePeriod?.label ?? '-'}</dd></div>
                      </dl>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <p className="section-label">Compensation</p>
                      <dl className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Total exp.</dt><dd className="font-semibold text-slate-900">{selectedCandidate?.totalExperienceYears ?? '-'} yrs</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Relevant exp.</dt><dd className="font-semibold text-slate-900">{selectedCandidate?.relevantExperienceYears ?? '-'} yrs</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Current CTC</dt><dd className="font-semibold text-slate-900">{formatMoney(selectedCandidate?.currentCtcMonthlyInr ?? null)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Expected CTC</dt><dd className="font-semibold text-slate-900">{formatMoney(selectedCandidate?.expectedCtcMonthlyInr ?? null)}</dd></div>
                      </dl>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-4 md:col-span-2">
                      <p className="section-label">Resume & skills</p>
                      <p className="mt-3 text-sm text-slate-700">
                        Resume: {selectedCandidate?.resumeFileRef ?? 'Not attached'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(selectedCandidate?.skills ?? []).map((candidateSkill) => (
                          <span key={candidateSkill.skillId} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700">
                            {candidateSkill.skill.name}
                          </span>
                        ))}
                        {selectedCandidate?.skills.length ? null : (
                          <span className="text-sm text-[color:var(--text-muted)]">No skills tagged.</span>
                        )}
                      </div>
                      {selectedCandidate?.remarks ? (
                        <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{selectedCandidate.remarks}</p>
                      ) : null}
                    </div>
                  </div>
                ) : candidateViewTab === 'requisitions' ? (
                  <div className="space-y-3">
                    {(selectedCandidate?.requisitionLinks ?? []).map((link) => (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900">
                              {applicationLabel(link)}
                            </p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {link.requisition.client.name} ({link.requisition.client.code}) / {commercialLabel(link.requisition.commercialModel)} / {payrollLabel(link.requisition.payrollRelationship)}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2 text-xs">
                              <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">Status: {humanize(link.status)}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">Source: {link.sourceChannel?.channel ?? 'Not set'}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">Applied: {formatShortDate(link.applicationDate) ?? '-'}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">Owner: {actorLabel(link.owner)}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">Category: {humanize(link.requisition.derivedEmployeeCategory)}</span>
                            </div>
                            <div className="mt-4 grid gap-3 text-xs text-[color:var(--text-muted)] sm:grid-cols-3">
                              <div>
                                <span className="block font-semibold text-slate-700">Screening</span>
                                {link.screenings[0]
                                  ? `${humanize(link.screenings[0].outcome)} / score ${link.screenings[0].score}`
                                  : 'Not recorded'}
                              </div>
                              <div>
                                <span className="block font-semibold text-slate-700">Submission</span>
                                {link.submissions[0]
                                  ? `${humanize(link.submissions[0].status)} / ${formatShortDate(link.submissions[0].submittedAt) ?? '-'}`
                                  : 'Not submitted'}
                              </div>
                              <div>
                                <span className="block font-semibold text-slate-700">Interview</span>
                                {link.interviewRounds[0]
                                  ? `R${link.interviewRounds[0].sequence} ${humanize(link.interviewRounds[0].status)}`
                                  : 'Not scheduled'}
                              </div>
                              <div>
                                <span className="block font-semibold text-slate-700">{selectionStepLabel(link)}</span>
                                {link.selection
                                  ? `${selectionDecisionLabel(link.selection.decision)} / ${selectionClientConfirmationLabel(link.selection.clientConfirmationStatus)}`
                                  : 'Not recorded'}
                              </div>
                              {link.sourceSubValue ? (
                                <div className="sm:col-span-3">
                                  <span className="font-semibold text-slate-700">Source detail:</span>{' '}
                                  {link.sourceSubValue}
                                </div>
                              ) : null}
                            </div>
                            {link.activityEvents.length > 0 ? (
                              <div className="mt-4 border-t border-slate-100 pt-3">
                                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                                  Application log
                                </p>
                                <div className="mt-2 space-y-2">
                                  {link.activityEvents.slice(0, 4).map((event) => (
                                    <div key={event.id} className="flex justify-between gap-4 text-xs text-[color:var(--text-muted)]">
                                      <span>{activityEventLabel(event)} by {actorLabel(event.actorMembership)}</span>
                                      <span className="shrink-0">{new Date(event.createdAt).toLocaleString('en-IN')}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPipelineLinkId(link.id);
                              setCandidateViewTab('screening');
                            }}
                            className="btn-secondary"
                          >
                            Open workflow
                          </button>
                        </div>
                      </div>
                    ))}
                    {selectedCandidate?.requisitionLinks.length ? null : (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-[color:var(--text-muted)]">
                        No requisition linked yet.
                      </div>
                    )}
                  </div>
                ) : candidateViewTab === 'screening' ? (
                  <div className="space-y-3">
                    {(selectedCandidate?.requisitionLinks ?? []).map((link) => (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">{link.requisition.requisitionCode} / {link.requisition.positionTitle}</p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {link.screenings[0]
                                ? `${humanize(link.screenings[0].outcome)} / score ${link.screenings[0].score}`
                                : 'Screening not recorded'}
                            </p>
                          </div>
                          <button type="button" onClick={() => { openScreeningDrawer(selectedCandidate!, link); }} className="btn-secondary">
                            {link.screenings[0] ? 'Record again' : 'Record screening'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : candidateViewTab === 'submissions' ? (
                  <div className="space-y-3">
                    {(selectedCandidate?.requisitionLinks ?? []).map((link) => (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">{link.requisition.requisitionCode} / {link.requisition.positionTitle}</p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {link.submissions[0]
                                ? `${humanize(link.submissions[0].status)} / submitted ${formatShortDate(link.submissions[0].submittedAt) ?? '-'}`
                                : 'Not submitted to client'}
                            </p>
                          </div>
                          <button type="button" onClick={() => { openSubmissionDrawer(selectedCandidate!, link); }} className="btn-secondary">
                            {link.submissions[0] ? 'Update submission' : 'Submit'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : candidateViewTab === 'interviews' ? (
                  <div className="space-y-3">
                    {(selectedCandidate?.requisitionLinks ?? []).map((link) => (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                        <p className="font-semibold text-slate-900">{link.requisition.requisitionCode} / {link.requisition.positionTitle}</p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          {link.requisition.client.name} / {humanize(link.status)}
                        </p>
                        {selectedCandidate ? (
                          <InterviewTimeline
                            link={link}
                            memberships={referenceData.memberships}
                            clientContacts={referenceData.clientContacts}
                            onSchedule={() => { openInterviewDrawer(selectedCandidate, link); }}
                            onOutcome={(round) => { openInterviewOutcomeDrawer(selectedCandidate, link, round); }}
                            onReschedule={(round) => { openInterviewRescheduleDrawer(selectedCandidate, link, round); }}
                          />
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : candidateViewTab === 'selection' ? (
                  <div className="space-y-3">
                    {(selectedCandidate?.requisitionLinks ?? []).map((link) => (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900">{link.requisition.requisitionCode} / {link.requisition.positionTitle}</p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {link.requisition.client.name} / current status {humanize(link.status)}
                            </p>
                            {link.selection ? (
                              <div className="mt-3 space-y-3">
                                <div className="flex flex-wrap gap-2">
                                  <span className={selectionDecisionChipClass(link.selection.decision)}>
                                    {selectionDecisionLabel(link.selection.decision)}
                                  </span>
                                  <span className="status-pill-neutral">
                                    Client: {selectionClientConfirmationLabel(link.selection.clientConfirmationStatus)}
                                  </span>
                                </div>
                                <div className="grid gap-3 text-xs text-[color:var(--text-muted)] sm:grid-cols-2">
                                  <div>
                                    <span className="block font-semibold text-slate-700">Recommended comp</span>
                                    {formatMoney(link.selection.recommendedCompMonthlyInr)}
                                  </div>
                                  <div>
                                    <span className="block font-semibold text-slate-700">Recommended by</span>
                                    {actorLabel(link.selection.recommendedBy)}
                                  </div>
                                  <div>
                                    <span className="block font-semibold text-slate-700">Recommended on</span>
                                    {formatDateTime(link.selection.recommendedAt)}
                                  </div>
                                  <div>
                                    <span className="block font-semibold text-slate-700">Approved by</span>
                                    {actorLabel(link.selection.approvedBy)}
                                  </div>
                                </div>
                                {link.selection.recommendationRemarks ? (
                                  <p className="text-sm leading-6 text-slate-700">{link.selection.recommendationRemarks}</p>
                                ) : null}
                                {link.selection.decisionRemarks ? (
                                  <p className="text-sm leading-6 text-slate-700">{link.selection.decisionRemarks}</p>
                                ) : null}
                              </div>
                            ) : (
                              <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                                {isExternalRequisition(link)
                                  ? 'No selection recommendation or client approval recorded yet.'
                                  : 'No selection recommendation recorded yet.'}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => { if (selectedCandidate ) openSelectionDrawer(selectedCandidate, link) ; }}
                            className="btn-secondary"
                          >
                            {link.selection
                              ? isExternalRequisition(link)
                                ? 'Update approval'
                                : 'Update selection'
                              : isExternalRequisition(link)
                                ? 'Record approval'
                                : 'Record selection'}
                          </button>
                        </div>
                      </div>
                    ))}
                    {selectedCandidate?.requisitionLinks.length ? null : (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-[color:var(--text-muted)]">
                        No requisition linked yet.
                      </div>
                    )}
                  </div>
                ) : candidateViewTab === 'offers' ? (
                  <div className="space-y-3">
             {(selectedCandidate?.requisitionLinks ?? []).map((link) => {
  const latestOffer = link.offers?.[0];
                      return (
                        <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-900">{link.requisition.requisitionCode} / {link.requisition.positionTitle}</p>
                              <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                {link.requisition.client.name} / {commercialLabel(link.requisition.commercialModel)}
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <span className={offerStatusChipClass(latestOffer?.status)}>
                                  {latestOffer ? `V${latestOffer.version} ${offerStatusLabel(latestOffer.status)}` : 'No offer'}
                                </span>
                                {latestOffer?.expiryAt ? (
                                  <span className="status-pill-neutral">Expires {formatDate(latestOffer.expiryAt)}</span>
                                ) : null}
                                {latestOffer?.onboardingCase ? (
                                  <span className="status-pill-success">
                                    {onboardingTrackLabel(latestOffer.onboardingCase.track)} / {humanize(latestOffer.onboardingCase.overallStatus)}
                                  </span>
                                ) : latestOffer?.status === 'accepted' ? (
                                  <span className="status-pill-warning">Onboarding not started</span>
                                ) : null}
                              </div>
{(link.offers?.length ?? 0) > 0 ? (                                <div className="mt-4 space-y-2">
{(link.offers ?? []).map((offer) => (                                    <div key={offer.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-slate-900">Version {offer.version}</span>
                                        <span className={offerStatusChipClass(offer.status)}>{offerStatusLabel(offer.status)}</span>
                                      </div>
                                      <div className="mt-2 grid gap-2 text-xs text-[color:var(--text-muted)] sm:grid-cols-3">
                                        <div><span className="block font-semibold text-slate-700">Candidate monthly</span>{formatMoney(offer.candidateCompMonthlyInr)}</div>
                                        <div><span className="block font-semibold text-slate-700">Annual CTC</span>{formatMoney(offer.candidateAnnualCtcInr)}</div>
                                        <div><span className="block font-semibold text-slate-700">Client billing</span>{formatMoney(offer.clientBillingRateMonthlyInr)}</div>
                                        <div><span className="block font-semibold text-slate-700">Joining</span>{formatDate(offer.joiningDate)}</div>
                                        <div><span className="block font-semibold text-slate-700">Approved by</span>{actorLabel(offer.approvedBy)}</div>
                                        <div><span className="block font-semibold text-slate-700">Released by</span>{actorLabel(offer.releasedBy)}</div>
                                        <div><span className="block font-semibold text-slate-700">Onboarding</span>{offer.onboardingCase ? `${onboardingTrackLabel(offer.onboardingCase.track)} / ${humanize(offer.onboardingCase.overallStatus)}` : '-'}</div>
                                        <div><span className="block font-semibold text-slate-700">BGV</span>{offer.onboardingCase?.prejoining ? humanize(offer.onboardingCase.prejoining.bgvStatus) : '-'}</div>
                                      </div>
                                      {offer.revisionReason ? (
                                        <p className="mt-2 text-xs text-slate-600">Revision: {offer.revisionReason}</p>
                                      ) : null}
                                      {offer.responseRemarks ? (
                                        <p className="mt-2 text-xs text-slate-600">Response: {offer.responseRemarks}</p>
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                                  No offer created yet. Create the first draft after selection approval.
                                </p>
                              )}
                            </div>
                            <div className="flex flex-col gap-2 sm:w-44">
                              {!latestOffer ? (
                                <button type="button" onClick={() => { if (selectedCandidate ) openOfferDrawer(selectedCandidate, link, 'create') ; }} className="btn-primary">
                                  Create offer
                                </button>
                              ) : (
                                <>
                                  {latestOffer.status === 'draft' ? (
                                    <button type="button" onClick={() => { if (selectedCandidate ) triggerOfferShortcut(selectedCandidate, link, 'submit') ; }} className="btn-secondary">
                                      Submit approval
                                    </button>
                                  ) : null}
                                  {latestOffer.status === 'draft' || latestOffer.status === 'pending_approval' ? (
                                    <button type="button" onClick={() => { if (selectedCandidate ) triggerOfferShortcut(selectedCandidate, link, 'approve') ; }} className="btn-secondary">
                                      Approve
                                    </button>
                                  ) : null}
                                  {latestOffer.status === 'approved' ? (
                                    <button type="button" onClick={() => { if (selectedCandidate ) triggerOfferShortcut(selectedCandidate, link, 'release') ; }} className="btn-primary">
                                      Release
                                    </button>
                                  ) : null}
                                  {latestOffer.status === 'released' ? (
                                    <>
                                      <button type="button" onClick={() => { if (selectedCandidate ) triggerOfferShortcut(selectedCandidate, link, 'accepted') ; }} className="btn-secondary">
                                        Accept
                                      </button>
                                      <button type="button" onClick={() => { if (selectedCandidate ) openOfferDrawer(selectedCandidate, link, 'declined') ; }} className="btn-secondary">
                                        Decline
                                      </button>
                                    </>
                                  ) : null}
                                  {latestOffer.status === 'accepted' && !latestOffer.onboardingCase ? (
                                    <button type="button" onClick={() => { startOnboarding(latestOffer.id); }} className="btn-primary">
                                      Start onboarding
                                    </button>
                                  ) : null}
                                  {latestOffer.status !== 'accepted' && latestOffer.status !== 'superseded' ? (
                                    <button type="button" onClick={() => { if (selectedCandidate ) openOfferDrawer(selectedCandidate, link, 'revise') ; }} className="btn-secondary">
                                      Revise
                                    </button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {selectedCandidate?.requisitionLinks.length ? null : (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-[color:var(--text-muted)]">
                        No requisition linked yet.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <p className="section-label">Activity log</p>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Candidate, requisition, submission, and interview changes in recruiter-readable order.
                    </p>
                    <div className="mt-4 space-y-3 text-sm">
                      {selectedCandidate ? (
                        <>
                          {linkTimelineEvents(selectedCandidate).map((item) => {
                            const entry = readableActivityEntry(item, selectedCandidate, referenceData);
                            const visibleDetails = entry.details.filter((detail) => detail.value);

                            return (
                              <div key={item.event.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                  <div>
                                    <p className="text-base font-semibold text-slate-900">{entry.title}</p>
                                    <p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">
                                      {entry.summary}
                                    </p>
                                  </div>
                                  <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500">
                                    {formatDateTime(item.event.createdAt)}
                                  </span>
                                </div>
                                {visibleDetails.length > 0 ? (
                                  <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
                                    {visibleDetails.map((detail) => (
                                      <div key={`${item.event.id}-${detail.label}`} className="rounded-lg bg-white px-3 py-2">
                                        <dt className="font-semibold text-slate-500">{detail.label}</dt>
                                        <dd className="mt-1 font-semibold text-slate-900">{detail.value}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                ) : null}
                              </div>
                            );
                          })}
                          {linkTimelineEvents(selectedCandidate).length === 0 ? (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                              <p className="font-semibold text-slate-900">Candidate created</p>
                              <p className="mt-1 text-[color:var(--text-muted)]">
                                {actorLabel(selectedCandidate.createdBy)} / {new Date(selectedCandidate.createdAt).toLocaleString('en-IN')}
                              </p>
                            </div>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            ) : drawerMode === 'link' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Candidate">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {[selectedCandidate?.email, selectedCandidate?.phone].filter(Boolean).join(' / ') || 'Internal source'}
                    </p>
                    {selectedCandidate?.skills.length ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {selectedCandidate.skills.slice(0, 5).map((candidateSkill) => (
                          <span
                            key={candidateSkill.skillId}
                            className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700"
                          >
                            {candidateSkill.skill.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </FormSection>

                <FormSection title="Requirement link">
                  <label className="md:col-span-2">
                    <FormLabel>Open requisition</FormLabel>
                    <select
                      value={linkForm.requisitionId}
                      onChange={(event) => { setLinkForm({ ...linkForm, requisitionId: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.requisitionId))}
                    >
                      <option value="">Select requisition</option>
                      {referenceData.requisitions.map((requisition) => (
                        <option key={requisition.id} value={requisition.id}>
                          {requisition.requisitionCode} / {requisition.positionTitle} / {requisition.client.name}
                        </option>
                      ))}
                    </select>
                    <FieldError message={formErrors.requisitionId} />
                  </label>
                  {selectedLinkRequisition ? (
                    <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                      <p className="text-sm font-semibold text-slate-900">
                        {selectedLinkRequisition.requisitionCode} / {selectedLinkRequisition.positionTitle}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {selectedLinkRequisition.client.name} ({selectedLinkRequisition.client.code}) / {selectedLinkRequisition.status.replace(/_/g, ' ')}
                      </p>
                    </div>
                  ) : (
                    <p className="md:col-span-2 text-sm text-[color:var(--text-muted)]">
                      Select an open requisition created from an approved department need or accepted client requirement.
                    </p>
                  )}
                </FormSection>

                <FormSection title="Source and ownership">
                  <label>
                    <FormLabel>Source channel</FormLabel>
                    <select
                      value={linkForm.sourceChannelId}
                      onChange={(event) => { setLinkForm({ ...linkForm, sourceChannelId: event.target.value }); }}
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.sourceChannels.map((channel) => (
                        <option key={channel.id} value={channel.id}>
                          {channel.channel}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FormLabel>
                      {selectedSourceChannel?.subFieldKind
                        ? `Source detail (${selectedSourceChannel.subFieldKind})`
                        : 'Source detail'}
                    </FormLabel>
                    <input
                      value={linkForm.sourceSubValue}
                      onChange={(event) => { setLinkForm({ ...linkForm, sourceSubValue: event.target.value }); }}
                      className={fieldClass}
                      placeholder={
                        selectedSourceChannel?.subFieldKind === 'referrer'
                          ? 'Referrer name or employee'
                          : selectedSourceChannel?.subFieldKind === 'agency'
                            ? 'Agency name'
                            : selectedSourceChannel?.subFieldKind === 'platform'
                              ? 'Platform or job board'
                              : selectedSourceChannel?.subFieldKind === 'tool'
                                ? 'Matching tool/run reference'
                                : 'Optional source note'
                      }
                    />
                  </label>
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4 text-sm text-[color:var(--text-muted)]">
                    Link status will start as <span className="font-semibold text-slate-800">sourced</span>. Ownership defaults to the logged-in recruiter for this v1 slice.
                  </div>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={linkCandidate}
                    disabled={loading || !linkForm.requisitionId}
                    className="btn-primary"
                  >
                    {loading ? 'Linking...' : 'Link to requisition'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'pipeline' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Application">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedPipelineLink?.requisition.requisitionCode} / {selectedPipelineLink?.requisition.positionTitle} / {selectedPipelineLink?.requisition.client.name}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        Source: {selectedPipelineLink?.sourceChannel?.channel ?? 'Not set'}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        Status: {humanize(selectedPipelineLink?.status)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        Client: {selectedPipelineLink?.requisition.client.name ?? '-'}
                      </span>
                      <span className="rounded-full bg-red-50 px-2 py-1 font-semibold text-red-700">
                        {commercialLabel(selectedPipelineLink?.requisition.commercialModel)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        {payrollLabel(selectedPipelineLink?.requisition.payrollRelationship)}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-3 text-xs text-[color:var(--text-muted)] sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-slate-700">Employee category:</span>{' '}
                        {humanize(selectedPipelineLink?.requisition.derivedEmployeeCategory)}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Contract term:</span>{' '}
                        {selectedPipelineLink?.requisition.contractTerm ?? 'Not applicable'}
                      </div>
                      <div className="sm:col-span-2">
                        <span className="font-semibold text-slate-700">Conversion:</span>{' '}
                        {conversionSummary(selectedPipelineLink?.requisition.conversionClause)}
                      </div>
                    </div>
                  </div>
                </FormSection>

                <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  {(() => {
                    const screeningLabel = screeningStageLabel(selectedPipelineLink);
                    const submissionLabel = submissionStageLabel(selectedPipelineLink);
                    const interviewLabel = interviewStageLabel(selectedPipelineLink);
                    const selectionLabel = selectionStageLabel(selectedPipelineLink);
                    const offerLabel = offerStageLabel(selectedPipelineLink);

                    return (
                      <>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Workflow
                    </h3>
                    <button
                      type="button"
                      onClick={() => { if (selectedCandidate && selectedPipelineLink ) openLinkDrawer(selectedCandidate) ; }}
                      className="text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                      Link another requisition
                    </button>
                  </div>
                  <div className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => { if (selectedCandidate && selectedPipelineLink ) openScreeningDrawer(selectedCandidate, selectedPipelineLink) ; }}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Screening</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Fit, CTC, availability, notice period and outcome.
                        </span>
                      </span>
                      <span className={pipelineChipClass(isStageComplete(screeningLabel, 'pending'))}>
                        {screeningLabel === 'pending' ? 'Not recorded' : screeningLabel}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (selectedCandidate && selectedPipelineLink ) openSubmissionDrawer(selectedCandidate, selectedPipelineLink) ; }}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Client submission</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Submission status, portal reference, feedback and follow-up dates.
                        </span>
                      </span>
                      <span className={pipelineChipClass(isStageComplete(submissionLabel, 'pending'))}>
                        {submissionLabel === 'pending' ? 'Not submitted' : submissionLabel}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (selectedCandidate && selectedPipelineLink ) openInterviewDrawer(selectedCandidate, selectedPipelineLink) ; }}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Interview rounds</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Internal or client round, schedule, mode and panel.
                        </span>
                      </span>
                      <span className={pipelineChipClass(isStageComplete(interviewLabel, 'pending'))}>
                        {interviewLabel === 'pending'
                          ? 'Not scheduled'
                          : selectedPipelineLink?.interviewRounds[0]
                            ? `${interviewLabel} ${humanize(selectedPipelineLink.interviewRounds[0].status)}`
                            : interviewLabel}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (selectedCandidate && selectedPipelineLink ) openSelectionDrawer(selectedCandidate, selectedPipelineLink) ; }}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">
                          {selectionStepLabel(selectedPipelineLink)}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {isExternalRequisition(selectedPipelineLink)
                            ? 'Recommendation, client approval, and final approval before moving into offer.'
                            : 'Recommendation and final approval before moving into offer.'}
                        </span>
                      </span>
                      <span className={pipelineChipClass(isStageComplete(selectionLabel, 'pending'))}>
                        {selectedPipelineLink?.selection
                          ? isExternalRequisition(selectedPipelineLink)
                            ? `${selectionDecisionLabel(selectedPipelineLink.selection.decision)} / ${selectionClientConfirmationLabel(selectedPipelineLink.selection.clientConfirmationStatus)}`
                            : selectionDecisionLabel(selectedPipelineLink.selection.decision)
                          : selectionLabel === 'pending'
                            ? 'Not recorded'
                            : selectionLabel}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (selectedCandidate && selectedPipelineLink) openOfferDrawer(selectedCandidate, selectedPipelineLink, selectedPipelineLink.offers[0] ? 'submit' : 'create'); }}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Offer</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Versioned offer, approval, release, and candidate response.
                        </span>
                      </span>
                      <span className={pipelineChipClass(isStageComplete(offerLabel, 'pending'))}>
                        {selectedPipelineLink?.offers[0]
                          ? `V${selectedPipelineLink.offers[0].version} ${offerStatusLabel(selectedPipelineLink.offers[0].status)}`
                          : offerLabel === 'pending'
                            ? 'No offer'
                            : offerLabel}
                      </span>
                    </button>
                  </div>
                      </>
                    );
                  })()}
                </section>

                {selectedCandidate && selectedPipelineLink ? (
                  <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Interview timeline
                    </h3>
                    <InterviewTimeline
                      link={selectedPipelineLink}
                      memberships={referenceData.memberships}
                      clientContacts={referenceData.clientContacts}
                      onSchedule={() => { openInterviewDrawer(selectedCandidate, selectedPipelineLink); }}
                      onOutcome={(round) => { openInterviewOutcomeDrawer(selectedCandidate, selectedPipelineLink, round); }}
                      onReschedule={(round) => { openInterviewRescheduleDrawer(selectedCandidate, selectedPipelineLink, round); }}
                    />
                  </section>
                ) : null}

                {selectedPipelineLink?.selection ? (
                  <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">
                      {selectionStepLabel(selectedPipelineLink)} summary
                    </h3>
                    <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
                      <div className="rounded-lg bg-white p-3">
                        <p className="font-semibold text-slate-900">{selectionDecisionLabel(selectedPipelineLink.selection.decision)}</p>
                        <p className="mt-1 text-[color:var(--text-muted)]">
                          Client confirmation: {selectionClientConfirmationLabel(selectedPipelineLink.selection.clientConfirmationStatus)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white p-3">
                        <p className="font-semibold text-slate-900">{formatMoney(selectedPipelineLink.selection.recommendedCompMonthlyInr)}</p>
                        <p className="mt-1 text-[color:var(--text-muted)]">
                          Recommended compensation
                        </p>
                      </div>
                    </div>
                  </section>
                ) : null}

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => { setDrawerMode(null); }} className="btn-secondary">
                    Close
                  </button>
                </div>
              </div>
            ) : drawerMode === 'screening' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Screening context">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedScreeningLink?.requisition.requisitionCode} / {selectedScreeningLink?.requisition.positionTitle} / {selectedScreeningLink?.requisition.client.name}
                    </p>
                    <div className="mt-3 grid gap-3 text-xs text-[color:var(--text-muted)] sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-slate-700">Candidate:</span>{' '}
                        {selectedCandidate?.relevantExperienceYears ?? selectedCandidate?.totalExperienceYears ?? '-'} yrs / {selectedCandidate?.noticePeriod?.label ?? 'notice not set'} / {selectedCandidate?.currentCity?.city ?? 'city not set'}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Requirement:</span>{' '}
                        {selectedScreeningLink?.requisition.workModel ?? 'work model not set'} / {selectedScreeningLink?.requisition.shift ?? 'shift not set'} / target {formatShortDate(selectedScreeningLink?.requisition.targetJoiningDate) ?? '-'}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(selectedScreeningLink?.requisition.skills ?? []).slice(0, 6).map((item) => (
                        <span
                          key={item.skill.id}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700"
                        >
                          {item.skill.name}
                        </span>
                      ))}
                      {selectedScreeningLink?.requisition.skills?.length ? null : (
                        <span className="text-xs text-[color:var(--text-muted)]">No requirement skills tagged.</span>
                      )}
                    </div>
                    {renderRequisitionCommercialContext(selectedScreeningLink?.requisition)}
                  </div>
                </FormSection>

                <FormSection title="Fit check">
                  <label>
                    <FormLabel>Skill fit</FormLabel>
                    <select
                      value={screeningForm.skillFit}
                      onChange={(event) => { setScreeningForm({ ...screeningForm, skillFit: event.target.value }); }}
                      className={fieldClass}
                    >
                      {fitOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FormLabel>Location fit</FormLabel>
                    <select
                      value={screeningForm.locationFit}
                      onChange={(event) => { setScreeningForm({ ...screeningForm, locationFit: event.target.value }); }}
                      className={fieldClass}
                    >
                      {fitOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FormLabel>Shift fit</FormLabel>
                    <select
                      value={screeningForm.shiftFit}
                      onChange={(event) => { setScreeningForm({ ...screeningForm, shiftFit: event.target.value }); }}
                      className={fieldClass}
                    >
                      {fitOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FormLabel>Score</FormLabel>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      value={screeningForm.score}
                      onChange={(event) => { setScreeningForm({ ...screeningForm, score: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.score))}
                    />
                    <FieldError message={formErrors.score} />
                  </label>
                </FormSection>

                <FormSection title="Compensation and availability">
                  <label>
                    <FormLabel>Confirmed CTC monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={screeningForm.confirmedCtcMonthlyInr}
                      onChange={(event) =>
                        { setScreeningForm({ ...screeningForm, confirmedCtcMonthlyInr: event.target.value }); }
                      }
                      className={getControlClass(Boolean(formErrors.confirmedCtcMonthlyInr))}
                    />
                    <FieldError message={formErrors.confirmedCtcMonthlyInr} />
                  </label>
                  <label>
                    <FormLabel>Available from</FormLabel>
                    <FormattedDateInput
                      value={screeningForm.confirmedAvailabilityDate}
                      onChange={(event) =>
                        {
                          const confirmedAvailabilityDate = event.target.value;
                          setScreeningForm({
                            ...screeningForm,
                            confirmedAvailabilityDate,
                            confirmedAvailabilityEndDate:
                              !screeningForm.confirmedAvailabilityEndDate ||
                              screeningForm.confirmedAvailabilityEndDate < confirmedAvailabilityDate
                                ? confirmedAvailabilityDate
                                : screeningForm.confirmedAvailabilityEndDate
                          });
                        }
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Available to</FormLabel>
                    <FormattedDateInput
                      value={screeningForm.confirmedAvailabilityEndDate}
                      onChange={(event) => {
                        const confirmedAvailabilityEndDate = event.target.value;
                        if (
                          screeningForm.confirmedAvailabilityDate &&
                          confirmedAvailabilityEndDate &&
                          confirmedAvailabilityEndDate < screeningForm.confirmedAvailabilityDate
                        ) {
                          setFormErrors((current) => ({
                            ...current,
                            confirmedAvailabilityEndDate: 'Available to date cannot be earlier than available from date.'
                          }));
                          return;
                        }
                        setFormErrors((current) => {
                          const { confirmedAvailabilityEndDate: _removed, ...rest } = current;
                          return rest;
                        });
                        setScreeningForm({ ...screeningForm, confirmedAvailabilityEndDate });
                      }}
                      className={getControlClass(Boolean(formErrors.confirmedAvailabilityEndDate))}
                    />
                    <FieldError message={formErrors.confirmedAvailabilityEndDate} />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Confirmed notice period</FormLabel>
                    <select
                      value={screeningForm.confirmedNoticePeriodId}
                      onChange={(event) =>
                        { setScreeningForm({ ...screeningForm, confirmedNoticePeriodId: event.target.value }); }
                      }
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.noticePeriods.map((noticePeriod) => (
                        <option key={noticePeriod.id} value={noticePeriod.id}>
                          {noticePeriod.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </FormSection>

                <FormSection title="Decision">
                  <label>
                    <FormLabel>Outcome</FormLabel>
                    <select
                      value={screeningForm.outcome}
                      onChange={(event) =>
                        { setScreeningForm({
                          ...screeningForm,
                          outcome: event.target.value,
                          reasonId: event.target.value === 'rejected' ? screeningForm.reasonId : ''
                        }); }
                      }
                      className={getControlClass(Boolean(formErrors.outcome))}
                    >
                      <option value="shortlisted">Shortlisted</option>
                      <option value="rejected">Rejected</option>
                      <option value="not_reachable">Not reachable</option>
                      <option value="not_interested">Not interested</option>
                      <option value="on_hold_requirement">On hold - requirement</option>
                    </select>
                    <FieldError message={formErrors.outcome} />
                  </label>
                  {screeningForm.outcome === 'rejected' ? (
                    <label>
                      <FormLabel>Rejection reason</FormLabel>
                      <select
                        value={screeningForm.reasonId}
                        onChange={(event) => { setScreeningForm({ ...screeningForm, reasonId: event.target.value }); }}
                        className={getControlClass(Boolean(formErrors.reasonId))}
                      >
                        <option value="">Select reason</option>
                        {referenceData.rejectionReasons.map((reason) => (
                          <option key={reason.id} value={reason.id}>
                            {reason.category} / {reason.value}
                          </option>
                        ))}
                      </select>
                      <FieldError message={formErrors.reasonId} />
                    </label>
                  ) : null}
                  <label className="md:col-span-2">
                    <FormLabel>Remarks</FormLabel>
                    <textarea
                      value={screeningForm.remarks}
                      onChange={(event) => { setScreeningForm({ ...screeningForm, remarks: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveScreening} disabled={loading} className="btn-primary">
                    {loading ? 'Saving...' : 'Save screening'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'submission' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Candidate and requirement">
                  <div className="md:col-span-2 rounded-lg border border-[color:var(--border)] bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedSubmissionLink?.requisition.requisitionCode} / {selectedSubmissionLink?.requisition.positionTitle} / {selectedSubmissionLink?.requisition.client.name}
                    </p>
                    {renderRequisitionCommercialContext(selectedSubmissionLink?.requisition)}
                  </div>
                </FormSection>

                <FormSection title="Submission">
                  <label>
                    <FormLabel>Submitted date *</FormLabel>
                    <FormattedDateInput
                      value={submissionForm.submittedAt}
                      onChange={(event) => { setSubmissionForm({ ...submissionForm, submittedAt: event.target.value }); }}
                      max={todayIsoDate()}
                      className={getControlClass(Boolean(formErrors.submittedAt))}
                    />
                    <FieldError message={formErrors.submittedAt} />
                  </label>
                  <label>
                    <FormLabel>Status</FormLabel>
                    <select
                      value={submissionForm.status}
                      onChange={(event) => { setSubmissionForm({ ...submissionForm, status: event.target.value }); }}
                      className={fieldClass}
                    >
                      <option value="submitted">Submitted</option>
                      <option value="awaiting_feedback">Awaiting feedback</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="rejected">Rejected</option>
                      <option value="hold">Hold</option>
                      <option value="withdrawn">Withdrawn</option>
                    </select>
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Client SPOC *</FormLabel>
                    <select
                      value={submissionForm.clientContactId}
                      onChange={(event) => { setSubmissionForm({ ...submissionForm, clientContactId: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.clientContactId))}
                    >
                      <option value="">Select SPOC contact</option>
                      {referenceData.clientContacts
                        .filter((contact) => contact.clientId === selectedSubmissionLink?.requisition.client.id)
                        .map((contact) => (
                          <option key={contact.id} value={contact.id}>
                            {contact.name}
                            {contact.roleTitle ? ` / ${contact.roleTitle}` : ''}
                          </option>
                        ))}
                    </select>
                    <FieldError message={formErrors.clientContactId} />
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4 md:col-span-2">
                    <input
                      type="checkbox"
                      checked={submissionForm.externalPortalSubmitted}
                      onChange={(event) => {
                        const isChecked = event.target.checked;
                        setSubmissionForm({
                          ...submissionForm,
                          externalPortalSubmitted: isChecked,
                          externalPortalReference: isChecked ? submissionForm.externalPortalReference : '',
                          externalPortalSubmittedAt: isChecked ? submissionForm.externalPortalSubmittedAt : ''
                        });
                      }}
                    />
                    <span className="text-sm font-semibold text-slate-800">Submitted through external portal</span>
                  </label>
                  {submissionForm.externalPortalSubmitted ? (
                    <>
                      <label>
                        <FormLabel>Portal reference *</FormLabel>
                        <input
                          value={submissionForm.externalPortalReference}
                          onChange={(event) =>
                            { setSubmissionForm({ ...submissionForm, externalPortalReference: event.target.value }); }
                          }
                          className={getControlClass(Boolean(formErrors.externalPortalReference))}
                        />
                        <FieldError message={formErrors.externalPortalReference} />
                      </label>
                      <label>
                        <FormLabel>Portal submitted date *</FormLabel>
                        <FormattedDateInput
                          value={submissionForm.externalPortalSubmittedAt}
                          onChange={(event) =>
                            { setSubmissionForm({ ...submissionForm, externalPortalSubmittedAt: event.target.value }); }
                          }
                          min={submissionForm.submittedAt || undefined}
                          max={todayIsoDate()}
                          className={getControlClass(Boolean(formErrors.externalPortalSubmittedAt))}
                        />
                        <FieldError message={formErrors.externalPortalSubmittedAt} />
                      </label>
                    </>
                  ) : null}
                </FormSection>

                <FormSection title="Follow-up SLA">
                  <label>
                    <FormLabel>4th day follow-up</FormLabel>
                    <FormattedDateInput
                      value={submissionForm.fourthDayFollowUpAt}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, fourthDayFollowUpAt: event.target.value }); }
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>8th day follow-up</FormLabel>
                    <FormattedDateInput
                      value={submissionForm.eighthDayFollowUpAt}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, eighthDayFollowUpAt: event.target.value }); }
                      }
                      min={submissionForm.fourthDayFollowUpAt || undefined}
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Next follow-up</FormLabel>
                    <FormattedDateInput
                      value={submissionForm.nextFollowUpAt}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, nextFollowUpAt: event.target.value }); }
                      }
                      min={submissionForm.eighthDayFollowUpAt || submissionForm.fourthDayFollowUpAt || undefined}
                      className={fieldClass}
                    />
                  </label>
                </FormSection>

                <FormSection title={`${feedbackSourceLabel} and candidate feedback`}>
                  <label>
                    <FormLabel>{feedbackSourceLabel} feedback date</FormLabel>
                    <FormattedDateInput
                      value={submissionForm.clientFeedbackAt}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, clientFeedbackAt: event.target.value }); }
                      }
                      min={submissionForm.submittedAt || undefined}
                      max={todayIsoDate()}
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>{feedbackSourceLabel} feedback</FormLabel>
                    <textarea
                      value={submissionForm.clientFeedback}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, clientFeedback: event.target.value }); }
                      }
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label>
                    <FormLabel>Candidate feedback date</FormLabel>
                    <FormattedDateInput
                      value={submissionForm.candidateFeedbackAt}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, candidateFeedbackAt: event.target.value }); }
                      }
                      min={submissionForm.submittedAt || undefined}
                      max={todayIsoDate()}
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Candidate feedback</FormLabel>
                    <textarea
                      value={submissionForm.candidateFeedback}
                      onChange={(event) =>
                        { setSubmissionForm({ ...submissionForm, candidateFeedback: event.target.value }); }
                      }
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Remarks</FormLabel>
                    <textarea
                      value={submissionForm.remarks}
                      onChange={(event) => { setSubmissionForm({ ...submissionForm, remarks: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveSubmission} disabled={loading} className="btn-primary">
                    {loading ? 'Saving...' : submissionForm.submissionId ? 'Update submission' : 'Submit to client'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'selection' ? (
              <div className="mt-6 space-y-5">
                <FormSection title={isExternalRequisition(selectedSelectionLink) ? 'Selection & client approval context' : 'Selection context'}>
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    {selectedSelectionLink ? (
                      (() => {
                        const seatSummary = requisitionSeatSummary(selectedSelectionLink.requisition);
                        return (
                          <div className="mb-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-3">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Openings</p>
                              <p className="mt-1 text-lg font-semibold text-slate-900">{seatSummary.openings}</p>
                            </div>
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Filled</p>
                              <p className="mt-1 text-lg font-semibold text-slate-900">{seatSummary.filled}</p>
                            </div>
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Remaining</p>
                              <p className={`mt-1 text-lg font-semibold ${seatSummary.remaining > 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {seatSummary.remaining}
                              </p>
                            </div>
                          </div>
                        );
                      })()
                    ) : null}
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedSelectionLink?.requisition.requisitionCode} / {selectedSelectionLink?.requisition.positionTitle} / {selectedSelectionLink?.requisition.client.name}
                    </p>
                    <div className="mt-3 grid gap-3 text-xs text-[color:var(--text-muted)] sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-slate-700">Latest round:</span>{' '}
                        {selectedSelectionLink?.interviewRounds.length
                          ? `R${selectedSelectionLink.interviewRounds[selectedSelectionLink.interviewRounds.length - 1]?.sequence} ${humanize(selectedSelectionLink.interviewRounds[selectedSelectionLink.interviewRounds.length - 1]?.status)}`
                          : 'No interview rounds recorded'}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Current link status:</span>{' '}
                        {humanize(selectedSelectionLink?.status)}
                      </div>
                    </div>
                    {renderRequisitionCommercialContext(selectedSelectionLink?.requisition)}
                    {isExternalRequisition(selectedSelectionLink) ? (
                      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        Client confirmation is mandatory for external requisitions. Mark it as <span className="font-semibold">Confirmed</span> before saving final approval.
                      </div>
                    ) : null}
                    {selectedSelectionLink && requisitionSeatSummary(selectedSelectionLink.requisition).remaining === 0 && selectedSelectionLink.selection?.decision !== 'approved' ? (
                      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        This requisition is already full. You can still record recommendation notes, but final approval will stay blocked until a seat is freed.
                      </div>
                    ) : null}
                  </div>
                </FormSection>

                <FormSection title={isExternalRequisition(selectedSelectionLink) ? 'Recommendation & approval' : 'Decision'}>
                  <label>
                    <FormLabel>Selection decision</FormLabel>
                    <select
                      value={selectionForm.decision}
                      onChange={(event) => { setSelectionForm({ ...selectionForm, decision: event.target.value }); }}
                      className={fieldClass}
                    >
                      <option value="recommended">Recommended</option>
                      <option value="approved">Approved</option>
                      <option value="not_approved">Not approved</option>
                    </select>
                  </label>
                  <label>
                    <FormLabel>Recommended compensation monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={selectionForm.recommendedCompMonthlyInr}
                      onChange={(event) => { setSelectionForm({ ...selectionForm, recommendedCompMonthlyInr: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.recommendedCompMonthlyInr))}
                    />
                    <FieldError message={formErrors.recommendedCompMonthlyInr} />
                  </label>
                  <label>
                    <FormLabel>{isExternalRequisition(selectedSelectionLink) ? 'Client approval status' : 'Client confirmation'}</FormLabel>
                    {isExternalRequisition(selectedSelectionLink) ? (
                      <select
                        value={selectionForm.clientConfirmationStatus === 'not_required' ? 'pending' : selectionForm.clientConfirmationStatus}
                        onChange={(event) => { setSelectionForm({ ...selectionForm, clientConfirmationStatus: event.target.value }); }}
                        className={getControlClass(Boolean(formErrors.clientConfirmationStatus))}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    ) : (
                      <select
                        value={selectionForm.clientConfirmationStatus}
                        onChange={(event) => { setSelectionForm({ ...selectionForm, clientConfirmationStatus: event.target.value }); }}
                        className={getControlClass(Boolean(formErrors.clientConfirmationStatus))}
                      >
                        <option value="not_required">Not required</option>
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    )}
                    <FieldError message={formErrors.clientConfirmationStatus} />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Recommendation remarks</FormLabel>
                    <textarea
                      value={selectionForm.recommendationRemarks}
                      onChange={(event) => { setSelectionForm({ ...selectionForm, recommendationRemarks: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Decision remarks</FormLabel>
                    <textarea
                      value={selectionForm.decisionRemarks}
                      onChange={(event) => { setSelectionForm({ ...selectionForm, decisionRemarks: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Client confirmation remarks</FormLabel>
                    <textarea
                      value={selectionForm.clientConfirmationRemarks}
                      onChange={(event) => { setSelectionForm({ ...selectionForm, clientConfirmationRemarks: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveSelection} disabled={loading} className="btn-primary">
                    {loading ? 'Saving...' : 'Save selection'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'offer' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Offer context">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    {selectedOfferLink ? (
                      (() => {
                        const seatSummary = requisitionSeatSummary(selectedOfferLink.requisition);
                        return (
                          <div className="mb-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-3">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Openings</p>
                              <p className="mt-1 text-lg font-semibold text-slate-900">{seatSummary.openings}</p>
                            </div>
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Filled</p>
                              <p className="mt-1 text-lg font-semibold text-slate-900">{seatSummary.filled}</p>
                            </div>
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Remaining</p>
                              <p className={`mt-1 text-lg font-semibold ${seatSummary.remaining > 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {seatSummary.remaining}
                              </p>
                            </div>
                          </div>
                        );
                      })()
                    ) : null}
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedOfferLink?.requisition.requisitionCode} / {selectedOfferLink?.requisition.positionTitle} / {selectedOfferLink?.requisition.client.name}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className={selectionDecisionChipClass(selectedOfferLink?.selection?.decision)}>
                        Selection: {selectionDecisionLabel(selectedOfferLink?.selection?.decision)}
                      </span>
                      <span className={offerStatusChipClass(selectedOfferLink?.offers?.[0]?.status)}>
                        Offer: {selectedOfferLink?.offers?.[0]
                          ? `V${selectedOfferLink.offers?.[0]?.version} ${offerStatusLabel(selectedOfferLink.offers?.[0]?.status)}`
                          : 'No offer'}
                      </span>
                    </div>
                    {renderRequisitionCommercialContext(selectedOfferLink?.requisition)}
                    {selectedOfferLink && requisitionSeatSummary(selectedOfferLink.requisition).remaining === 0 ? (
                      <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
                        All openings are currently consumed by accepted hire paths. New offer acceptance or onboarding start will be blocked until capacity is freed.
                      </p>
                    ) : null}
                  </div>
                </FormSection>

                <FormSection title="Action">
                  {Object.keys(formErrors).length > 0 ? (
                    <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
                      Please review the highlighted offer fields and save again.
                    </div>
                  ) : null}
                  <label>
                    <FormLabel required>Offer action</FormLabel>
                    <select
                      value={offerForm.action}
                      onChange={(event) => {
                        setOfferForm({ ...offerForm, action: event.target.value as typeof offerForm.action });
                        setFormErrors((current) => {
                          const next = { ...current };
                          delete next.offerId;
                          return next;
                        });
                      }}
                      className={getControlClass(Boolean(formErrors.offerId))}
                    >
                      <option value="create">Create draft</option>
                      <option value="submit">Submit for approval</option>
                      <option value="approve">Approve</option>
                      <option value="release">Release</option>
                      <option value="revise">Revise</option>
                      <option value="accepted">Mark accepted</option>
                      <option value="declined">Mark declined</option>
                    </select>
                    <FieldError message={formErrors.offerId} />
                  </label>
                  {(offerForm.action === 'create' || offerForm.action === 'revise') ? (
                    <>
                      <label>
                        <FormLabel required>Candidate monthly compensation</FormLabel>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={offerForm.candidateCompMonthlyInr}
                          onChange={(event) => {
                            const val = event.target.value;
                            const numVal = parseFloat(val);
                            const calculatedAnnual = !isNaN(numVal) ? String(Math.round(numVal * 12)) : '';
                            setOfferForm({
                              ...offerForm,
                              candidateCompMonthlyInr: val,
                              candidateAnnualCtcInr: calculatedAnnual
                            });
                            setFormErrors((current) => {
                              const next = { ...current };
                              delete next.candidateCompMonthlyInr;
                              delete next.candidateAnnualCtcInr;
                              return next;
                            });
                          }}
                          className={getControlClass(Boolean(formErrors.candidateCompMonthlyInr))}
                        />
                        <FieldError message={formErrors.candidateCompMonthlyInr} />
                      </label>
                      <label>
                        <FormLabel required>Candidate annual CTC</FormLabel>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={offerForm.candidateAnnualCtcInr}
                          onChange={(event) => {
                            const val = event.target.value;
                            const numVal = parseFloat(val);
                            const calculatedMonthly = !isNaN(numVal) ? String(Math.round(numVal / 12)) : '';
                            setOfferForm({
                              ...offerForm,
                              candidateAnnualCtcInr: val,
                              candidateCompMonthlyInr: calculatedMonthly
                            });
                            setFormErrors((current) => {
                              const next = { ...current };
                              delete next.candidateCompMonthlyInr;
                              delete next.candidateAnnualCtcInr;
                              return next;
                            });
                          }}
                          className={getControlClass(Boolean(formErrors.candidateAnnualCtcInr))}
                        />
                        <FieldError message={formErrors.candidateAnnualCtcInr} />
                      </label>
                      <label>
                        <FormLabel required={
                          selectedOfferLink?.requisition.commercialModel === 'contract_margin' ||
                          selectedOfferLink?.requisition.commercialModel === 'contract_plus_conversion' ||
                          selectedOfferLink?.requisition.commercialModel === 'management_fee'
                        }>Client billing rate monthly</FormLabel>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={offerForm.clientBillingRateMonthlyInr}
                          onChange={(event) => {
                            setOfferForm({ ...offerForm, clientBillingRateMonthlyInr: event.target.value });
                            setFormErrors((current) => {
                              const next = { ...current };
                              delete next.clientBillingRateMonthlyInr;
                              return next;
                            });
                          }}
                          className={getControlClass(Boolean(formErrors.clientBillingRateMonthlyInr))}
                        />
                        {selectedOfferLink?.requisition.budgetOrRateMonthlyInr ? (
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            Requisition default rate: {formatMoney(selectedOfferLink.requisition.budgetOrRateMonthlyInr)}/month (you can change it here)
                          </p>
                        ) : null}
                        <FieldError message={formErrors.clientBillingRateMonthlyInr} />
                      </label>
                      <label>
                        <FormLabel>Joining date</FormLabel>
                        <FormattedDateInput
                          value={offerForm.joiningDate}
                          onChange={(event) => { updateOfferFormValue('joiningDate', event.target.value); }}
                          className={getControlClass(Boolean(formErrors.joiningDate))}
                        />
                        <FieldError message={formErrors.joiningDate} />
                      </label>
                      <label>
                        <FormLabel>Offer expiry date</FormLabel>
                        <FormattedDateInput
                          value={offerForm.expiryAt}
                          onChange={(event) => { updateOfferFormValue('expiryAt', event.target.value); }}
                          className={getControlClass(Boolean(formErrors.expiryAt))}
                        />
                        <FieldError message={formErrors.expiryAt} />
                      </label>
                    </>
                  ) : null}
                  {offerForm.action === 'revise' ? (
                    <label className="md:col-span-2">
                      <FormLabel>Revision reason *</FormLabel>
                      <textarea
                        value={offerForm.revisionReason}
                        onChange={(event) => {
                          setOfferForm({ ...offerForm, revisionReason: event.target.value });
                          setFormErrors((current) => {
                            const next = { ...current };
                            delete next.revisionReason;
                            return next;
                          });
                        }}
                        className={`${getControlClass(Boolean(formErrors.revisionReason))} min-h-20`}
                      />
                      <FieldError message={formErrors.revisionReason} />
                    </label>
                  ) : null}
                  <label className="md:col-span-2">
                    <FormLabel required={offerForm.action === 'declined'}>
                      {offerForm.action === 'declined' ? 'Decline remarks' : 'Remarks'}
                    </FormLabel>
                    <textarea
                      value={offerForm.remarks}
                      onChange={(event) => {
                        setOfferForm({ ...offerForm, remarks: event.target.value });
                        setFormErrors((current) => {
                          const next = { ...current };
                          delete next.remarks;
                          return next;
                        });
                      }}
                      className={`${getControlClass(Boolean(formErrors.remarks))} min-h-24`}
                    />
                    <FieldError message={formErrors.remarks} />
                  </label>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveOffer} disabled={loading} className="btn-primary">
                    {loading ? 'Saving...' : 'Save offer'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'interview-outcome' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Round context">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedInterviewOutcomeRound?.link.requisition.requisitionCode} / {selectedInterviewOutcomeRound?.link.requisition.positionTitle}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      R{selectedInterviewOutcomeRound?.round.sequence} / {selectedInterviewOutcomeRound?.round.roundType.name} / {formatDateTime(selectedInterviewOutcomeRound?.round.scheduledAt)}
                    </p>
                    {renderRequisitionCommercialContext(selectedInterviewOutcomeRound?.link.requisition)}
                  </div>
                </FormSection>

                <FormSection title="Outcome">
                  <label>
                    <FormLabel>Status</FormLabel>
                    <select
                      value={interviewOutcomeForm.status}
                      onChange={(event) =>
                        { setInterviewOutcomeForm({
                          ...interviewOutcomeForm,
                          status: event.target.value,
                          outcomeReasonId: ''
                        }); }
                      }
                      className={fieldClass}
                    >
                      <option value="in_progress">In progress</option>
                      <option value="cleared">Cleared</option>
                      <option value="rejected">Rejected</option>
                      <option value="hold">Hold</option>
                      <option value="no_show">No show</option>
                    </select>
                  </label>
                  {interviewOutcomeForm.status === 'rejected' || interviewOutcomeForm.status === 'hold' ? (
                    <label>
                      <FormLabel required>{interviewOutcomeForm.status === 'rejected' ? 'Rejection reason *' : 'Hold reason *'}</FormLabel>
                      <select
                        value={interviewOutcomeForm.outcomeReasonId}
                        onChange={(event) => { setInterviewOutcomeForm({ ...interviewOutcomeForm, outcomeReasonId: event.target.value }); }}
                        className={getControlClass(Boolean(formErrors.outcomeReasonId))}
                      >
                        <option value="">Not set</option>
                        {(interviewOutcomeForm.status === 'rejected' ? referenceData.rejectionReasons : referenceData.holdReasons).map((reason) => (
                          <option key={reason.id} value={reason.id}>{reason.value}</option>
                        ))}
                      </select>
                      <FieldError message={formErrors.outcomeReasonId} />
                    </label>
                  ) : null}
                  <label>
                    <FormLabel>Rating</FormLabel>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      value={interviewOutcomeForm.rating}
                      onChange={(event) => { setInterviewOutcomeForm({ ...interviewOutcomeForm, rating: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.rating))}
                    />
                    <FieldError message={formErrors.rating} />
                  </label>
                  <label>
                    <FormLabel>Follow-up date</FormLabel>
                    <FormattedDateInput
                      value={interviewOutcomeForm.followUpDate}
                      onChange={(event) =>
                        { updateInterviewOutcomeFormValue('followUpDate', event.target.value); }
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Client feedback date</FormLabel>
                    <FormattedDateInput
                      value={interviewOutcomeForm.clientFeedbackDate}
                      onChange={(event) =>
                        { updateInterviewOutcomeFormValue('clientFeedbackDate', event.target.value); }
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4">
                    <input
                      type="checkbox"
                      checked={interviewOutcomeForm.externalPortalSubmitted}
                      onChange={(event) => { setInterviewOutcomeForm({ ...interviewOutcomeForm, externalPortalSubmitted: event.target.checked }); }}
                    />
                    <span className="text-sm font-semibold text-slate-800">External portal updated</span>
                  </label>
                  {interviewOutcomeForm.externalPortalSubmitted ? (
                    <>
                      <label>
                        <FormLabel>Portal reference</FormLabel>
                        <input
                          value={interviewOutcomeForm.externalPortalReference}
                          onChange={(event) => { setInterviewOutcomeForm({ ...interviewOutcomeForm, externalPortalReference: event.target.value }); }}
                          className={fieldClass}
                        />
                      </label>
                      <label>
                        <FormLabel>Portal update date</FormLabel>
                      <FormattedDateInput
                        value={interviewOutcomeForm.externalPortalSubmittedDate}
                        onChange={(event) =>
                          { updateInterviewOutcomeFormValue(
                            'externalPortalSubmittedDate',
                            event.target.value
                          ); }
                        }
                        className={fieldClass}
                      />
                    </label>
                    </>
                  ) : null}
                  <label className="md:col-span-2">
                    <FormLabel>Panel/client feedback</FormLabel>
                    <textarea
                      value={interviewOutcomeForm.panelOrClientFeedback}
                      onChange={(event) => { setInterviewOutcomeForm({ ...interviewOutcomeForm, panelOrClientFeedback: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Candidate experience feedback</FormLabel>
                    <textarea
                      value={interviewOutcomeForm.candidateExperienceFeedback}
                      onChange={(event) => { setInterviewOutcomeForm({ ...interviewOutcomeForm, candidateExperienceFeedback: event.target.value }); }}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveInterviewOutcome} disabled={loading} className="btn-primary">
                    {loading ? 'Saving...' : 'Save outcome'}
                  </button>
                </div>
              </div>
            ) : drawerMode === 'interview-reschedule' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Round context">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedInterviewRescheduleRound?.link.requisition.requisitionCode} / {selectedInterviewRescheduleRound?.link.requisition.positionTitle}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      R{selectedInterviewRescheduleRound?.round.sequence} / current {formatDateTime(selectedInterviewRescheduleRound?.round.scheduledAt)}
                    </p>
                    {renderRequisitionCommercialContext(selectedInterviewRescheduleRound?.link.requisition)}
                  </div>
                </FormSection>

                <FormSection title="New schedule">
                  <label>
                    <FormLabel>Scheduled at *</FormLabel>
                    <FormattedDateTimeInput
                      value={interviewRescheduleForm.scheduledAt}
                      onChange={(event) =>
                        { updateInterviewRescheduleFormValue('scheduledAt', event.target.value); }
                      }
                      min={todayIsoDate()}
                      className={getControlClass(Boolean(formErrors.scheduledAt))}
                    />
                    <FieldError message={formErrors.scheduledAt} />
                  </label>
                  <label>
                    <FormLabel>Mode</FormLabel>
                    <select
                      value={interviewRescheduleForm.modeId}
                      onChange={(event) => {
                        const nextModeId = event.target.value;
                        const selectedMode = referenceData.interviewModes.find((m) => m.id === nextModeId);
                        const isTele = selectedMode ? /tele/i.test(selectedMode.mode) || /phone/i.test(selectedMode.mode) : false;
                        setInterviewRescheduleForm({
                          ...interviewRescheduleForm,
                          modeId: nextModeId,
                          modeLinkOrVenue: isTele ? '' : interviewRescheduleForm.modeLinkOrVenue
                        });
                      }}
                      className={fieldClass}
                    >
                      <option value="">Keep / not set</option>
                      {referenceData.interviewModes.map((mode) => (
                        <option key={mode.id} value={mode.id}>{mode.mode}</option>
                      ))}
                    </select>
                  </label>
                  {(() => {
                    const selectedMode = referenceData.interviewModes.find((m) => m.id === interviewRescheduleForm.modeId);
                    const isTelephone = selectedMode ? /tele/i.test(selectedMode.mode) || /phone/i.test(selectedMode.mode) : false;
                    if (isTelephone) return null;
                    return (
                      <label className="md:col-span-2">
                        <FormLabel>Link or venue</FormLabel>
                        <input
                          value={interviewRescheduleForm.modeLinkOrVenue}
                          onChange={(event) => { setInterviewRescheduleForm({ ...interviewRescheduleForm, modeLinkOrVenue: event.target.value }); }}
                          className={fieldClass}
                        />
                      </label>
                    );
                  })()}
                  <label className="md:col-span-2">
                    <FormLabel>Reason *</FormLabel>
                    <textarea
                      value={interviewRescheduleForm.reason}
                      onChange={(event) => { setInterviewRescheduleForm({ ...interviewRescheduleForm, reason: event.target.value }); }}
                      className={`${getControlClass(Boolean(formErrors.reason))} min-h-24`}
                    />
                    <FieldError message={formErrors.reason} />
                  </label>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="button" onClick={saveInterviewReschedule} disabled={loading} className="btn-primary">
                    {loading ? 'Saving...' : 'Reschedule'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                <FormSection title="Interview context">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">{selectedCandidate?.fullName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {selectedInterviewLink?.requisition.requisitionCode} / {selectedInterviewLink?.requisition.positionTitle} / {selectedInterviewLink?.requisition.client.name}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        Link status: {selectedInterviewLink?.status.replace(/_/g, ' ') ?? '-'}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
                        Existing rounds: {selectedInterviewLink?.interviewRounds.length ?? 0}
                      </span>
                    </div>
                    {renderRequisitionCommercialContext(selectedInterviewLink?.requisition)}
                    {(() => {
                      const requisitionRounds = selectedInterviewLink?.requisition.rounds || [];
                      const clientConfigs = selectedInterviewLink?.requisition.client.roundConfigs || [];
                      const activeConfig = clientConfigs[0];
                      const clientRounds = Array.isArray(activeConfig?.orderedRounds) ? activeConfig.orderedRounds : [];

                      if (requisitionRounds.length === 0 && clientRounds.length === 0) {
                        return null;
                      }

                      const getRoundTypeName = (roundTypeId: string) => {
                        return referenceData.roundTypes.find((r) => r.id === roundTypeId)?.name || 'Round';
                      };

                      return (
                        <div className="mt-4 border-t border-slate-100 pt-4">
                          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)] mb-2.5">
                            {requisitionRounds.length > 0 ? 'Planned Requisition Rounds' : 'Planned Client Template Rounds'}
                          </p>
                          <div className="flex flex-wrap gap-2 items-center">
                            {(requisitionRounds.length > 0
                              ? requisitionRounds.map((r, index) => ({
                                  id: r.id,
                                  index,
                                  name: r.isCustom && r.customLabel ? r.customLabel : (r.roundType?.name || 'Round'),
                                  conductor: r.conductor
                                }))
                              : clientRounds.map((r: { roundTypeId: string; isCustom: boolean; customLabel: string | null; conductor: string }, index: number) => ({
                                  id: `${r.roundTypeId}-${index}`,
                                  index,
                                  name: r.isCustom && r.customLabel ? r.customLabel : getRoundTypeName(r.roundTypeId),
                                  conductor: r.conductor
                                }))
                            ).map((round, idx) => (
                              <div key={round.id} className="flex items-center">
                                {idx > 0 && (
                                  <svg className="mx-1 h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                                  </svg>
                                )}
                                <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium border ${
                                  round.conductor.toLowerCase() === 'client'
                                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                }`}>
                                  <span className="font-bold opacity-75">#{round.index + 1}</span>
                                  <span>{round.name}</span>
                                  <span className="opacity-60 text-[10px] uppercase font-semibold">({round.conductor})</span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </FormSection>

                <FormSection title="Round plan">
                  <label>
                    <FormLabel>Sequence *</FormLabel>
                    <input
                      type="number"
                      min="1"
                      value={interviewForm.sequence}
                      onChange={(event) => { setInterviewForm({ ...interviewForm, sequence: event.target.value }); }}
                      className={getControlClass(Boolean(formErrors.sequence))}
                    />
                    <FieldError message={formErrors.sequence} />
                  </label>
                  <label>
                    <FormLabel>Round type *</FormLabel>
                    <select
                      value={interviewForm.roundTypeId}
                      onChange={(event) => {
                        const nextRoundTypeId = event.target.value;
                        const configuredRound = configuredInterviewRounds.find(
                          (round) => round.roundTypeId === nextRoundTypeId
                        );
                        setInterviewForm({
                          ...interviewForm,
                          roundTypeId: nextRoundTypeId,
                          conductor: configuredRound?.conductor ?? interviewForm.conductor,
                          clientPanelContactId: configuredRound?.conductor === 'client'
                            ? interviewForm.clientPanelContactId
                            : '',
                          internalInterviewerMembershipIds: configuredRound?.conductor === 'internal'
                            ? interviewForm.internalInterviewerMembershipIds
                            : []
                        });
                      }}
                      className={getControlClass(Boolean(formErrors.roundTypeId))}
                    >
                      <option value="">Select round</option>
                      {(configuredInterviewRounds.length > 0
                        ? referenceData.roundTypes.filter((roundType) =>
                            configuredInterviewRounds.some((configuredRound) => configuredRound.roundTypeId === roundType.id)
                          )
                        : referenceData.roundTypes
                      ).map((roundType) => (
                        <option key={roundType.id} value={roundType.id}>
                          {roundType.name}{selectedConfiguredInterviewRound?.roundTypeId === roundType.id ? ` (${selectedConfiguredInterviewRound.conductor})` : ''}
                        </option>
                      ))}
                    </select>
                    <FieldError message={formErrors.roundTypeId} />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Conductor</FormLabel>
                    <select
                      value={interviewForm.conductor}
                      onChange={(event) =>
                        { setInterviewForm({
                          ...interviewForm,
                          conductor: event.target.value,
                          clientPanelContactId: event.target.value === 'client' ? interviewForm.clientPanelContactId : '',
                          internalInterviewerMembershipIds:
                            event.target.value === 'internal' ? interviewForm.internalInterviewerMembershipIds : []
                        }); }
                      }
                      className={fieldClass}
                      disabled={configuredInterviewRounds.length > 0}
                    >
                      <option value="internal">Internal</option>
                      <option value="client">Client</option>
                    </select>
                    {configuredInterviewRounds.length > 0 ? (
                      <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                        Conductor is set by the selected client&apos;s interview-round configuration.
                      </p>
                    ) : null}
                  </label>
                </FormSection>

                <FormSection title="Schedule and mode">
                  <label>
                    <FormLabel>Scheduled at *</FormLabel>
                    <FormattedDateTimeInput
                      value={interviewForm.scheduledAt}
                      onChange={(event) =>
                        { updateInterviewFormValue('scheduledAt', event.target.value); }
                      }
                      min={todayIsoDate()}
                      className={getControlClass(Boolean(formErrors.scheduledAt))}
                    />
                    <FieldError message={formErrors.scheduledAt} />
                  </label>
                  <label>
                    <FormLabel>Mode</FormLabel>
                    <select
                      value={interviewForm.modeId}
                      onChange={(event) => {
                        const nextModeId = event.target.value;
                        const selectedMode = referenceData.interviewModes.find((m) => m.id === nextModeId);
                        const isTele = selectedMode ? /tele/i.test(selectedMode.mode) || /phone/i.test(selectedMode.mode) : false;
                        setInterviewForm({
                          ...interviewForm,
                          modeId: nextModeId,
                          modeLinkOrVenue: isTele ? '' : interviewForm.modeLinkOrVenue
                        });
                      }}
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.interviewModes.map((mode) => (
                        <option key={mode.id} value={mode.id}>
                          {mode.mode}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(() => {
                    const selectedMode = referenceData.interviewModes.find((m) => m.id === interviewForm.modeId);
                    const isTelephone = selectedMode ? /tele/i.test(selectedMode.mode) || /phone/i.test(selectedMode.mode) : false;
                    if (isTelephone) return null;
                    return (
                      <label className="md:col-span-2">
                        <FormLabel>Link or venue</FormLabel>
                        <input
                          value={interviewForm.modeLinkOrVenue}
                          onChange={(event) => { setInterviewForm({ ...interviewForm, modeLinkOrVenue: event.target.value }); }}
                          className={fieldClass}
                        />
                      </label>
                    );
                  })()}
                </FormSection>

                <FormSection title={interviewForm.conductor === 'client' ? 'Client panel' : 'Internal panel'}>
                  {interviewForm.conductor === 'client' ? (
                    <label className="md:col-span-2">
                      <FormLabel>Client panel contact *</FormLabel>
                      <select
                        value={interviewForm.clientPanelContactId}
                        onChange={(event) =>
                          { setInterviewForm({ ...interviewForm, clientPanelContactId: event.target.value }); }
                        }
                        className={getControlClass(Boolean(formErrors.clientPanelContactId))}
                      >
                        <option value="">Select client contact</option>
                        {referenceData.clientContacts
                          .filter((contact) => contact.clientId === selectedInterviewLink?.requisition.client.id)
                          .map((contact) => (
                            <option key={contact.id} value={contact.id}>
                              {contact.name}
                              {contact.roleTitle ? ` / ${contact.roleTitle}` : ''}
                            </option>
                          ))}
                      </select>
                      <FieldError message={formErrors.clientPanelContactId} />
                    </label>
                  ) : (
                    <div className="md:col-span-2">
                      <FormLabel>Internal interviewers *</FormLabel>
                      <FieldError message={formErrors.internalInterviewerMembershipIds} />
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {referenceData.memberships.map((membership) => {
                          const selected = interviewForm.internalInterviewerMembershipIds.includes(membership.id);
                          return (
                            <label
                              key={membership.id}
                              className={
                                selected
                                  ? 'flex items-center gap-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2'
                                  : 'flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2'
                              }
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => { toggleInternalInterviewer(membership.id); }}
                              />
                              <span className="min-w-0 text-sm font-semibold text-slate-800">
                                {membership.user.displayName ?? membership.user.email}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={scheduleInterview}
                    disabled={loading || !interviewForm.roundTypeId}
                    className="btn-primary"
                  >
                    {loading ? 'Scheduling...' : 'Schedule interview'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
