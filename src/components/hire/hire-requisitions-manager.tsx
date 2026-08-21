'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate } from '@/shared/config/date-display';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';

type Option = { id: string; name: string };
type LocationOption = { id: string; label: string };
type ClientBillingConfig = {
  defaultCommercialModel: string;
  defaultRateBasis: string | null;
  defaultRateValue: number | string | null;
  paymentTermsDays: number;
  conversionDefaultEligible: boolean;
  conversionDefaultWindowBasis: string | null;
  conversionDefaultWindowDays: number | null;
  conversionDefaultFeeBasis: string | null;
  conversionDefaultFeeValue: number | string | null;
  replacementGuaranteeDays: number;
  overheadPercent: number | string | null;
  gstin: string | null;
};
type ClientOption = Option & {
  code: string;
  isInternalOrg: boolean;
  billingConfig: ClientBillingConfig | null;
  locations: LocationOption[];
  contacts: Array<Option & { isPrimary: boolean }>;
  roundConfigs: Array<{
    roleFamilyId: string | null;
    orderedRounds: unknown;
    status: string;
  }>;
};
type SkillOption = Option & { family: string | null };
type RoleFamilyOption = { id: string; code: string; roleFamily: string };
type RoleOption = { id: string; code: string; name: string; roleFamilyId: string };
type RoundRow = {
  roundTypeId: string;
  conductor: 'internal' | 'client';
  customLabel: string;
};
type ReferenceData = {
  clients: ClientOption[];
  skills: SkillOption[];
  roleFamilies: RoleFamilyOption[];
  roles: RoleOption[];
  roundTypes: Option[];
  internalDepartments: Option[];
};
type ActivityEvent = {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actorMembership: { id: string; user: { displayName: string | null; email: string } } | null;
};
type CandidateLink = {
  id: string;
  status: string;
  applicationDate: string;
  candidate: { id: string; fullName: string; email: string | null; phone: string | null };
  sourceChannel: { id: string; channel: string; subFieldKind: string | null } | null;
  screenings: Array<{ id: string; outcome: string; score: number }>;
  submissions: Array<{ id: string; status: string; submittedAt: string }>;
  selection: {
    id: string;
    decision: 'recommended' | 'approved' | 'not_approved';
    clientConfirmationStatus: 'not_required' | 'pending' | 'confirmed' | 'rejected';
    recommendedCompMonthlyInr: string | null;
    recommendationRemarks: string | null;
    decisionRemarks: string | null;
    recommendedAt: string;
  } | null;
  offers: Array<{
    id: string;
    version: number;
    status: string;
    candidateCompMonthlyInr: string | null;
    candidateAnnualCtcInr: string | null;
    clientBillingRateMonthlyInr: string | null;
    joiningDate: string | null;
    expiryAt: string | null;
    onboardingCase: {
      id: string;
      employeeCategory: string;
      track: 'full' | 'light';
      overallStatus: string;
      prejoining: {
        id: string;
        confirmedJoiningDate: string | null;
        bgvRequired: boolean;
        bgvStatus: string;
        status: string;
      } | null;
    } | null;
  }>;
  activityEvents?: ActivityEvent[];
  interviewRounds: Array<{
    id: string;
    sequence: number;
    conductor: string;
    status: string;
    scheduledAt: string | null;
    modeLinkOrVenue: string | null;
    rating: number | null;
    panelOrClientFeedback: string | null;
    candidateExperienceFeedback: string | null;
    followUpDate: string | null;
    rescheduleHistory: unknown;
    roundType: Option;
    mode: { id: string; mode: string } | null;
    outcomeReason: { id: string; value: string; reasonKind: string } | null;
    scheduledBy: { id: string; user: { displayName: string | null; email: string } } | null;
    activityEvents?: ActivityEvent[];
  }>;
};
type Requisition = {
  id: string;
  requisitionCode: string;
  hiringStream: 'internal' | 'external';
  positionTitle: string;
  status: string;
  experienceMinYears: string | null;
  experienceMaxYears: string | null;
  numberOfPositions: number;
  positionsFilled: number;
  targetJoiningDate: string | null;
  budgetOrRateMonthlyInr: string | null;
  workModel: string | null;
  shift: string | null;
  contractTerm: string | null;
  holdReason: string | null;
  closedAt: string | null;
  cancelledAt: string | null;
  clientReference: string | null;
  createdAt: string;
  updatedAt: string;
  payrollRelationship: string;
  commercialModel: string;
  derivedEmployeeCategory: string;
  rateBasis: string | null;
  rateValue: string | null;
  paymentTermsDays: number | null;
  replacementGuaranteeDays: number | null;
  overheadPercent: string | null;
  conversionFeeEligible: boolean;
  conversionWindowBasis: string | null;
  conversionWindowDays: number | null;
  conversionFeeBasis: string | null;
  conversionFeeValue: string | null;
  billingGstin: string | null;
  commercialNotes: string | null;
  departmentId: string | null;
  client: { id: string; name: string; code: string };
  clientLocation: { id: string; label: string } | null;
  createdBy: { id: string; user: { displayName: string | null; email: string } } | null;
  accountOwner: { id: string; user: { displayName: string | null; email: string } } | null;
  sourceRequirement: Requirement | null;
  roleFamily: { id: string; roleFamily: string } | null;
  role: { id: string; code: string; name: string } | null;
  skills: Array<{ skill: SkillOption }>;
  spocContactIds: string[];
  rounds: Array<{ conductor: 'internal' | 'client'; roundType: Option; isCustom?: boolean; customLabel?: string | null }>;
  candidateLinks: CandidateLink[];
  activityEvents: ActivityEvent[];
  _count?: { candidateLinks: number };
};
type Requirement = {
  id: string;
  kind: 'internal_department_need' | 'external_client_requirement';
  status: string;
  title: string;
  client: { name: string; code: string } | null;
  requisition: { id: string; requisitionCode: string; status: string } | null;
  requestPayload: Record<string, unknown>;
  approvals: Array<{
    id: string;
    stepOrder: number;
    approverRole: string;
    status: string;
    actedAt: string | null;
    remarks: string | null;
  }>;
  createdAt: string;
};

const emptyFilters = {
  search: '',
  requirementId: '',
  hiringStream: '',
  jobType: '',
  payrollRelationship: '',
  status: '',
  clientId: '',
  dateFrom: '',
  dateTo: ''
};

const emptyForm = {
  hiringStream: 'external',
  clientId: '',
  positionTitle: '',
  roleFamilyId: '',
  roleId: '',
  experienceMinYears: '',
  experienceMaxYears: '',
  numberOfPositions: '1',
  targetJoiningDate: '',
  budgetOrRateMonthlyInr: '',
  workModel: '',
  shift: '',
  payrollRelationship: 'client_payroll',
  commercialModel: 'commission_placement',
  rateBasis: 'percent_annual_ctc',
  rateValue: '',
  paymentTermsDays: '30',
  replacementGuaranteeDays: '90',
  overheadPercent: '',
  conversionFeeEligible: false,
  conversionWindowBasis: '',
  conversionWindowDays: '',
  conversionFeeBasis: '',
  conversionFeeValue: '',
  billingGstin: '',
  commercialNotes: '',
  clientLocationId: '',
  departmentId: '',
  contractTerm: '',
  accountOwnerMembershipId: '',
  clientReference: ''
};

const emptyRound = (): RoundRow => ({
  roundTypeId: '',
  conductor: 'internal',
  customLabel: ''
});

const payrollOptions = [
  { value: 'internal', label: 'Internal payroll' },
  { value: 'agency_payroll_at_client', label: 'Agency payroll at client' },
  { value: 'client_payroll', label: 'Client payroll' }
];

const commercialOptionsByPayroll: Record<string, Array<{ value: string; label: string }>> = {
  internal: [
    { value: 'none', label: 'None' },
    { value: 'management_fee', label: 'Management fee' }
  ],
  agency_payroll_at_client: [
    { value: 'contract_margin', label: 'Contract margin' },
    { value: 'contract_plus_conversion', label: 'Contract plus conversion' },
    { value: 'management_fee', label: 'Management fee' }
  ],
  client_payroll: [
    { value: 'commission_placement', label: 'Commission placement' }
  ]
};

const rateBasisOptions = [
  { value: 'percent_annual_ctc', label: '% of annual CTC' },
  { value: 'monthly_margin', label: 'Monthly margin' },
  { value: 'fixed_per_resource', label: 'Fixed per resource' },
  { value: 'flat', label: 'Flat fee' }
];

const commercialModelRules: Record<
  string,
  {
    rateBasis: string[];
    showReplacement: boolean;
    showOverhead: boolean;
    showConversion: boolean;
  }
> = {
  none: { rateBasis: [], showReplacement: false, showOverhead: false, showConversion: false },
  commission_placement: {
    rateBasis: ['percent_annual_ctc', 'flat'],
    showReplacement: true,
    showOverhead: false,
    showConversion: false
  },
  contract_margin: {
    rateBasis: ['monthly_margin', 'fixed_per_resource'],
    showReplacement: false,
    showOverhead: true,
    showConversion: false
  },
  contract_plus_conversion: {
    rateBasis: ['monthly_margin', 'fixed_per_resource'],
    showReplacement: true,
    showOverhead: true,
    showConversion: true
  },
  management_fee: {
    rateBasis: ['flat', 'fixed_per_resource'],
    showReplacement: false,
    showOverhead: true,
    showConversion: false
  }
};

const workModelOptions = ['Onsite', 'Hybrid', 'Remote'];
const shiftOptions = ['General', 'Day', 'Night', 'Rotational', 'Client shift'];

const labelFromOptions = (options: Array<{ value: string; label: string }>, value: string) =>
  options.find((option) => option.value === value)?.label ?? value.replace(/_/g, ' ');

const payrollLabel = (value: string) => labelFromOptions(payrollOptions, value);

const commercialLabel = (payrollRelationship: string, value: string) =>
  labelFromOptions(commercialOptionsByPayroll[payrollRelationship] ?? [], value);

