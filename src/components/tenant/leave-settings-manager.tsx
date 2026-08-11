'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FormLabel,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';

type LeavePolicy = {
  tenantId: string;
  accrualSlabs: AccrualSlab[];
  paidLeavesPerMonth: number;
  accrualEnabled: boolean;
  accrualStartsAfterProbation: boolean;
  accrualYearStartMonth: number;
  accrualYearStartDay: number;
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
  finalApprovalAuthority: string;
};

type AccrualSlab = {
  clientId?: string;
  startDay: number;
  endDay: number | null;
  accrualAmount: number;
  sortOrder: number;
  isActive: boolean;
};

type LeaveType = {
  id: string;
  tenantId: string;
  bucketId: string | null;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'archived';
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  yearlyAllocatedDays: number | null;
  minDaysPerRequest: number | null;
  maxDaysPerRequest: number | null;
  minimumAdvanceNoticeDays: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  isSeed?: boolean;
};

type LeaveBucket = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  status: 'active' | 'archived';
  creditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly';
  creditTiming: 'period_start' | 'period_end';
  creditCount: number;
  carryForwardEnabled: boolean;
  carryForwardLimit: number | null;
  yearlyBalanceCap: number | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

type LeaveSettingsResponse = {
  policy: LeavePolicy;
  buckets: LeaveBucket[];
  leaveTypes: LeaveType[];
  seedLeaveTypes: LeaveType[];
};

type LeaveSettingsManagerProps = {
  initialData?: LeaveSettingsResponse;
};

type LeaveTypeFormState = {
  bucketId: string;
  name: string;
  code: string;
  description: string;
  status: 'active' | 'archived';
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string;
  yearlyAllocatedDays: number | null;
  minDaysPerRequest: number | null;
  maxDaysPerRequest: number | null;
  minimumAdvanceNoticeDays: number | null;
};

type LeaveBucketFormState = {
  name: string;
  code: string;
  status: 'active' | 'archived';
  creditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly';
  creditTiming: 'period_start' | 'period_end';
  creditCount: number;
  carryForwardEnabled: boolean;
  carryForwardLimit: number | null;
  yearlyBalanceCap: number | null;
};

const DEFAULT_TYPE_FORM_STATE: LeaveTypeFormState = {
  bucketId: '',
  name: '',
  code: '',
  description: '',
  status: 'active',
  isPaid: true,
  countsTowardBalance: true,
  defaultColor: '#0b6e69',
  yearlyAllocatedDays: null,
  minDaysPerRequest: null,
  maxDaysPerRequest: null,
  minimumAdvanceNoticeDays: null
};

const DEFAULT_BUCKET_FORM_STATE: LeaveBucketFormState = {
  name: '',
  code: '',
  status: 'active',
  creditFrequency: 'none',
  creditTiming: 'period_start',
  creditCount: 0,
  carryForwardEnabled: false,
  carryForwardLimit: null,
  yearlyBalanceCap: null
};

const createAccrualSlabClientId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `slab-${String(Date.now())}-${String(Math.random())}`;

const sortLeaveTypes = (types: LeaveType[]) =>
  [...types].sort((left, right) => {
    if (left.status !== right.status) {
      return left.status.localeCompare(right.status);
    }

    return left.name.localeCompare(right.name);
  });

const sortLeaveBuckets = (buckets: LeaveBucket[]) =>
  [...buckets].sort((left, right) => {
    if (left.isDefault !== right.isDefault) {
      return left.isDefault ? -1 : 1;
    }

    if (left.status !== right.status) {
      return left.status.localeCompare(right.status);
    }

    return left.name.localeCompare(right.name);
  });

const toLeaveTypeFormState = (leaveType: Pick<
  LeaveType,
  | 'bucketId'
  | 'name'
  | 'code'
  | 'description'
  | 'status'
  | 'isPaid'
  | 'countsTowardBalance'
  | 'defaultColor'
  | 'yearlyAllocatedDays'
  | 'minDaysPerRequest'
  | 'maxDaysPerRequest'
  | 'minimumAdvanceNoticeDays'
>): LeaveTypeFormState => ({
  bucketId: leaveType.bucketId ?? '',
  name: leaveType.name,
  code: leaveType.code,
  description: leaveType.description ?? '',
  status: leaveType.status,
  isPaid: leaveType.isPaid,
  countsTowardBalance: leaveType.countsTowardBalance,
  defaultColor: leaveType.defaultColor ?? '#0b6e69',
  yearlyAllocatedDays: leaveType.yearlyAllocatedDays ?? null,
  minDaysPerRequest: leaveType.minDaysPerRequest ?? null,
  maxDaysPerRequest: leaveType.maxDaysPerRequest ?? null,
  minimumAdvanceNoticeDays: leaveType.minimumAdvanceNoticeDays ?? null
});

const areLeaveTypeFormsEqual = (left: LeaveTypeFormState, right: LeaveTypeFormState) =>
  left.bucketId === right.bucketId &&
  left.name === right.name &&
  left.code === right.code &&
  left.description === right.description &&
  left.status === right.status &&
  left.isPaid === right.isPaid &&
  left.countsTowardBalance === right.countsTowardBalance &&
  left.defaultColor === right.defaultColor &&
  left.yearlyAllocatedDays === right.yearlyAllocatedDays &&
  left.minDaysPerRequest === right.minDaysPerRequest &&
  left.maxDaysPerRequest === right.maxDaysPerRequest &&
  left.minimumAdvanceNoticeDays === right.minimumAdvanceNoticeDays;

const toLeaveBucketFormState = (bucket: LeaveBucket): LeaveBucketFormState => ({
  name: bucket.name,
  code: bucket.code,
  status: bucket.status,
  creditFrequency: bucket.creditFrequency,
  creditTiming: bucket.creditTiming,
  creditCount: bucket.creditCount,
  carryForwardEnabled: bucket.carryForwardEnabled,
  carryForwardLimit: bucket.carryForwardLimit,
  yearlyBalanceCap: bucket.yearlyBalanceCap
});

const areLeaveBucketFormsEqual = (left: LeaveBucketFormState, right: LeaveBucketFormState) =>
  left.name === right.name &&
  left.code === right.code &&
  left.status === right.status &&
  left.creditFrequency === right.creditFrequency &&
  left.creditTiming === right.creditTiming &&
  left.creditCount === right.creditCount &&
  left.carryForwardEnabled === right.carryForwardEnabled &&
  left.carryForwardLimit === right.carryForwardLimit &&
  left.yearlyBalanceCap === right.yearlyBalanceCap;

const normalizeAccrualSlabs = (slabs: AccrualSlab[]) =>
  [...slabs]
    .map((slab, index) => ({
      ...slab,
      clientId: slab.clientId ?? createAccrualSlabClientId(),
      sortOrder: index
    }))
    .sort((left, right) => left.sortOrder - right.sortOrder || left.startDay - right.startDay);

const areAccrualSlabsEqual = (left: AccrualSlab[], right: AccrualSlab[]) => {
  const normalizedLeft = normalizeAccrualSlabs(left);
  const normalizedRight = normalizeAccrualSlabs(right);

  if (normalizedLeft.length !== normalizedRight.length) {
    return false;
  }

  return normalizedLeft.every((slab, index) => {
    const comparison = normalizedRight[index];

    return (
      slab.startDay === comparison.startDay &&
      slab.endDay === comparison.endDay &&
      slab.accrualAmount === comparison.accrualAmount &&
      slab.sortOrder === comparison.sortOrder &&
      slab.isActive === comparison.isActive
    );
  });
};

const formatAccrualSlabRange = (slab: Pick<AccrualSlab, 'startDay' | 'endDay'>) =>
  slab.endDay === null
    ? `${String(slab.startDay)}-month end`
    : `${String(slab.startDay)}-${String(slab.endDay)}`;

const formatAccrualSlabSummary = (slabs: AccrualSlab[]) => {
  if (slabs.length === 0) {
    return 'Not set';
  }

  return normalizeAccrualSlabs(slabs)
    .map(
      (slab) =>
        `${formatAccrualSlabRange(slab)} = ${String(slab.accrualAmount)}${slab.isActive ? '' : ' (inactive)'}`
    )
    .join(', ');
};

const createAccrualSlab = (slabs: AccrualSlab[]): AccrualSlab => {
  const orderedSlabs = normalizeAccrualSlabs(slabs);
  const previousSlab = orderedSlabs.at(-1);
  const nextStartDay = previousSlab ? Math.min((previousSlab.endDay ?? 31) + 1, 31) : 1;

  return {
    clientId: createAccrualSlabClientId(),
    startDay: nextStartDay,
    endDay: null,
    accrualAmount: 0,
    sortOrder: orderedSlabs.length,
    isActive: true
  };
};

