'use client';

import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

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
  shift?: string | null;
  workModel?: string | null;
  targetJoiningDate?: string | null;
  budgetOrRateMonthlyInr?: string | null;
  payrollRelationship?: string | null;
  commercialModel?: string | null;
  derivedEmployeeCategory?: string | null;
  conversionClause?: Record<string, unknown> | null;
  contractTerm?: string | null;
  skills?: Array<{ skill: SkillOption }>;
  client: { id: string; name: string; code: string };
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
  const response = await fetch(input, { ...init, credentials: 'include', headers });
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
  'mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100';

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

const latestApplication = (candidate: Candidate) => candidate.requisitionLinks[0] ?? null;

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
    hire_interview_round_outcome_recorded: 'Interview outcome recorded'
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

const readableActivityEntry = (
  item: CandidateTimelineItem,
  candidate: Candidate,
  referenceData: ReferenceData
): { title: string; summary: string; details: Array<{ label: string; value: string | null | undefined }> } => {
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
    return {
      title: 'Screening recorded',
      summary: `${candidate.fullName} was screened for ${link.requisition.requisitionCode}.`,
      details: [
        { label: 'Requisition', value: application },
        { label: 'Outcome', value: screening ? humanize(screening.outcome) : null },
        { label: 'Score', value: screening ? String(screening.score) : null },
        { label: 'Reason', value: screening?.reason?.value },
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
        { label: 'Link or venue', value: round.modeLinkOrVenue },
        { label: 'Panel', value: round.conductor === 'client'
          ? clientContactNames(referenceData.clientContacts, round.clientPanelContactIds)
          : membershipNames(referenceData.memberships, round.internalInterviewerMembershipIds) },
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
        { label: 'Link or venue', value: round.modeLinkOrVenue },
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
}) => (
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
                  <button type="button" onClick={() => onOutcome(round)} className="btn-secondary !px-3 !py-2">
                    Record outcome
                  </button>
                  <button type="button" onClick={() => onReschedule(round)} className="btn-secondary !px-3 !py-2">
                    Reschedule
                  </button>
                </>
              ) : null}
            </div>
          </div>
          <dl className="mt-4 grid gap-2 text-sm md:grid-cols-2">
            <div><dt className="text-slate-500">Scheduled</dt><dd className="font-semibold text-slate-900">{formatDateTime(round.scheduledAt)}</dd></div>
            <div><dt className="text-slate-500">Scheduled by</dt><dd className="font-semibold text-slate-900">{actorLabel(round.scheduledBy)}</dd></div>
            <div><dt className="text-slate-500">Link or venue</dt><dd className="font-semibold text-slate-900">{round.modeLinkOrVenue ?? '-'}</dd></div>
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
    <button type="button" onClick={onSchedule} className="btn-secondary">
      Schedule next round
    </button>
  </div>
);

const pipelineChipClass = (isDone: boolean) =>
  isDone
    ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700'
    : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500';

const stageDotClass = (isDone: boolean) =>
  isDone ? 'h-2 w-2 rounded-full bg-emerald-500' : 'h-2 w-2 rounded-full bg-slate-300';