const rateBasisLabel = (value: string | null | undefined) =>
  value ? labelFromOptions(rateBasisOptions, value) : '-';

const statusLabel = (value: string) => value.replace(/_/g, ' ');
const selectionDecisionLabel = (value: string | null | undefined) =>
  value === 'not_approved' ? 'Not approved' : value === 'approved' ? 'Approved' : value === 'recommended' ? 'Recommended' : '-';
const selectionClientStatusLabel = (value: string | null | undefined) =>
  value === 'not_required' ? 'Not required' : value === 'confirmed' ? 'Confirmed' : value === 'rejected' ? 'Rejected' : value === 'pending' ? 'Pending' : '-';
const offerStatusLabel = (value: string | null | undefined) =>
  value ? statusLabel(value) : 'No offer';

const requisitionSeatSummary = (requisition: Pick<Requisition, 'numberOfPositions' | 'positionsFilled'>) => {
  const openings = requisition.numberOfPositions;
  const filled = requisition.positionsFilled;
  const remaining = Math.max(openings - filled, 0);
  const overfilledBy = Math.max(filled - openings, 0);

  return { openings, filled, remaining, overfilledBy, isOverfilled: overfilledBy > 0 };
};
const onboardingTrackLabel = (value: string | null | undefined) =>
  value === 'full' ? 'Full onboarding' : value === 'light' ? 'Light handoff' : 'Not started';

const actorLabel = (
  actor: { user: { displayName: string | null; email: string } } | null | undefined
) => actor?.user.displayName || actor?.user.email || '-';

const jobTypeLabel = (requisition: Pick<Requisition, 'payrollRelationship' | 'commercialModel' | 'hiringStream'>) => {
  if (
    requisition.hiringStream === 'internal' &&
    requisition.payrollRelationship === 'internal' &&
    requisition.commercialModel === 'none'
  ) {
    return 'Internal permanent';
  }
  if (requisition.commercialModel === 'commission_placement') {
    return 'Permanent placement';
  }
  if (requisition.commercialModel === 'contract_plus_conversion') {
    return 'Contract to hire';
  }
  if (requisition.commercialModel === 'contract_margin') {
    return 'Contract staffing';
  }
  if (requisition.commercialModel === 'management_fee') {
    return 'Managed resource';
  }
  return 'Not set';
};

const requirementOriginLabel = (requisition: Requisition) => {
  if (!requisition.sourceRequirement) {
    return 'Direct requisition';
  }
  return `${requisition.sourceRequirement.id.slice(-6).toUpperCase()} / ${requisition.sourceRequirement.title}`;
};



const formatMoney = (value: string | null | undefined) => {
  if (!value) {
    return '-';
  }
  const amount = Number(value);
  return Number.isNaN(amount)
    ? '-'
    : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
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

  return <span className="whitespace-pre-wrap break-words">{displayValue}</span>;
};

const formatPercent = (value: string | null | undefined) => (value ? `${value}%` : '-');

const formatDays = (value: number | null | undefined) =>
  value === null || value === undefined ? '- days' : `${String(value)} days`;

const activityEventLabel = (event: ActivityEvent) => {
  const labels: Record<string, string> = {
    hire_requisition_created: 'Requisition created',
    hire_requisition_updated: 'Requisition updated',
    hire_requisition_open: 'Requisition opened',
    hire_requisition_hold: 'Requisition put on hold',
    hire_requisition_reopen: 'Requisition reopened',
    hire_requisition_close: 'Requisition closed',
    hire_requisition_cancel: 'Requisition cancelled',
    hire_requirement_created: 'Requirement created',
    hire_requirement_approved: 'Requirement approved',
    hire_requirement_accepted: 'Requirement accepted',
    hire_requirement_rejected: 'Requirement rejected'
  };
  return labels[event.eventType] ?? statusLabel(event.eventType);
};