const normalizeLeavePolicy = (policy: LeavePolicy): LeavePolicy => ({
  ...policy,
  accrualSlabs: normalizeAccrualSlabs(policy.accrualSlabs)
});

const accrualYearMonthOptions = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' }
];

const policyDisplayValue = (value: unknown) => {
  if (typeof value === 'boolean') {
    return value ? 'Enabled' : 'Disabled';
  }

  if (typeof value === 'object' && value !== null) {
    return JSON.stringify(value);
  }

  if (value === null || value === undefined || value === '') {
    return 'Not set';
  }

  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'symbol') {
    return value.toString();
  }

  return '';
};

const parseNullableDecimalInput = (value: string) => {
  const trimmed = value.trim();

  if (trimmed === '') {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseNullableIntegerInput = (value: string) => {
  const trimmed = value.trim();

  if (trimmed === '') {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : null;
};

const policyFieldLabels: Array<{ key: keyof LeavePolicy; label: string }> = [
  { key: 'paidLeavesPerMonth', label: 'Paid leaves per month' },
  { key: 'accrualEnabled', label: 'Enable monthly accrual' },
  { key: 'accrualStartsAfterProbation', label: 'Start accrual after probation' },
  { key: 'accrualYearStartMonth', label: 'Accrual year start month' },
  { key: 'accrualYearStartDay', label: 'Accrual year start day' },
  { key: 'carryForwardEnabled', label: 'Allow carry forward' },
  { key: 'carryForwardLimit', label: 'Carry forward limit' },
  { key: 'yearlyBalanceCap', label: 'Yearly balance cap' },
  { key: 'probationLeaveAllowed', label: 'Allow leave during probation' },
  { key: 'paidLeaveDuringProbation', label: 'Allow paid leave during probation' },
  { key: 'minimumServiceDaysBeforeLeave', label: 'Minimum service days before leave' },
  { key: 'allowLossOfPay', label: 'Allow Loss of Pay fallback' },
  { key: 'warnWhenLopApplies', label: 'Warn when LOP applies' },
  { key: 'blockRequestWhenBalanceZero', label: 'Block request when balance is zero' },
  { key: 'excludeWeekends', label: 'Exclude weekends from standard count' },
  { key: 'excludeHolidays', label: 'Exclude holidays from standard count' },
  { key: 'autoCalculateDays', label: 'Auto-calculate leave days' },
  { key: 'sandwichRuleEnabled', label: 'Enable sandwich rule' },
  { key: 'sandwichAppliesToWeekends', label: 'Apply sandwich rule to weekends' },
  { key: 'sandwichAppliesToHolidays', label: 'Apply sandwich rule to holidays' },
  { key: 'sandwichAdvanceNoticeExemptionDays', label: 'Skip sandwich if applied at least this many days in advance' },
  { key: 'sandwichMode', label: 'Sandwich mode' },
  { key: 'approvalMode', label: 'Approval mode' },
  { key: 'finalApprovalAuthority', label: 'Final approval authority' }
];

const areLeavePoliciesEqual = (left: LeavePolicy, right: LeavePolicy) =>
  policyFieldLabels.every(({ key }) => left[key] === right[key]) &&
  areAccrualSlabsEqual(left.accrualSlabs, right.accrualSlabs);

const getLeavePolicyChangeList = (before: LeavePolicy, after: LeavePolicy) =>
  [
    ...policyFieldLabels
      .map(({ key, label }) => {
        if (before[key] === after[key]) {
          return null;
        }

        return {
          label,
          before: policyDisplayValue(before[key]),
          after: policyDisplayValue(after[key])
        };
      })
      .filter((item): item is { label: string; before: string; after: string } => item !== null),
    ...(areAccrualSlabsEqual(before.accrualSlabs, after.accrualSlabs)
      ? []
      : [
          {
            label: 'First eligible month accrual slabs',
            before: formatAccrualSlabSummary(before.accrualSlabs),
            after: formatAccrualSlabSummary(after.accrualSlabs)
          }
        ])
  ];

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
    const errorMessage = (() => {
      if (typeof data !== 'object' || data === null) {
        return 'Request failed';
      }

      const record = data as Record<string, unknown>;
      const error = record.error;
      if (
        typeof error === 'object' &&
        error !== null &&
        typeof (error as Record<string, unknown>).message === 'string'
      ) {
        return (error as Record<string, unknown>).message as string;
      }

      if (typeof record.message === 'string') {
        return record.message;
      }

      return 'Request failed';
    })();

    throw new Error(errorMessage);
  }

  return data as T;
};

type PolicyToggleKey =
  | 'accrualEnabled'
  | 'accrualStartsAfterProbation'
  | 'carryForwardEnabled'
  | 'probationLeaveAllowed'
  | 'paidLeaveDuringProbation'
  | 'allowLossOfPay'
  | 'warnWhenLopApplies'
  | 'blockRequestWhenBalanceZero'
  | 'excludeWeekends'
  | 'excludeHolidays'
  | 'autoCalculateDays'
  | 'sandwichRuleEnabled'
  | 'sandwichAppliesToWeekends'
  | 'sandwichAppliesToHolidays';

type PolicyToggleConfig = {
  key: PolicyToggleKey;
  label: string;
  description: string;
  example: string;
  badge: string;
};

type PolicyHelpConfig = Pick<
  PolicyToggleConfig,
  'label' | 'description' | 'example' | 'badge'
>;

const policyToggleSections: Record<string, PolicyToggleConfig[]> = {
  accrual: [
    {
      key: 'accrualEnabled',
      label: 'Enable monthly accrual',
      description: 'Adds paid leave into the employee leave balance every month.',
      example:
        'Example: after payroll closes for May, each eligible employee receives 2 new paid leave days in their balance.',
      badge: 'AC'
    },
    {
      key: 'accrualStartsAfterProbation',
      label: 'Start accrual after probation',
      description: 'Delays monthly leave balance credits until probation is completed.',
      example:
        'Example: an employee who joins in January but completes probation in April starts earning monthly leave only from April onward.',
      badge: 'PR'
    },
    {
      key: 'carryForwardEnabled',
      label: 'Allow carry forward',
      description: 'Lets unused leave balance move into the next period up to the configured limit.',
      example:
        'Example: if an employee ends the year with 4 unused days and the carry forward limit is 6, all 4 days move into the next year.',
      badge: 'CF'
    }
  ],
  probation: [
    {
      key: 'probationLeaveAllowed',
      label: 'Allow leave during probation',
      description: 'Employees can still submit leave requests while they are in probation.',
      example:
        'Example: a new hire in month two of probation can still request two days off for a family event.',
      badge: 'PB'
    },
    {
      key: 'paidLeaveDuringProbation',
      label: 'Allow paid leave during probation',
      description: 'Approved probation leave can consume paid balance instead of becoming unpaid by default.',
      example:
        'Example: if probation leave is approved and this rule is on, the request can use paid leave instead of automatically becoming unpaid leave.',
      badge: 'PL'
    }
  ],
  lop: [
    {
      key: 'allowLossOfPay',
      label: 'Allow Loss of Pay fallback',
      description: 'Requests can continue when paid balance is exhausted by converting excess days to LOP.',
      example:
        'Example: an employee with 1 paid day left requests 3 days. The first day uses paid leave and the remaining 2 days become LOP.',
      badge: 'LP'
    },
    {
      key: 'warnWhenLopApplies',
      label: 'Warn when LOP applies',
      description: 'Shows a warning when the request will create unpaid leave days.',
      example:
        'Example: before submission, the employee sees a warning that 2 of the selected days will be unpaid because balance is insufficient.',
      badge: 'WR'
    },
    {
      key: 'blockRequestWhenBalanceZero',
      label: 'Block request when balance is zero',
      description: 'Prevents leave submission instead of allowing unpaid leave once no balance remains.',
      example:
        'Example: if an employee has zero leave balance, the request cannot be submitted until HR or a manager changes the balance or policy.',
      badge: 'BL'
    }
  ],
  dateCounting: [
    {
      key: 'excludeWeekends',
      label: 'Exclude weekends from standard count',
      description:
        'This is the normal leave-day rule. Weekend dates are skipped in the standard count unless sandwich policy adds them back later.',
      example:
        'Example: a Friday-to-Monday leave request counts as 2 days in standard counting because Saturday and Sunday are skipped first.',
      badge: 'WE'
    },
    {
      key: 'excludeHolidays',
      label: 'Exclude holidays from standard count',
      description:
        'This is the normal leave-day rule for holidays. Holiday dates are skipped in the standard count unless sandwich policy adds them back later.',
      example:
        'Example: if Monday is a company holiday, a Sunday-to-Tuesday leave request counts only the working leave days unless sandwich policy changes it.',
      badge: 'HD'
    },
    {
      key: 'autoCalculateDays',
      label: 'Auto-calculate leave days',
      description: 'The system calculates requested leave days from the selected start and end dates.',
      example:
        'Example: an employee selects 10 June to 12 June and the system automatically fills in the total leave days without manual entry.',
      badge: 'AU'
    }
  ],
  sandwich: [
    {
      key: 'sandwichRuleEnabled',
      label: 'Enable sandwich rule',
      description:
        'Turns on the special sandwich rule after standard counting is done. It can add in-between non-working days back into the final leave count.',
      example:
        'Example: if someone takes Friday and Monday off around a weekend, the weekend can also count depending on the sandwich settings below.',
      badge: 'SW'
    },
    {
      key: 'sandwichAppliesToWeekends',
      label: 'Apply sandwich rule to weekends',
      description:
        'If a weekend falls between leave days in a sandwich pattern, this rule can add that weekend back into the final count.',
      example:
        'Example: with this on, Saturday and Sunday between Friday and Monday leave can be counted even if weekends are skipped in standard counting.',
      badge: 'WK'
    },
    {
      key: 'sandwichAppliesToHolidays',
      label: 'Apply sandwich rule to holidays',
      description:
        'If a holiday falls between leave days in a sandwich pattern, this rule can add that holiday back into the final count.',
      example:
        'Example: if a public holiday falls between two leave days, the holiday can also be counted when sandwich logic applies.',
      badge: 'HO'
    }
  ]
};

const policyFieldHelp: Record<
  'paidLeavesPerMonth' | 'carryForwardLimit' | 'yearlyBalanceCap',
  PolicyHelpConfig
> = {
  paidLeavesPerMonth: {
    label: 'Paid leaves per month',
    description:
      'Sets how many paid leave days are credited in each accrual cycle for eligible employees.',
    example:
      'Example: if this is 2, an eligible employee receives 2 paid leave days each month when monthly accrual runs.',
    badge: 'PM'
  },
  carryForwardLimit: {
    label: 'Carry forward limit',
    description:
      'Caps how many unused leave days can move from the previous leave year into the new leave year.',
    example:
      'Example: if an employee ends the year with 10 unused days and the carry forward limit is 7, only 7 days move into the new year.',
    badge: 'CF'
  },
  yearlyBalanceCap: {
    label: 'Yearly balance cap',
    description:
      'Sets the maximum paid leave balance an employee can build up in the current leave year before further accrual stops.',
    example:
      'Example: if the cap is 24 and an employee already has 23 days, the next monthly accrual can add only 1 more day.',
    badge: 'YC'
  }
};

function PolicyHelpButton({
  config,
  onOpenHelp
}: {
  config: PolicyHelpConfig;
  onOpenHelp: (config: PolicyHelpConfig) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Learn more about ${config.label}`}
      onClick={(event) => {
        event.preventDefault();
        onOpenHelp(config);
      }}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--surface-muted)] text-[color:var(--brand-deep)] transition hover:-translate-y-0.5 hover:border-[color:var(--brand)] hover:bg-white"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="h-4 w-4 fill-none stroke-current"
      >
        <circle cx="10" cy="10" r="7.25" strokeWidth="1.5" />
        <path d="M10 8.1v4.4" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="10" cy="5.7" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    </button>
  );
}

function PolicyToggleRow({
  config,
  checked,
  disabled,
  onChange,
  onOpenHelp
}: {
  config: PolicyToggleConfig;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  onOpenHelp: (config: PolicyHelpConfig) => void;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-4 text-left ${
        disabled ? 'cursor-not-allowed opacity-70' : ''
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
        className="mt-1 h-4 w-4 rounded border-[color:var(--border-strong)]"
      />
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[color:var(--surface-muted)] text-xs font-semibold tracking-[0.12em] text-[color:var(--brand-deep)]">
        {config.badge}
      </span>
      <span className="flex min-w-0 flex-1 items-start justify-between gap-3">
        <span className="block pt-0.5 text-sm font-semibold text-slate-900">{config.label}</span>
        <PolicyHelpButton config={config} onOpenHelp={onOpenHelp} />
      </span>
    </label>
  );
}

export function LeaveSettingsManager({ initialData }: LeaveSettingsManagerProps) {
  const [policyForm, setPolicyForm] = useState<LeavePolicy | null>(
    initialData?.policy ? normalizeLeavePolicy(initialData.policy) : null
  );
  const [initialPolicyForm, setInitialPolicyForm] = useState<LeavePolicy | null>(
    initialData?.policy ? normalizeLeavePolicy(initialData.policy) : null
  );
  const [buckets, setBuckets] = useState<LeaveBucket[]>(
    sortLeaveBuckets(initialData?.buckets ?? [])
  );
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>(
    sortLeaveTypes(initialData?.leaveTypes ?? [])
  );
  const [seedLeaveTypes, setSeedLeaveTypes] = useState<LeaveType[]>(
    initialData?.seedLeaveTypes ?? []
  );
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [isTypeDrawerOpen, setIsTypeDrawerOpen] = useState(false);
  const [typeForm, setTypeForm] = useState<LeaveTypeFormState>(DEFAULT_TYPE_FORM_STATE);
  const [initialTypeForm, setInitialTypeForm] = useState<LeaveTypeFormState | null>(null);
  const [editingBucketId, setEditingBucketId] = useState<string | null>(null);
  const [isBucketDrawerOpen, setIsBucketDrawerOpen] = useState(false);
  const [bucketForm, setBucketForm] = useState<LeaveBucketFormState>(DEFAULT_BUCKET_FORM_STATE);
  const [initialBucketForm, setInitialBucketForm] = useState<LeaveBucketFormState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [bucketDrawerError, setBucketDrawerError] = useState<string | null>(null);
  const [activeHelp, setActiveHelp] = useState<PolicyHelpConfig | null>(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(!initialData);
  const [isPolicyEditing, setIsPolicyEditing] = useState(false);
  const [isPolicyConfirmOpen, setIsPolicyConfirmOpen] = useState(false);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [isSavingLeaveType, setIsSavingLeaveType] = useState(false);
  const [isSavingBucket, setIsSavingBucket] = useState(false);
  const [isSettingDefaultBucketId, setIsSettingDefaultBucketId] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoadingSettings(true);
    setPageError(null);

    try {
      const response = await requestJson<LeaveSettingsResponse>('/api/tenant/leave-settings');
      const normalizedPolicy = normalizeLeavePolicy(response.policy);
      setPolicyForm(normalizedPolicy);
      setInitialPolicyForm(normalizedPolicy);
      setIsPolicyEditing(false);
      setIsPolicyConfirmOpen(false);
      setBuckets(sortLeaveBuckets(response.buckets));
      setLeaveTypes(sortLeaveTypes(response.leaveTypes));
      setSeedLeaveTypes(response.seedLeaveTypes);
    } catch (loadError) {
      setPageError(loadError instanceof Error ? loadError.message : 'Unable to load leave settings');
      setPolicyForm(null);
    } finally {
      setIsLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    if (!initialData) {
      void loadSettings();
    }
  }, [initialData, loadSettings]);

  const stats = useMemo(() => {
    const activeTypes = leaveTypes.filter((leaveType) => leaveType.status === 'active').length;
    const paidTypes = leaveTypes.filter((leaveType) => leaveType.isPaid).length;
    const activeBuckets = buckets.filter((bucket) => bucket.status === 'active').length;

    return {
      activeTypes,
      paidTypes,
      activeBuckets
    };
  }, [buckets, leaveTypes]);

  const defaultBucketId = useMemo(
    () => buckets.find((bucket) => bucket.isDefault)?.id ?? buckets[0]?.id,
    [buckets]
  );
  const bucketById = useMemo(
    () => new Map(buckets.map((bucket) => [bucket.id, bucket])),
    [buckets]
  );

  const policyIsDirty = useMemo(() => {
    if (!policyForm || !initialPolicyForm) {
      return false;
    }

    return !areLeavePoliciesEqual(policyForm, initialPolicyForm);
  }, [initialPolicyForm, policyForm]);

  const policyChangeList = useMemo(() => {
    if (!policyForm || !initialPolicyForm) {
      return [];
    }

    return getLeavePolicyChangeList(initialPolicyForm, policyForm);
  }, [initialPolicyForm, policyForm]);

  const closeTypeDrawer = () => {
    setIsTypeDrawerOpen(false);
    setEditingTypeId(null);
    setTypeForm({
      ...DEFAULT_TYPE_FORM_STATE,
      bucketId: defaultBucketId
    });
    setInitialTypeForm(null);
    setDrawerError(null);
  };

  const openCreateTypeDrawer = () => {
    setStatusMessage(null);
    setPageError(null);
    setDrawerError(null);
    setEditingTypeId(null);
    setTypeForm({
      ...DEFAULT_TYPE_FORM_STATE,
      bucketId: defaultBucketId
    });
    setInitialTypeForm(null);
    setIsTypeDrawerOpen(true);
  };

  const startEditType = (leaveType: LeaveType) => {
    setStatusMessage(null);
    setPageError(null);
    setDrawerError(null);
    setEditingTypeId(leaveType.id);
    const nextForm = toLeaveTypeFormState(leaveType);
    setTypeForm(nextForm);
    setInitialTypeForm(nextForm);
    setIsTypeDrawerOpen(true);
  };

  const applySeedType = (seedType: LeaveType) => {
    setStatusMessage(null);
    setPageError(null);
    setDrawerError(null);
    setEditingTypeId(null);
    const nextForm = {
      ...toLeaveTypeFormState(seedType),
      bucketId: seedType.bucketId ?? defaultBucketId
    };
    setTypeForm(nextForm);
    setInitialTypeForm(null);
    setIsTypeDrawerOpen(true);
  };

  const closeBucketDrawer = () => {
    setIsBucketDrawerOpen(false);
    setEditingBucketId(null);
    setBucketForm(DEFAULT_BUCKET_FORM_STATE);
    setInitialBucketForm(null);
    setBucketDrawerError(null);
  };

  const openCreateBucketDrawer = () => {
    setStatusMessage(null);
    setPageError(null);
    setBucketDrawerError(null);
    setEditingBucketId(null);
    setBucketForm(DEFAULT_BUCKET_FORM_STATE);
    setInitialBucketForm(null);
    setIsBucketDrawerOpen(true);
  };

  const startEditBucket = (bucket: LeaveBucket) => {
    setStatusMessage(null);
    setPageError(null);
    setBucketDrawerError(null);
    setEditingBucketId(bucket.id);
    const nextForm = toLeaveBucketFormState(bucket);
    setBucketForm(nextForm);
    setInitialBucketForm(nextForm);
    setIsBucketDrawerOpen(true);
  };

  const savePolicy = async () => {
    if (!policyForm) {
      return false;
    }

    setStatusMessage(null);
    setPageError(null);
    setIsSavingPolicy(true);

    try {
      const response = await requestJson<{ policy: LeavePolicy }>(
        '/api/tenant/leave-settings/policy',
        {
          method: 'PUT',
          body: JSON.stringify({
            ...policyForm,
            accrualSlabs: normalizeAccrualSlabs(policyForm.accrualSlabs)
          })
        }
      );

      const normalizedPolicy = normalizeLeavePolicy(response.policy);
      setPolicyForm(normalizedPolicy);
      setInitialPolicyForm(normalizedPolicy);
      setStatusMessage('Leave policy saved.');
      return true;
    } catch (saveError) {
      setPageError(saveError instanceof Error ? saveError.message : 'Unable to save leave policy');
      return false;
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const openPolicyEditMode = () => {
    setStatusMessage(null);
    setPageError(null);
    setIsPolicyEditing(true);
  };

  const cancelPolicyEditMode = () => {
    if (initialPolicyForm) {
      setPolicyForm(initialPolicyForm);
    }
    setIsPolicyEditing(false);
    setIsPolicyConfirmOpen(false);
    setStatusMessage(null);
    setPageError(null);
  };

  const openPolicySaveReview = () => {
    if (!policyForm || !initialPolicyForm || !policyIsDirty) {
      return;
    }

    setPageError(null);
    setIsPolicyConfirmOpen(true);
  };

  const confirmPolicySave = () => {
    setIsPolicyConfirmOpen(false);
    void (async () => {
      const saved = await savePolicy();
      if (saved) {
        setIsPolicyEditing(false);
      }
    })();
  };

  const saveLeaveType = () => {
    setStatusMessage(null);
    setDrawerError(null);

    if (editingTypeId && initialTypeForm && areLeaveTypeFormsEqual(typeForm, initialTypeForm)) {
      closeTypeDrawer();
      setStatusMessage('No changes to save.');
      return;
    }

    if (
      typeForm.minDaysPerRequest !== null &&
      typeForm.maxDaysPerRequest !== null &&
      typeForm.maxDaysPerRequest < typeForm.minDaysPerRequest
    ) {
      setDrawerError('Maximum days per request must be greater than or equal to minimum days per request.');
      return;
    }

    if (typeForm.isPaid && typeForm.countsTowardBalance && !typeForm.bucketId) {
      setDrawerError('Select a leave bucket for paid leave types that consume balance.');
      return;
    }

    setIsSavingLeaveType(true);

    void (async () => {
      try {
        const isEditingType = Boolean(editingTypeId);
        const payload = {
          ...typeForm,
          bucketId: typeForm.bucketId || null,
          description: typeForm.description || null,
          defaultColor: typeForm.defaultColor || null
        };

        const response = isEditingType
          ? await requestJson<{ leaveType: LeaveType }>(
              `/api/tenant/leave-settings/types/${String(editingTypeId)}`,
              {
                method: 'PATCH',
                body: JSON.stringify(payload)
              }
          )
          : await requestJson<{ leaveType: LeaveType }>('/api/tenant/leave-settings/types', {
              method: 'POST',
              body: JSON.stringify(payload)
            });

        setLeaveTypes((current) =>
          sortLeaveTypes(
            editingTypeId
              ? current.map((leaveType) =>
                  leaveType.id === response.leaveType.id ? response.leaveType : leaveType
                )
              : [...current, response.leaveType]
          )
        );
        setSeedLeaveTypes([]);
        closeTypeDrawer();
        setStatusMessage(isEditingType ? 'Leave type updated.' : 'Leave type created.');
      } catch (saveError) {
        setDrawerError(
          saveError instanceof Error ? saveError.message : 'Unable to save leave type'
        );
      } finally {
        setIsSavingLeaveType(false);
      }
    })();
  };

  const saveLeaveBucket = () => {
    setStatusMessage(null);
    setBucketDrawerError(null);

    if (
      editingBucketId &&
      initialBucketForm &&
      areLeaveBucketFormsEqual(bucketForm, initialBucketForm)
    ) {
      closeBucketDrawer();
      setStatusMessage('No bucket changes to save.');
      return;
    }

    setIsSavingBucket(true);

    void (async () => {
      try {
        const isEditingBucket = Boolean(editingBucketId);
        const payload = {
          ...bucketForm,
          carryForwardLimit: bucketForm.carryForwardEnabled ? bucketForm.carryForwardLimit : null
        };

        const response = isEditingBucket
          ? await requestJson<{ leaveBucket: LeaveBucket }>(
              `/api/tenant/leave-settings/buckets/${String(editingBucketId)}`,
              {
                method: 'PATCH',
                body: JSON.stringify(payload)
              }
            )
          : await requestJson<{ leaveBucket: LeaveBucket }>('/api/tenant/leave-settings/buckets', {
              method: 'POST',
              body: JSON.stringify(payload)
            });

        setBuckets((current) =>
          sortLeaveBuckets(
            editingBucketId
              ? current.map((bucket) =>
                  bucket.id === response.leaveBucket.id ? response.leaveBucket : bucket
                )
              : [...current, response.leaveBucket]
          )
        );
        closeBucketDrawer();
        setStatusMessage(isEditingBucket ? 'Leave bucket updated.' : 'Leave bucket created.');
      } catch (saveError) {
        setBucketDrawerError(
          saveError instanceof Error ? saveError.message : 'Unable to save leave bucket'
        );
      } finally {
        setIsSavingBucket(false);
      }
    })();
  };

  const makeBucketDefault = (bucket: LeaveBucket) => {
    if (bucket.isDefault || isSettingDefaultBucketId) return;
    setStatusMessage(null);
    setPageError(null);
    setIsSettingDefaultBucketId(bucket.id);
    void (async () => {
      try {
        const response = await requestJson<{ leaveBucket: LeaveBucket }>(
          `/api/tenant/leave-settings/buckets/${bucket.id}/default`,
          { method: 'POST' }
        );
        setBuckets((current) => sortLeaveBuckets(current.map((currentBucket) => ({
          ...currentBucket,
          isDefault: currentBucket.id === response.leaveBucket.id
        }))));
        setStatusMessage(`${response.leaveBucket.name} is now the default leave bucket.`);
      } catch (error) {
        setPageError(error instanceof Error ? error.message : 'Unable to change the default bucket');
      } finally {
        setIsSettingDefaultBucketId(null);
      }
    })();
  };

  if (!policyForm) {
    return (
      <SectionCard
        title="Leave settings"
        description="The leave policy workspace is loading the current tenant rules."
      >
        {isLoadingSettings ? (
          <p className="text-sm text-[color:var(--text-muted)]">Loading leave settings...</p>
        ) : (
          <div className="space-y-3">
            <p className="feedback-error">{pageError ?? 'Unable to load leave settings'}</p>
            <button type="button" onClick={() => void loadSettings()} className="btn-primary">
              Retry
            </button>
          </div>
        )}
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Accrual"
          value={`${String(policyForm.paidLeavesPerMonth)}/month`}
          hint="Current paid leave accrual rate for this tenant policy."
          tone="brand"
        />
        <StatCard
          label="Active types"
          value={stats.activeTypes}
          hint="Leave types currently available for future request workflows."
          tone="success"
        />
        <StatCard
          label="Paid types"
          value={stats.paidTypes}
          hint="Active leave types marked as paid under the current policy."
          tone="neutral"
        />
        <StatCard
          label="Active buckets"
          value={stats.activeBuckets}
          hint="Leave balance buckets currently available for accrual and deduction."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {pageError ? <p className="feedback-error">{pageError}</p> : null}

      <SectionCard
        label="Policy Rules"
        title="Leave policy"
        description="These rules define how leave is counted first, when sandwich can override non-working days, and how accrual, probation, LOP, and approvals behave for this tenant."
        actions={
          isPolicyEditing ? (
            <>
              <button
                type="button"
                onClick={cancelPolicyEditMode}
                disabled={isSavingPolicy}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={openPolicySaveReview}
                disabled={!policyIsDirty || isSavingPolicy}
                className="btn-primary"
              >
                {isSavingPolicy ? 'Saving...' : 'Review Changes'}
              </button>
            </>
          ) : (
            <button type="button" onClick={openPolicyEditMode} className="btn-primary">
              Edit Policy
            </button>
          )
        }
      >
        <div
          className={`space-y-6 ${isPolicyEditing ? '' : 'cursor-not-allowed opacity-75'}`}
        >
          {!isPolicyEditing ? (
            <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
              Policy values are in view mode. Select <strong>Edit Policy</strong> to make changes.
            </div>
          ) : null}

          <SectionCard
            title="First Eligible Month Accrual"
            description="Configure one-time accrual amounts for the confirmation month based on the confirmation date. Later months continue using the standard monthly accrual rate."
          >
            <div className="space-y-4">
              <div className="rounded-3xl border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-sm leading-6 text-[color:var(--text-muted)]">
                Example: <strong>1-7 = 2</strong>, <strong>8-14 = 1</strong>, <strong>15-22 = 0.5</strong>, <strong>23-month end = 0</strong>.
                The rows should stay continuous from day 1 to month end, and the server will validate the final range before saving.
              </div>

              <div className="overflow-hidden rounded-[2rem] border border-[color:var(--border)] bg-white">
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse">
                    <thead className="bg-[color:var(--surface-muted)]">
                      <tr className="text-left text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        <th className="px-5 py-4">Start day</th>
                        <th className="px-5 py-4">End day</th>
                        <th className="px-5 py-4">Accrual amount</th>
                        <th className="px-5 py-4">Status</th>
                        <th className="px-5 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {policyForm.accrualSlabs.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-5 py-8 text-sm text-[color:var(--text-muted)]"
                          >
                            No first-month slabs configured yet. Add rows only if your organization wants confirmation-month accrual to differ by confirmation date.
                          </td>
                        </tr>
                      ) : (
                        normalizeAccrualSlabs(policyForm.accrualSlabs).map((slab, index) => (
                          <tr
                            key={slab.clientId}
                            className="border-t border-[color:var(--border)]"
                          >
                            <td className="px-5 py-4 align-top">
                              <input
                                type="number"
                                min="1"
                                max="31"
                                value={slab.startDay}
                                disabled={!isPolicyEditing || isSavingPolicy}
                                onChange={(event) => {
                                  const nextValue = Number(event.target.value);
                                  setPolicyForm((current) =>
                                    current
                                      ? {
                                          ...current,
                                          accrualSlabs: normalizeAccrualSlabs(
                                            current.accrualSlabs.map((currentSlab, currentIndex) =>
                                              currentIndex === index
                                                ? {
                                                    ...currentSlab,
                                                    startDay: nextValue
                                                  }
                                                : currentSlab
                                            )
                                          )
                                        }
                                      : current
                                  );
                                }}
                                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                              />
                            </td>
                            <td className="px-5 py-4 align-top">
                              <input
                                type="number"
                                min="1"
                                max="31"
                                value={slab.endDay ?? ''}
                                placeholder="Month end"
                                disabled={!isPolicyEditing || isSavingPolicy}
                                onChange={(event) => {
                                  const nextValue = event.target.value ? Number(event.target.value) : null;
                                  setPolicyForm((current) =>
                                    current
                                      ? {
                                          ...current,
                                          accrualSlabs: normalizeAccrualSlabs(
                                            current.accrualSlabs.map((currentSlab, currentIndex) =>
                                              currentIndex === index
                                                ? {
                                                    ...currentSlab,
                                                    endDay: nextValue
                                                  }
                                                : currentSlab
                                            )
                                          )
                                        }
                                      : current
                                  );
                                }}
                                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                              />
                            </td>
                            <td className="px-5 py-4 align-top">
                              <input
                                type="number"
                                min="0"
                                max="31"
                                step="0.5"
                                value={slab.accrualAmount}
                                disabled={!isPolicyEditing || isSavingPolicy}
                                onChange={(event) => {
                                  const nextValue = Number(event.target.value);
                                  setPolicyForm((current) =>
                                    current
                                      ? {
                                          ...current,
                                          accrualSlabs: normalizeAccrualSlabs(
                                            current.accrualSlabs.map((currentSlab, currentIndex) =>
                                              currentIndex === index
                                                ? {
                                                    ...currentSlab,
                                                    accrualAmount: nextValue
                                                  }
                                                : currentSlab
                                            )
                                          )
                                        }
                                      : current
                                  );
                                }}
                                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                              />
                            </td>
                            <td className="px-5 py-4 align-top">
                              <label
                                className={`inline-flex items-center gap-3 text-sm font-medium text-slate-900 ${
                                  isPolicyEditing ? '' : 'cursor-not-allowed'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={slab.isActive}
                                  disabled={!isPolicyEditing || isSavingPolicy}
                                  onChange={(event) => {
                                    const nextValue = event.target.checked;
                                    setPolicyForm((current) =>
                                      current
                                        ? {
                                            ...current,
                                            accrualSlabs: normalizeAccrualSlabs(
                                              current.accrualSlabs.map((currentSlab, currentIndex) =>
                                                currentIndex === index
                                                  ? {
                                                      ...currentSlab,
                                                      isActive: nextValue
                                                    }
                                                  : currentSlab
                                              )
                                            )
                                          }
                                        : current
                                    );
                                  }}
                                  className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                                />
                                Active
                              </label>
                            </td>
                            <td className="px-5 py-4 text-right align-top">
                              <button
                                type="button"
                                disabled={!isPolicyEditing || isSavingPolicy}
                                onClick={() => {
                                  setPolicyForm((current) =>
                                    current
                                      ? {
                                          ...current,
                                          accrualSlabs: normalizeAccrualSlabs(
                                            current.accrualSlabs.filter(
                                              (_currentSlab, currentIndex) => currentIndex !== index
                                            )
                                          )
                                        }
                                      : current
                                  );
                                }}
                                className={`btn-secondary !rounded-full !px-4 !py-2 ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[color:var(--text-muted)]">
                  These slabs affect only the first eligible accrual month. All later months still use the paid-leaves-per-month value.
                </p>
                <button
                  type="button"
                  disabled={!isPolicyEditing || isSavingPolicy}
                  onClick={() => {
                    setPolicyForm((current) =>
                      current
                        ? {
                            ...current,
                            accrualSlabs: normalizeAccrualSlabs([
                              ...current.accrualSlabs,
                              createAccrualSlab(current.accrualSlabs)
                            ])
                          }
                        : current
                    );
                  }}
                  className={`btn-secondary ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                >
                  Add slab row
                </button>
              </div>
            </div>
          </SectionCard>

          <div className="grid gap-4 md:grid-cols-3">
            <label
              className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                isPolicyEditing ? '' : 'cursor-not-allowed'
              }`}
            >
              <FormLabel required>Accrual year start month</FormLabel>
              <select
                value={policyForm.accrualYearStartMonth}
                disabled={!isPolicyEditing || isSavingPolicy}
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          accrualYearStartMonth: Number(event.target.value)
                        }
                      : current
                  );
                }}
                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
              >
                {accrualYearMonthOptions.map((monthOption) => (
                  <option key={monthOption.value} value={monthOption.value}>
                    {monthOption.label}
                  </option>
                ))}
              </select>
            </label>
            <label
              className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                isPolicyEditing ? '' : 'cursor-not-allowed'
              }`}
            >
              <FormLabel required>Accrual year start day</FormLabel>
              <input
                type="number"
                min="1"
                max="31"
                value={policyForm.accrualYearStartDay}
                disabled={!isPolicyEditing || isSavingPolicy}
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          accrualYearStartDay: Number(event.target.value)
                        }
                      : current
                  );
                }}
                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
              />
            </label>
            <label
              className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                isPolicyEditing ? '' : 'cursor-not-allowed'
              }`}
            >
              <span className="flex items-center justify-between gap-3">
                <FormLabel required>Paid leaves per month</FormLabel>
                <PolicyHelpButton
                  config={policyFieldHelp.paidLeavesPerMonth}
                  onOpenHelp={setActiveHelp}
                />
              </span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={policyForm.paidLeavesPerMonth}
                disabled={!isPolicyEditing || isSavingPolicy}
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          paidLeavesPerMonth: Number(event.target.value)
                        }
                      : current
                  );
                }}
                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
              />
            </label>
            <label
              className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                isPolicyEditing ? '' : 'cursor-not-allowed'
              }`}
            >
              <span className="flex items-center justify-between gap-3">
                <span>Carry forward limit</span>
                <PolicyHelpButton
                  config={policyFieldHelp.carryForwardLimit}
                  onOpenHelp={setActiveHelp}
                />
              </span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={policyForm.carryForwardLimit ?? ''}
                disabled={!isPolicyEditing || isSavingPolicy || !policyForm.carryForwardEnabled}
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          carryForwardLimit: event.target.value ? Number(event.target.value) : null
                        }
                      : current
                  );
                }}
                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
              />
            </label>
            <label
              className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                isPolicyEditing ? '' : 'cursor-not-allowed'
              }`}
            >
              <span className="flex items-center justify-between gap-3">
                <span>Yearly balance cap</span>
                <PolicyHelpButton
                  config={policyFieldHelp.yearlyBalanceCap}
                  onOpenHelp={setActiveHelp}
                />
              </span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={policyForm.yearlyBalanceCap ?? ''}
                disabled={!isPolicyEditing || isSavingPolicy}
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          yearlyBalanceCap: event.target.value ? Number(event.target.value) : null
                        }
                      : current
                  );
                }}
                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
              />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <SectionCard title="Accrual & Balance">
              <div className="grid gap-3">
                {policyToggleSections.accrual.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(checked) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              [config.key]: checked
                            }
                          : current
                      );
                    }}
                    onOpenHelp={setActiveHelp}
                  />
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Probation & Eligibility">
              <div className="grid gap-3">
                {policyToggleSections.probation.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(checked) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              [config.key]: checked
                            }
                          : current
                      );
                    }}
                    onOpenHelp={setActiveHelp}
                  />
                ))}
                <label
                  className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                    isPolicyEditing ? '' : 'cursor-not-allowed'
                  }`}
                >
                  Minimum service days before leave
                  <input
                    type="number"
                    min="0"
                    value={policyForm.minimumServiceDaysBeforeLeave}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(event) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              minimumServiceDaysBeforeLeave: Number(event.target.value)
                            }
                          : current
                      );
                    }}
                    className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                  />
                </label>
              </div>
            </SectionCard>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <SectionCard title="LOP">
              <div className="grid gap-3">
                {policyToggleSections.lop.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(checked) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              [config.key]: checked
                            }
                          : current
                      );
                    }}
                    onOpenHelp={setActiveHelp}
                  />
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Date Counting">
              <div className="grid gap-3">
                <p className="text-sm text-[color:var(--text-muted)]">
                  These are the normal counting rules. The system calculates the base leave days here first.
                </p>
                {policyToggleSections.dateCounting.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(checked) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              [config.key]: checked
                            }
                          : current
                      );
                    }}
                    onOpenHelp={setActiveHelp}
                  />
                ))}
              </div>
            </SectionCard>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <SectionCard title="Sandwich Rule">
              <div className="grid gap-3">
                <p className="text-sm text-[color:var(--text-muted)]">
                  These rules apply after standard counting. If sandwich conditions are met, weekends or holidays can be added back into the final leave count.
                </p>
                {policyToggleSections.sandwich.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(checked) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              [config.key]: checked
                            }
                          : current
                      );
                    }}
                    onOpenHelp={setActiveHelp}
                  />
                ))}
                <label
                  className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                    isPolicyEditing ? '' : 'cursor-not-allowed'
                  }`}
                >
                  Skip sandwich if applied at least this many days in advance
                  <input
                    type="number"
                    min="0"
                    value={policyForm.sandwichAdvanceNoticeExemptionDays}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(event) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              sandwichAdvanceNoticeExemptionDays: Number(event.target.value)
                            }
                          : current
                      );
                    }}
                className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
              />
                  <span className="text-xs text-[color:var(--text-muted)]">
                    Example: 15 means requests submitted 15 or more days before the leave start date will skip sandwich and use normal date counting only.
                  </span>
            </label>
                <label
                  className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                    isPolicyEditing ? '' : 'cursor-not-allowed'
                  }`}
                >
                  Sandwich mode
                  <select
                    value={policyForm.sandwichMode}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(event) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              sandwichMode: event.target.value as LeavePolicy['sandwichMode']
                            }
                          : current
                      );
                    }}
                    className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                  >
                    <option value="warning_only">Warning only</option>
                    <option value="count_as_leave">Count as leave</option>
                  </select>
                  <span className="text-xs text-[color:var(--text-muted)]">
                    Choose whether sandwich days should only warn the user or actually increase the leave days counted.
                  </span>
                </label>
              </div>
            </SectionCard>

            <SectionCard title="Approval Flow">
              <div className="grid gap-3">
                <label
                  className={`grid gap-2 text-sm text-[color:var(--text-muted)] ${
                    isPolicyEditing ? '' : 'cursor-not-allowed'
                  }`}
                >
                  Approval mode
                  <select
                    value={policyForm.approvalMode}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(event) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              approvalMode: event.target.value as LeavePolicy['approvalMode']
                            }
                          : current
                      );
                    }}
                    className={`control-input ${isPolicyEditing ? '' : 'cursor-not-allowed'}`}
                  >
                    <option value="manager_only">Manager only</option>
                    <option value="hr_only">HR only</option>
                    <option value="manager_then_hr">Manager then HR</option>
                    <option value="manager_and_hr_parallel">Manager and HR parallel</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Final approval authority
                  <select
                    value={policyForm.finalApprovalAuthority}
                    disabled={!isPolicyEditing || isSavingPolicy}
                    onChange={(event) => {
                      setPolicyForm((current) =>
                        current
                          ? {
                              ...current,
                              finalApprovalAuthority: event.target.value
                            }
                          : current
                      );
                    }}
                    className="control-input"
                  >
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                    <option value="both">Both</option>
                  </select>
                </label>
              </div>
            </SectionCard>
          </div>
        </div>
      </SectionCard>

      {isPolicyConfirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm">
          <div className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] border border-white/60 bg-[linear-gradient(160deg,rgba(255,255,255,0.98),rgba(240,247,246,0.98))] shadow-[0_32px_80px_rgba(15,23,42,0.18)]">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,var(--brand),#14b8a6)]" />
            <div className="p-7 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="section-label">Review policy changes</p>
                  <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Confirm leave policy updates
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    Review the fields that changed before we save them.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close policy review"
                  onClick={() => {
                    setIsPolicyConfirmOpen(false);
                  }}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                    <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <div className="mt-6 max-h-[50vh] space-y-3 overflow-y-auto pr-1">
                {policyChangeList.length === 0 ? (
                  <div className="rounded-3xl border border-[color:var(--border)] bg-white p-5 text-sm text-[color:var(--text-muted)]">
                    No changes detected.
                  </div>
                ) : (
                  policyChangeList.map((change) => (
                    <div
                      key={change.label}
                      className="rounded-3xl border border-[color:var(--border)] bg-white p-5"
                    >
                      <p className="text-sm font-semibold text-slate-900">{change.label}</p>
                      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
                        <div className="rounded-2xl bg-[color:var(--surface-muted)] px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                            Before
                          </p>
                          <p className="mt-2 text-sm font-medium text-slate-900">{change.before}</p>
                        </div>
                        <div className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          →
                        </div>
                        <div className="rounded-2xl bg-[color:var(--brand-soft)] px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--brand-deep)]">
                            After
                          </p>
                          <p className="mt-2 text-sm font-medium text-slate-900">{change.after}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border)] pt-5">
                <p className="text-sm text-[color:var(--text-muted)]">
                  Saving will apply exactly the changes listed above.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPolicyConfirmOpen(false);
                    }}
                    className="btn-secondary"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={confirmPolicySave}
                    disabled={isSavingPolicy}
                    className="btn-primary"
                  >
                    {isSavingPolicy ? 'Saving...' : 'Confirm Save'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <SectionCard
        label="Balance Buckets"
        title="Manage leave buckets"
        description="Buckets define where leave balance is credited, whether it carries forward, and which pool a leave type consumes when approved."
        actions={
          <button type="button" onClick={openCreateBucketDrawer} className="btn-primary">
            Add bucket
          </button>
        }
      >
        <div className="space-y-6">
          <div className="overflow-hidden rounded-[2rem] border border-[color:var(--border)] bg-white">
            {buckets.length === 0 ? (
              <div className="px-6 py-12 text-sm text-[color:var(--text-muted)]">
                No leave buckets have been created yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[72rem] w-full border-collapse">
                  <thead className="bg-[color:var(--surface-muted)]">
                    <tr className="text-left text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      <th className="px-6 py-4">Bucket</th>
                      <th className="px-6 py-4">Frequency</th>
                      <th className="px-6 py-4">Timing</th>
                      <th className="px-6 py-4">Credit</th>
                      <th className="px-6 py-4">Carry forward</th>
                      <th className="px-6 py-4">Cap</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buckets.map((bucket) => (
                      <tr
                        key={bucket.id}
                        className="border-t border-[color:var(--border)] transition hover:bg-[color:var(--surface-muted)]/60"
                      >
                        <td className="px-6 py-5 align-top">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-slate-900">{bucket.name}</p>
                              <span className="inline-flex rounded-full bg-[color:var(--surface-muted)] px-3 py-1 text-xs font-semibold tracking-[0.08em] text-[color:var(--brand-deep)]">
                                {bucket.code}
                              </span>
                              {bucket.isDefault ? (
                                <span className="status-pill-neutral">default</span>
                              ) : null}
                            </div>
                            <p className="text-sm text-[color:var(--text-muted)]">{bucket.status}</p>
                          </div>
                        </td>
                        <td className="px-6 py-5 align-top text-sm text-slate-700">
                          {bucket.creditFrequency}
                        </td>
                        <td className="px-6 py-5 align-top text-sm text-slate-700">
                          {bucket.creditTiming === 'period_start' ? 'Period start' : 'Period end'}
                        </td>
                        <td className="px-6 py-5 align-top text-sm text-slate-700">
                          {bucket.creditCount}
                        </td>
                        <td className="px-6 py-5 align-top text-sm text-slate-700">
                          {bucket.carryForwardEnabled
                            ? bucket.carryForwardLimit === null
                              ? 'Enabled (no limit)'
                              : `Enabled (${String(bucket.carryForwardLimit)} max)`
                            : 'Disabled'}
                        </td>
                        <td className="px-6 py-5 align-top text-sm text-slate-700">
                          {bucket.yearlyBalanceCap ?? 'Not set'}
                        </td>
                        <td className="px-6 py-5 text-right align-top">
                          {!bucket.isDefault ? (
                            <button
                              type="button"
                              onClick={() => makeBucketDefault(bucket)}
                              disabled={isSettingDefaultBucketId !== null}
                              className="btn-secondary !mr-2 !rounded-full !px-4 !py-2"
                            >
                              {isSettingDefaultBucketId === bucket.id ? 'Setting...' : 'Make default'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              startEditBucket(bucket);
                            }}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        label="Leave Types"
        title="Manage leave types"
        description="Leave types define the categories future leave requests can use, including whether a type is paid and whether it consumes leave balance."
        actions={
          <button type="button" onClick={openCreateTypeDrawer} className="btn-primary">
            Add leave type
          </button>
        }
      >
        <div className="space-y-6">
          {seedLeaveTypes.length > 0 ? (
            <div className="surface-muted p-4">
              <p className="text-sm font-semibold text-slate-900">Seed suggestions</p>
              <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                Start quickly with the common leave types below, then save and customize them for this tenant.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {seedLeaveTypes.map((seedType) => (
                  <button
                    key={seedType.id}
                    type="button"
                    onClick={() => {
                      applySeedType(seedType);
                    }}
                    className="btn-secondary !rounded-full !px-4 !py-2"
                  >
                    Use {seedType.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-[2rem] border border-[color:var(--border)] bg-white">
            {leaveTypes.length === 0 ? (
              <div className="px-6 py-12 text-sm text-[color:var(--text-muted)]">
                No leave types have been created yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[72rem] w-full border-collapse">
                  <thead className="bg-[color:var(--surface-muted)]">
                    <tr className="text-left text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      <th className="px-6 py-4">Name</th>
                      <th className="px-6 py-4">Code</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Paid</th>
                      <th className="px-6 py-4">Balance</th>
                      <th className="px-6 py-4">Bucket</th>
                      <th className="px-6 py-4">Color</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveTypes.map((leaveType) => (
                      <tr
                        key={leaveType.id}
                        className="border-t border-[color:var(--border)] transition hover:bg-[color:var(--surface-muted)]/60"
                      >
                        <td className="px-6 py-5 align-top">
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-900">{leaveType.name}</p>
                            <p className="text-sm leading-6 text-[color:var(--text-muted)]">
                              {leaveType.description || 'No description provided'}
                            </p>
                          </div>
                        </td>
                        <td className="px-6 py-5 align-top">
                          <span className="inline-flex rounded-full bg-[color:var(--surface-muted)] px-3 py-1 text-sm font-semibold tracking-[0.08em] text-[color:var(--brand-deep)]">
                            {leaveType.code}
                          </span>
                        </td>
                        <td className="px-6 py-5 align-top">
                          <span
                            className={
                              leaveType.status === 'active'
                                ? 'status-pill-success'
                                : 'status-pill-neutral'
                            }
                          >
                            {leaveType.status}
                          </span>
                        </td>
                        <td className="px-6 py-5 align-top">
                          <span className="text-sm font-medium text-slate-900">
                            {leaveType.isPaid ? 'Paid' : 'Unpaid'}
                          </span>
                        </td>
                        <td className="px-6 py-5 align-top">
                          <span className="text-sm text-slate-700">
                            {leaveType.countsTowardBalance
                              ? 'Consumes balance'
                              : 'Does not consume balance'}
                          </span>
                        </td>
                        <td className="px-6 py-5 align-top">
                          <span className="text-sm text-slate-700">
                            {leaveType.bucketId
                              ? bucketById.get(leaveType.bucketId)?.code ??
                                bucketById.get(leaveType.bucketId)?.name ??
                                'Mapped'
                              : 'Not required'}
                          </span>
                        </td>
                        <td className="px-6 py-5 align-top">
                          <div className="flex items-center gap-3">
                            <span
                              className="h-4 w-4 rounded-full border border-[color:var(--border)]"
                              style={{
                                backgroundColor: leaveType.defaultColor ?? '#0b6e69'
                              }}
                            />
                            <span className="text-sm font-medium text-[color:var(--text-muted)]">
                              {leaveType.defaultColor ?? '—'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-5 text-right align-top">
                          <button
                            type="button"
                            onClick={() => {
                              startEditType(leaveType);
                            }}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </SectionCard>

      {isTypeDrawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close leave type drawer"
            onClick={closeTypeDrawer}
            className="absolute inset-0 z-0 cursor-default"
          />
          <aside
            role="dialog"
            aria-modal="true"
            className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[color:var(--border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.99),rgba(244,247,250,0.98))] shadow-[0_24px_80px_rgba(15,23,42,0.22)]"
          >
            <div className="border-b border-[color:var(--border)] px-6 py-5 sm:px-8">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="section-label">Leave Types</p>
                  <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    {editingTypeId ? 'Edit leave type' : 'Create leave type'}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    Update the selected leave type here. The list will refresh only after the server
                    confirms the save.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close leave type drawer"
                  onClick={closeTypeDrawer}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                    <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
              <div className="space-y-5">
                {drawerError ? <p className="feedback-error">{drawerError}</p> : null}

                <div className="grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Name</FormLabel>
                    <input
                      value={typeForm.name}
                      onChange={(event) => {
                        setTypeForm((current) => ({ ...current, name: event.target.value }));
                      }}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Code</FormLabel>
                    <input
                      value={typeForm.code}
                      onChange={(event) => {
                        setTypeForm((current) => ({ ...current, code: event.target.value }));
                      }}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Description
                    <textarea
                      value={typeForm.description}
                      onChange={(event) => {
                        setTypeForm((current) => ({
                          ...current,
                          description: event.target.value
                        }));
                      }}
                      className="control-textarea min-h-28"
                    />
                  </label>

                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Status
                      <select
                        value={typeForm.status}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            status: event.target.value as LeaveTypeFormState['status']
                          }));
                        }}
                        className="control-input"
                      >
                        <option value="active">Active</option>
                        <option value="archived">Archived</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required={typeForm.isPaid && typeForm.countsTowardBalance}>
                        Leave bucket
                      </FormLabel>
                      <select
                        value={typeForm.bucketId}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            bucketId: event.target.value
                          }));
                        }}
                        className="control-input"
                      >
                        <option value="">
                          {typeForm.isPaid && typeForm.countsTowardBalance
                            ? 'Select leave bucket'
                            : 'No bucket required'}
                        </option>
                        {buckets
                          .filter((bucket) => bucket.status === 'active')
                          .map((bucket) => (
                            <option key={bucket.id} value={bucket.id}>
                              {bucket.name} ({bucket.code})
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Default color
                      <input
                        type="color"
                        value={typeForm.defaultColor}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            defaultColor: event.target.value
                          }));
                        }}
                        className="h-11 w-full rounded-2xl border border-[color:var(--border)] bg-white px-3"
                      />
                    </label>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Yearly allocated days
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={typeForm.yearlyAllocatedDays ?? ''}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            yearlyAllocatedDays: parseNullableDecimalInput(event.target.value)
                          }));
                        }}
                        className="control-input"
                        placeholder="Example: 12"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Minimum days per request
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={typeForm.minDaysPerRequest ?? ''}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            minDaysPerRequest: parseNullableDecimalInput(event.target.value)
                          }));
                        }}
                        className="control-input"
                        placeholder="Example: 1"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Maximum days per request
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={typeForm.maxDaysPerRequest ?? ''}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            maxDaysPerRequest: parseNullableDecimalInput(event.target.value)
                          }));
                        }}
                        className="control-input"
                        placeholder="Example: 3"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Minimum advance notice days
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={typeForm.minimumAdvanceNoticeDays ?? ''}
                        onChange={(event) => {
                          setTypeForm((current) => ({
                            ...current,
                            minimumAdvanceNoticeDays: parseNullableIntegerInput(event.target.value)
                          }));
                        }}
                        className="control-input"
                        placeholder="Example: 3"
                      />
                    </label>
                  </div>

                  <div className="grid gap-3 rounded-3xl border border-[color:var(--border)] bg-white p-4">
                    {[
                      ['isPaid', 'Paid leave type'],
                      ['countsTowardBalance', 'Counts toward leave balance']
                    ].map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-3 text-sm font-medium text-slate-900"
                      >
                        <input
                          type="checkbox"
                          checked={typeForm[key as keyof LeaveTypeFormState] as boolean}
                          onChange={(event) => {
                            setTypeForm((current) => ({
                              ...current,
                              [key]: event.target.checked
                            }));
                          }}
                          className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-[color:var(--border)] bg-white px-6 py-5 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[color:var(--text-muted)]">
                  Changes apply only after the server accepts the update.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={closeTypeDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveLeaveType}
                    disabled={isSavingLeaveType}
                    className="btn-primary"
                  >
                    {isSavingLeaveType
                      ? 'Saving...'
                      : editingTypeId
                        ? 'Update type'
                        : 'Create type'}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {isBucketDrawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close leave bucket drawer"
            onClick={closeBucketDrawer}
            className="absolute inset-0 z-0 cursor-default"
          />
          <aside
            role="dialog"
            aria-modal="true"
            className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[color:var(--border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.99),rgba(244,247,250,0.98))] shadow-[0_24px_80px_rgba(15,23,42,0.22)]"
          >
            <div className="border-b border-[color:var(--border)] px-6 py-5 sm:px-8">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="section-label">Leave Buckets</p>
                  <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    {editingBucketId ? 'Edit leave bucket' : 'Create leave bucket'}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    Buckets define how leave is credited, capped, and carried forward before leave
                    types consume the balance.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close leave bucket drawer"
                  onClick={closeBucketDrawer}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                    <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
              <div className="space-y-5">
                {bucketDrawerError ? <p className="feedback-error">{bucketDrawerError}</p> : null}

                <div className="grid gap-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Name</FormLabel>
                      <input
                        value={bucketForm.name}
                        onChange={(event) => {
                          setBucketForm((current) => ({ ...current, name: event.target.value }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Code</FormLabel>
                      <input
                        value={bucketForm.code}
                        onChange={(event) => {
                          setBucketForm((current) => ({ ...current, code: event.target.value }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Status
                      <select
                        value={bucketForm.status}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            status: event.target.value as LeaveBucketFormState['status']
                          }));
                        }}
                        className="control-input"
                      >
                        <option value="active">Active</option>
                        <option value="archived">Archived</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Credit frequency
                      <select
                        value={bucketForm.creditFrequency}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            creditFrequency: event.target
                              .value as LeaveBucketFormState['creditFrequency']
                          }));
                        }}
                        className="control-input"
                      >
                        <option value="none">None</option>
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Credit timing
                      <select
                        value={bucketForm.creditTiming}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            creditTiming: event.target.value as LeaveBucketFormState['creditTiming']
                          }));
                        }}
                        className="control-input"
                      >
                        <option value="period_start">Period start</option>
                        <option value="period_end">Period end</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Credit count
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={bucketForm.creditCount}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            creditCount: Number(event.target.value)
                          }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Carry forward limit
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={bucketForm.carryForwardLimit ?? ''}
                        disabled={!bucketForm.carryForwardEnabled}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            carryForwardLimit: parseNullableDecimalInput(event.target.value)
                          }));
                        }}
                        className="control-input"
                        placeholder="Optional"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Yearly balance cap
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={bucketForm.yearlyBalanceCap ?? ''}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            yearlyBalanceCap: parseNullableDecimalInput(event.target.value)
                          }));
                        }}
                        className="control-input"
                        placeholder="Optional"
                      />
                    </label>
                  </div>

                  <div className="grid gap-3 rounded-3xl border border-[color:var(--border)] bg-white p-4">
                    <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
                      <input
                        type="checkbox"
                        checked={bucketForm.carryForwardEnabled}
                        onChange={(event) => {
                          setBucketForm((current) => ({
                            ...current,
                            carryForwardEnabled: event.target.checked,
                            carryForwardLimit: event.target.checked
                              ? current.carryForwardLimit
                              : null
                          }));
                        }}
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Carry forward enabled
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-[color:var(--border)] bg-white px-6 py-5 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[color:var(--text-muted)]">
                  Changes apply only after the server accepts the update.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={closeBucketDrawer} className="btn-secondary">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveLeaveBucket}
                    disabled={isSavingBucket}
                    className="btn-primary"
                  >
                    {isSavingBucket
                      ? 'Saving...'
                      : editingBucketId
                        ? 'Update bucket'
                        : 'Create bucket'}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {activeHelp ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm">
          <div className="relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-white/60 bg-[linear-gradient(160deg,rgba(255,255,255,0.98),rgba(240,247,246,0.98))] shadow-[0_32px_80px_rgba(15,23,42,0.18)]">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,var(--brand),#14b8a6)]" />
            <div className="p-7 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="section-label">Policy Help</p>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[color:var(--surface-muted)] text-sm font-semibold tracking-[0.12em] text-[color:var(--brand-deep)]">
                      {activeHelp.badge}
                    </span>
                    <h3 className="text-2xl font-semibold tracking-tight text-slate-900">
                      {activeHelp.label}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close help popup"
                  onClick={() => {
                    setActiveHelp(null);
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                    <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <div className="mt-6 space-y-5">
                <div className="rounded-3xl border border-[color:var(--border)] bg-white/90 p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--brand-deep)]">
                    What this setting does
                  </p>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    {activeHelp.description}
                  </p>
                </div>

                <div className="rounded-3xl bg-[color:var(--surface-muted)] p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--brand-deep)]">
                    Example
                  </p>
                  <p className="mt-3 text-sm leading-7 text-slate-700">{activeHelp.example}</p>
                </div>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close help popup"
            onClick={() => {
              setActiveHelp(null);
            }}
            className="absolute inset-0 -z-10"
          />
        </div>
      ) : null}
    </div>
  );
}
