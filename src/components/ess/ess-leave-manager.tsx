'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  FormLabel,
  InfoCard,
  SectionCard,
  SplitPanel,
  StatCard
} from '@/components/ui/workspace-primitives';
import { formatDisplayDate, type DateDisplaySettings } from '@/shared/config/date-display';

export type LeaveRequest = {
  id: string;
  leaveType: string;
  startDateKey: string;
  endDateKey: string;
  halfDayPlacement: 'none' | 'start' | 'end';
  reason: string | null;
  status: 'pending' | 'approved' | 'declined' | 'cancelled';
  reviewReason: string | null;
  reviewedAt: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  cancelSource?: 'employee' | 'manager' | 'hr_admin' | null;
  createdAt: string;
  accounting: {
    totalDays: number;
    paidDays: number;
    lopDays: number;
    label: string;
  };
};

export type LeavePolicy = {
  paidLeavesPerMonth: number;
  accrualEnabled: boolean;
  accrualStartsAfterProbation: boolean;
  carryForwardEnabled: boolean;
  carryForwardLimit: number | null;
  yearlyBalanceCap: number | null;
  probationLeaveAllowed: boolean;
  paidLeaveDuringProbation: boolean;
  minimumServiceDaysBeforeLeave: number;
  allowLossOfPay: boolean;
  warnWhenLopApplies: boolean;
  blockRequestWhenBalanceZero: boolean;
  excludeWeekends: boolean;
  excludeHolidays: boolean;
  autoCalculateDays: boolean;
  sandwichRuleEnabled: boolean;
  sandwichAppliesToWeekends: boolean;
  sandwichAppliesToHolidays: boolean;
  sandwichAdvanceNoticeExemptionDays: number;
  sandwichMode: 'warning_only' | 'count_as_leave';
  approvalMode:
    | 'manager_only'
    | 'hr_only'
    | 'manager_then_hr'
    | 'manager_and_hr_parallel';
  finalApprovalAuthority: 'manager' | 'hr' | 'both';
};

export type LeaveTypeOption = {
  id: string;
  bucketId: string | null;
  bucketCode: string | null;
  bucketName: string | null;
  code: string;
  name: string;
  description: string | null;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  yearlyAllocatedDays: number | null;
  yearlyUsedDays: number | null;
  yearlyRemainingDays: number | null;
  minDaysPerRequest: number | null;
  maxDaysPerRequest: number | null;
  minimumAdvanceNoticeDays: number | null;
};

export type LeaveBalanceSummary = {
  tenantId: string;
  employeeId: string;
  leaveYear: number;
  openingBalance: number;
  carryForward: number;
  accrued: number;
  reserved: number;
  consumed: number;
  released: number;
  correction: number;
  availablePaid: number;
  pendingReserved: number;
  approvedConsumed: number;
  loPDays: number;
  calculatedAt: string;
};

export type LeaveWorkspace = {
  todayDateKey: string;
  policy: LeavePolicy;
  leaveTypes: LeaveTypeOption[];
  balance: LeaveBalanceSummary;
  bucketBalances: Array<{
    bucketId: string;
    bucketCode: string;
    bucketName: string;
    availablePaid: number;
    carryForward: number;
    accrued: number;
    pendingReserved: number;
    approvedConsumed: number;
    released: number;
  }>;
  employeeContext: {
    employeeId: string;
    employeeStatus: string;
    joinDateKey: string | null;
    serviceDays: number | null;
    isOnProbation: boolean;
  };
  guidance: {
    approvalFlow: string;
    lopPolicy: string;
  };
};

export type LeavePreview = {
  startDateKey: string;
  endDateKey: string;
  totalCalendarDays: number;
  countedLeaveDays: number;
  excludedOffDays: number;
  excludedHolidayDays: number;
  sandwichDays: number;
  requestLeadDays: number;
  warnings: string[];
  blocks: string[];
  approvalFlow: string;
  calculationTimezone: string;
  usesMultipleTimezones: boolean;
  workScheduleName: string | null;
  workScheduleSourceLabel: string | null;
  workScheduleSource: 'employee' | 'department' | 'office' | 'tenant';
  resolutionChain: Array<{
    source: 'department' | 'office' | 'tenant';
    label: string;
    workScheduleName: string | null;
    timezone: string | null;
    selected: boolean;
  }>;
  holidayNames: string[];
  dayBreakdown: Array<{
    dateKey: string;
    isOffDay: boolean;
    isHoliday: boolean;
    holidayName: string | null;
    isExcludedOffDay: boolean;
    isExcludedHoliday: boolean;
    isCountedStandard: boolean;
    isSandwichCounted: boolean;
    isCountedLeave: boolean;
  }>;
  leaveType: LeaveTypeOption;
  accountingSummary: {
    totalDays: number;
    paidDays: number;
    lopDays: number;
    label: string;
  };
};

type LeaveRequestsResponse = {
  leaveRequests: LeaveRequest[];
  workspace?: LeaveWorkspace;
};

type LeaveFormState = {
  leaveType: string;
  startDate: string;
  endDate: string;
  halfDayPlacement: 'none' | 'start' | 'end';
  reason: string;
};

export type EssLeaveInitialData = {
  leaveRequests: LeaveRequest[];
  workspace: LeaveWorkspace;
};

type EssLeaveManagerProps = {
  initialData: EssLeaveInitialData;
};

const PREVIEW_DEBOUNCE_MS = 350;
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const toDateKey = (date: Date) => {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseDateKey = (key: string) => {
  const [yearPart, monthPart, dayPart] = key.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  return new Date(year, month - 1, day);
};

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const enumerateDateKeys = (startKey: string, endKey: string) => {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey);
  if (!start || !end || startKey > endKey) {
    return [];
  }

  const keys: string[] = [];
  let cursor = start;
  while (toDateKey(cursor) <= endKey) {
    keys.push(toDateKey(cursor));
    cursor = addDays(cursor, 1);
  }
  return keys;
};

const getMonthGrid = (visibleMonth: Date) => {
  const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const month = firstDay.getMonth();
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = addDays(firstDay, -mondayOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(gridStart, index);
    return {
      key: toDateKey(date),
      dayOfMonth: date.getDate(),
      isCurrentMonth: date.getMonth() === month
    };
  });
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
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

const normalizeLeaveWorkspace = (workspace: LeaveWorkspace): LeaveWorkspace => ({
  ...workspace,
  leaveTypes: workspace.leaveTypes.map((leaveType) => ({
    ...leaveType,
    bucketId: leaveType.bucketId ?? null,
    bucketCode: leaveType.bucketCode ?? null,
    bucketName: leaveType.bucketName ?? null
  }))
});