const RequisitionInterviewTimeline = ({ link }: { link: CandidateLink }) => (
  <div className="mt-3 space-y-3">
    {link.interviewRounds.length === 0 ? (
      <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-[color:var(--text-muted)]">
        No interview scheduled.
      </p>
    ) : (
      link.interviewRounds.map((round) => (
        <div key={round.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">R{round.sequence} / {round.roundType.name}</p>
              <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                {statusLabel(round.conductor)} / {round.mode?.mode ?? 'mode not set'} / {formatDateTime(round.scheduledAt)}
              </p>
            </div>
            <span className={round.status === 'cleared' ? 'status-pill-success' : round.status === 'rejected' ? 'status-pill-danger' : round.status === 'hold' ? 'status-pill-warning' : 'status-pill-neutral'}>
              {statusLabel(round.status)}
            </span>
          </div>
          <dl className="mt-3 grid gap-2 text-xs md:grid-cols-2">
            <div><dt className="text-slate-500">Scheduled by</dt><dd className="font-semibold text-slate-900">{actorLabel(round.scheduledBy)}</dd></div>
            <div><dt className="text-slate-500">Link or venue</dt><dd className="font-semibold text-slate-900"><LinkOrVenueValue value={round.modeLinkOrVenue} /></dd></div>
            <div><dt className="text-slate-500">Rating</dt><dd className="font-semibold text-slate-900">{round.rating ? `${round.rating}/5` : '-'}</dd></div>
            <div><dt className="text-slate-500">Reason</dt><dd className="font-semibold text-slate-900">{round.outcomeReason?.value ?? '-'}</dd></div>
          </dl>
          {round.panelOrClientFeedback ? (
            <p className="mt-2 rounded-lg bg-white p-2 text-xs text-[color:var(--text-muted)]">
              <span className="font-semibold text-slate-800">Feedback:</span> {round.panelOrClientFeedback}
            </p>
          ) : null}
          {round.activityEvents?.length ? (
            <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
              {round.activityEvents.map((event) => (
                <p key={event.id} className="text-xs text-[color:var(--text-muted)]">
                  {activityEventLabel(event)} by {actorLabel(event.actorMembership)} / {new Date(event.createdAt).toLocaleString('en-IN')}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      ))
    )}
  </div>
);

const defaultCommercialForPayroll = (payrollRelationship: string) =>
  (commercialOptionsByPayroll[payrollRelationship] ?? [])[0]?.value ?? 'commission_placement';

const payrollRelationshipForCommercialModel = (commercialModel: string) =>
  commercialModel === 'commission_placement'
    ? 'client_payroll'
    : commercialModel === 'none'
      ? 'internal'
      : 'agency_payroll_at_client';

const normalizeCommercialForPayroll = (payrollRelationship: string, commercialModel: string) =>
  (commercialOptionsByPayroll[payrollRelationship] ?? []).some((option) => option.value === commercialModel)
    ? commercialModel
    : defaultCommercialForPayroll(payrollRelationship);

const getCommercialRules = (commercialModel: string) =>
  commercialModelRules[commercialModel] ?? commercialModelRules.none;

const getRateBasisOptionsForModel = (commercialModel: string) => {
  const allowed = getCommercialRules(commercialModel).rateBasis;
  return rateBasisOptions.filter((option) => allowed.includes(option.value));
};

const normalizeCommercialTermsForModel = (
  form: typeof emptyForm,
  commercialModel = form.commercialModel
): typeof emptyForm => {
  const rules = getCommercialRules(commercialModel);
  const rateBasis = rules.rateBasis.includes(form.rateBasis)
    ? form.rateBasis
    : rules.rateBasis[0] ?? '';

  return {
    ...form,
    commercialModel,
    rateBasis,
    rateValue: commercialModel === 'none' ? '' : form.rateValue,
    paymentTermsDays: commercialModel === 'none' ? '30' : form.paymentTermsDays || '30',
    replacementGuaranteeDays: rules.showReplacement ? form.replacementGuaranteeDays : '',
    overheadPercent: rules.showOverhead ? form.overheadPercent : '',
    conversionFeeEligible: rules.showConversion ? form.conversionFeeEligible : false,
    conversionWindowBasis: rules.showConversion ? form.conversionWindowBasis : '',
    conversionWindowDays: rules.showConversion ? form.conversionWindowDays : '',
    conversionFeeBasis: rules.showConversion ? form.conversionFeeBasis : '',
    conversionFeeValue: rules.showConversion ? form.conversionFeeValue : ''
  };
};

const applyClientBillingDefaultsToForm = (
  form: typeof emptyForm,
  client: ClientOption | undefined
): typeof emptyForm => {
  if (!client?.billingConfig || client.isInternalOrg) {
    return normalizeCommercialTermsForModel(form);
  }

  const billing = client.billingConfig;
  const payrollRelationship = payrollRelationshipForCommercialModel(billing.defaultCommercialModel);

  return normalizeCommercialTermsForModel(
    {
      ...form,
      payrollRelationship,
      commercialModel: billing.defaultCommercialModel,
      rateBasis: billing.defaultRateBasis ?? '',
      rateValue: billing.defaultRateValue === null ? '' : String(billing.defaultRateValue),
      paymentTermsDays: String(billing.paymentTermsDays),
      replacementGuaranteeDays: String(billing.replacementGuaranteeDays),
      overheadPercent: billing.overheadPercent === null ? '' : String(billing.overheadPercent),
      conversionFeeEligible: billing.conversionDefaultEligible,
      conversionWindowBasis: billing.conversionDefaultWindowBasis ?? '',
      conversionWindowDays:
        billing.conversionDefaultWindowDays === null ? '' : String(billing.conversionDefaultWindowDays),
      conversionFeeBasis: billing.conversionDefaultFeeBasis ?? '',
      conversionFeeValue:
        billing.conversionDefaultFeeValue === null ? '' : String(billing.conversionDefaultFeeValue),
      billingGstin: billing.gstin ?? ''
    },
    billing.defaultCommercialModel
  );
};

const getRequisitionFormValidation = (form: typeof emptyForm) => {
  const errors: Record<string, string> = {};

  if (!form.clientId) {
    errors.clientId = form.hiringStream === 'internal' ? 'Internal organization is required.' : 'Client is required.';
  }
  if (!form.positionTitle.trim()) {
    errors.positionTitle = 'Requirement title is required.';
  }
  if (form.hiringStream === 'internal' && !form.departmentId) {
    errors.departmentId = 'Department raising need is required.';
  }
  if (!form.numberOfPositions || Number(form.numberOfPositions) < 1) {
    errors.numberOfPositions = 'Open positions must be at least 1.';
  }
  if (
    form.experienceMinYears &&
    form.experienceMaxYears &&
    Number(form.experienceMinYears) > Number(form.experienceMaxYears)
  ) {
    errors.experienceMaxYears = 'Max experience must be greater than min experience.';
  }
  if (!form.payrollRelationship) {
    errors.payrollRelationship = 'Payroll relationship is required.';
  }
  if (!form.commercialModel) {
    errors.commercialModel = 'Commercial model is required.';
  }
  const rules = getCommercialRules(form.commercialModel);
  if (form.commercialModel !== 'none') {
    if (!form.rateBasis || !rules.rateBasis.includes(form.rateBasis)) {
      errors.rateBasis = 'Rate basis is required for this commercial model.';
    }
    if (!form.rateValue) {
      errors.rateValue = 'Rate value is required for this commercial model.';
    }
  }
  if (rules.showConversion && form.conversionFeeEligible) {
    if (!form.conversionWindowBasis) {
      errors.conversionWindowBasis = 'Conversion window basis is required.';
    }
    if (!form.conversionWindowDays) {
      errors.conversionWindowDays = 'Conversion window days are required.';
    }
    if (!form.conversionFeeBasis) {
      errors.conversionFeeBasis = 'Conversion fee basis is required.';
    }
    if (!form.conversionFeeValue) {
      errors.conversionFeeValue = 'Conversion fee value is required.';
    }
  }
  if (
    rules.showOverhead &&
    form.overheadPercent &&
    (Number.isNaN(Number(form.overheadPercent)) ||
      Number(form.overheadPercent) < 0 ||
      Number(form.overheadPercent) > 100)
  ) {
    errors.overheadPercent = 'Overhead must be between 0% and 100%.';
  }

  return errors;
};

const hasRequisitionFormErrors = (errors: Record<string, string>) => Object.keys(errors).length > 0;

const budgetLabel = (form: typeof emptyForm) =>
  form.hiringStream === 'internal'
    ? 'Budget monthly INR'
    : form.payrollRelationship === 'client_payroll'
      ? 'Expected CTC monthly INR'
      : 'Client billing / rate monthly INR';

const isRoundEntry = (value: unknown): value is RoundRow =>
  isRecord(value) &&
  typeof value.roundTypeId === 'string' &&
  (value.conductor === 'internal' || value.conductor === 'client');

const toRoundRows = (value: unknown): RoundRow[] => {
  if (!Array.isArray(value)) {
    return [emptyRound()];
  }

  const rows = value.filter(isRoundEntry).map((round) => ({
    roundTypeId: round.roundTypeId,
    conductor: round.conductor,
    customLabel: typeof round.customLabel === 'string' ? round.customLabel : ''
  }));

  return rows.length > 0 ? rows : [emptyRound()];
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

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

export function HireRequisitionsManager() {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return '-';
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };



  const [referenceData, setReferenceData] = useState<ReferenceData>({
    clients: [],
    skills: [],
    roleFamilies: [],
    roles: [],
    roundTypes: [],
    internalDepartments: []
  });
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRequisitionId, setEditingRequisitionId] = useState<string | null>(null);
  const [viewRequisitionId, setViewRequisitionId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'overview' | 'requirement' | 'rounds' | 'candidates' | 'commercial' | 'audit'>('overview');
  const [activeMainTab, setActiveMainTab] = useState<'requisitions' | 'intake'>('requisitions');
  const [filters, setFilters] = useState(emptyFilters);
  const [showConvertedRequirements, setShowConvertedRequirements] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [showRequisitionValidation, setShowRequisitionValidation] = useState(false);
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [skillSearchQuery, setSkillSearchQuery] = useState('');

  const toggleRequisitionSkill = (skillId: string) => {
    setSkillIds((current) =>
      current.includes(skillId)
        ? current.filter((id) => id !== skillId)
        : [...current, skillId]
    );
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
      setSkillIds((current) => [...current, response.value.id]);
      setSkillSearchQuery('');
      loadData(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to create skill');
    } finally {
      setLoading(false);
    }
  };
  const [spocContactIds, setSpocContactIds] = useState<string[]>([]);
  const [roundRows, setRoundRows] = useState<RoundRow[]>([emptyRound()]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();

  const selectedClient = referenceData.clients.find((client) => client.id === form.clientId);
  const selectedViewRequisition = requisitions.find((requisition) => requisition.id === viewRequisitionId) ?? null;
  const rawRequisitionFormErrors = getRequisitionFormValidation(form);
  const requisitionFormErrors = showRequisitionValidation ? rawRequisitionFormErrors : {};
  const requisitionFormHasErrors = hasRequisitionFormErrors(rawRequisitionFormErrors);
  const commercialRules = getCommercialRules(form.commercialModel);
  const availableRateBasisOptions = getRateBasisOptionsForModel(form.commercialModel);
  const openCount = requisitions.filter((req) => req.status === 'open').length;
  const externalCount = requisitions.filter((req) => req.hiringStream === 'external').length;
  const submittedRequirementCount = requirements.filter((requirement) => requirement.status === 'submitted').length;
  const convertedRequirementCount = requirements.filter((requirement) => requirement.status === 'converted').length;
  const overfilledCount = requisitions.filter(
    (req) => requisitionSeatSummary(req).isOverfilled
  ).length;
  const visibleRequirements = requirements.filter((requirement) =>
    showConvertedRequirements ? true : requirement.status !== 'converted'
  );

  const getClientDefaultRoundRows = (clientId: string, roleFamilyId: string) => {
    const client = referenceData.clients.find((item) => item.id === clientId);
    const config =
      client?.roundConfigs.find((roundConfig) => roundConfig.roleFamilyId === (roleFamilyId || null)) ??
      client?.roundConfigs.find((roundConfig) => roundConfig.roleFamilyId === null);

    return config ? toRoundRows(config.orderedRounds) : [emptyRound()];
  };

  const visibleRequisitions = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    const requirementId = filters.requirementId.trim().toLowerCase();
    const from = filters.dateFrom ? new Date(filters.dateFrom).getTime() : null;
    const to = filters.dateTo ? new Date(filters.dateTo + 'T23:59:59').getTime() : null;

    return requisitions.filter((requisition) => {
      const haystack = [
        requisition.requisitionCode,
        requisition.positionTitle,
        requisition.client.name,
        requisition.client.code,
        requisition.clientReference ?? '',
        requisition.roleFamily?.roleFamily ?? '',
        requisition.sourceRequirement?.title ?? '',
        requisition.sourceRequirement?.id ?? '',
        requisition.holdReason ?? ''
      ].join(' ').toLowerCase();
      const createdTime = new Date(requisition.createdAt).getTime();

      return (
        (!search || haystack.includes(search)) &&
        (!requirementId || 
          (requisition.sourceRequirement?.id ?? '').toLowerCase().includes(requirementId) ||
          (requisition.clientReference ?? '').toLowerCase().includes(requirementId)
        ) &&
        (!filters.hiringStream || requisition.hiringStream === filters.hiringStream) &&
        (!filters.jobType || jobTypeLabel(requisition) === filters.jobType) &&
        (!filters.payrollRelationship || requisition.payrollRelationship === filters.payrollRelationship) &&
        (!filters.status || requisition.status === filters.status) &&
        (!filters.clientId || requisition.client.id === filters.clientId) &&
        (from === null || createdTime >= from) &&
        (to === null || createdTime <= to)
      );
    });
  }, [filters, referenceData.clients, requisitions]);

  const loadData = (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    startTransition(async () => {
      try {
        const [referenceResponse, requirementResponse, requisitionResponse] = await Promise.all([
          requestJson<ReferenceData>('/api/v1/hire/requisitions/reference-data'),
          requestJson<{ requirements: Requirement[] }>('/api/v1/hire/requirements'),
          requestJson<{ requisitions: Requisition[] }>('/api/v1/hire/requisitions')
        ]);
        setReferenceData(referenceResponse);
        setRequirements(requirementResponse.requirements);
        setRequisitions(requisitionResponse.requisitions);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load requisitions');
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
        setFilters((current) => ({
          ...current,
          search: query
        }));
      }
    }
    loadData(true);
  }, []);

  const toFormValue = (value: string | number | null | undefined) => (value === null || value === undefined ? '' : String(value));

  const resetForm = () => {
    setForm(emptyForm);
    setSkillIds([]);
    setSpocContactIds([]);
    setRoundRows([emptyRound()]);
    setEditingRequisitionId(null);
    setShowRequisitionValidation(false);
    setDrawerOpen(false);
    setSkillSearchQuery('');
  };

  const openCreate = () => {
    const externalClient = referenceData.clients.find((client) => !client.isInternalOrg);
    const fallbackClient = referenceData.clients.length > 0 ? referenceData.clients[0] : undefined;
    const clientId = externalClient?.id ?? fallbackClient?.id ?? '';
    setForm(applyClientBillingDefaultsToForm({ ...emptyForm, clientId }, externalClient));
    setSkillIds([]);
    setSpocContactIds([]);
    setRoundRows(getClientDefaultRoundRows(clientId, ''));
    setEditingRequisitionId(null);
    setShowRequisitionValidation(false);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
    setSkillSearchQuery('');
  };

  const openEdit = (requisition: Requisition) => {
    setForm({
      hiringStream: requisition.hiringStream,
      clientId: requisition.client.id,
      positionTitle: requisition.positionTitle,
      roleFamilyId: requisition.roleFamily?.id ?? '',
      roleId: requisition.role?.id ?? '',
      experienceMinYears: toFormValue(requisition.experienceMinYears),
      experienceMaxYears: toFormValue(requisition.experienceMaxYears),
      numberOfPositions: toFormValue(requisition.numberOfPositions),
      targetJoiningDate: requisition.targetJoiningDate ? requisition.targetJoiningDate.slice(0, 10) : '',
      budgetOrRateMonthlyInr: toFormValue(requisition.budgetOrRateMonthlyInr),
      workModel: requisition.workModel ?? '',
      shift: requisition.shift ?? '',
      payrollRelationship: requisition.payrollRelationship,
      commercialModel: requisition.commercialModel,
      rateBasis: requisition.rateBasis ?? '',
      rateValue: toFormValue(requisition.rateValue),
      paymentTermsDays: toFormValue(requisition.paymentTermsDays),
      replacementGuaranteeDays: toFormValue(requisition.replacementGuaranteeDays),
      overheadPercent: toFormValue(requisition.overheadPercent),
      conversionFeeEligible: requisition.conversionFeeEligible,
      conversionWindowBasis: requisition.conversionWindowBasis ?? '',
      conversionWindowDays: toFormValue(requisition.conversionWindowDays),
      conversionFeeBasis: requisition.conversionFeeBasis ?? '',
      conversionFeeValue: toFormValue(requisition.conversionFeeValue),
      billingGstin: requisition.billingGstin ?? '',
      commercialNotes: requisition.commercialNotes ?? '',
      clientLocationId: requisition.clientLocation?.id ?? '',
      departmentId: requisition.departmentId ?? '',
      contractTerm: requisition.contractTerm ?? '',
      accountOwnerMembershipId: requisition.accountOwner?.id ?? '',
      clientReference: requisition.clientReference ?? ''
    });
    setSkillIds(requisition.skills.map((entry) => entry.skill.id));
    setSpocContactIds(requisition.spocContactIds ?? []);
    setRoundRows(
      requisition.rounds.length > 0
        ? requisition.rounds.map((round) => ({
            roundTypeId: round.roundType.id,
            conductor: round.conductor,
            customLabel: round.customLabel ?? ''
          }))
        : [emptyRound()]
    );
    setEditingRequisitionId(requisition.id);
    setShowRequisitionValidation(false);
    setStatusMessage(null);
    setError(null);
    setViewRequisitionId(null);
    setDrawerOpen(true);
    setSkillSearchQuery('');
  };

  const setHiringStream = (hiringStream: string) => {
    const internalClient = referenceData.clients.find((client) => client.isInternalOrg);
    const externalClient = referenceData.clients.find((client) => !client.isInternalOrg);
    const nextClientId = hiringStream === 'internal' ? internalClient?.id ?? '' : externalClient?.id ?? '';
    const payrollRelationship = hiringStream === 'internal' ? 'internal' : 'client_payroll';
    const baseForm = {
      ...form,
      hiringStream,
      clientId: nextClientId,
      payrollRelationship,
      commercialModel: defaultCommercialForPayroll(payrollRelationship),
      clientLocationId: '',
      departmentId: hiringStream === 'internal' ? form.departmentId : ''
    };
    setForm(
      hiringStream === 'internal'
        ? normalizeCommercialTermsForModel(baseForm, 'none')
        : applyClientBillingDefaultsToForm(baseForm, externalClient)
    );
    setSpocContactIds([]);
    setRoundRows(getClientDefaultRoundRows(nextClientId, form.roleFamilyId));
  };

  const saveRequisition = () => {
    if (requisitionFormHasErrors) {
      setError('Please fix the highlighted requisition fields before saving.');
      return;
    }
    setLoading(true);
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ requisition: Requisition }>(
          editingRequisitionId ? `/api/v1/hire/requisitions/${editingRequisitionId}` : '/api/v1/hire/requisitions',
          {
            method: editingRequisitionId ? 'PATCH' : 'POST',
            body: JSON.stringify({
              ...form,
              experienceMinYears: form.experienceMinYears || null,
              experienceMaxYears: form.experienceMaxYears || null,
              targetJoiningDate: form.targetJoiningDate || null,
              budgetOrRateMonthlyInr: form.budgetOrRateMonthlyInr || null,
              workModel: form.workModel || null,
              shift: form.shift || null,
              rateBasis: form.rateBasis || null,
              rateValue: form.rateValue || null,
              paymentTermsDays: form.paymentTermsDays || null,
              replacementGuaranteeDays: form.replacementGuaranteeDays || null,
              overheadPercent: form.overheadPercent || null,
              conversionWindowBasis: form.conversionWindowBasis || null,
              conversionWindowDays: form.conversionWindowDays || null,
              conversionFeeBasis: form.conversionFeeBasis || null,
              conversionFeeValue: form.conversionFeeValue || null,
              billingGstin: form.billingGstin || null,
              commercialNotes: form.commercialNotes || null,
              roleFamilyId: form.roleFamilyId || null,
              roleId: form.roleId || null,
              clientLocationId: form.clientLocationId || null,
              contractTerm: form.contractTerm || null,
              accountOwnerMembershipId: form.accountOwnerMembershipId || null,
              clientReference: form.clientReference || null,
              spocContactIds,
              skillIds,
              roundPlan: roundRows
                .filter((row) => row.roundTypeId)
                .map((row) => ({
                  roundTypeId: row.roundTypeId,
                  conductor: row.conductor,
                  isCustom: row.customLabel.trim().length > 0,
                  customLabel: row.customLabel || null
                }))
            })
          }
        );
        setStatusMessage(editingRequisitionId ? 'Requisition updated.' : 'Requisition created.');
        const updatedId = response.requisition.id;
        resetForm();
        if (editingRequisitionId) {
          setViewRequisitionId(updatedId);
          setViewTab('overview');
        }
        loadData(false);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : editingRequisitionId ? 'Unable to update requisition' : 'Unable to create requisition');
      } finally {
        setLoading(false);
      }
    });
  };

  const buildRequirementPayload = () => ({
    title: form.positionTitle,
    kind: form.hiringStream === 'internal' ? 'internal_department_need' : 'external_client_requirement',
    clientId: form.clientId || null,
    departmentId: form.departmentId || null,
    clientReference: form.clientReference || null,
    approvalChain: form.hiringStream === 'internal' ? ['HR', 'Finance', 'Manager'] : [],
    requestPayload: {
      ...form,
      experienceMinYears: form.experienceMinYears || null,
      experienceMaxYears: form.experienceMaxYears || null,
      targetJoiningDate: form.targetJoiningDate || null,
      budgetOrRateMonthlyInr: form.budgetOrRateMonthlyInr || null,
      workModel: form.workModel || null,
      shift: form.shift || null,
      rateBasis: form.rateBasis || null,
      rateValue: form.rateValue || null,
      paymentTermsDays: form.paymentTermsDays || null,
      replacementGuaranteeDays: form.replacementGuaranteeDays || null,
      overheadPercent: form.overheadPercent || null,
      conversionWindowBasis: form.conversionWindowBasis || null,
      conversionWindowDays: form.conversionWindowDays || null,
      conversionFeeBasis: form.conversionFeeBasis || null,
      conversionFeeValue: form.conversionFeeValue || null,
      billingGstin: form.billingGstin || null,
      commercialNotes: form.commercialNotes || null,
      roleFamilyId: form.roleFamilyId || null,
      roleId: form.roleId || null,
      clientLocationId: form.clientLocationId || null,
      departmentId: form.departmentId || null,
      contractTerm: form.contractTerm || null,
      accountOwnerMembershipId: form.accountOwnerMembershipId || null,
      spocContactIds,
      skillIds,
      roundPlan: roundRows
        .filter((row) => row.roundTypeId)
        .map((row) => ({
          roundTypeId: row.roundTypeId,
          conductor: row.conductor,
          isCustom: row.customLabel.trim().length > 0,
          customLabel: row.customLabel || null
        }))
    }
  });

  const submitRequirement = () => {
    if (requisitionFormHasErrors) {
      setError('Please fix the highlighted intake fields before submitting.');
      return;
    }
    setLoading(true);
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ requirement: Requirement }>('/api/v1/hire/requirements', {
          method: 'POST',
          body: JSON.stringify(buildRequirementPayload())
        });
        setStatusMessage('Requirement intake submitted.');
        resetForm();
        loadData(false);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to submit requirement');
      } finally {
        setLoading(false);
      }
    });
  };

  const decideRequirement = (requirement: Requirement, action: 'approve' | 'accept' | 'reject') => {
    setLoading(true);
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/v1/hire/requirements/${requirement.id}/${action}`, {
          method: 'POST',
          body: JSON.stringify({ reason: action === 'reject' ? 'Not approved for now' : null })
        });
        setStatusMessage(action === 'reject' ? 'Requirement rejected.' : 'Requirement converted to requisition.');
        loadData(false);
      } catch (decisionError) {
        setError(decisionError instanceof Error ? decisionError.message : 'Unable to update requirement');
      } finally {
        setLoading(false);
      }
    });
  };

  const transition = (requisition: Requisition, action: 'open' | 'hold' | 'reopen' | 'close' | 'cancel') => {
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await requestJson<{ requisition: Requisition }>(
          `/api/v1/hire/requisitions/${requisition.id}/${action}`,
          { method: 'POST', body: JSON.stringify({ reason: action === 'hold' ? 'Operational hold' : null }) }
        );
        setStatusMessage(`Requisition ${action} complete.`);
        loadData(false);
      } catch (transitionError) {
        setError(transitionError instanceof Error ? transitionError.message : 'Unable to update requisition');
      } finally {
        setLoading(false);
      }
    });
  };

  // visibleSkills removed for search/add skill UI

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard label="Open" value={openCount} hint="Requisitions currently visible to pipeline users." tone="success" />
        <StatCard label="External" value={externalCount} hint="Client-backed requirements." tone="brand" />
        <StatCard label="Intake pending" value={submittedRequirementCount} hint="Department needs or client requirements awaiting action." tone="warning" />
      </div>

      {overfilledCount > 0 ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {overfilledCount} requisition{overfilledCount === 1 ? '' : 's'} currently exceed configured openings. Review filled counts before continuing UAT or live operations.
        </div>
      ) : null}

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="flex border-b border-[color:var(--border-soft)] mb-6 gap-6" role="tablist" aria-label="Requisitions tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeMainTab === 'requisitions'}
          onClick={() => { setActiveMainTab('requisitions'); }}
          className={`tab-button ${activeMainTab === 'requisitions' ? 'tab-button-active' : ''}`}
        >
          Requisition List
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeMainTab === 'intake'}
          onClick={() => { setActiveMainTab('intake'); }}
          className={`tab-button ${activeMainTab === 'intake' ? 'tab-button-active' : ''}`}
        >
          Intake Queue
        </button>
      </div>

      {activeMainTab === 'intake' ? (
        <SectionCard
          title="Intake queue"
          actions={
            convertedRequirementCount > 0 ? (
              <button
                type="button"
                onClick={() => { setShowConvertedRequirements((current) => !current); }}
                className="btn-secondary"
              >
                {showConvertedRequirements ? 'Hide converted' : `Show converted (${convertedRequirementCount})`}
              </button>
            ) : null
          }
        >
          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)_8rem_13rem]">
              <span>Requirement</span>
              <span>Origin</span>
              <span>Status</span>
              <span>Next</span>
            </div>
            {requirements.length === 0 ? (
              <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">
                No requirement intake records yet.
              </div>
            ) : visibleRequirements.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm text-[color:var(--text-muted)]">
                <span>No pending intake. Converted requirements are available from their requisition details.</span>
                {convertedRequirementCount > 0 ? (
                  <button type="button" onClick={() => { setShowConvertedRequirements(true); }} className="btn-secondary">
                    Show converted
                  </button>
                ) : null}
              </div>
            ) : (
              visibleRequirements.slice(0, 8).map((requirement) => {
                const linkedRequisition = requirement.requisition
                  ? requisitions.find((item) => item.id === requirement.requisition?.id)
                  : null;

                return (
                <div key={requirement.id} className="table-grid-row lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)_8rem_13rem]">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{requirement.title}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Requirement ID {requirement.id.slice(-8).toUpperCase()} / Created {formatShortDate(requirement.createdAt)}
                    </p>
                    {requirement.requisition ? (
                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        Linked requisition {requirement.requisition.requisitionCode}
                      </p>
                    ) : null}
                    {requirement.kind === 'external_client_requirement' && requirement.requestPayload.commercialModel ? (
                      <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {[
                          requirement.requestPayload.commercialModel as string,
                          requirement.requestPayload.budgetOrRateMonthlyInr ? `rate ${String(requirement.requestPayload.budgetOrRateMonthlyInr as string | number)}` : null
                        ]
                          .filter(Boolean)
                          .join(' / ')}
                      </p>
                    ) : null}
                    {requirement.approvals.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {requirement.approvals.map((approval) => (
                          <span
                            key={approval.id}
                            className={
                              approval.status === 'approved'
                                ? 'rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700'
                                : approval.status === 'rejected'
                                  ? 'rounded-full bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700'
                                  : 'rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600'
                            }
                          >
                            {approval.stepOrder}. {approval.approverRole}: {approval.status}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">
                      {requirement.kind === 'internal_department_need' ? 'Department need' : 'Client requirement'}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {requirement.client?.name ?? 'Internal'}
                    </p>
                  </div>
                  <div>
                    <span className={requirement.status === 'converted' ? 'status-pill-success' : 'status-pill-neutral'}>
                      {statusLabel(requirement.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {requirement.status === 'submitted' && requirement.kind === 'internal_department_need' ? (
                      <button type="button" onClick={() => { decideRequirement(requirement, 'approve'); }} disabled={loading} className="btn-secondary !px-3 !py-2">
                        Approve next
                      </button>
                    ) : null}
                    {requirement.status === 'submitted' && requirement.kind === 'external_client_requirement' ? (
                      <button type="button" onClick={() => { decideRequirement(requirement, 'accept'); }} disabled={loading} className="btn-secondary !px-3 !py-2">
                        Accept
                      </button>
                    ) : null}
                    {requirement.status === 'submitted' ? (
                      <button type="button" onClick={() => { decideRequirement(requirement, 'reject'); }} disabled={loading} className="btn-accent !px-3 !py-2">
                        Reject
                      </button>
                    ) : null}
                    {requirement.status === 'converted' && requirement.requisition ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!linkedRequisition) {
                            return;
                          }
                          setViewRequisitionId(linkedRequisition.id);
                          setViewTab('requirement');
                        }}
                        disabled={!linkedRequisition}
                        className="btn-secondary !px-3 !py-2"
                      >
                        Open requisition
                      </button>
                    ) : null}
                  </div>
                </div>
                );
              })
            )}
          </div>
        </SectionCard>
      ) : null}

      {activeMainTab === 'requisitions' ? (
        <SectionCard
          title="Requisition list"
          actions={
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => { loadData(true); }} disabled={loading || pending} className="btn-secondary inline-flex items-center gap-2">
                {loading && !drawerOpen ? <InlineSpinner /> : null}
                Refresh
              </button>
              <button type="button" onClick={openCreate} disabled={loading || pending} className="btn-primary">
                Add requisition
              </button>
            </div>
          }
        >
          <div className="filter-bar">
            <input
              value={filters.search}
              onChange={(event) => { setFilters({ ...filters, search: event.target.value }); }}
              className="control-input min-w-[16rem]"
              placeholder="Search requisition, position, client"
            />
            <input
              value={filters.requirementId}
              onChange={(event) => { setFilters({ ...filters, requirementId: event.target.value }); }}
              className="control-input min-w-[12rem]"
              placeholder="Requirement ID"
            />
            <select value={filters.hiringStream} onChange={(event) => { setFilters({ ...filters, hiringStream: event.target.value }); }} className="control-input min-w-[10rem]">
              <option value="">All streams</option>
              <option value="internal">Internal</option>
              <option value="external">External</option>
            </select>
            <select value={filters.jobType} onChange={(event) => { setFilters({ ...filters, jobType: event.target.value }); }} className="control-input min-w-[12rem]">
              <option value="">All job types</option>
              <option value="Internal permanent">Internal permanent</option>
              <option value="Permanent placement">Permanent placement</option>
              <option value="Contract staffing">Contract staffing</option>
              <option value="Contract to hire">Contract to hire</option>
              <option value="Managed resource">Managed resource</option>
            </select>
            <select value={filters.payrollRelationship} onChange={(event) => { setFilters({ ...filters, payrollRelationship: event.target.value }); }} className="control-input min-w-[12rem]">
              <option value="">All payroll</option>
              {payrollOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <select value={filters.status} onChange={(event) => { setFilters({ ...filters, status: event.target.value }); }} className="control-input min-w-[10rem]">
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending approval</option>
              <option value="open">Open</option>
              <option value="on_hold">On hold</option>
              <option value="closed">Closed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select value={filters.clientId} onChange={(event) => { setFilters({ ...filters, clientId: event.target.value }); }} className="control-input min-w-[12rem]">
              <option value="">All clients</option>
              {referenceData.clients.map((client) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
            <FormattedDateInput value={filters.dateFrom} onChange={(event) => { setFilters({ ...filters, dateFrom: event.target.value }); }} className="control-input min-w-[9rem]" aria-label="Date from" />
            <FormattedDateInput value={filters.dateTo} onChange={(event) => { setFilters({ ...filters, dateTo: event.target.value }); }} className="control-input min-w-[9rem]" aria-label="Date to" />
            <button type="button" onClick={() => { setFilters(emptyFilters); }} className="btn-secondary">
              Reset
            </button>
          </div>

          <div className="table-shell mt-5">
            <div className="table-grid-header lg:grid-cols-[minmax(0,1.35fr)_0.95fr_0.95fr_0.85fr_0.75fr]">
              <span>Requisition</span>
              <span>Requirement</span>
              <span>Job type</span>
              <span>Status</span>
              <span>Action</span>
            </div>
            {visibleRequisitions.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No requisitions found.
              </div>
            ) : (
              visibleRequisitions.map((requisition) => (
                <div key={requisition.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.35fr)_0.95fr_0.95fr_0.85fr_0.75fr]">
                  {(() => {
                    const seatSummary = requisitionSeatSummary(requisition);
                    return (
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {requisition.requisitionCode} / {requisition.positionTitle}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {requisition.client.name} ({requisition.client.code}) / {requisition.numberOfPositions} position{requisition.numberOfPositions === 1 ? '' : 's'}
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                      Filled {seatSummary.filled} / Remaining {seatSummary.remaining}
                    </p>
                    {seatSummary.isOverfilled ? (
                      <p className="mt-2 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
                        Overfilled by {seatSummary.overfilledBy}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                      Target {formatShortDate(requisition.targetJoiningDate)} / owner {actorLabel(requisition.accountOwner)}
                    </p>
                  </div>
                    );
                  })()}
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{requirementOriginLabel(requisition)}</p>
                    {requisition.clientReference ? (
                      <p className="mt-1 text-xs font-semibold text-slate-700">Client Ref: {requisition.clientReference}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                      {requisition.sourceRequirement
                        ? requisition.sourceRequirement.kind === 'internal_department_need'
                          ? 'Department need'
                          : 'Client requirement'
                        : 'No intake record'}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{jobTypeLabel(requisition)}</p>
                    <p className="mt-1 text-xs text-slate-700">
                      {commercialLabel(requisition.payrollRelationship, requisition.commercialModel)} ({payrollLabel(requisition.payrollRelationship)})
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                      Category: {statusLabel(requisition.derivedEmployeeCategory)}
                    </p>
                  </div>
                  <div>
                    <span className={requisition.status === 'open' ? 'status-pill-success' : requisition.status === 'on_hold' ? 'status-pill-warning' : 'status-pill-neutral'}>
                      {statusLabel(requisition.status)}
                    </span>
                    {requisition.holdReason ? (
                      <p className="mt-2 text-xs text-[color:var(--text-muted)]">{requisition.holdReason}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setViewRequisitionId(requisition.id);
                        setViewTab('overview');
                      }}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      ) : null}

      {selectedViewRequisition ? (
        <>
          <button
            type="button"
            aria-label="Close requisition detail"
            className="app-drawer-backdrop"
            onClick={() => { setViewRequisitionId(null); }}
          />
          <aside className="app-drawer-panel max-w-4xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Requisition</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {selectedViewRequisition.requisitionCode}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                  {selectedViewRequisition.positionTitle} / {selectedViewRequisition.client.name}
                </p>
              </div>
              <button type="button" onClick={() => { setViewRequisitionId(null); }} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { openEdit(selectedViewRequisition); }}
                disabled={loading}
                className="btn-secondary !px-3 !py-2"
              >
                Edit requisition
              </button>
              {selectedViewRequisition.status === 'draft' || selectedViewRequisition.status === 'pending_approval' ? (
                <button type="button" onClick={() => { transition(selectedViewRequisition, 'open'); }} disabled={loading} className="btn-secondary !px-3 !py-2">
                  Open
                </button>
              ) : null}
              {selectedViewRequisition.status === 'open' ? (
                <button type="button" onClick={() => { transition(selectedViewRequisition, 'hold'); }} disabled={loading} className="btn-secondary !px-3 !py-2">
                  Hold
                </button>
              ) : null}
              {selectedViewRequisition.status === 'on_hold' ? (
                <button type="button" onClick={() => { transition(selectedViewRequisition, 'reopen'); }} disabled={loading} className="btn-secondary !px-3 !py-2">
                  Reopen
                </button>
              ) : null}
              {selectedViewRequisition.status !== 'closed' && selectedViewRequisition.status !== 'cancelled' ? (
                <button type="button" onClick={() => { transition(selectedViewRequisition, 'close'); }} disabled={loading} className="btn-accent !px-3 !py-2">
                  Close
                </button>
              ) : null}
            </div>

            <div className="mt-6 flex gap-2 overflow-x-auto border-b border-slate-200">
              {[
                ['overview', 'Overview'],
                ['requirement', 'Requirement'],
                ['rounds', 'Round plan'],
                ['candidates', 'Candidates'],
                ['commercial', 'Commercial'],
                ['audit', 'Audit log']
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setViewTab(key as typeof viewTab); }}
                  className={
                    viewTab === key
                      ? 'border-b-2 border-red-600 px-3 py-2 text-sm font-semibold text-red-700'
                      : 'px-3 py-2 text-sm font-semibold text-slate-500 hover:text-slate-900'
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {viewTab === 'overview' ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="surface-muted p-4 md:col-span-2">
                    <p className="section-label">Hiring capacity</p>
                    <div className="mt-3 grid gap-3 md:grid-cols-3">
                      {(() => {
                        const seatSummary = requisitionSeatSummary(selectedViewRequisition);
                        return (
                          <>
                            {seatSummary.isOverfilled ? (
                              <div className="rounded-lg border border-red-200 bg-red-50 p-4 md:col-span-3">
                                <p className="text-sm font-semibold text-red-800">
                                  This requisition is overfilled by {seatSummary.overfilledBy} placement{seatSummary.overfilledBy === 1 ? '' : 's'} compared with configured openings.
                                </p>
                                <p className="mt-1 text-sm text-red-700">
                                  Treat this as a reconciliation issue. New final-hire actions should stay blocked until capacity is corrected.
                                </p>
                              </div>
                            ) : null}
                            <div className="rounded-lg border border-slate-200 bg-white p-4">
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Openings</p>
                              <p className="mt-2 text-2xl font-semibold text-slate-900">{seatSummary.openings}</p>
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-white p-4">
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Filled</p>
                              <p className="mt-2 text-2xl font-semibold text-slate-900">{seatSummary.filled}</p>
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-white p-4">
                              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Remaining</p>
                              <p className={`mt-2 text-2xl font-semibold ${seatSummary.remaining > 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {seatSummary.remaining}
                              </p>
                            </div>
                            {seatSummary.isOverfilled ? (
                              <div className="rounded-lg border border-red-200 bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-red-500">Overfilled by</p>
                                <p className="mt-2 text-2xl font-semibold text-red-700">{seatSummary.overfilledBy}</p>
                              </div>
                            ) : null}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="surface-muted p-4">
                    <p className="section-label">Identity</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Requirement ID</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.sourceRequirement?.id ?? 'Direct requisition'}</dd></div>
                      {selectedViewRequisition.clientReference ? (
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Client Reference</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.clientReference}</dd></div>
                      ) : null}
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Job type</dt><dd className="font-semibold text-slate-900">{jobTypeLabel(selectedViewRequisition)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Status</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedViewRequisition.status)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Owner</dt><dd className="font-semibold text-slate-900">{actorLabel(selectedViewRequisition.accountOwner)}</dd></div>
                    </dl>
                  </div>
                  <div className="surface-muted p-4">
                    <p className="section-label">Dates</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Created</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedViewRequisition.createdAt)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Target joining</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedViewRequisition.targetJoiningDate)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Closed</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedViewRequisition.closedAt)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Cancelled</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedViewRequisition.cancelledAt)}</dd></div>
                    </dl>
                  </div>
                  <div className="surface-muted p-4 md:col-span-2">
                    <p className="section-label">Remarks</p>
                    <p className="mt-3 text-sm leading-6 text-[color:var(--text-muted)]">
                      {selectedViewRequisition.holdReason || 'No status remarks recorded.'}
                    </p>
                  </div>
                </div>
              ) : viewTab === 'requirement' ? (
                <div className="surface-muted p-4">
                  {selectedViewRequisition.sourceRequirement ? (
                    <>
                      <p className="section-label">
                        {selectedViewRequisition.sourceRequirement.kind === 'internal_department_need'
                          ? 'Department raises need'
                          : 'Client sends requirement'}
                      </p>
                      <h3 className="mt-2 text-lg font-semibold text-slate-900">{selectedViewRequisition.sourceRequirement.title}</h3>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        ID {selectedViewRequisition.sourceRequirement.id} / status {statusLabel(selectedViewRequisition.sourceRequirement.status)} / created {formatShortDate(selectedViewRequisition.sourceRequirement.createdAt)}
                      </p>
                      <div className="mt-4 space-y-2">
                        {selectedViewRequisition.sourceRequirement.approvals.map((approval) => (
                          <div key={approval.id} className="rounded-lg bg-white p-3 text-sm">
                            <span className="font-semibold text-slate-900">{approval.stepOrder}. {approval.approverRole}</span>
                            <span className="ml-2 text-[color:var(--text-muted)]">{statusLabel(approval.status)} / {formatShortDate(approval.actedAt)}</span>
                            {approval.remarks ? <p className="mt-1 text-[color:var(--text-muted)]">{approval.remarks}</p> : null}
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-[color:var(--text-muted)]">This requisition was created directly without an intake requirement.</p>
                  )}
                </div>
              ) : viewTab === 'rounds' ? (
                <div className="space-y-3">
                  {selectedViewRequisition.rounds.map((round, index) => (
                    <div key={`${round.roundType.id}-${String(index)}`} className="rounded-lg border border-slate-200 bg-white p-4">
                      <p className="font-semibold text-slate-900">Round {index + 1}: {round.roundType.name}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">Conductor: {round.conductor}</p>
                    </div>
                  ))}
                  {selectedViewRequisition.rounds.length === 0 ? <p className="text-sm text-[color:var(--text-muted)]">No round plan configured.</p> : null}
                </div>
              ) : viewTab === 'candidates' ? (
                <div className="space-y-3">
                  {selectedViewRequisition.candidateLinks.map((link) => {
                    const latestOffer = link.offers[0];
                    return (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-white p-4">
                        <p className="font-semibold text-slate-900">{link.candidate.fullName}</p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          {link.candidate.email ?? link.candidate.phone ?? 'No contact'} / {statusLabel(link.status)} / applied {formatShortDate(link.applicationDate)}
                        </p>
                        <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                          Source {link.sourceChannel?.channel ?? '-'} / Screening {link.screenings[0]?.outcome ?? '-'} / Submission {link.submissions[0]?.status ?? '-'}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          <span className={link.selection?.decision === 'approved' ? 'status-pill-success' : link.selection?.decision === 'not_approved' ? 'status-pill-danger' : 'status-pill-neutral'}>
                            Selection: {selectionDecisionLabel(link.selection?.decision)}
                          </span>
                          {link.selection ? (
                            <span className="status-pill-neutral">
                              Client: {selectionClientStatusLabel(link.selection.clientConfirmationStatus)}
                            </span>
                          ) : null}
                          {link.selection?.recommendedCompMonthlyInr ? (
                            <span className="status-pill-neutral">
                              Comp: {formatMoney(link.selection.recommendedCompMonthlyInr)}
                            </span>
                          ) : null}
                          <span className={latestOffer?.status === 'accepted' ? 'status-pill-success' : latestOffer?.status === 'declined' || latestOffer?.status === 'expired' ? 'status-pill-danger' : 'status-pill-neutral'}>
                            Offer: {latestOffer ? `V${latestOffer.version} ${offerStatusLabel(latestOffer.status)}` : 'No offer'}
                          </span>
                          {latestOffer?.onboardingCase ? (
                            <span className="status-pill-success">
                              Onboarding: {onboardingTrackLabel(latestOffer.onboardingCase.track)} / {statusLabel(latestOffer.onboardingCase.overallStatus)}
                            </span>
                          ) : latestOffer?.status === 'accepted' ? (
                            <span className="status-pill-warning">Onboarding not started</span>
                          ) : null}
                          {latestOffer?.clientBillingRateMonthlyInr ? (
                            <span className="status-pill-neutral">
                              Client billing: {formatMoney(latestOffer.clientBillingRateMonthlyInr)}
                            </span>
                          ) : null}
                        </div>
                        {link.selection?.recommendationRemarks ? (
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            {link.selection.recommendationRemarks}
                          </p>
                        ) : null}
                        <RequisitionInterviewTimeline link={link} />
                      </div>
                    );
                  })}
                  {selectedViewRequisition.candidateLinks.length === 0 ? <p className="text-sm text-[color:var(--text-muted)]">No candidates linked yet.</p> : null}
                </div>
              ) : viewTab === 'commercial' ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="surface-muted p-4">
                    <p className="section-label">Commercial</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Payroll</dt><dd className="font-semibold text-slate-900">{payrollLabel(selectedViewRequisition.payrollRelationship)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Model</dt><dd className="font-semibold text-slate-900">{commercialLabel(selectedViewRequisition.payrollRelationship, selectedViewRequisition.commercialModel)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Budget/rate</dt><dd className="font-semibold text-slate-900">{formatMoney(selectedViewRequisition.budgetOrRateMonthlyInr)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Rate basis</dt><dd className="font-semibold text-slate-900">{rateBasisLabel(selectedViewRequisition.rateBasis)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Rate value</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.rateBasis === 'percent_annual_ctc' ? formatPercent(selectedViewRequisition.rateValue) : formatMoney(selectedViewRequisition.rateValue)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Payment terms</dt><dd className="font-semibold text-slate-900">{formatDays(selectedViewRequisition.paymentTermsDays)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Replacement guarantee</dt><dd className="font-semibold text-slate-900">{formatDays(selectedViewRequisition.replacementGuaranteeDays)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Contract term</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.contractTerm ?? '-'}</dd></div>
                    </dl>
                  </div>
                  <div className="surface-muted p-4">
                    <p className="section-label">Work setup</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Work model</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.workModel ?? '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Shift</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.shift ?? '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Location</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.clientLocation?.label ?? '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Category</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedViewRequisition.derivedEmployeeCategory)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Overhead</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.overheadPercent ? `${selectedViewRequisition.overheadPercent}%` : '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Billing GSTIN</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.billingGstin ?? '-'}</dd></div>
                    </dl>
                  </div>
                  <div className="surface-muted p-4 md:col-span-2">
                    <p className="section-label">Conversion and notes</p>
                    <dl className="mt-3 grid gap-2 text-sm md:grid-cols-2">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Conversion eligible</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.conversionFeeEligible ? 'Yes' : 'No'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Window</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.conversionWindowBasis ? `${statusLabel(selectedViewRequisition.conversionWindowBasis)} / ${formatDays(selectedViewRequisition.conversionWindowDays)}` : '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Fee basis</dt><dd className="font-semibold text-slate-900">{rateBasisLabel(selectedViewRequisition.conversionFeeBasis)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Fee value</dt><dd className="font-semibold text-slate-900">{selectedViewRequisition.conversionFeeBasis === 'percent_annual_ctc' ? formatPercent(selectedViewRequisition.conversionFeeValue) : formatMoney(selectedViewRequisition.conversionFeeValue)}</dd></div>
                    </dl>
                    <p className="mt-3 text-sm leading-6 text-[color:var(--text-muted)]">
                      {selectedViewRequisition.commercialNotes || 'No requisition-specific commercial remarks.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedViewRequisition.activityEvents.map((event) => (
                    <div key={event.id} className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="font-semibold text-slate-900">{activityEventLabel(event)}</p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">By {actorLabel(event.actorMembership)}</p>
                        </div>
                        <p className="text-xs font-semibold text-[color:var(--text-soft)]">{new Date(event.createdAt).toLocaleString('en-IN')}</p>
                      </div>
                    </div>
                  ))}
                  {selectedViewRequisition.activityEvents.length === 0 ? <p className="text-sm text-[color:var(--text-muted)]">No audit events recorded.</p> : null}
                </div>
              )}
            </div>
          </aside>
        </>
      ) : null}

      {drawerOpen ? (
        <>
          <button type="button" aria-label="Close requisition drawer" className="app-drawer-backdrop" onClick={resetForm} />
          <aside className="app-drawer-panel max-w-4xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Requirement</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingRequisitionId ? 'Edit requisition' : 'Add requisition'}
                </h2>
              </div>
              <button type="button" onClick={resetForm} disabled={loading} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>
            <div className="mt-8 space-y-5" onBlurCapture={() => setShowRequisitionValidation(true)}>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Stream</FormLabel>
                <select value={form.hiringStream} onChange={(event) => { setHiringStream(event.target.value); }} className="control-input">
                  <option value="external">External</option>
                  <option value="internal">Internal</option>
                </select>
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>{form.hiringStream === 'internal' ? 'Internal organization' : 'Client'}</FormLabel>
                <select
                  value={form.clientId}
                  onChange={(event) => {
                    const clientId = event.target.value;
                    const client = referenceData.clients.find((item) => item.id === clientId);
                    setForm(
                      form.hiringStream === 'external'
                        ? applyClientBillingDefaultsToForm({ ...form, clientId, clientLocationId: '' }, client)
                        : normalizeCommercialTermsForModel({ ...form, clientId, clientLocationId: '' }, 'none')
                    );
                    setSpocContactIds([]);
                    setRoundRows(getClientDefaultRoundRows(clientId, form.roleFamilyId));
                  }}
                  className="control-input"
                >
                  <option value="">{form.hiringStream === 'internal' ? 'Select internal organization' : 'Select client'}</option>
                  {referenceData.clients
                    .filter((client) => form.hiringStream === 'internal' ? client.isInternalOrg : !client.isInternalOrg)
                    .map((client) => (
                      <option key={client.id} value={client.id}>{client.name} ({client.code})</option>
                    ))}
                </select>
                {requisitionFormErrors.clientId ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.clientId}</span> : null}
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Requirement title / position</FormLabel>
                <input value={form.positionTitle} onChange={(event) => { setForm({ ...form, positionTitle: event.target.value }); }} className="control-input" />
                {requisitionFormErrors.positionTitle ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.positionTitle}</span> : null}
              </label>
              {form.hiringStream === 'internal' ? (
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Department raising need</FormLabel>
                  <select value={form.departmentId} onChange={(event) => { setForm({ ...form, departmentId: event.target.value }); }} className="control-input">
                    <option value="">Select department</option>
                    {referenceData.internalDepartments.map((department) => (
                      <option key={department.id} value={department.id}>{department.name}</option>
                    ))}
                  </select>
                  {requisitionFormErrors.departmentId ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.departmentId}</span> : null}
                </label>
              ) : null}
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Job family / role family
                <select
                  value={form.roleFamilyId}
                  onChange={(event) => {
                    const roleFamilyId = event.target.value;
                    setForm({ ...form, roleFamilyId, roleId: '' });
                    setRoundRows(getClientDefaultRoundRows(form.clientId, roleFamilyId));
                  }}
                  className="control-input"
                >
                  <option value="">Not set</option>
                  {referenceData.roleFamilies.map((roleFamily) => (
                    <option key={roleFamily.id} value={roleFamily.id}>{roleFamily.roleFamily} ({roleFamily.code})</option>
                  ))}
                </select>
              </label>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Min experience years
                  <input value={form.experienceMinYears} onChange={(event) => { setForm({ ...form, experienceMinYears: event.target.value }); }} className="control-input" type="number" min="0" step="0.1" placeholder="Example: 2" />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Max experience years
                  <input value={form.experienceMaxYears} onChange={(event) => { setForm({ ...form, experienceMaxYears: event.target.value }); }} className="control-input" type="number" min="0" step="0.1" placeholder="Example: 6" />
                  {requisitionFormErrors.experienceMaxYears ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.experienceMaxYears}</span> : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Open positions</FormLabel>
                  <input value={form.numberOfPositions} onChange={(event) => { setForm({ ...form, numberOfPositions: event.target.value }); }} className="control-input" type="number" min="1" placeholder="Example: 1" />
                  {requisitionFormErrors.numberOfPositions ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.numberOfPositions}</span> : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Target joining date
                  <FormattedDateInput value={form.targetJoiningDate} onChange={(event) => { setForm({ ...form, targetJoiningDate: event.target.value }); }} className="control-input" />
                  {requisitionFormErrors.targetJoiningDate ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.targetJoiningDate}</span> : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  {budgetLabel(form)}
                  <input value={form.budgetOrRateMonthlyInr} onChange={(event) => { setForm({ ...form, budgetOrRateMonthlyInr: event.target.value }); }} className="control-input" type="number" min="0" step="0.01" placeholder="Amount in INR" />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Work model
                  <select value={form.workModel} onChange={(event) => { setForm({ ...form, workModel: event.target.value }); }} className="control-input">
                    <option value="">Select work model</option>
                    {workModelOptions.map((workModel) => (
                      <option key={workModel} value={workModel}>{workModel}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Shift
                  <select value={form.shift} onChange={(event) => { setForm({ ...form, shift: event.target.value }); }} className="control-input">
                    <option value="">Select shift</option>
                    {shiftOptions.map((shift) => (
                      <option key={shift} value={shift}>{shift}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Payroll relationship</FormLabel>
                  <select
                    value={form.payrollRelationship}
                    onChange={(event) => {
                      const payrollRelationship = event.target.value;
                      const commercialModel = normalizeCommercialForPayroll(payrollRelationship, form.commercialModel);
                      const nextForm = {
                        ...form,
                        payrollRelationship,
                        commercialModel
                      };
                      const defaultPayrollRelationship = selectedClient?.billingConfig
                        ? payrollRelationshipForCommercialModel(selectedClient.billingConfig.defaultCommercialModel)
                        : null;
                      setForm(
                        defaultPayrollRelationship === payrollRelationship
                          ? applyClientBillingDefaultsToForm(nextForm, selectedClient)
                          : normalizeCommercialTermsForModel(nextForm, commercialModel)
                      );
                    }}
                    className="control-input"
                  >
                    {payrollOptions
                      .filter((option) => form.hiringStream === 'internal' ? option.value === 'internal' : option.value !== 'internal')
                      .map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                  </select>
                  {requisitionFormErrors.payrollRelationship ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.payrollRelationship}</span> : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Commercial model</FormLabel>
                  <select
                    value={form.commercialModel}
                    onChange={(event) => {
                      const commercialModel = event.target.value;
                      setForm(
                        selectedClient?.billingConfig?.defaultCommercialModel === commercialModel
                          ? applyClientBillingDefaultsToForm({ ...form, commercialModel }, selectedClient)
                          : normalizeCommercialTermsForModel(form, commercialModel)
                      );
                    }}
                    className="control-input"
                  >
                    {(commercialOptionsByPayroll[form.payrollRelationship] ?? []).map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  {requisitionFormErrors.commercialModel ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.commercialModel}</span> : null}
                </label>
              </div>
              {form.commercialModel !== 'none' ? (
                <div className="rounded-xl border border-[color:var(--border-soft)] bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="section-label">Commercial terms</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        Defaults come from the client billing config and can be changed for this requisition.
                      </p>
                    </div>
                    {selectedClient?.billingConfig ? (
                      <span className="status-pill-neutral">Client default copied</span>
                    ) : null}
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Rate basis</FormLabel>
                      <select value={form.rateBasis} onChange={(event) => { setForm({ ...form, rateBasis: event.target.value }); }} className="control-input">
                        <option value="">Select rate basis</option>
                        {availableRateBasisOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      {requisitionFormErrors.rateBasis ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.rateBasis}</span> : null}
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>{form.commercialModel === 'commission_placement' ? 'Placement fee value' : 'Rate / margin value'}</FormLabel>
                      <input value={form.rateValue} onChange={(event) => { setForm({ ...form, rateValue: event.target.value }); }} className="control-input" type="number" min="0" step="0.01" placeholder={form.rateBasis === 'percent_annual_ctc' ? 'Example: 8' : 'Amount in INR'} />
                      {requisitionFormErrors.rateValue ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.rateValue}</span> : null}
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Payment terms days
                      <input value={form.paymentTermsDays} onChange={(event) => { setForm({ ...form, paymentTermsDays: event.target.value }); }} className="control-input" type="number" min="0" placeholder="Example: 30" />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Billing GSTIN
                      <input value={form.billingGstin} onChange={(event) => { setForm({ ...form, billingGstin: event.target.value }); }} className="control-input" placeholder="GSTIN used for this requisition" />
                    </label>
                    {form.hiringStream === 'external' ? (
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Client Reference
                        <input value={form.clientReference} onChange={(event) => { setForm({ ...form, clientReference: event.target.value }); }} className="control-input" placeholder="Client requirement reference code" />
                      </label>
                    ) : null}
                    {commercialRules.showReplacement ? (
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Replacement guarantee days
                        <input value={form.replacementGuaranteeDays} onChange={(event) => { setForm({ ...form, replacementGuaranteeDays: event.target.value }); }} className="control-input" type="number" min="0" placeholder="Example: 90" />
                      </label>
                    ) : null}
                    {commercialRules.showOverhead ? (
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Overhead %
                        <input value={form.overheadPercent} onChange={(event) => { setForm({ ...form, overheadPercent: event.target.value }); }} className="control-input" aria-invalid={Boolean(requisitionFormErrors.overheadPercent)} type="number" min="0" max="100" step="0.01" placeholder="Example: 12" />
                        {requisitionFormErrors.overheadPercent ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.overheadPercent}</span> : null}
                      </label>
                    ) : null}
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                      Commercial remarks
                      <textarea value={form.commercialNotes} onChange={(event) => { setForm({ ...form, commercialNotes: event.target.value }); }} className="control-input min-h-24" placeholder="Any requisition-specific billing note" />
                    </label>
                  </div>
                  {commercialRules.showConversion ? (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                      <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={form.conversionFeeEligible}
                          onChange={(event) => { setForm({ ...form, conversionFeeEligible: event.target.checked }); }}
                        />
                        Conversion fee eligible
                      </label>
                      {form.conversionFeeEligible ? (
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            <FormLabel required>Conversion window basis</FormLabel>
                            <select value={form.conversionWindowBasis} onChange={(event) => { setForm({ ...form, conversionWindowBasis: event.target.value }); }} className="control-input">
                              <option value="">Select basis</option>
                              <option value="joining_date">Joining date</option>
                              <option value="contract_start">Contract start</option>
                            </select>
                            {requisitionFormErrors.conversionWindowBasis ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.conversionWindowBasis}</span> : null}
                          </label>
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            <FormLabel required>Conversion window days</FormLabel>
                            <input value={form.conversionWindowDays} onChange={(event) => { setForm({ ...form, conversionWindowDays: event.target.value }); }} className="control-input" type="number" min="0" placeholder="Example: 180" />
                            {requisitionFormErrors.conversionWindowDays ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.conversionWindowDays}</span> : null}
                          </label>
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            <FormLabel required>Conversion fee basis</FormLabel>
                            <select value={form.conversionFeeBasis} onChange={(event) => { setForm({ ...form, conversionFeeBasis: event.target.value }); }} className="control-input">
                              <option value="">Select basis</option>
                              <option value="percent_annual_ctc">% of annual CTC</option>
                              <option value="flat">Flat fee</option>
                            </select>
                            {requisitionFormErrors.conversionFeeBasis ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.conversionFeeBasis}</span> : null}
                          </label>
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            <FormLabel required>Conversion fee value</FormLabel>
                            <input value={form.conversionFeeValue} onChange={(event) => { setForm({ ...form, conversionFeeValue: event.target.value }); }} className="control-input" type="number" min="0" step="0.01" placeholder="Fee value" />
                            {requisitionFormErrors.conversionFeeValue ? <span className="text-xs font-semibold text-red-600">{requisitionFormErrors.conversionFeeValue}</span> : null}
                          </label>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {form.hiringStream === 'external' ? (
                <>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Job location / client location
                    <select value={form.clientLocationId} onChange={(event) => { setForm({ ...form, clientLocationId: event.target.value }); }} className="control-input">
                      <option value="">Select client location</option>
                      {(selectedClient?.locations ?? []).map((location) => (
                        <option key={location.id} value={location.id}>{location.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-2">
                    <p className="text-sm font-semibold text-slate-700">Client SPOCs</p>
                    {(selectedClient?.contacts ?? []).map((contact) => (
                      <label key={contact.id} className="inline-flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={spocContactIds.includes(contact.id)}
                          onChange={(event) => { setSpocContactIds((current) => event.target.checked ? [...current, contact.id] : current.filter((id) => id !== contact.id)); }}
                        />
                        {contact.name}{contact.isPrimary ? ' / primary' : ''}
                      </label>
                    ))}
                  </div>
                </>
              ) : null}
              <div className="grid gap-4">
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <FormLabel>Search / Add Skill</FormLabel>
                    <input
                      type="text"
                      value={skillSearchQuery}
                      onChange={(e) => { setSkillSearchQuery(e.target.value); }}
                      className="control-input mt-1"
                      placeholder="Type to search or add a skill..."
                    />
                  </div>
                  {skillSearchQuery.trim() && !referenceData.skills.some(
                    (s) => s.name.toLowerCase() === skillSearchQuery.trim().toLowerCase()
                  ) ? (
                    <button
                      type="button"
                      onClick={handleCreateSkillFromForm}
                      disabled={loading}
                      className="btn-primary !py-2.5"
                    >
                      Add to Master
                    </button>
                  ) : null}
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)] mb-2">Selected Skills</p>
                  <div className="flex flex-wrap gap-2">
                    {skillIds.map((id) => {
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
                            onClick={() => { toggleRequisitionSkill(id); }}
                            className="text-red-500 hover:text-red-700 text-xs font-bold font-mono focus:outline-none"
                            aria-label={`Remove skill ${skill.name}`}
                          >
                            &times;
                          </button>
                        </span>
                      );
                    })}
                    {skillIds.length === 0 ? (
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
                      const selected = skillIds.includes(skill.id);
                      if (selected) return null;
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          onClick={() => { toggleRequisitionSkill(skill.id); }}
                          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-slate-400"
                        >
                          + {skill.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-700">Round plan</p>
                  <button
                    type="button"
                    onClick={() => { setRoundRows(getClientDefaultRoundRows(form.clientId, form.roleFamilyId)); }}
                    className="btn-secondary !px-3 !py-2"
                  >
                    Use client default
                  </button>
                </div>
                {roundRows.map((row, index) => (
                  <div key={index} className="grid gap-3 rounded-lg border border-[color:var(--border-soft)] p-3 md:grid-cols-[1fr_9rem]">
                    <select value={row.roundTypeId} onChange={(event) => {
                      const next = [...roundRows];
                      next[index] = { ...row, roundTypeId: event.target.value };
                      setRoundRows(next);
                    }} className="control-input">
                      <option value="">Select round type</option>
                      {referenceData.roundTypes.map((roundType) => <option key={roundType.id} value={roundType.id}>{roundType.name}</option>)}
                    </select>
                    <select value={row.conductor} onChange={(event) => {
                      const next = [...roundRows];
                      next[index] = { ...row, conductor: event.target.value as RoundRow['conductor'] };
                      setRoundRows(next);
                    }} className="control-input">
                      <option value="internal">Internal</option>
                      <option value="client">Client</option>
                    </select>
                    <input value={row.customLabel} onChange={(event) => {
                      const next = [...roundRows];
                      next[index] = { ...row, customLabel: event.target.value };
                      setRoundRows(next);
                    }} className="control-input md:col-span-2" placeholder="Optional custom label" />
                  </div>
                ))}
                <button type="button" onClick={() => { setRoundRows([...roundRows, emptyRound()]); }} className="btn-secondary">
                  Add round
                </button>
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={saveRequisition} disabled={loading || requisitionFormHasErrors} className="btn-primary inline-flex items-center gap-2">
                  {loading ? <InlineSpinner /> : null}
                  {editingRequisitionId ? 'Update requisition' : 'Create requisition'}
                </button>
                {!editingRequisitionId ? (
                  <button type="button" onClick={submitRequirement} disabled={loading || requisitionFormHasErrors} className="btn-secondary inline-flex items-center gap-2">
                    {loading ? <InlineSpinner /> : null}
                    Submit intake
                  </button>
                ) : null}
                <button type="button" onClick={resetForm} disabled={loading} className="btn-secondary">Cancel</button>
              </div>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