export function HireCandidatesManager() {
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
  const [candidateFilters, setCandidateFilters] = useState(emptyCandidateFilters);
  const [candidateViewTab, setCandidateViewTab] = useState<'profile' | 'requisitions' | 'screening' | 'submissions' | 'interviews' | 'audit'>('profile');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [selectedPipelineLinkId, setSelectedPipelineLinkId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<'candidate' | 'view' | 'link' | 'pipeline' | 'screening' | 'submission' | 'interview' | 'interview-outcome' | 'interview-reschedule' | null>(null);
  const [search, setSearch] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();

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
  const selectedInterviewOutcomeRound = selectedCandidate?.requisitionLinks
    .flatMap((link) => link.interviewRounds.map((round) => ({ link, round })))
    .find((item) => item.round.id === interviewOutcomeForm.roundId);
  const selectedInterviewRescheduleRound = selectedCandidate?.requisitionLinks
    .flatMap((link) => link.interviewRounds.map((round) => ({ link, round })))
    .find((item) => item.round.id === interviewRescheduleForm.roundId);
  const selectedSubmissionLink = selectedCandidate?.requisitionLinks.find(
    (link) => link.id === submissionForm.candidateRequisitionId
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
    loadData(true);
  }, []);

  const openCandidateDrawer = () => {
    setSelectedCandidateId(null);
    setCandidateForm({ ...emptyCandidateForm, candidateDate: new Date().toISOString().slice(0, 10) });
    setResumeUploadLabel(null);
    setStatusMessage(null);
    setError(null);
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
      sourceChannelId: referenceData.sourceChannels[0]?.id ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('link');
  };

  const openScreeningDrawer = (candidate: Candidate, link: CandidateLink) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setScreeningForm({
      ...emptyScreeningForm,
      candidateRequisitionId: link.id
    });
    setStatusMessage(null);
    setError(null);
    setDrawerMode('screening');
  };

  const openInterviewDrawer = (candidate: Candidate, link: CandidateLink) => {
    const nextSequence =
      link.interviewRounds.length > 0
        ? Math.max(...link.interviewRounds.map((round) => round.sequence)) + 1
        : 1;
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setInterviewForm({
      ...emptyInterviewForm,
      candidateRequisitionId: link.id,
      sequence: String(nextSequence),
      roundTypeId: referenceData.roundTypes[0]?.id ?? '',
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

  const openPipelineDrawer = (candidate: Candidate, link: CandidateLink) => {
    setSelectedCandidateId(candidate.id);
    setSelectedPipelineLinkId(link.id);
    setStatusMessage(null);
    setError(null);
    setDrawerMode('pipeline');
  };

  const closeDrawer = () => {
    const stageModes = ['screening', 'submission', 'interview', 'interview-outcome', 'interview-reschedule'];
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
    const contactProvided = candidateForm.email.trim() || candidateForm.phone.trim();
    if (!candidateForm.fullName.trim()) {
      setError('Full name is required');
      return;
    }
    if (!contactProvided) {
      setError('Enter at least one contact detail: email or phone');
      return;
    }
    if (candidateForm.email.trim() && !/^\S+@\S+\.\S+$/.test(candidateForm.email.trim())) {
      setError('Enter a valid candidate email address');
      return;
    }
    if (candidateForm.allowDuplicate && !candidateForm.duplicateOverrideJustification.trim()) {
      setError('Duplicate override justification is required');
      return;
    }

    setLoading(true);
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

    setLoading(true);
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

    setLoading(true);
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

    setLoading(true);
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

  const saveInterviewOutcome = () => {
    if (!interviewOutcomeForm.roundId) {
      return;
    }

    setLoading(true);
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
    if (!interviewRescheduleForm.roundId || !interviewRescheduleForm.scheduledAt) {
      setError('Scheduled at is required to reschedule an interview');
      return;
    }

    setLoading(true);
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

    setLoading(true);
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
          await requestJson(
            '/api/v1/hire/candidate-requisitions/' + submissionForm.candidateRequisitionId + '/submissions',
            {
              method: 'POST',
              body: JSON.stringify(body)
            }
          );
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
        label="Sourcing"
        title="Candidate database"
        description="Add sourced candidates, keep ownership separate from source channel, and link profiles to open requisitions."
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
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, email, phone, position"
              className="w-full bg-transparent outline-none"
            />
          </div>
          <div className="control-input min-w-[11rem]">
            <select
              value={candidateFilters.sourceChannelId}
              onChange={(event) => setCandidateFilters({ ...candidateFilters, sourceChannelId: event.target.value })}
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
              onChange={(event) => setCandidateFilters({ ...candidateFilters, ownerMembershipId: event.target.value })}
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
              onChange={(event) => setCandidateFilters({ ...candidateFilters, status: event.target.value })}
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
              onChange={(event) => setCandidateFilters({ ...candidateFilters, requisitionId: event.target.value })}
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
              onChange={(event) => setCandidateFilters({ ...candidateFilters, cityId: event.target.value })}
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
              onChange={(event) => setCandidateFilters({ ...candidateFilters, skillId: event.target.value })}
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
              onChange={(event) => setCandidateFilters({ ...candidateFilters, flagged: event.target.value })}
              className="w-full bg-transparent outline-none"
            >
              <option value="all">All</option>
              <option value="yes">Flagged only</option>
              <option value="no">Not flagged</option>
            </select>
          </div>
          <div className="control-input min-w-[9rem]">
            <input
              type="date"
              value={candidateFilters.dateFrom}
              onChange={(event) => setCandidateFilters({ ...candidateFilters, dateFrom: event.target.value })}
              className="w-full bg-transparent outline-none"
              aria-label="Date from"
            />
          </div>
          <div className="control-input min-w-[9rem]">
            <input
              type="date"
              value={candidateFilters.dateTo}
              onChange={(event) => setCandidateFilters({ ...candidateFilters, dateTo: event.target.value })}
              className="w-full bg-transparent outline-none"
              aria-label="Date to"
            />
          </div>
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

        {statusMessage ? (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
            {statusMessage}
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            {error}
          </div>
        ) : null}

        <div className="table-shell overflow-x-auto">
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
                      const latestScreening = link.screenings[0];
                      const latestSubmission = link.submissions[0];
                      const latestInterview = link.interviewRounds[0];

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
                              onClick={() => openCandidateView(candidate)}
                              className="btn-secondary shrink-0 !rounded-full !px-4 !py-2"
                            >
                              View
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[color:var(--text-muted)]">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(Boolean(latestScreening))} />
                              Screen {latestScreening ? humanize(latestScreening.outcome) : 'pending'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(Boolean(latestSubmission))} />
                              Submit {latestSubmission ? humanize(latestSubmission.status) : 'pending'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={stageDotClass(Boolean(latestInterview))} />
                              Interview {latestInterview ? `R${latestInterview.sequence}` : 'pending'}
                            </span>
                          </div>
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
                    })(latestApplication(candidate)!)
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-[color:var(--text-muted)]">No requisition linked</span>
                      <button
                        type="button"
                        onClick={() => openCandidateView(candidate)}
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
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 p-4">
          <div className="h-full w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-2xl">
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
                        : drawerMode === 'interview-outcome'
                          ? 'Record interview outcome'
                        : drawerMode === 'interview-reschedule'
                          ? 'Reschedule interview'
                          : 'Schedule interview'}
                </h2>
              </div>
              <button type="button" onClick={closeDrawer} className="btn-secondary">
                  {drawerMode === 'screening' || drawerMode === 'submission' || drawerMode === 'interview' || drawerMode === 'interview-outcome' || drawerMode === 'interview-reschedule' || (drawerMode === 'candidate' && selectedCandidateId)
                  ? 'Back'
                  : 'Close'}
              </button>
            </div>

            {drawerMode === 'candidate' ? (
              <div className="mt-6 space-y-5">
                <FormSection title="Profile">
                  <label>
                    <FormLabel>Full name *</FormLabel>
                    <input
                      value={candidateForm.fullName}
                      onChange={(event) => setCandidateForm({ ...candidateForm, fullName: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Phone</FormLabel>
                    <input
                      value={candidateForm.phone}
                      onChange={(event) => setCandidateForm({ ...candidateForm, phone: event.target.value })}
                      className={fieldClass}
                      placeholder="10-digit mobile number"
                    />
                  </label>
                  <label>
                    <FormLabel>Email</FormLabel>
                    <input
                      type="email"
                      value={candidateForm.email}
                      onChange={(event) => setCandidateForm({ ...candidateForm, email: event.target.value })}
                      className={fieldClass}
                      placeholder="candidate@example.com"
                    />
                  </label>
                  <label>
                    <FormLabel>Current city</FormLabel>
                    <select
                      value={candidateForm.currentCityId}
                      onChange={(event) => setCandidateForm({ ...candidateForm, currentCityId: event.target.value })}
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
                    <FormLabel>Position</FormLabel>
                    <input
                      value={candidateForm.positionTitle}
                      onChange={(event) => setCandidateForm({ ...candidateForm, positionTitle: event.target.value })}
                      className={fieldClass}
                      placeholder="Role discussed with candidate"
                    />
                  </label>
                  <label>
                    <FormLabel>Date</FormLabel>
                    <input
                      type="date"
                      value={candidateForm.candidateDate}
                      onChange={(event) => setCandidateForm({ ...candidateForm, candidateDate: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Source</FormLabel>
                    <select
                      value={candidateForm.defaultSourceChannelId}
                      onChange={(event) =>
                        setCandidateForm({ ...candidateForm, defaultSourceChannelId: event.target.value })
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
                      onChange={(event) => setCandidateForm({ ...candidateForm, ownerMembershipId: event.target.value })}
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
                      onChange={(event) => setCandidateForm({ ...candidateForm, remarks: event.target.value })}
                      className={`${fieldClass} min-h-24`}
                      placeholder="Recruiter notes, discussion summary, availability caveats"
                    />
                  </label>
                </FormSection>

                <FormSection title="Skill set">
                  <div className="md:col-span-2">
                    <FormLabel>Skills</FormLabel>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {referenceData.skills.map((skill) => {
                        const selected = candidateForm.skillIds.includes(skill.id);
                        return (
                          <button
                            key={skill.id}
                            type="button"
                            onClick={() => toggleCandidateSkill(skill.id)}
                            className={
                              selected
                                ? 'rounded-full border border-red-500 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 shadow-sm'
                                : 'rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-slate-400'
                            }
                          >
                            {skill.name}
                            {skill.family ? (
                              <span className={selected ? 'ml-1 text-red-500' : 'ml-1 text-slate-400'}>
                                / {skill.family}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    {referenceData.skills.length === 0 ? (
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Add active skills in Hire masters to tag candidates here.
                      </p>
                    ) : null}
                  </div>
                </FormSection>

                <FormSection title="Experience and compensation">
                  <label>
                    <FormLabel>Total experience</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={candidateForm.totalExperienceYears}
                      onChange={(event) => setCandidateForm({ ...candidateForm, totalExperienceYears: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Relevant experience</FormLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={candidateForm.relevantExperienceYears}
                      onChange={(event) => setCandidateForm({ ...candidateForm, relevantExperienceYears: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Current CTC monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      value={candidateForm.currentCtcMonthlyInr}
                      onChange={(event) => setCandidateForm({ ...candidateForm, currentCtcMonthlyInr: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Expected CTC monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      value={candidateForm.expectedCtcMonthlyInr}
                      onChange={(event) => setCandidateForm({ ...candidateForm, expectedCtcMonthlyInr: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Notice period</FormLabel>
                    <select
                      value={candidateForm.noticePeriodId}
                      onChange={(event) => setCandidateForm({ ...candidateForm, noticePeriodId: event.target.value })}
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
                      onChange={(event) => setCandidateForm({ ...candidateForm, resumeFileRef: event.target.value.slice(0, 500) })}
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
                      onChange={(event) => setCandidateForm({ ...candidateForm, isFlagged: event.target.checked })}
                    />
                    <span className="text-sm font-semibold text-slate-800">Flag this candidate for review</span>
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4">
                    <input
                      type="checkbox"
                      checked={candidateForm.allowDuplicate}
                      onChange={(event) => setCandidateForm({ ...candidateForm, allowDuplicate: event.target.checked })}
                    />
                    <span className="text-sm font-semibold text-slate-800">Allow duplicate override</span>
                  </label>
                  {candidateForm.allowDuplicate ? (
                    <label className="md:col-span-2">
                      <FormLabel>Override justification</FormLabel>
                      <textarea
                        value={candidateForm.duplicateOverrideJustification}
                        onChange={(event) =>
                          setCandidateForm({
                            ...candidateForm,
                            duplicateOverrideJustification: event.target.value
                          })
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
                          Date: {formatShortDate(selectedCandidate?.candidateDate) ?? '-'}
                        </span>
                        <span className="rounded-full bg-white px-2 py-1 font-semibold text-slate-700">
                          Recruiter: {actorLabel(selectedCandidate?.owner)}
                        </span>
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
                        onClick={() => selectedCandidate ? openCandidateEdit(selectedCandidate) : undefined}
                        className="btn-secondary"
                      >
                        Edit profile
                      </button>
                      <button
                        type="button"
                        onClick={() => selectedCandidate ? openLinkDrawer(selectedCandidate) : undefined}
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
                    ['requisitions', 'Requisitions'],
                    ['screening', 'Screening'],
                    ['submissions', 'Submissions'],
                    ['interviews', 'Interviews'],
                    ['audit', 'Activity log']
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCandidateViewTab(key as typeof candidateViewTab)}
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
                          <button type="button" onClick={() => openScreeningDrawer(selectedCandidate!, link)} className="btn-secondary">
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
                          <button type="button" onClick={() => openSubmissionDrawer(selectedCandidate!, link)} className="btn-secondary">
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
                            onSchedule={() => openInterviewDrawer(selectedCandidate, link)}
                            onOutcome={(round) => openInterviewOutcomeDrawer(selectedCandidate, link, round)}
                            onReschedule={(round) => openInterviewRescheduleDrawer(selectedCandidate, link, round)}
                          />
                        ) : null}
                      </div>
                    ))}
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
                      onChange={(event) => setLinkForm({ ...linkForm, requisitionId: event.target.value })}
                      className={fieldClass}
                    >
                      <option value="">Select requisition</option>
                      {referenceData.requisitions.map((requisition) => (
                        <option key={requisition.id} value={requisition.id}>
                          {requisition.requisitionCode} / {requisition.positionTitle} / {requisition.client.name}
                        </option>
                      ))}
                    </select>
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
                      onChange={(event) => setLinkForm({ ...linkForm, sourceChannelId: event.target.value })}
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
                      onChange={(event) => setLinkForm({ ...linkForm, sourceSubValue: event.target.value })}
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
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Workflow
                    </h3>
                    <button
                      type="button"
                      onClick={() => selectedCandidate && selectedPipelineLink ? openLinkDrawer(selectedCandidate) : undefined}
                      className="text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                      Link another requisition
                    </button>
                  </div>
                  <div className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => selectedCandidate && selectedPipelineLink ? openScreeningDrawer(selectedCandidate, selectedPipelineLink) : undefined}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Screening</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Fit, CTC, availability, notice period and outcome.
                        </span>
                      </span>
                      <span className={pipelineChipClass(Boolean(selectedPipelineLink?.screenings[0]))}>
                        {selectedPipelineLink?.screenings[0]
                          ? humanize(selectedPipelineLink.screenings[0].outcome)
                          : 'Not recorded'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectedCandidate && selectedPipelineLink ? openSubmissionDrawer(selectedCandidate, selectedPipelineLink) : undefined}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Client submission</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Submission status, portal reference, feedback and follow-up dates.
                        </span>
                      </span>
                      <span className={pipelineChipClass(Boolean(selectedPipelineLink?.submissions[0]))}>
                        {selectedPipelineLink?.submissions[0]
                          ? humanize(selectedPipelineLink.submissions[0].status)
                          : 'Not submitted'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectedCandidate && selectedPipelineLink ? openInterviewDrawer(selectedCandidate, selectedPipelineLink) : undefined}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-red-50"
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">Interview rounds</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Internal or client round, schedule, mode and panel.
                        </span>
                      </span>
                      <span className={pipelineChipClass(Boolean(selectedPipelineLink?.interviewRounds[0]))}>
                        {selectedPipelineLink?.interviewRounds[0]
                          ? `R${selectedPipelineLink.interviewRounds[0].sequence} ${humanize(selectedPipelineLink.interviewRounds[0].status)}`
                          : 'Not scheduled'}
                      </span>
                    </button>
                  </div>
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
                      onSchedule={() => openInterviewDrawer(selectedCandidate, selectedPipelineLink)}
                      onOutcome={(round) => openInterviewOutcomeDrawer(selectedCandidate, selectedPipelineLink, round)}
                      onReschedule={(round) => openInterviewRescheduleDrawer(selectedCandidate, selectedPipelineLink, round)}
                    />
                  </section>
                ) : null}

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setDrawerMode(null)} className="btn-secondary">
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
                  </div>
                </FormSection>

                <FormSection title="Fit check">
                  <label>
                    <FormLabel>Skill fit</FormLabel>
                    <select
                      value={screeningForm.skillFit}
                      onChange={(event) => setScreeningForm({ ...screeningForm, skillFit: event.target.value })}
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
                      onChange={(event) => setScreeningForm({ ...screeningForm, locationFit: event.target.value })}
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
                      onChange={(event) => setScreeningForm({ ...screeningForm, shiftFit: event.target.value })}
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
                      onChange={(event) => setScreeningForm({ ...screeningForm, score: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                </FormSection>

                <FormSection title="Compensation and availability">
                  <label>
                    <FormLabel>Confirmed CTC monthly</FormLabel>
                    <input
                      type="number"
                      min="0"
                      value={screeningForm.confirmedCtcMonthlyInr}
                      onChange={(event) =>
                        setScreeningForm({ ...screeningForm, confirmedCtcMonthlyInr: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Confirmed availability</FormLabel>
                    <input
                      type="date"
                      value={screeningForm.confirmedAvailabilityDate}
                      onChange={(event) =>
                        setScreeningForm({ ...screeningForm, confirmedAvailabilityDate: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Confirmed notice period</FormLabel>
                    <select
                      value={screeningForm.confirmedNoticePeriodId}
                      onChange={(event) =>
                        setScreeningForm({ ...screeningForm, confirmedNoticePeriodId: event.target.value })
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
                        setScreeningForm({
                          ...screeningForm,
                          outcome: event.target.value,
                          reasonId: event.target.value === 'rejected' ? screeningForm.reasonId : ''
                        })
                      }
                      className={fieldClass}
                    >
                      <option value="shortlisted">Shortlisted</option>
                      <option value="rejected">Rejected</option>
                      <option value="not_reachable">Not reachable</option>
                      <option value="not_interested">Not interested</option>
                      <option value="on_hold_requirement">On hold - requirement</option>
                    </select>
                  </label>
                  {screeningForm.outcome === 'rejected' ? (
                    <label>
                      <FormLabel>Rejection reason</FormLabel>
                      <select
                        value={screeningForm.reasonId}
                        onChange={(event) => setScreeningForm({ ...screeningForm, reasonId: event.target.value })}
                        className={fieldClass}
                      >
                        <option value="">Select reason</option>
                        {referenceData.rejectionReasons.map((reason) => (
                          <option key={reason.id} value={reason.id}>
                            {reason.category} / {reason.value}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <label className="md:col-span-2">
                    <FormLabel>Remarks</FormLabel>
                    <textarea
                      value={screeningForm.remarks}
                      onChange={(event) => setScreeningForm({ ...screeningForm, remarks: event.target.value })}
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
                  </div>
                </FormSection>

                <FormSection title="Submission">
                  <label>
                    <FormLabel>Submitted date</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.submittedAt}
                      onChange={(event) => setSubmissionForm({ ...submissionForm, submittedAt: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Status</FormLabel>
                    <select
                      value={submissionForm.status}
                      onChange={(event) => setSubmissionForm({ ...submissionForm, status: event.target.value })}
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
                    <FormLabel>Client SPOC</FormLabel>
                    <select
                      value={submissionForm.clientContactId}
                      onChange={(event) => setSubmissionForm({ ...submissionForm, clientContactId: event.target.value })}
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {referenceData.clientContacts
                        .filter((contact) => contact.clientId === selectedSubmissionLink?.requisition.client.id)
                        .map((contact) => (
                          <option key={contact.id} value={contact.id}>
                            {contact.name}
                            {contact.roleTitle ? ` / ${contact.roleTitle}` : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4 md:col-span-2">
                    <input
                      type="checkbox"
                      checked={submissionForm.externalPortalSubmitted}
                      onChange={(event) =>
                        setSubmissionForm({
                          ...submissionForm,
                          externalPortalSubmitted: event.target.checked
                        })
                      }
                    />
                    <span className="text-sm font-semibold text-slate-800">Submitted through external portal</span>
                  </label>
                  <label>
                    <FormLabel>Portal reference</FormLabel>
                    <input
                      value={submissionForm.externalPortalReference}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, externalPortalReference: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Portal submitted date</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.externalPortalSubmittedAt}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, externalPortalSubmittedAt: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                </FormSection>

                <FormSection title="Follow-up SLA">
                  <label>
                    <FormLabel>4th day follow-up</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.fourthDayFollowUpAt}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, fourthDayFollowUpAt: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>8th day follow-up</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.eighthDayFollowUpAt}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, eighthDayFollowUpAt: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Next follow-up</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.nextFollowUpAt}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, nextFollowUpAt: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                </FormSection>

                <FormSection title="Feedback">
                  <label>
                    <FormLabel>Client feedback date</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.clientFeedbackAt}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, clientFeedbackAt: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Candidate feedback date</FormLabel>
                    <input
                      type="date"
                      value={submissionForm.candidateFeedbackAt}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, candidateFeedbackAt: event.target.value })
                      }
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Client feedback</FormLabel>
                    <textarea
                      value={submissionForm.clientFeedback}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, clientFeedback: event.target.value })
                      }
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Candidate feedback</FormLabel>
                    <textarea
                      value={submissionForm.candidateFeedback}
                      onChange={(event) =>
                        setSubmissionForm({ ...submissionForm, candidateFeedback: event.target.value })
                      }
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Remarks</FormLabel>
                    <textarea
                      value={submissionForm.remarks}
                      onChange={(event) => setSubmissionForm({ ...submissionForm, remarks: event.target.value })}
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
                  </div>
                </FormSection>

                <FormSection title="Outcome">
                  <label>
                    <FormLabel>Status</FormLabel>
                    <select
                      value={interviewOutcomeForm.status}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, status: event.target.value })}
                      className={fieldClass}
                    >
                      <option value="in_progress">In progress</option>
                      <option value="cleared">Cleared</option>
                      <option value="rejected">Rejected</option>
                      <option value="hold">Hold</option>
                      <option value="no_show">No show</option>
                    </select>
                  </label>
                  <label>
                    <FormLabel>{interviewOutcomeForm.status === 'rejected' ? 'Rejection reason' : interviewOutcomeForm.status === 'hold' ? 'Hold reason' : 'Reason'}</FormLabel>
                    <select
                      value={interviewOutcomeForm.outcomeReasonId}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, outcomeReasonId: event.target.value })}
                      className={fieldClass}
                    >
                      <option value="">Not set</option>
                      {(interviewOutcomeForm.status === 'rejected' ? referenceData.rejectionReasons : interviewOutcomeForm.status === 'hold' ? referenceData.holdReasons : []).map((reason) => (
                        <option key={reason.id} value={reason.id}>{reason.value}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FormLabel>Rating</FormLabel>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      value={interviewOutcomeForm.rating}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, rating: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Follow-up date</FormLabel>
                    <input
                      type="date"
                      value={interviewOutcomeForm.followUpDate}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, followUpDate: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Client feedback date</FormLabel>
                    <input
                      type="date"
                      value={interviewOutcomeForm.clientFeedbackDate}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, clientFeedbackDate: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-white p-4">
                    <input
                      type="checkbox"
                      checked={interviewOutcomeForm.externalPortalSubmitted}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, externalPortalSubmitted: event.target.checked })}
                    />
                    <span className="text-sm font-semibold text-slate-800">External portal updated</span>
                  </label>
                  {interviewOutcomeForm.externalPortalSubmitted ? (
                    <>
                      <label>
                        <FormLabel>Portal reference</FormLabel>
                        <input
                          value={interviewOutcomeForm.externalPortalReference}
                          onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, externalPortalReference: event.target.value })}
                          className={fieldClass}
                        />
                      </label>
                      <label>
                        <FormLabel>Portal update date</FormLabel>
                        <input
                          type="date"
                          value={interviewOutcomeForm.externalPortalSubmittedDate}
                          onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, externalPortalSubmittedDate: event.target.value })}
                          className={fieldClass}
                        />
                      </label>
                    </>
                  ) : null}
                  <label className="md:col-span-2">
                    <FormLabel>Panel/client feedback</FormLabel>
                    <textarea
                      value={interviewOutcomeForm.panelOrClientFeedback}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, panelOrClientFeedback: event.target.value })}
                      className={`${fieldClass} min-h-24`}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Candidate experience feedback</FormLabel>
                    <textarea
                      value={interviewOutcomeForm.candidateExperienceFeedback}
                      onChange={(event) => setInterviewOutcomeForm({ ...interviewOutcomeForm, candidateExperienceFeedback: event.target.value })}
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
                  </div>
                </FormSection>

                <FormSection title="New schedule">
                  <label>
                    <FormLabel>Scheduled at *</FormLabel>
                    <input
                      type="datetime-local"
                      value={interviewRescheduleForm.scheduledAt}
                      onChange={(event) => setInterviewRescheduleForm({ ...interviewRescheduleForm, scheduledAt: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Mode</FormLabel>
                    <select
                      value={interviewRescheduleForm.modeId}
                      onChange={(event) => setInterviewRescheduleForm({ ...interviewRescheduleForm, modeId: event.target.value })}
                      className={fieldClass}
                    >
                      <option value="">Keep / not set</option>
                      {referenceData.interviewModes.map((mode) => (
                        <option key={mode.id} value={mode.id}>{mode.mode}</option>
                      ))}
                    </select>
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Link or venue</FormLabel>
                    <input
                      value={interviewRescheduleForm.modeLinkOrVenue}
                      onChange={(event) => setInterviewRescheduleForm({ ...interviewRescheduleForm, modeLinkOrVenue: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Reason</FormLabel>
                    <textarea
                      value={interviewRescheduleForm.reason}
                      onChange={(event) => setInterviewRescheduleForm({ ...interviewRescheduleForm, reason: event.target.value })}
                      className={`${fieldClass} min-h-24`}
                    />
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
                  </div>
                </FormSection>

                <FormSection title="Round plan">
                  <label>
                    <FormLabel>Sequence</FormLabel>
                    <input
                      type="number"
                      min="1"
                      value={interviewForm.sequence}
                      onChange={(event) => setInterviewForm({ ...interviewForm, sequence: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Round type</FormLabel>
                    <select
                      value={interviewForm.roundTypeId}
                      onChange={(event) => setInterviewForm({ ...interviewForm, roundTypeId: event.target.value })}
                      className={fieldClass}
                    >
                      <option value="">Select round</option>
                      {referenceData.roundTypes.map((roundType) => (
                        <option key={roundType.id} value={roundType.id}>
                          {roundType.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="md:col-span-2">
                    <FormLabel>Conductor</FormLabel>
                    <select
                      value={interviewForm.conductor}
                      onChange={(event) =>
                        setInterviewForm({
                          ...interviewForm,
                          conductor: event.target.value,
                          clientPanelContactId: event.target.value === 'client' ? interviewForm.clientPanelContactId : '',
                          internalInterviewerMembershipIds:
                            event.target.value === 'internal' ? interviewForm.internalInterviewerMembershipIds : []
                        })
                      }
                      className={fieldClass}
                    >
                      <option value="internal">Internal</option>
                      <option value="client">Client</option>
                    </select>
                  </label>
                </FormSection>

                <FormSection title="Schedule and mode">
                  <label>
                    <FormLabel>Scheduled at</FormLabel>
                    <input
                      type="datetime-local"
                      value={interviewForm.scheduledAt}
                      onChange={(event) => setInterviewForm({ ...interviewForm, scheduledAt: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                  <label>
                    <FormLabel>Mode</FormLabel>
                    <select
                      value={interviewForm.modeId}
                      onChange={(event) => setInterviewForm({ ...interviewForm, modeId: event.target.value })}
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
                  <label className="md:col-span-2">
                    <FormLabel>Link or venue</FormLabel>
                    <input
                      value={interviewForm.modeLinkOrVenue}
                      onChange={(event) => setInterviewForm({ ...interviewForm, modeLinkOrVenue: event.target.value })}
                      className={fieldClass}
                    />
                  </label>
                </FormSection>

                <FormSection title={interviewForm.conductor === 'client' ? 'Client panel' : 'Internal panel'}>
                  {interviewForm.conductor === 'client' ? (
                    <label className="md:col-span-2">
                      <FormLabel>Client panel contact</FormLabel>
                      <select
                        value={interviewForm.clientPanelContactId}
                        onChange={(event) =>
                          setInterviewForm({ ...interviewForm, clientPanelContactId: event.target.value })
                        }
                        className={fieldClass}
                      >
                        <option value="">Not set</option>
                        {referenceData.clientContacts
                          .filter((contact) => contact.clientId === selectedInterviewLink?.requisition.client.id)
                          .map((contact) => (
                            <option key={contact.id} value={contact.id}>
                              {contact.name}
                              {contact.roleTitle ? ` / ${contact.roleTitle}` : ''}
                            </option>
                          ))}
                      </select>
                    </label>
                  ) : (
                    <div className="md:col-span-2">
                      <FormLabel>Internal interviewers</FormLabel>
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
                                onChange={() => toggleInternalInterviewer(membership.id)}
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