const hasBucketActivity = (bucket: LeaveWorkspace['bucketBalances'][number]) =>
  bucket.carryForward > 0 ||
  bucket.accrued > 0 ||
  bucket.pendingReserved > 0 ||
  bucket.approvedConsumed > 0 ||
  bucket.released > 0;

const formatPreviewResultTone = (preview: LeavePreview) => {
  if (preview.blocks.length > 0) {
    return 'border-rose-200 bg-rose-50';
  }

  if (preview.accountingSummary.lopDays > 0) {
    return 'border-amber-200 bg-amber-50';
  }

  return 'border-emerald-200 bg-emerald-50';
};

const formatPreviewResultTitle = (preview: LeavePreview) => {
  if (preview.blocks.length > 0) {
    return 'This request is blocked by policy';
  }

  if (preview.accountingSummary.lopDays > 0 && preview.accountingSummary.paidDays > 0) {
    return 'This request will be split between paid leave and LOP';
  }

  if (preview.accountingSummary.lopDays > 0) {
    return 'This request will be treated as LOP';
  }

  return 'This request can be covered by paid leave';
};

const getStatusClassName = (status: LeaveRequest['status']) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'declined'
      ? 'status-pill-danger'
    : status === 'cancelled'
      ? 'status-pill-neutral'
      : 'status-pill-warning';

const getHalfDayPlacementLabel = (halfDayPlacement: LeaveRequest['halfDayPlacement']) =>
  halfDayPlacement === 'start'
    ? 'First day half-day'
    : halfDayPlacement === 'end'
      ? 'Last day half-day'
      : 'All full days';

const formatPolicySignalValue = (value: string | number | boolean | null | undefined) => {
  if (value === null || value === undefined) {
    return 'Not set';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  return String(value);
};

function LeaveStats({
  leaveRequests,
  dateDisplaySettings
}: {
  leaveRequests: LeaveRequest[];
  dateDisplaySettings: DateDisplaySettings;
}) {
  const stats = useMemo(() => {
    const pendingCount = leaveRequests.filter((request) => request.status === 'pending').length;
    const approvedCount = leaveRequests.filter((request) => request.status === 'approved').length;
    const latestRequest = leaveRequests.length > 0 ? leaveRequests[0] : null;

    return {
      pendingCount,
      approvedCount,
      latestRequest
    };
  }, [leaveRequests]);

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <StatCard
        label="Pending"
        value={stats.pendingCount}
        hint="Leave requests waiting for approval."
        tone="warning"
      />
      <StatCard
        label="Approved"
        value={stats.approvedCount}
        hint="Requests already approved for you."
        tone="success"
      />
      <StatCard
        label="Latest"
        value={stats.latestRequest === null ? 'No requests' : stats.latestRequest.leaveType}
        hint={
          stats.latestRequest === null
            ? 'Your first leave request will appear here.'
            : `${formatDisplayDate(stats.latestRequest.startDateKey, '--', dateDisplaySettings)} to ${formatDisplayDate(
                stats.latestRequest.endDateKey,
                '--',
                dateDisplaySettings
              )}`
        }
        tone="neutral"
      />
    </div> 
  );
}

