'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  FormLabel,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';

type LeavePolicy = {
  tenantId: string;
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
  finalApprovalAuthority: string;
};

type LeaveType = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'archived';
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  isSeed?: boolean;
};

type LeaveSettingsResponse = {
  policy: LeavePolicy;
  leaveTypes: LeaveType[];
  seedLeaveTypes: LeaveType[];
};

type LeaveSettingsManagerProps = {
  initialData?: LeaveSettingsResponse;
};

type LeaveTypeFormState = {
  name: string;
  code: string;
  description: string;
  status: 'active' | 'archived';
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string;
};

const DEFAULT_TYPE_FORM_STATE: LeaveTypeFormState = {
  name: '',
  code: '',
  description: '',
  status: 'active',
  isPaid: true,
  countsTowardBalance: true,
  defaultColor: '#0b6e69'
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
      description: 'Normal leave day calculation skips weekends unless another rule like sandwich changes the count.',
      example:
        'Example: a Friday-to-Monday leave request counts as 2 days, because Saturday and Sunday are skipped in the standard count.',
      badge: 'WE'
    },
    {
      key: 'excludeHolidays',
      label: 'Exclude holidays from standard count',
      description: 'Tenant and department holidays are not counted as leave days in standard calculation.',
      example:
        'Example: if Monday is a company holiday, a Sunday-to-Tuesday leave request counts only the working leave days around that holiday.',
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
      description: 'Turns on sandwich logic for leave spanning non-working days between working days.',
      example:
        'Example: if someone takes Friday and Monday off around a weekend, the policy can flag or count the weekend as part of the leave span.',
      badge: 'SW'
    },
    {
      key: 'sandwichAppliesToWeekends',
      label: 'Apply sandwich rule to weekends',
      description: 'Weekend days inside a sandwich pattern are included by the sandwich policy.',
      example:
        'Example: with this on, Saturday and Sunday inside a Friday-to-Monday sandwich can be treated as part of the leave impact.',
      badge: 'WK'
    },
    {
      key: 'sandwichAppliesToHolidays',
      label: 'Apply sandwich rule to holidays',
      description: 'Holiday dates inside a sandwich pattern are also considered by the sandwich policy.',
      example:
        'Example: if a public holiday falls between two leave days, the holiday can also be included by the sandwich logic when this rule is enabled.',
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
  onChange,
  onOpenHelp
}: {
  config: PolicyToggleConfig;
  checked: boolean;
  onChange: (checked: boolean) => void;
  onOpenHelp: (config: PolicyHelpConfig) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-4 text-left">
      <input
        type="checkbox"
        checked={checked}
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
  const [policyForm, setPolicyForm] = useState<LeavePolicy | null>(initialData?.policy ?? null);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>(initialData?.leaveTypes ?? []);
  const [seedLeaveTypes, setSeedLeaveTypes] = useState<LeaveType[]>(initialData?.seedLeaveTypes ?? []);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeForm, setTypeForm] = useState<LeaveTypeFormState>(DEFAULT_TYPE_FORM_STATE);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeHelp, setActiveHelp] = useState<PolicyHelpConfig | null>(null);
  const [pending, startTransition] = useTransition();

  const loadSettings = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<LeaveSettingsResponse>('/api/tenant/leave-settings');
        setPolicyForm(response.policy);
        setLeaveTypes(response.leaveTypes);
        setSeedLeaveTypes(response.seedLeaveTypes);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load leave settings'
        );
      }
    });
  };

  useEffect(() => {
    if (!initialData) {
      loadSettings();
    }
  }, [initialData]);

  const stats = useMemo(() => {
    const activeTypes = leaveTypes.filter((leaveType) => leaveType.status === 'active').length;
    const paidTypes = leaveTypes.filter((leaveType) => leaveType.isPaid).length;

    return {
      activeTypes,
      paidTypes
    };
  }, [leaveTypes]);

  const resetTypeForm = () => {
    setEditingTypeId(null);
    setTypeForm(DEFAULT_TYPE_FORM_STATE);
  };

  const startEditType = (leaveType: LeaveType) => {
    setEditingTypeId(leaveType.id);
    setTypeForm({
      name: leaveType.name,
      code: leaveType.code,
      description: leaveType.description ?? '',
      status: leaveType.status,
      isPaid: leaveType.isPaid,
      countsTowardBalance: leaveType.countsTowardBalance,
      defaultColor: leaveType.defaultColor ?? '#0b6e69'
    });
  };

  const applySeedType = (seedType: LeaveType) => {
    setEditingTypeId(null);
    setTypeForm({
      name: seedType.name,
      code: seedType.code,
      description: seedType.description ?? '',
      status: seedType.status,
      isPaid: seedType.isPaid,
      countsTowardBalance: seedType.countsTowardBalance,
      defaultColor: seedType.defaultColor ?? '#0b6e69'
    });
  };

  const savePolicy = () => {
    if (!policyForm) {
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ policy: LeavePolicy }>(
          '/api/tenant/leave-settings/policy',
          {
            method: 'PUT',
            body: JSON.stringify(policyForm)
          }
        );

        setPolicyForm(response.policy);
        setStatusMessage('Leave policy saved.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save leave policy');
      }
    });
  };

  const saveLeaveType = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        if (editingTypeId) {
          await requestJson(`/api/tenant/leave-settings/types/${editingTypeId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              ...typeForm,
              description: typeForm.description || null,
              defaultColor: typeForm.defaultColor || null
            })
          });
          setStatusMessage('Leave type updated.');
        } else {
          await requestJson('/api/tenant/leave-settings/types', {
            method: 'POST',
            body: JSON.stringify({
              ...typeForm,
              description: typeForm.description || null,
              defaultColor: typeForm.defaultColor || null
            })
          });
          setStatusMessage('Leave type created.');
        }

        resetTypeForm();
        loadSettings();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save leave type');
      }
    });
  };

  if (!policyForm) {
    return (
      <SectionCard
        title="Leave settings"
        description="The leave policy workspace is loading the current tenant rules."
      >
        <p className="text-sm text-[color:var(--text-muted)]">Loading leave settings...</p>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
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
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        label="Policy Rules"
        title="Leave policy"
        description="These rules define how accrual, probation, LOP, sandwich logic, and approvals should behave for this tenant."
        actions={
          <button type="button" onClick={savePolicy} disabled={pending} className="btn-primary">
            {pending ? 'Saving...' : 'Save Policy'}
          </button>
        }
      >
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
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
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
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
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          carryForwardLimit: event.target.value
                            ? Number(event.target.value)
                            : null
                        }
                      : current
                  );
                }}
                className="control-input"
                disabled={!policyForm.carryForwardEnabled}
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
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
                onChange={(event) => {
                  setPolicyForm((current) =>
                    current
                      ? {
                          ...current,
                          yearlyBalanceCap: event.target.value
                            ? Number(event.target.value)
                            : null
                        }
                      : current
                  );
                }}
                className="control-input"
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
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Minimum service days before leave
                  <input
                    type="number"
                    min="0"
                    value={policyForm.minimumServiceDaysBeforeLeave}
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
                    className="control-input"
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
                {policyToggleSections.dateCounting.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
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
                {policyToggleSections.sandwich.map((config) => (
                  <PolicyToggleRow
                    key={config.key}
                    config={config}
                    checked={policyForm[config.key]}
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
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Exemption days when applied in advance
                  <input
                    type="number"
                    min="0"
                    value={policyForm.sandwichAdvanceNoticeExemptionDays}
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
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Sandwich mode
                  <select
                    value={policyForm.sandwichMode}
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
                    className="control-input"
                  >
                    <option value="warning_only">Warning only</option>
                    <option value="count_as_leave">Count as leave</option>
                  </select>
                </label>
              </div>
            </SectionCard>

            <SectionCard title="Approval Flow">
              <div className="grid gap-3">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Approval mode
                  <select
                    value={policyForm.approvalMode}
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
                    className="control-input"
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

      <SectionCard
        label="Leave Types"
        title="Manage leave types"
        description="Leave types define the categories future leave requests can use, including whether a type is paid and whether it consumes leave balance."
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

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="grid gap-4">
              {leaveTypes.length === 0 ? (
                <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
                  No leave types have been created yet.
                </div>
              ) : (
                leaveTypes.map((leaveType) => (
                  <article key={leaveType.id} className="surface-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h3 className="text-lg font-semibold text-slate-900">
                            {leaveType.name}
                          </h3>
                          <span
                            className={
                              leaveType.status === 'active'
                                ? 'status-pill-success'
                                : 'status-pill-neutral'
                            }
                          >
                            {leaveType.status}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                          Code: {leaveType.code} | {leaveType.isPaid ? 'Paid' : 'Unpaid'} |{' '}
                          {leaveType.countsTowardBalance
                            ? 'Consumes balance'
                            : 'Does not consume balance'}
                        </p>
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                          {leaveType.description || 'No description provided'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          startEditType(leaveType);
                        }}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Edit
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>

            <div className="surface-panel p-5">
              <p className="section-label">Type editor</p>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                {editingTypeId ? 'Update leave type' : 'Create leave type'}
              </h3>
              <div className="mt-6 grid gap-4">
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
                    className="control-textarea"
                  />
                </label>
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
                <div className="grid gap-3">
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
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={saveLeaveType}
                    disabled={pending}
                    className="btn-primary"
                  >
                    {pending ? 'Saving...' : editingTypeId ? 'Update type' : 'Create type'}
                  </button>
                  <button type="button" onClick={resetTypeForm} className="btn-secondary">
                    Reset
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>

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