function LeaveRequestForm({
  workspace,
  leaveRequests,
  formState,
  preview,
  dateDisplaySettings,
  pending,
  previewPending,
  onChange,
  onSubmit,
  onOpenPolicySignals
}: {
  workspace: LeaveWorkspace;
  leaveRequests: LeaveRequest[];
  formState: LeaveFormState;
  preview: LeavePreview | null;
  dateDisplaySettings: DateDisplaySettings;
  pending: boolean;
  previewPending: boolean;
  onChange: <K extends keyof LeaveFormState>(key: K, value: LeaveFormState[K]) => void;
  onSubmit: () => void;
  onOpenPolicySignals: () => void;
}) {
  const todayKey = workspace.todayDateKey;
  const selectedLeaveType = useMemo(
    () =>
      workspace.leaveTypes.find((leaveType) => leaveType.code === formState.leaveType) ?? null,
    [formState.leaveType, workspace.leaveTypes]
  );
  const [isRangePickerOpen, setIsRangePickerOpen] = useState(false);
  const [rangeAnchorKey, setRangeAnchorKey] = useState<string | null>(null);
  const [hoverRangeKey, setHoverRangeKey] = useState<string | null>(null);
  const [pointerHintPosition, setPointerHintPosition] = useState<{ x: number; y: number } | null>(
    null
  );
  const [rangePickerError, setRangePickerError] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState(() => parseDateKey(formState.startDate) ?? new Date());
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);

  const blockedDateKeys = useMemo(() => {
    const blocked = new Set<string>();
    leaveRequests
      .filter((request) => request.status === 'pending' || request.status === 'approved')
      .forEach((request) => {
        enumerateDateKeys(request.startDateKey, request.endDateKey).forEach((key) => blocked.add(key));
      });
    return blocked;
  }, [leaveRequests]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric'
      }).format(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)),
    [visibleMonth]
  );
  const monthGrid = useMemo(() => getMonthGrid(visibleMonth), [visibleMonth]);

  const selectedStartKey = formState.startDate;
  const selectedEndKey = formState.endDate;
  const previewRangeStartKey =
    rangeAnchorKey && hoverRangeKey
      ? (rangeAnchorKey < hoverRangeKey ? rangeAnchorKey : hoverRangeKey)
      : null;
  const previewRangeEndKey =
    rangeAnchorKey && hoverRangeKey
      ? (rangeAnchorKey > hoverRangeKey ? rangeAnchorKey : hoverRangeKey)
      : null;
  const isSelectingEndDate = Boolean(rangeAnchorKey);
  const selectedDayCount =
    selectedStartKey && selectedEndKey
      ? enumerateDateKeys(selectedStartKey, selectedEndKey).length
      : 0;
  const selectedLeaveDuration =
    selectedDayCount === 0
      ? 0
      : selectedDayCount === 1
        ? formState.halfDayPlacement === 'none'
          ? 1
          : 0.5
        : formState.halfDayPlacement === 'none'
          ? selectedDayCount
          : selectedDayCount - 0.5;
  const supportsHalfDay = selectedDayCount > 0;
  const isSingleDayRange = selectedDayCount === 1;
  const isMultiDayRange = selectedDayCount > 1;
  const needsLopConfirmation = Boolean(
    preview && preview.accountingSummary.lopDays > 0 && preview.accountingSummary.totalDays > 0
  );
  const blockingMessages = preview?.blocks ?? [];
  const hasBlockingMessages = blockingMessages.length > 0;
  const previewDayLookup = useMemo(
    () => new Map((preview?.dayBreakdown ?? []).map((day) => [day.dateKey, day])),
    [preview]
  );

  const openRangePicker = () => {
    setIsRangePickerOpen(true);
    setRangePickerError(null);
    setVisibleMonth(parseDateKey(formState.startDate) ?? new Date());
  };

  const closeRangePicker = () => {
    setIsRangePickerOpen(false);
    setRangeAnchorKey(null);
    setHoverRangeKey(null);
    setPointerHintPosition(null);
    setRangePickerError(null);
  };

  const applyRange = (startKey: string, endKey: string) => {
    onChange('startDate', startKey);
    onChange('endDate', endKey);
  };

  const hasBlockedDaysInRange = (startKey: string, endKey: string) =>
    enumerateDateKeys(startKey, endKey).some((key) => blockedDateKeys.has(key));

  const selectDateKey = (dayKey: string) => {
    if (dayKey < todayKey) {
      setRangePickerError('Past dates cannot be selected for leave requests.');
      return;
    }

    if (blockedDateKeys.has(dayKey)) {
      setRangePickerError('This date is already covered by an existing pending or approved leave request.');
      return;
    }

    if (!rangeAnchorKey) {
      applyRange(dayKey, dayKey);
      setRangeAnchorKey(dayKey);
      setHoverRangeKey(null);
      setRangePickerError(null);
      return;
    }

    const nextStartKey = dayKey < rangeAnchorKey ? dayKey : rangeAnchorKey;
    const nextEndKey = dayKey < rangeAnchorKey ? rangeAnchorKey : dayKey;

    if (hasBlockedDaysInRange(nextStartKey, nextEndKey)) {
      setRangePickerError('Selected range includes dates already requested in pending/approved leave.');
      setRangeAnchorKey(null);
      return;
    }

    applyRange(nextStartKey, nextEndKey);
    setRangeAnchorKey(null);
    setHoverRangeKey(null);
    setPointerHintPosition(null);
    setRangePickerError(null);
    setIsRangePickerOpen(false);
    setShowSubmitConfirmation(false);
  };

  return (
    <section className="surface-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Request Leave
        </h2>
        <button
          type="button"
          onClick={onOpenPolicySignals}
          className="inline-flex items-center gap-3 rounded-full border border-[color:var(--border)] bg-white px-4 py-2.5 text-sm font-semibold tracking-[0.14em] text-[color:var(--brand-deep)] transition hover:-translate-y-0.5 hover:border-[color:var(--brand)] hover:bg-[color:var(--surface-muted)]"
        >
          <span>Policy Signals</span>
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--surface-muted)] text-[color:var(--brand-deep)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-4 w-4 fill-none stroke-current"
            >
              <circle cx="10" cy="10" r="7.25" strokeWidth="1.5" />
              <path d="M10 8.1v4.4" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="10" cy="5.7" r="0.9" fill="currentColor" stroke="none" />
            </svg>
          </span>
        </button>
      </div>

      {hasBlockingMessages ? (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-4 rounded-3xl border border-rose-200 bg-rose-50 p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-rose-900">Leave request blocked</p>
              <p className="text-sm leading-6 text-rose-900">{blockingMessages[0]}</p>
              {blockingMessages.length > 1 ? (
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-rose-700">
                  {blockingMessages.length - 1} more rule
                  {blockingMessages.length - 1 === 1 ? '' : 's'} apply
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onOpenPolicySignals}
              className="inline-flex items-center rounded-full border border-rose-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-rose-700 transition hover:border-rose-400 hover:bg-rose-100"
            >
              View policy details
            </button>
          </div>
          <ul className="mt-3 space-y-2 text-sm leading-6 text-rose-900">
            {blockingMessages.slice(1).map((block) => (
              <li key={block} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>{block}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          <FormLabel required>Leave type</FormLabel>
          <select
            value={formState.leaveType}
            onChange={(event) => {
              onChange('leaveType', event.target.value);
            }}
            className="control-input"
          >
            {workspace.leaveTypes.length === 0 ? (
              <option value="">No leave types configured</option>
            ) : null}
            {workspace.leaveTypes.map((leaveType) => (
              <option key={leaveType.id} value={leaveType.code}>
                {leaveType.yearlyRemainingDays === null
                  ? leaveType.name
                  : `${leaveType.name} (${String(leaveType.yearlyRemainingDays)} left)`}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Reason
          <input
            value={formState.reason}
            onChange={(event) => {
              onChange('reason', event.target.value);
            }}
            className="control-input"
            placeholder="Family event or medical visit"
          />
        </label>
      </div>

      <div className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
        <FormLabel required>Date range</FormLabel>
        <button
          type="button"
          onClick={() => {
            if (isRangePickerOpen) {
              closeRangePicker();
            } else {
              openRangePicker();
            }
          }}
          className={`control-input text-left transition ${isSelectingEndDate ? 'opacity-70' : ''}`}
        >
          {formatDisplayDate(selectedStartKey, '--', dateDisplaySettings)} to{' '}
          {formatDisplayDate(selectedEndKey, '--', dateDisplaySettings)} ({selectedLeaveDuration} day
          {selectedLeaveDuration === 1 ? '' : 's'})
        </button>

        {supportsHalfDay && !isRangePickerOpen ? (
          <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">Day type</p>
                  <p className="text-xs text-[color:var(--text-soft)]">
                    Choose how the selected dates should be counted. If nothing is selected, all
                    days stay full days.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    openRangePicker();
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--surface-muted)]"
                  title="Open calendar"
                  aria-label="Open calendar"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    className="h-4 w-4 fill-none stroke-current"
                  >
                    <rect x="3" y="4.5" width="14" height="12" rx="2.25" strokeWidth="1.5" />
                    <path d="M6 3.5v3M14 3.5v3M3 8h14" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <div className="grid gap-3 rounded-2xl border border-white/70 bg-white/80 p-3 text-sm text-[color:var(--text-muted)] sm:grid-cols-2">
                <p>
                  Start date:{' '}
                  <strong className="text-slate-900">
                    {formatDisplayDate(selectedStartKey, '--', dateDisplaySettings)}
                  </strong>
                </p>
                <p>
                  End date:{' '}
                  <strong className="text-slate-900">
                    {formatDisplayDate(selectedEndKey, '--', dateDisplaySettings)}
                  </strong>
                </p>
                <p>
                  Selected duration:{' '}
                  <strong className="text-slate-900">
                    {selectedLeaveDuration} day{selectedLeaveDuration === 1 ? '' : 's'}
                  </strong>
                </p>
                <p>
                  Day mode:{' '}
                  <strong className="text-slate-900">
                    {formState.halfDayPlacement === 'none'
                      ? 'All full days'
                      : isSingleDayRange
                        ? 'Half day'
                        : formState.halfDayPlacement === 'start'
                          ? 'First day half-day'
                          : 'Last day half-day'}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onChange('halfDayPlacement', 'none');
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                    formState.halfDayPlacement === 'none'
                      ? 'border-[color:var(--brand)] bg-[color:var(--brand)] text-white'
                      : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:border-[color:var(--brand)]'
                  }`}
                >
                  All full days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange('halfDayPlacement', 'start');
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                    isSingleDayRange
                      ? formState.halfDayPlacement !== 'none'
                        ? 'border-[color:var(--brand)] bg-[color:var(--brand)] text-white'
                        : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:border-[color:var(--brand)]'
                      : formState.halfDayPlacement === 'start'
                        ? 'border-[color:var(--brand)] bg-[color:var(--brand)] text-white'
                        : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:border-[color:var(--brand)]'
                  }`}
                >
                  {isSingleDayRange ? 'Half day' : 'First day half-day'}
                </button>
                {isMultiDayRange ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('halfDayPlacement', 'end');
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                      formState.halfDayPlacement === 'end'
                        ? 'border-[color:var(--brand)] bg-[color:var(--brand)] text-white'
                        : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:border-[color:var(--brand)]'
                    }`}
                  >
                    Last day half-day
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {isRangePickerOpen ? (
          <div className="relative rounded-3xl border border-[color:var(--border)] bg-white p-4 shadow-sm">
            <div className={previewPending ? 'pointer-events-none opacity-60 transition' : 'transition'}>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setVisibleMonth(
                    (current) => new Date(current.getFullYear(), current.getMonth() - 1, 1)
                  );
                }}
                className="btn-secondary !rounded-full !px-3 !py-1.5"
              >
                Prev
              </button>
              <p className="text-sm font-semibold tracking-[0.08em] text-slate-900">{monthLabel}</p>
              <button
                type="button"
                onClick={() => {
                  setVisibleMonth(
                    (current) => new Date(current.getFullYear(), current.getMonth() + 1, 1)
                  );
                }}
                className="btn-secondary !rounded-full !px-3 !py-1.5"
                >
                  Next
                </button>
              <button
                type="button"
                onClick={closeRangePicker}
                className="btn-secondary !rounded-full !px-3 !py-1.5"
              >
                Close
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                {isSelectingEndDate ? 'Start selected, now pick end date' : 'Pick start date'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    applyRange(todayKey, todayKey);
                    setRangeAnchorKey(null);
                    setHoverRangeKey(null);
                    setPointerHintPosition(null);
                    setRangePickerError(null);
                  }}
                  className="btn-secondary !rounded-full !px-3 !py-1.5"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
              {WEEKDAY_LABELS.map((weekday) => (
                <span key={weekday}>{weekday}</span>
              ))}
            </div>
            <div
              className="relative mt-2 grid grid-cols-7 gap-1"
              onMouseLeave={() => {
                setHoverRangeKey(null);
                setPointerHintPosition(null);
              }}
              onMouseMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setPointerHintPosition({
                  x: event.clientX - rect.left + 14,
                  y: event.clientY - rect.top + 14
                });
              }}
            >
              {monthGrid.map((day) => {
                const isPast = day.key < todayKey;
                const isBlocked = blockedDateKeys.has(day.key);
                const isInRange = day.key >= selectedStartKey && day.key <= selectedEndKey;
                const dayPreview = previewDayLookup.get(day.key);
                const isInPreviewRange =
                  Boolean(previewRangeStartKey && previewRangeEndKey) &&
                  day.key >= (previewRangeStartKey ?? '') &&
                  day.key <= (previewRangeEndKey ?? '');
                const isStart = day.key === selectedStartKey;
                const isEnd = day.key === selectedEndKey;
                const isAnchor = day.key === rangeAnchorKey;
                const isDisabled = !day.isCurrentMonth || isPast || isBlocked;
                const fadeClass =
                  isSelectingEndDate &&
                  day.isCurrentMonth &&
                  !isStart &&
                  !isEnd &&
                  !isInPreviewRange
                    ? 'opacity-50'
                    : '';

                const baseClass =
                  'relative h-10 rounded-xl text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2';
                const toneClass = !day.isCurrentMonth
                  ? 'text-slate-300'
                  : isStart || isEnd
                    ? 'bg-[color:var(--brand)] font-semibold text-white'
                    : isInPreviewRange
                      ? 'bg-teal-100 text-teal-900'
                    : isAnchor
                      ? 'border border-[color:var(--brand)] bg-[color:var(--surface-muted)] text-[color:var(--brand-deep)]'
                      : isBlocked
                        ? 'bg-rose-100 text-rose-700 line-through'
                        : isInRange
                          ? 'bg-teal-50 text-teal-900'
                          : 'text-slate-700 hover:bg-[color:var(--surface-muted)]';

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => {
                      selectDateKey(day.key);
                    }}
                    onMouseEnter={() => {
                      if (!isDisabled && isSelectingEndDate) {
                        setHoverRangeKey(day.key);
                      }
                    }}
                    disabled={isDisabled}
                    className={`${baseClass} ${toneClass} ${fadeClass}`}
                  >
                    {day.dayOfMonth}
                    {isInRange && dayPreview?.isHoliday ? (
                      <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-rose-500/90 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-white">
                        H
                      </span>
                    ) : null}
                    {isInRange && dayPreview?.isOffDay ? (
                      <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-slate-700/90 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-white">
                        O
                      </span>
                    ) : null}
                  </button>
                );
              })}
              {pointerHintPosition ? (
                <span
                  className="pointer-events-none absolute hidden -translate-y-full rounded-full border border-[color:var(--border)] bg-white/95 px-3 py-1 text-xs font-semibold text-[color:var(--brand-deep)] shadow-sm md:inline-flex"
                  style={{
                    left: pointerHintPosition.x,
                    top: pointerHintPosition.y
                  }}
                >
                  {isSelectingEndDate ? 'Pick end date' : 'Pick start date'}
                </span>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[color:var(--text-muted)]">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[color:var(--brand)]" />
                Start/End
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-teal-100" />
                In range
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-100" />
                Already applied
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-semibold text-white">
                  H
                </span>
                Holiday
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-700 px-1 text-[9px] font-semibold text-white">
                  O
                </span>
                Off day
              </span>
            </div>

            {rangePickerError ? <p className="mt-3 text-sm text-rose-700">{rangePickerError}</p> : null}
            </div>
            {previewPending ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-3xl bg-white/55">
                <span className="inline-flex items-center rounded-full border border-[color:var(--border)] bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                  Calculating preview...
                </span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {selectedLeaveType ? (
        <div className="mt-4 rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl text-xs font-semibold tracking-[0.14em] text-white"
              style={{ backgroundColor: selectedLeaveType.defaultColor ?? '#0b6e69' }}
            >
              {selectedLeaveType.code}
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">{selectedLeaveType.name}</p>
              <p className="text-sm text-[color:var(--text-muted)]">
                {selectedLeaveType.description ||
                  'No extra description saved for this leave type.'}
              </p>
            </div>
          </div>
          <p className="mt-3 text-sm text-[color:var(--text-muted)]">
            {selectedLeaveType.isPaid ? 'Paid leave type' : 'Unpaid leave type'} |{' '}
            {selectedLeaveType.countsTowardBalance
              ? 'Consumes leave balance'
              : 'Does not consume leave balance'}
          </p>
          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
            Bucket:{' '}
            <strong className="text-slate-900">
              {selectedLeaveType.countsTowardBalance
                ? selectedLeaveType.bucketCode ??
                  selectedLeaveType.bucketName ??
                  'Not mapped'
                : 'Not required'}
            </strong>
          </p>
          <div className="mt-3 grid gap-2 text-sm text-[color:var(--text-muted)] sm:grid-cols-2">
            <p>
              Yearly allocation:{' '}
              <strong className="text-slate-900">
                {selectedLeaveType.yearlyAllocatedDays ?? 'Not set'}
              </strong>
            </p>
            <p>
              Used this year:{' '}
              <strong className="text-slate-900">
                {selectedLeaveType.yearlyUsedDays ?? 'Not set'}
              </strong>
            </p>
            <p>
              Remaining this year:{' '}
              <strong className="text-slate-900">
                {selectedLeaveType.yearlyRemainingDays ?? 'Not set'}
              </strong>
            </p>
            <p>
              Minimum per request:{' '}
              <strong className="text-slate-900">
                {selectedLeaveType.minDaysPerRequest ?? 'Not set'}
              </strong>
            </p>
            <p>
              Maximum per request:{' '}
              <strong className="text-slate-900">
                {selectedLeaveType.maxDaysPerRequest ?? 'Not set'}
              </strong>
            </p>
            <p>
              Advance notice:{' '}
              <strong className="text-slate-900">
                {selectedLeaveType.minimumAdvanceNoticeDays ?? 'Not set'} day(s)
              </strong>
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => {
            if (needsLopConfirmation) {
              setShowSubmitConfirmation(true);
              return;
            }

            onSubmit();
          }}
          disabled={
            pending ||
            workspace.leaveTypes.length === 0 ||
            (preview?.blocks.length ?? 0) > 0
          }
          className="btn-primary"
        >
          {pending ? 'Submitting...' : 'Submit leave request'}
        </button>
        {hasBlockingMessages ? (
          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            Fix the highlighted policy issue to continue
          </span>
        ) : null}
        {previewPending ? (
          <span className="inline-flex items-center rounded-full bg-[color:var(--surface-muted)] px-4 py-2 text-sm text-[color:var(--text-muted)]">
            Updating policy preview...
          </span>
        ) : null}
      </div>

      {showSubmitConfirmation && preview ? (
        <>
          <button
            type="button"
            aria-label="Close leave confirmation dialog"
            className="app-drawer-backdrop"
            onClick={() => {
              setShowSubmitConfirmation(false);
            }}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
            <div className="w-full max-w-xl rounded-[2rem] border border-white/60 bg-white shadow-[0_32px_80px_rgba(15,23,42,0.18)]">
              <div className="border-b border-[color:var(--border)] px-6 py-5">
                <p className="section-label">Confirm leave application</p>
                <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  This request will convert part of the leave to LOP
                </h3>
              </div>
              <div className="space-y-4 px-6 py-5 text-sm text-[color:var(--text-muted)]">
                <p>
                  Paid {preview.accountingSummary.paidDays} | LOP {preview.accountingSummary.lopDays}
                </p>
                <p>{preview.accountingSummary.label}</p>
                <p>
                  If you continue, the request will be submitted with the above paid and LOP split
                  based on the current tenant leave policy.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[color:var(--border)] px-6 py-5">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setShowSubmitConfirmation(false);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setShowSubmitConfirmation(false);
                    onSubmit();
                  }}
                >
                  Confirm and submit
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function LeaveSidebar({
  workspace,
  preview,
  dateDisplaySettings,
  onShowPolicySignals
}: {
  workspace: LeaveWorkspace;
  preview: LeavePreview | null;
  dateDisplaySettings: DateDisplaySettings;
  onShowPolicySignals: () => void;
}) {
  return (
    <div className="space-y-6">
      <InfoCard label="Approval Flow">
        <p>{workspace.guidance.approvalFlow}</p>
        <p className="mt-3">
          Final approval authority:{' '}
          <strong className="text-slate-900">{workspace.policy.finalApprovalAuthority}</strong>
        </p>
      </InfoCard>

      <InfoCard label="Leave Balance">
        <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
          <p className="text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            Total available
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {workspace.balance.availablePaid}
          </p>
          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
            Leave year {workspace.balance.leaveYear}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-[color:var(--text-muted)]">
            {workspace.balance.carryForward > 0 ? (
              <span className="status-pill-neutral">
                CF {workspace.balance.carryForward}
              </span>
            ) : null}
            {workspace.balance.accrued > 0 ? (
              <span className="status-pill-neutral">
                Accrued {workspace.balance.accrued}
              </span>
            ) : null}
            {workspace.balance.pendingReserved > 0 ? (
              <span className="status-pill-neutral">
                Reserved {workspace.balance.pendingReserved}
              </span>
            ) : null}
            {workspace.balance.approvedConsumed > 0 ? (
              <span className="status-pill-neutral">
                Used {workspace.balance.approvedConsumed}
              </span>
            ) : null}
            {workspace.balance.released > 0 ? (
              <span className="status-pill-neutral">
                Released {workspace.balance.released}
              </span>
            ) : null}
            {workspace.balance.carryForward <= 0 &&
            workspace.balance.accrued <= 0 &&
            workspace.balance.pendingReserved <= 0 &&
            workspace.balance.approvedConsumed <= 0 &&
            workspace.balance.released <= 0 ? (
              <span className="text-[color:var(--text-soft)]">No leave activity yet.</span>
            ) : null}
          </div>
        </div>
        {workspace.bucketBalances.length > 0 ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-[color:var(--border)] bg-white p-3">
            <p className="text-sm font-semibold text-slate-900">By bucket</p>
            <div className="space-y-3">
              {workspace.bucketBalances.map((bucket) => (
                <div
                  key={bucket.bucketId}
                  className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{bucket.bucketCode}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">{bucket.bucketName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-slate-900">{bucket.availablePaid}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">available</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-[color:var(--text-muted)]">
                    {bucket.carryForward > 0 ? (
                      <span className="status-pill-neutral">CF {bucket.carryForward}</span>
                    ) : null}
                    {bucket.accrued > 0 ? (
                      <span className="status-pill-neutral">Accrued {bucket.accrued}</span>
                    ) : null}
                    {bucket.pendingReserved > 0 ? (
                      <span className="status-pill-neutral">Reserved {bucket.pendingReserved}</span>
                    ) : null}
                    {bucket.approvedConsumed > 0 ? (
                      <span className="status-pill-neutral">Used {bucket.approvedConsumed}</span>
                    ) : null}
                    {bucket.released > 0 ? (
                      <span className="status-pill-neutral">Released {bucket.released}</span>
                    ) : null}
                    {!hasBucketActivity(bucket) ? (
                      <span className="text-[color:var(--text-soft)]">No activity yet.</span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </InfoCard>

      <InfoCard label="Policy Preview">
        {preview ? (
          <div className="space-y-3">
            <div className={`rounded-2xl border p-4 ${formatPreviewResultTone(preview)}`}>
              <p className="text-sm font-semibold text-slate-900">
                {formatPreviewResultTitle(preview)}
              </p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                <strong className="text-slate-900">{preview.countedLeaveDays}</strong> leave day(s)
                from{' '}
                <strong className="text-slate-900">
                  {formatDisplayDate(preview.startDateKey, '--', dateDisplaySettings)}
                </strong>{' '}
                to{' '}
                <strong className="text-slate-900">
                  {formatDisplayDate(preview.endDateKey, '--', dateDisplaySettings)}
                </strong>{' '}
                will be counted.
              </p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Paid <strong className="text-slate-900">{preview.accountingSummary.paidDays}</strong>
                {' | '}
                LOP <strong className="text-slate-900">{preview.accountingSummary.lopDays}</strong>
              </p>
            </div>
            <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
              <p className="text-sm font-semibold text-slate-900">What affected this count</p>
              <div className="mt-3 space-y-2 text-sm text-[color:var(--text-muted)]">
                <p>
                  Work schedule:{' '}
                  <strong className="text-slate-900">
                    {preview.workScheduleName ?? 'Not resolved yet'}
                  </strong>
                </p>
                <p>
                  Applied in advance:{' '}
                  <strong className="text-slate-900">{preview.requestLeadDays}</strong> day(s)
                </p>
                {preview.excludedOffDays > 0 ? (
                  <p>
                    Off days excluded:{' '}
                    <strong className="text-slate-900">{preview.excludedOffDays}</strong>
                  </p>
                ) : null}
                {preview.excludedHolidayDays > 0 ? (
                  <p>
                    Holidays excluded:{' '}
                    <strong className="text-slate-900">{preview.excludedHolidayDays}</strong>
                  </p>
                ) : null}
                {preview.sandwichDays > 0 ? (
                  <p>
                    Sandwich-counted days:{' '}
                    <strong className="text-slate-900">{preview.sandwichDays}</strong>
                  </p>
                ) : null}
                {preview.usesMultipleTimezones ? (
                  <p>
                    Timezone used:{' '}
                    <strong className="text-slate-900">{preview.calculationTimezone}</strong>
                  </p>
                ) : null}
              </div>
              <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                {preview.accountingSummary.label}
              </p>
            </div>
            <button
              type="button"
              onClick={onShowPolicySignals}
              className="btn-secondary !rounded-full !px-4 !py-2"
            >
              View detailed calculation
            </button>
          </div>
        ) : (
          <p>Select dates and a leave type to see the policy-aware preview.</p>
        )}
      </InfoCard>

      <InfoCard label="Eligibility">
        <div className="space-y-3">
          <p>
            Employee status:{' '}
            <strong className="text-slate-900">{workspace.employeeContext.employeeStatus}</strong>
          </p>
          <p>
            Join date:{' '}
            <strong className="text-slate-900">
              {workspace.employeeContext.joinDateKey ?? 'Not set'}
            </strong>
          </p>
          <p>
            Service days today:{' '}
            <strong className="text-slate-900">
              {workspace.employeeContext.serviceDays ?? 'Not available'}
            </strong>
          </p>
          <p>{workspace.guidance.lopPolicy}</p>
        </div>
      </InfoCard>
    </div>
  );
}

function LeaveHistory({
  leaveRequests,
  pending,
  cancellingRequestId,
  todayDateKey,
  dateDisplaySettings,
  onCancel
}: {
  leaveRequests: LeaveRequest[];
  pending: boolean;
  cancellingRequestId: string | null;
  todayDateKey: string;
  dateDisplaySettings: DateDisplaySettings;
  onCancel: (request: LeaveRequest) => void;
}) {
  return (
    <SectionCard
      label="History"
      title="Leave history"
      description="Every request remains visible after review so you can track both pending and completed decisions."
    >
      <div className="table-shell">
        {leaveRequests.length === 0 ? (
          <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
            No leave requests yet.
          </div>
        ) : (
          <>
            <div className="table-grid-header lg:grid-cols-[1fr_0.8fr_0.8fr_0.75fr_1.15fr_0.85fr]">
              <span>Leave Type</span>
              <span>Start Date</span>
              <span>End Date</span>
              <span>Status</span>
              <span>Notes</span>
              <span>Action</span>
            </div>

            {leaveRequests.map((request) => {
              const canCancel =
                (request.status === 'pending' || request.status === 'approved') &&
                request.startDateKey > todayDateKey;
              const isCancelling = cancellingRequestId === request.id;

              return (
                <div
                  key={request.id}
                  className="table-grid-row lg:grid-cols-[1fr_0.8fr_0.8fr_0.75fr_1.15fr_0.85fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{request.leaveType}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Requested on {formatDisplayDate(request.createdAt, '--', dateDisplaySettings)}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700">
                    {formatDisplayDate(request.startDateKey, '--', dateDisplaySettings)}
                  </p>
                  <p className="text-sm text-slate-700">
                    {formatDisplayDate(request.endDateKey, '--', dateDisplaySettings)}
                  </p>
                  <div>
                    <span className={getStatusClassName(request.status)}>{request.status}</span>
                  </div>
                  <div className="min-w-0 text-sm text-[color:var(--text-muted)]">
                    <p>Reason: {request.reason || 'Not provided'}</p>
                    <p className="mt-1">
                      Day type: {getHalfDayPlacementLabel(request.halfDayPlacement)}
                    </p>
                    {request.reviewReason ? (
                      <p className="mt-2">Review note: {request.reviewReason}</p>
                    ) : null}
                  </div>
                  <div>
                    {canCancel ? (
                    <button
                      type="button"
                      onClick={() => {
                        onCancel(request);
                      }}
                      disabled={pending || isCancelling}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                        {isCancelling ? 'Cancelling...' : 'Cancel'}
                      </button>
                    ) : (
                      <span className="text-sm text-[color:var(--text-muted)]">No action</span>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </SectionCard>
  );
}

function LeavePolicyModal({
  open,
  workspace,
  preview,
  onClose
}: {
  open: boolean;
  workspace: LeaveWorkspace;
  preview: LeavePreview | null;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm">
      <div className="relative max-h-[min(88vh,960px)] w-full max-w-4xl overflow-hidden rounded-[2rem] border border-white/60 bg-[linear-gradient(160deg,rgba(255,255,255,0.98),rgba(240,247,246,0.98))] shadow-[0_32px_80px_rgba(15,23,42,0.18)]">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,var(--brand),#14b8a6)]" />
        <div className="max-h-[min(88vh,960px)] overflow-y-auto p-7 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="section-label">Policy Signals</p>
              <h3 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                How your leave is evaluated
              </h3>
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                These summaries come from tenant leave settings so you can understand why the
                request preview changes.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close policy signals popup"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {preview ? (
            <div className="mt-6 rounded-3xl border border-[color:var(--border)] bg-white/90 p-5">
              <p className="text-sm font-semibold text-slate-900">Resolved work schedule</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                {preview.workScheduleName ?? 'Not resolved yet'}
              </p>
              <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                Source: {preview.workScheduleSourceLabel ?? preview.workScheduleSource}
              </p>
              <div className="mt-3 space-y-1 rounded-2xl border border-[color:var(--border)] bg-white p-3 text-sm text-[color:var(--text-muted)]">
                {preview.resolutionChain.map((item) => (
                  <div key={item.source} className={item.selected ? 'font-semibold text-slate-900' : ''}>
                    <p>
                      {item.label}: {item.workScheduleName ?? 'No direct assignment'}
                      {item.selected ? ' [selected]' : ''}
                    </p>
                    {item.timezone ? (
                      <p className="text-xs text-[color:var(--text-soft)]">Timezone: {item.timezone}</p>
                    ) : null}
                  </div>
                ))}
              </div>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Timezone used: {preview.calculationTimezone}
                {preview.usesMultipleTimezones ? ' (multiple schedule timezones across this range)' : ''}
              </p>
            </div>
          ) : null}

          {preview?.holidayNames.length ? (
            <div className="mt-6 rounded-3xl border border-[color:var(--border)] bg-white/90 p-5">
              <p className="text-sm font-semibold text-slate-900">Holidays inside this request</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {preview.holidayNames.map((holiday) => (
                  <span key={holiday} className="status-pill-neutral">
                    {holiday}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {preview?.warnings.length ? (
            <div className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-5">
              <p className="text-sm font-semibold text-amber-900">Warnings</p>
              <div className="mt-3 space-y-2 text-sm leading-6 text-amber-900">
                {preview.warnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            </div>
          ) : null}

          {preview?.blocks.length ? (
            <div className="mt-6 rounded-3xl border border-rose-200 bg-rose-50 p-5">
              <p className="text-sm font-semibold text-rose-900">Blocked by policy</p>
              <div className="mt-3 space-y-2 text-sm leading-6 text-rose-900">
                {preview.blocks.map((block) => (
                  <p key={block}>{block}</p>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-6 rounded-3xl border border-[color:var(--border)] bg-white/90 p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-900">Leave type form data</p>
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                All leave types
              </span>
            </div>
            {workspace.leaveTypes.length > 0 ? (
              <div className="mt-4 overflow-x-auto rounded-2xl border border-[color:var(--border)]">
                <table className="min-w-[1120px] divide-y divide-[color:var(--border)] text-sm">
                  <thead className="bg-[color:var(--surface-muted)] text-left text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Leave type</th>
                      <th className="px-4 py-3 font-semibold">Description</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Color</th>
                      <th className="px-4 py-3 font-semibold">Yearly</th>
                      <th className="px-4 py-3 font-semibold">Used</th>
                      <th className="px-4 py-3 font-semibold">Remaining</th>
                      <th className="px-4 py-3 font-semibold">Min</th>
                      <th className="px-4 py-3 font-semibold">Max</th>
                      <th className="px-4 py-3 font-semibold">Notice</th>
                      <th className="px-4 py-3 font-semibold">Paid</th>
                      <th className="px-4 py-3 font-semibold">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--border)] bg-white">
                    {workspace.leaveTypes.map((leaveType) => (
                      <tr key={leaveType.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{leaveType.name}</div>
                          <div className="text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                            {leaveType.code}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {leaveType.description || 'No description provided'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="status-pill-success">active</span>
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {leaveType.defaultColor ? (
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="h-4 w-4 rounded-full border border-[color:var(--border)]"
                                style={{ backgroundColor: leaveType.defaultColor }}
                              />
                              <span className="font-mono text-xs uppercase tracking-[0.12em]">
                                {leaveType.defaultColor}
                              </span>
                            </span>
                          ) : (
                            'Not set'
                          )}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.yearlyAllocatedDays)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.yearlyUsedDays)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.yearlyRemainingDays)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.minDaysPerRequest)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.maxDaysPerRequest)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.minimumAdvanceNoticeDays)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.isPaid)}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--text-muted)]">
                          {formatPolicySignalValue(leaveType.countsTowardBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[color:var(--text-muted)]">
                No leave types are configured yet.
              </p>
            )}
          </div>
        </div>
      </div>
      <button
        type="button"
        aria-label="Close policy signals popup"
        onClick={onClose}
        className="absolute inset-0 -z-10"
      />
    </div>
  );
}

export function EssLeaveManager({ initialData }: EssLeaveManagerProps) {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const initialWorkspace = normalizeLeaveWorkspace(initialData.workspace);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialData.leaveRequests);
  const [workspace, setWorkspace] = useState<LeaveWorkspace>(initialWorkspace);
  const [preview, setPreview] = useState<LeavePreview | null>(null);
  const [showPolicySignals, setShowPolicySignals] = useState(false);
  const [formState, setFormState] = useState<LeaveFormState>({
    leaveType: initialWorkspace.leaveTypes[0]?.code ?? '',
    startDate: initialWorkspace.todayDateKey,
    endDate: initialWorkspace.todayDateKey,
    halfDayPlacement: 'none',
    reason: ''
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelConfirmationRequest, setCancelConfirmationRequest] =
    useState<LeaveRequest | null>(null);
  const [cancellingRequestId, setCancellingRequestId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [previewPending, startPreviewTransition] = useTransition();
  const previewRequestIdRef = useRef(0);
  const errorRef = useRef<HTMLParagraphElement | null>(null);

  const updateForm = <K extends keyof LeaveFormState>(key: K, value: LeaveFormState[K]) => {
    setError(null);
    setPreview(null);
    setFormState((current) => ({
      ...current,
      [key]: value
    }));
  };

  const loadLeaveData = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<LeaveRequestsResponse>('/api/tenant/leave-requests');
        setLeaveRequests(response.leaveRequests);
        if (response.workspace) {
          const nextWorkspace = normalizeLeaveWorkspace(response.workspace);
          setWorkspace(nextWorkspace);
          setFormState((current) => ({
            ...current,
            leaveType: current.leaveType || nextWorkspace.leaveTypes[0]?.code || ''
          }));
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load leave requests');
      }
    });
  };

  useEffect(() => {
    if (!formState.leaveType || !formState.startDate || !formState.endDate) {
      return;
    }

    const requestId = previewRequestIdRef.current + 1;
    previewRequestIdRef.current = requestId;
    const timeoutId = window.setTimeout(() => {
      startPreviewTransition(async () => {
        try {
          const response = await requestJson<{ preview: LeavePreview }>(
            '/api/tenant/leave-request-preview',
            {
              method: 'POST',
              body: JSON.stringify({
                leaveType: formState.leaveType,
                startDate: formState.startDate,
                endDate: formState.endDate,
                halfDayPlacement: formState.halfDayPlacement,
                reason: formState.reason || null
              })
            }
          );

          if (previewRequestIdRef.current !== requestId) {
            return;
          }

          setError(null);
          setPreview(response.preview);
        } catch (previewError) {
          if (previewRequestIdRef.current !== requestId) {
            return;
          }

          setPreview(null);
          setError(
            previewError instanceof Error
              ? previewError.message
              : 'Unable to preview leave request'
          );
        }
      });
    }, PREVIEW_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [formState, workspace]);

  useEffect(() => {
    if (!errorRef.current) {
      return;
    }

    errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  const canShowPreview = Boolean(formState.leaveType && formState.startDate && formState.endDate);
  const effectivePreview = canShowPreview ? preview : null;

  const submitLeaveRequest = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ leaveRequest: LeaveRequest }>('/api/tenant/leave-requests', {
          method: 'POST',
          body: JSON.stringify({
            leaveType: formState.leaveType,
            startDate: formState.startDate,
            endDate: formState.endDate,
            halfDayPlacement: formState.halfDayPlacement,
            reason: formState.reason || null
          })
        });

        setStatusMessage(
          'Leave request submitted. ' +
            response.leaveRequest.accounting.label +
            ' Paid ' +
            String(response.leaveRequest.accounting.paidDays) +
            ' | LOP ' +
            String(response.leaveRequest.accounting.lopDays) +
            '.'
        );
        setFormState({
          leaveType: workspace.leaveTypes[0]?.code ?? '',
          startDate: workspace.todayDateKey,
          endDate: workspace.todayDateKey,
          halfDayPlacement: 'none',
          reason: ''
        });
        setPreview(null);
        loadLeaveData();
      } catch (submitError) {
        setError(
          submitError instanceof Error ? submitError.message : 'Unable to submit leave request'
        );
      }
    });
  };

  const cancelLeaveRequest = (requestId: string) => {
    setStatusMessage(null);
    setError(null);
    setCancellingRequestId(requestId);

    startTransition(async () => {
      try {
        const response = await requestJson<{ leaveRequest: LeaveRequest }>(
          `/api/tenant/leave-requests/${requestId}`,
          {
            method: 'DELETE',
            body: JSON.stringify({})
          }
        );

        setLeaveRequests((current) =>
          current.map((request) =>
            request.id === response.leaveRequest.id ? response.leaveRequest : request
          )
        );
        setStatusMessage('Leave request cancelled.');
        loadLeaveData();
      } catch (cancelError) {
        setError(
          cancelError instanceof Error ? cancelError.message : 'Unable to cancel leave request'
        );
      } finally {
        setCancellingRequestId(null);
      }
    });
  };

  return (
    <div className="space-y-6">
      <LeaveStats leaveRequests={leaveRequests} dateDisplaySettings={dateDisplaySettings} />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? (
        <p ref={errorRef} className="feedback-error" role="alert">
          {error}
        </p>
      ) : null}

      <SplitPanel
        main={
          <LeaveRequestForm
            workspace={workspace}
            leaveRequests={leaveRequests}
            formState={formState}
            preview={effectivePreview}
            dateDisplaySettings={dateDisplaySettings}
            pending={pending}
            previewPending={previewPending}
            onChange={updateForm}
            onSubmit={submitLeaveRequest}
            onOpenPolicySignals={() => {
              setShowPolicySignals(true);
            }}
          />
        }
        aside={
          <LeaveSidebar
            workspace={workspace}
            preview={effectivePreview}
            dateDisplaySettings={dateDisplaySettings}
            onShowPolicySignals={() => {
              setShowPolicySignals(true);
            }}
          />
        }
      />

      <LeaveHistory
        leaveRequests={leaveRequests}
        pending={pending}
        cancellingRequestId={cancellingRequestId}
        todayDateKey={workspace.todayDateKey}
        dateDisplaySettings={dateDisplaySettings}
        onCancel={setCancelConfirmationRequest}
      />

      <LeavePolicyModal
        open={showPolicySignals}
        workspace={workspace}
        preview={effectivePreview}
        onClose={() => {
          setShowPolicySignals(false);
        }}
      />

      <ConfirmModal
        open={Boolean(cancelConfirmationRequest)}
        title="Cancel this leave request?"
        message={
          cancelConfirmationRequest ? (
            <p>
              Cancel your {cancelConfirmationRequest.leaveType} leave from{' '}
              <strong className="text-slate-900">
                {formatDisplayDate(
                  cancelConfirmationRequest.startDateKey,
                  '--',
                  dateDisplaySettings
                )}
              </strong>{' '}
              to{' '}
              <strong className="text-slate-900">
                {formatDisplayDate(
                  cancelConfirmationRequest.endDateKey,
                  '--',
                  dateDisplaySettings
                )}
              </strong>
              ? This action cannot be undone.
            </p>
          ) : null
        }
        confirmLabel="Cancel leave"
        confirmButtonClassName="btn-secondary text-rose-700"
        pending={pending}
        onCancel={() => {
          setCancelConfirmationRequest(null);
        }}
        onConfirm={() => {
          if (!cancelConfirmationRequest) {
            return;
          }

          const requestId = cancelConfirmationRequest.id;
          setCancelConfirmationRequest(null);
          cancelLeaveRequest(requestId);
        }}
      />
    </div>
  );
}
