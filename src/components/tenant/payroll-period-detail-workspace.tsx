'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { formatDisplayDateTime } from '@/shared/config/date-display';
import {
  getPayrollPeriodJourney,
  getPayrollPeriodNextAction,
  getPayrollPeriodProgress,
  getPayrollPeriodStatusLabel,
  getPayrollRunStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

type FrozenAttendanceSummary = {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  monthDays: number;
  workingDays: number;
  offDays: number;
  payableDays: number;
  lopDays: number;
  paidLeaveDays: number;
  presentDays: number;
  absentDays: number;
  holidayDays: number;
  notes: string;
};

type PayrollPeriodDetail = {
  period: {
    id: string;
    periodLabel: string;
    startDate: string;
    endDate: string;
    status: string;
    attendanceFrozenAt: string | null;
    variableInputFrozenAt: string | null;
    finalizedAt: string | null;
  };
  runs: Array<{
    id: string;
    status: string;
    runType: string;
    createdAt: string;
    employeeCount: number;
  }>;
  inputs: Array<{
    id: string;
    employeeId: string;
    employeeName: string | null;
    employeeCode: string | null;
    inputType: string;
    amountOrValue: number;
    notes: string | null;
    monthDays?: number | null;
    offDays?: number | null;
    attendanceSummary?: FrozenAttendanceSummary | null;
  }>;
  payslipCount: number;
  variableComponentsByEmployee: Record<
    string,
    Array<{
      componentId: string;
      code: string;
      name: string;
      componentType: 'earning' | 'deduction';
    }>
  >;
};

type EmployeeOption = {
  id: string;
  displayName: string;
};

type AdjustmentDirection = 'earning' | 'deduction';
type FreezeSortField =
  | 'employeeName'
  | 'employeeCode'
  | 'monthDays'
  | 'workingDays'
  | 'offDays'
  | 'presentDays'
  | 'paidLeaveDays'
  | 'lopDays'
  | 'absentDays'
  | 'holidayDays'
  | 'payableDays';
type InputSortField = 'employeeName' | 'employeeCode' | 'inputType' | 'direction' | 'amountOrValue';
type RunSortField = 'createdAt' | 'status' | 'employeeCount';
type PayrollPeriodTab = 'journey' | 'adjustments' | 'attendance' | 'captured-inputs' | 'preview';
const PAGE_SIZE = 10;

const formatInputTypeLabel = (value: string) =>
  value
    .split('_')
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join(' ');

const buildAttendanceHref = (employeeId: string, startDate: string, endDate: string) => {
  const query = new URLSearchParams({
    fromDate: startDate.slice(0, 10),
    toDate: endDate.slice(0, 10),
    employeeId
  });
  return `/app/attendance?${query.toString()}`;
};

const getInputDirection = (amount: number): AdjustmentDirection => (amount < 0 ? 'deduction' : 'earning');

const compareText = (left: string, right: string) => left.localeCompare(right, undefined, { sensitivity: 'base' });

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    headers,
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

const getEnabledPayrollTabs = (status: string): PayrollPeriodTab[] => {
  switch (status) {
    case 'open':
      return ['attendance'];
    case 'attendance_frozen':
    case 'input_frozen':
      return ['adjustments', 'attendance', 'captured-inputs'];
    case 'draft_calculated':
    case 'reviewed':
    case 'approved':
    case 'finalized':
      return ['adjustments', 'attendance', 'captured-inputs', 'preview'];
    default:
      return [];
  }
};

const getPreferredPayrollTab = (status: string): PayrollPeriodTab => {
  switch (status) {
    case 'open':
      return 'attendance';
    case 'attendance_frozen':
    case 'input_frozen':
      return 'adjustments';
    case 'draft_calculated':
    case 'reviewed':
    case 'approved':
    case 'finalized':
      return 'preview';
    default:
      return 'attendance';
  }
};

export function PayrollPeriodDetailWorkspace({
  periodId,
  initialData,
  employeeOptions
}: {
  periodId: string;
  initialData: PayrollPeriodDetail;
  employeeOptions: EmployeeOption[];
}) {
  const router = useRouter();
  const [data, setData] = useState(initialData);
  const [employeeId, setEmployeeId] = useState(employeeOptions[0]?.id ?? '');
  const [inputType, setInputType] = useState('bonus');
  const [inputDirection, setInputDirection] = useState<AdjustmentDirection>('earning');
  const [amountOrValue, setAmountOrValue] = useState('');
  const [notes, setNotes] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showFreezeTable, setShowFreezeTable] = useState(true);
  const [pendingAction, setPendingAction] = useState<
    'freeze-attendance' | 'freeze-inputs' | 'run' | 'approve' | 'restore' | 'delete' | null
  >(null);
  const [pending, startTransition] = useTransition();
  const [freezeSearch, setFreezeSearch] = useState('');
  const [freezeLopFilter, setFreezeLopFilter] = useState<'all' | 'high_lop' | 'clear'>('all');
  const [freezeSortField, setFreezeSortField] = useState<FreezeSortField>('employeeName');
  const [freezeSortDirection, setFreezeSortDirection] = useState<'asc' | 'desc'>('asc');
  const [freezePage, setFreezePage] = useState(1);
  const [inputSearch, setInputSearch] = useState('');
  const [inputDirectionFilter, setInputDirectionFilter] = useState<'all' | 'earning' | 'deduction'>('all');
  const [inputSortField, setInputSortField] = useState<InputSortField>('employeeName');
  const [inputSortDirection, setInputSortDirection] = useState<'asc' | 'desc'>('asc');
  const [inputPage, setInputPage] = useState(1);
  const [runSearch, setRunSearch] = useState('');
  const [runStatusFilter, setRunStatusFilter] = useState('all');
  const [runSortField, setRunSortField] = useState<RunSortField>('createdAt');
  const [runSortDirection, setRunSortDirection] = useState<'asc' | 'desc'>('desc');
  const [runPage, setRunPage] = useState(1);
  const [activeTab, setActiveTab] = useState<PayrollPeriodTab>(
    getPreferredPayrollTab(initialData.period.status)
  );

  const availableAdjustmentCodes = useMemo(
    () =>
      (data.variableComponentsByEmployee[employeeId] ?? []).filter(
        (component) => component.componentType === inputDirection
      ),
    [data.variableComponentsByEmployee, employeeId, inputDirection]
  );

  useEffect(() => {
    if (availableAdjustmentCodes.length === 0) {
      if (inputType === 'bonus') {
        return;
      }

      const currentMatchesFallback = availableAdjustmentCodes.some(
        (component) => component.code === inputType
      );
      if (!currentMatchesFallback) {
        setInputType('bonus');
      }
      return;
    }

    const currentMatches = availableAdjustmentCodes.some(
      (component) => component.code === inputType
    );

    if (!currentMatches) {
      setInputType(availableAdjustmentCodes[0]?.code ?? 'bonus');
    }
  }, [availableAdjustmentCodes, inputType]);

  const frozenAttendanceInputs = data.inputs.filter((input) => input.inputType === 'attendance_summary');
  const manualInputs = data.inputs.filter((input) => input.inputType !== 'attendance_summary');
  const lopWarningInputs = frozenAttendanceInputs.filter((input) => {
    const summary = input.attendanceSummary ?? parseFrozenAttendance(input.notes);
    return (summary?.lopDays ?? 0) >= 0.5;
  });
  const runStatusOptions = Array.from(new Set(data.runs.map((run) => run.status))).sort(compareText);
  const enabledTabs = useMemo(
    () => new Set(getEnabledPayrollTabs(data.period.status)),
    [data.period.status]
  );
  const preferredTab = useMemo(
    () => getPreferredPayrollTab(data.period.status),
    [data.period.status]
  );

  useEffect(() => {
    if (enabledTabs.has(activeTab)) {
      return;
    }

    if (enabledTabs.has(preferredTab)) {
      setActiveTab(preferredTab);
      return;
    }

    const [firstEnabledTab] = Array.from(enabledTabs);
    setActiveTab(firstEnabledTab ?? 'attendance');
  }, [activeTab, enabledTabs, preferredTab]);

  const load = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<PayrollPeriodDetail>(`/api/tenant/payroll/periods/${periodId}`);
        setData(response);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load payroll period');
      }
    });
  };

  const runAction = (path: string, successMessage: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson(path, { method: 'POST' });
        setStatusMessage(successMessage);
        load();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to complete payroll action');
      }
    });
  };

  const saveInput = () => {
    setStatusMessage(null);
    setError(null);
    const parsedAmount = Number(amountOrValue);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid positive amount for the payroll adjustment.');
      return;
    }

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/payroll/inputs', {
          method: 'POST',
          body: JSON.stringify({
            payrollPeriodId: periodId,
            employeeId,
            inputType,
            amountOrValue:
              inputDirection === 'deduction' ? -Math.abs(parsedAmount) : Math.abs(parsedAmount),
            notes: notes || null
          })
        });
        setStatusMessage(
          inputDirection === 'deduction'
            ? 'Payroll deduction saved.'
            : 'Payroll earning adjustment saved.'
        );
        setAmountOrValue('');
        setNotes('');
        load();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save payroll input');
      }
    });
  };

  const deletePeriod = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/periods/${periodId}`, {
          method: 'DELETE'
        });
        router.push('/app/payroll/periods');
        router.refresh();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete payroll period');
      }
    });
  };

  const getSummaryEmployeeName = (input: (typeof frozenAttendanceInputs)[number]) => {
    const summary = input.attendanceSummary ?? parseFrozenAttendance(input.notes);
    return summary?.employeeName ?? input.employeeName ?? input.employeeId;
  };

  const getActionConfirmation = () => {
    const names =
      pendingAction === 'freeze-attendance'
        ? employeeOptions.map((employee) => employee.displayName)
        : frozenAttendanceInputs.map((input) => getSummaryEmployeeName(input));
    const highlightedNames = names.slice(0, 5);
    const count =
      pendingAction === 'freeze-attendance'
        ? employeeOptions.length
        : frozenAttendanceInputs.length;

    if (pendingAction === 'freeze-attendance') {
      return {
        title: 'Confirm attendance freeze',
        confirmLabel: 'Freeze attendance',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
              <p className="text-sm font-semibold text-sky-900">Employees in scope: {count}</p>
              <p className="mt-1 text-sm text-sky-800">
                This will freeze the attendance snapshot for the selected payroll month so payroll can use the locked
                attendance data.
              </p>
            </div>
            <p>
              No employee preview is shown here because this step freezes the full monthly attendance set, not a
              partial exception list.
            </p>
          </div>
        )
      };
    }

    if (pendingAction === 'freeze-inputs') {
      return {
        title: 'Confirm payroll input lock',
        confirmLabel: 'Lock adjustments',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm font-semibold text-amber-900">Frozen employee records: {count}</p>
              <p className="mt-1 text-sm text-amber-800">
                This locks the captured payroll inputs for the selected month so payroll can be calculated safely.
              </p>
              <p className="mt-2 text-sm font-medium text-amber-900">
                Employees with LOP warning: {lopWarningInputs.length}
              </p>
            </div>
            <p>
              The employee list is replaced with summary counts here because this step is about locking the month,
              not reviewing individual employee names.
            </p>
          </div>
        )
      };
    }

    if (pendingAction === 'run') {
      return {
        title: 'Confirm payroll preview generation',
        confirmLabel: data.period.status === 'draft_calculated' ? 'Regenerate preview' : 'Generate preview',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3">
              <p className="text-sm font-semibold text-violet-900">Employees covered: {count}</p>
              <p className="mt-1 text-sm text-violet-800">
                This step recalculates payroll from the frozen attendance snapshot and locked adjustments for the selected
                month.
              </p>
            </div>
            <p>No employee names are shown here because this step generates the full monthly payroll preview.</p>
          </div>
        )
      };
    }

    if (pendingAction === 'approve') {
      return {
        title: 'Confirm payroll approval',
        confirmLabel: 'Approve payroll',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="text-sm font-semibold text-emerald-900">Preview employee count: {count}</p>
              <p className="mt-1 text-sm text-emerald-800">
                These names are shown because they are part of the payroll preview and need approval before closure.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {highlightedNames.map((name) => (
                  <span key={name} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-800">
                    {name}
                  </span>
                ))}
              </div>
            </div>
            <p>This approves the generated payroll preview and prepares the run for final closure.</p>
          </div>
        )
      };
    }

    if (pendingAction === 'restore') {
      return {
        title: 'Confirm restore checkpoint',
        confirmLabel: 'Restore checkpoint',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm font-semibold text-amber-900">
                Payroll inputs: {data.inputs.length} | Runs: {data.runs.length} | Payslips: {data.payslipCount}
              </p>
              <p className="mt-1 text-sm text-amber-800">
                These names are shown because the checkpoint restore will remove payroll calculations tied to these employees.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {highlightedNames.map((name) => (
                  <span key={name} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-amber-800">
                    {name}
                  </span>
                ))}
              </div>
            </div>
            <p>
              This will remove payroll calculation data and move the month back to the attendance checkpoint.
            </p>
          </div>
        )
      };
    }

    return {
      title: 'Confirm delete payroll period',
      confirmLabel: 'Delete period',
      confirmButtonClassName: 'btn-primary',
      message: (
        <div className="space-y-4">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
            <p className="text-sm font-semibold text-rose-900">
              Payroll inputs: {data.inputs.length} | Runs: {data.runs.length} | Payslips: {data.payslipCount}
            </p>
            <p className="mt-1 text-sm text-rose-800">
              These names are shown because deleting the month permanently removes payroll data linked to them.
            </p>
          </div>
          <p>
            This permanently removes the payroll period and all related draft payroll data.
          </p>
        </div>
      )
    };
  };

  const confirmPendingAction = () => {
    if (pendingAction === 'freeze-attendance') {
      setPendingAction(null);
      runAction(
        `/api/tenant/payroll/periods/${periodId}/freeze-attendance`,
        'Attendance confirmed for payroll.'
      );
      return;
    }

    if (pendingAction === 'freeze-inputs') {
      setPendingAction(null);
      runAction(
        `/api/tenant/payroll/periods/${periodId}/freeze-inputs`,
        'Payroll adjustments locked.'
      );
      return;
    }

    if (pendingAction === 'run') {
      setPendingAction(null);
      setStatusMessage(null);
      setError(null);

      startTransition(async () => {
        try {
          const response = await requestJson<{ run: { id: string } }>(
            `/api/tenant/payroll/periods/${periodId}/run`,
            {
              method: 'POST'
            }
          );
          setStatusMessage(
            data.period.status === 'draft_calculated'
              ? 'Payroll preview regenerated.'
              : 'Payroll preview generated.'
          );
          router.push(`/app/payroll/runs/${response.run.id}`);
          router.refresh();
        } catch (actionError) {
          setError(actionError instanceof Error ? actionError.message : 'Unable to complete payroll action');
        }
      });
      return;
    }

    if (pendingAction === 'approve' && latestRunId) {
      setPendingAction(null);
      runAction(`/api/tenant/payroll/runs/${latestRunId}/review`, 'Payroll approved for closure.');
      return;
    }

    if (pendingAction === 'restore') {
      setPendingAction(null);
      restoreCheckpoint();
      return;
    }

    if (pendingAction === 'delete') {
      setPendingAction(null);
      deletePeriod();
    }
  };

  const restoreCheckpoint = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/periods/${periodId}/restore-checkpoint`, {
          method: 'POST'
        });
        setStatusMessage('Payroll period restored to the attendance checkpoint.');
        load();
      } catch (restoreError) {
        setError(
          restoreError instanceof Error ? restoreError.message : 'Unable to restore payroll period'
        );
      }
    });
  };

  const parseFrozenAttendance = (notesValue: string | null): FrozenAttendanceSummary | null => {
    if (!notesValue) {
      return null;
    }

    try {
      return JSON.parse(notesValue) as FrozenAttendanceSummary;
    } catch {
      return null;
    }
  };

  const normalizedFreezeSearch = freezeSearch.trim().toLowerCase();
  const freezeRows = frozenAttendanceInputs
    .map((input) => {
      const summary = input.attendanceSummary ?? parseFrozenAttendance(input.notes);
      return {
        input,
        summary,
        highLop: (summary?.lopDays ?? 0) >= 0.5
      };
    })
    .filter(({ input, summary, highLop }) => {
      const matchesSearch =
        normalizedFreezeSearch.length === 0 ||
        [summary?.employeeName, input.employeeName, summary?.employeeCode, input.employeeCode]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedFreezeSearch));

      const matchesLop =
        freezeLopFilter === 'all' ||
        (freezeLopFilter === 'high_lop' ? highLop : !highLop);

      return matchesSearch && matchesLop;
    })
    .sort((left, right) => {
      const leftSummary = left.summary;
      const rightSummary = right.summary;
      const direction = freezeSortDirection === 'asc' ? 1 : -1;

      const leftValue =
        freezeSortField === 'employeeName'
          ? leftSummary?.employeeName ?? left.input.employeeName ?? ''
          : freezeSortField === 'employeeCode'
            ? leftSummary?.employeeCode ?? left.input.employeeCode ?? ''
            : (leftSummary?.[freezeSortField] ?? left.input.amountOrValue);
      const rightValue =
        freezeSortField === 'employeeName'
          ? rightSummary?.employeeName ?? right.input.employeeName ?? ''
          : freezeSortField === 'employeeCode'
            ? rightSummary?.employeeCode ?? right.input.employeeCode ?? ''
            : (rightSummary?.[freezeSortField] ?? right.input.amountOrValue);

      if (typeof leftValue === 'string' && typeof rightValue === 'string') {
        return compareText(leftValue, rightValue) * direction;
      }

      const numericLeftValue = typeof leftValue === 'number' ? leftValue : 0;
      const numericRightValue = typeof rightValue === 'number' ? rightValue : 0;

      return (numericLeftValue - numericRightValue) * direction;
    });

  const freezeTotalPages = Math.max(1, Math.ceil(freezeRows.length / PAGE_SIZE));
  const freezeCurrentPage = Math.min(freezePage, freezeTotalPages);
  const visibleFreezeRows = freezeRows.slice(
    (freezeCurrentPage - 1) * PAGE_SIZE,
    freezeCurrentPage * PAGE_SIZE
  );

  const normalizedInputSearch = inputSearch.trim().toLowerCase();
  const manualInputRows = manualInputs
    .map((input) => ({
      ...input,
      direction: getInputDirection(input.amountOrValue)
    }))
    .filter((input) => {
      const matchesSearch =
        normalizedInputSearch.length === 0 ||
        [input.employeeName, input.employeeCode, input.inputType, input.notes]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedInputSearch));

      const matchesDirection =
        inputDirectionFilter === 'all' || input.direction === inputDirectionFilter;

      return matchesSearch && matchesDirection;
    })
    .sort((left, right) => {
      const direction = inputSortDirection === 'asc' ? 1 : -1;

      if (inputSortField === 'employeeName') {
        return compareText(left.employeeName ?? '', right.employeeName ?? '') * direction;
      }

      if (inputSortField === 'employeeCode') {
        return compareText(left.employeeCode ?? '', right.employeeCode ?? '') * direction;
      }

      if (inputSortField === 'inputType') {
        return compareText(left.inputType, right.inputType) * direction;
      }

      if (inputSortField === 'direction') {
        return compareText(left.direction, right.direction) * direction;
      }

      return (Math.abs(left.amountOrValue) - Math.abs(right.amountOrValue)) * direction;
    });

  const manualInputTotalPages = Math.max(1, Math.ceil(manualInputRows.length / PAGE_SIZE));
  const manualInputCurrentPage = Math.min(inputPage, manualInputTotalPages);
  const visibleManualInputRows = manualInputRows.slice(
    (manualInputCurrentPage - 1) * PAGE_SIZE,
    manualInputCurrentPage * PAGE_SIZE
  );

  const normalizedRunSearch = runSearch.trim().toLowerCase();
  const visibleRuns = [...data.runs]
    .filter((run) => {
      const matchesSearch =
        normalizedRunSearch.length === 0 ||
        [run.status, run.runType, formatDisplayDateTime(run.createdAt)]
          .some((value) => value.toLowerCase().includes(normalizedRunSearch));

      const matchesStatus = runStatusFilter === 'all' || run.status === runStatusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((left, right) => {
      const direction = runSortDirection === 'asc' ? 1 : -1;

      if (runSortField === 'status') {
        return compareText(left.status, right.status) * direction;
      }

      if (runSortField === 'employeeCount') {
        return (left.employeeCount - right.employeeCount) * direction;
      }

      return (
        (new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()) * direction
      );
    });

  const runTotalPages = Math.max(1, Math.ceil(visibleRuns.length / PAGE_SIZE));
  const runCurrentPage = Math.min(runPage, runTotalPages);
  const paginatedRuns = visibleRuns.slice((runCurrentPage - 1) * PAGE_SIZE, runCurrentPage * PAGE_SIZE);

  const toggleFreezeSort = (field: FreezeSortField) => {
    setFreezePage(1);
    if (freezeSortField === field) {
      setFreezeSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setFreezeSortField(field);
    setFreezeSortDirection('asc');
  };

  const toggleInputSort = (field: InputSortField) => {
    setInputPage(1);
    if (inputSortField === field) {
      setInputSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setInputSortField(field);
    setInputSortDirection('asc');
  };

  const toggleRunSort = (field: RunSortField) => {
    setRunPage(1);
    if (runSortField === field) {
      setRunSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setRunSortField(field);
    setRunSortDirection(field === 'createdAt' ? 'desc' : 'asc');
  };

  const latestRunId = data.runs[0]?.id ?? null;
  const tabs: Array<{
    key: PayrollPeriodTab;
    label: string;
    hint: string;
    disabledHint: string;
  }> = [
    {
      key: 'adjustments',
      label: 'Add Inputs',
      hint: availableAdjustmentCodes.length > 0 ? `${availableAdjustmentCodes.length} codes` : 'Manual',
      disabledHint: 'Available after attendance is confirmed'
    },
    {
      key: 'attendance',
      label: 'Attendance',
      hint: `${frozenAttendanceInputs.length} records`,
      disabledHint: 'Available after attendance is confirmed'
    },
    {
      key: 'captured-inputs',
      label: 'Captured Inputs',
      hint: `${manualInputs.length} saved`,
      disabledHint: 'Available after attendance is confirmed'
    },
    {
      key: 'preview',
      label: 'Preview',
      hint: `${data.runs.length} runs`,
      disabledHint: 'Available after payroll preview is generated'
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payroll period"
        title={data.period.periodLabel}
        subtitle="Follow the monthly payroll steps in order, from attendance confirmation to closure."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/app/payroll/periods" className="btn-secondary no-underline">
              Back to periods
            </Link>
            {data.period.status !== 'open' ? (
              <button
                type="button"
                onClick={() => {
                  setPendingAction('restore');
                }}
                disabled={pending || data.period.status === 'finalized'}
                className="btn-secondary"
              >
                Restore checkpoint
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setPendingAction('delete');
              }}
              disabled={pending || data.period.status === 'finalized'}
              className="btn-secondary"
            >
              Delete period
            </button>
          </div>
        }
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Current stage"
          value={getPayrollPeriodStatusLabel(data.period.status)}
          hint="Where this month is right now in the payroll cycle."
        />
        <StatCard
          label="Next action"
          value={getPayrollPeriodNextAction(data.period.status) ?? 'Payroll closed'}
          hint="The next business action for HR to complete."
          tone={data.period.status === 'finalized' ? 'success' : 'warning'}
        />
        <StatCard
          label="Progress"
          value={`${String(getPayrollPeriodProgress(data.period.status))} of 5`}
          hint="Monthly steps completed for this payroll period."
          tone={data.period.status === 'finalized' ? 'success' : 'brand'}
        />
      </div>

      <SectionCard title="Payroll journey" description="Complete these monthly steps in order.">
        <div className="grid gap-3 md:grid-cols-5">
          {getPayrollPeriodJourney(data.period.status).map((step) => (
            <div
              key={step.key}
              className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
            >
              <p
                className={`text-xs uppercase tracking-[0.18em] ${
                  step.state === 'complete'
                    ? 'text-emerald-600'
                    : step.state === 'current'
                      ? 'text-[color:var(--brand)]'
                      : 'text-[color:var(--text-soft)]'
                }`}
              >
                {step.state === 'complete'
                  ? 'Completed'
                  : step.state === 'current'
                    ? 'Current step'
                    : 'Pending'}
              </p>
              <p className="mt-2 font-semibold text-slate-900">{step.label}</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">{step.description}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {data.period.status === 'open' ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                setPendingAction('freeze-attendance');
              }}
            >
              Confirm attendance
            </button>
          ) : null}
          {data.period.status === 'attendance_frozen' ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                setPendingAction('freeze-inputs');
              }}
            >
              Lock adjustments
            </button>
          ) : null}
          {data.period.status === 'input_frozen' || data.period.status === 'draft_calculated' ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                setPendingAction('run');
              }}
            >
              {data.period.status === 'draft_calculated'
                ? 'Regenerate payroll preview'
                : 'Generate payroll preview'}
            </button>
          ) : null}
          {data.period.status === 'draft_calculated' && latestRunId ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                setPendingAction('approve');
              }}
            >
              Approve payroll
            </button>
          ) : null}
          {data.period.status === 'reviewed' ? (
            <p className="text-sm text-[color:var(--text-muted)]">
              The payroll preview is approved. Open the latest run to close payroll and publish payslips.
            </p>
          ) : null}
          {data.period.status === 'finalized' ? (
            <p className="text-sm text-emerald-700">This payroll period is closed.</p>
          ) : null}
        </div>
      </SectionCard>

      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-3">
        <div className="grid gap-2 md:grid-cols-4">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const isEnabled = enabledTabs.has(tab.key);

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  if (!isEnabled) {
                    return;
                  }

                  setActiveTab(tab.key);
                }}
                disabled={!isEnabled}
                className={`rounded-[var(--radius-lg)] border px-4 py-3 text-left transition ${
                  isActive
                    ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)]'
                    : isEnabled
                      ? 'border-[color:var(--border)] bg-white hover:bg-slate-50'
                      : 'cursor-not-allowed border-[color:var(--border)] bg-slate-50/70 opacity-55'
                }`}
              >
                <p
                  className={`text-xs uppercase tracking-[0.18em] ${
                    isActive ? 'text-[color:var(--brand)]' : 'text-[color:var(--text-soft)]'
                  }`}
                >
                  {tab.label}
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">{tab.hint}</p>
                {!isEnabled ? (
                  <p className="mt-1 text-xs text-[color:var(--text-soft)]">{tab.disabledHint}</p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'adjustments' ? (
      <SectionCard
        title="Additional payroll inputs"
        description="Capture monthly earning or deduction adjustments for this payroll period."
      >
        <div className="grid gap-4 md:grid-cols-5">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Employee
            <select value={employeeId} onChange={(event) => { setEmployeeId(event.target.value); }} className="control-input">
              {employeeOptions.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Adjustment type
            <select
              value={inputDirection}
              onChange={(event) => {
                setInputDirection(event.target.value as AdjustmentDirection);
              }}
              className="control-input"
            >
              <option value="earning">Earning / addition</option>
              <option value="deduction">Deduction / recovery</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Adjustment code
            <select
              value={inputType}
              onChange={(event) => { setInputType(event.target.value); }}
              className="control-input"
            >
              {availableAdjustmentCodes.length === 0 ? (
                <option value="bonus">Bonus</option>
              ) : null}
              {availableAdjustmentCodes.map((component) => (
                <option key={`${component.componentId}-${component.code}`} value={component.code}>
                  {component.code} - {component.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Amount
            <input
              value={amountOrValue}
              onChange={(event) => { setAmountOrValue(event.target.value); }}
              className="control-input"
              placeholder={inputDirection === 'deduction' ? 'e.g. 2500' : 'e.g. 5000'}
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Notes
            <input value={notes} onChange={(event) => { setNotes(event.target.value); }} className="control-input" />
          </label>
        </div>
        <p className="mt-3 text-sm text-[color:var(--text-muted)]">
          Use the salary component code for structure-linked variable pay, for example `CR`, and enter positive amounts only. Deduction examples: salary recovery, advance recovery, loan deduction, penalty deduction, and other payroll deductions.
        </p>
        {availableAdjustmentCodes.length > 0 ? (
          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
            Available for this employee: {availableAdjustmentCodes.map((component) => `${component.code} (${component.name})`).join(', ')}
          </p>
        ) : null}
        <div className="mt-4">
          <button type="button" onClick={saveInput} disabled={pending || !employeeId || !amountOrValue || !inputType.trim()} className="btn-primary">
            Save adjustment
          </button>
        </div>
      </SectionCard>
      ) : null}

      {activeTab === 'attendance' ? (
      <SectionCard
        title="Frozen attendance summary"
        description="Attendance, leave, holidays, and payable days are snapshotted when attendance is frozen. Unpaid absences are treated as LOP for payroll."
        actions={
          frozenAttendanceInputs.length > 0 ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setShowFreezeTable((current) => !current);
              }}
            >
              {showFreezeTable ? 'Collapse freeze data' : 'Expand freeze data'}
            </button>
          ) : null
        }
      >
        {lopWarningInputs.length > 0 ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
            <p className="text-sm font-semibold text-rose-900">
              LOP warning records: {lopWarningInputs.length}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {lopWarningInputs.slice(0, 6).map((input) => (
                <span
                  key={input.id}
                  className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-800"
                >
                  {getSummaryEmployeeName(input)}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        {frozenAttendanceInputs.length === 0 ? (
          <p className="text-sm text-[color:var(--text-muted)]">
            Attendance has not been frozen yet for this payroll period.
          </p>
        ) : (
          showFreezeTable ? (
            <>
              <div className="mb-4 grid gap-3 md:grid-cols-4">
                <input
                  value={freezeSearch}
                  onChange={(event) => {
                    setFreezeSearch(event.target.value);
                    setFreezePage(1);
                  }}
                  className="control-input"
                  placeholder="Search employee or code"
                />
                <select
                  value={freezeLopFilter}
                  onChange={(event) => {
                    setFreezeLopFilter(event.target.value as 'all' | 'high_lop' | 'clear');
                    setFreezePage(1);
                  }}
                  className="control-input"
                >
                  <option value="all">All LOP states</option>
                  <option value="high_lop">LOP warning only</option>
                  <option value="clear">Clear records only</option>
                </select>
                <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                  Records: {freezeRows.length}
                </div>
                <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                  Page {freezeCurrentPage} of {freezeTotalPages}
                </div>
              </div>
            <div className="table-shell max-h-[520px] overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('employeeName'); }}>Employee</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('employeeCode'); }}>Code</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('monthDays'); }}>Month days</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('workingDays'); }}>Working</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('offDays'); }}>Off day</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('presentDays'); }}>Present</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('paidLeaveDays'); }}>Paid leave</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('lopDays'); }}>LOP</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('absentDays'); }}>Absent</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('holidayDays'); }}>Holiday</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleFreezeSort('payableDays'); }}>Payable</button></th>
                    <th className="px-4 py-3 font-semibold">Freeze note</th>
                    <th className="px-4 py-3 font-semibold">Navigation</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleFreezeRows.map(({ input, summary, highLop }) => {

                    return (
                      <tr
                        key={input.id}
                        className={
                          highLop
                            ? 'border-t border-rose-200 bg-rose-50/70'
                            : 'border-t border-[color:var(--border)]'
                        }
                      >
                        <td className="px-4 py-4 font-medium text-slate-900">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{summary?.employeeName ?? input.employeeName ?? input.employeeId}</span>
                            {highLop ? (
                              <span className="rounded-full bg-rose-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-700">
                                LOP alert
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.employeeCode ?? input.employeeCode ?? 'No employee code'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.monthDays ?? input.monthDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.workingDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.offDays ?? input.offDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.presentDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.paidLeaveDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          <span className={highLop ? 'font-semibold text-rose-700' : ''}>
                            {summary?.lopDays ?? '-'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.absentDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.holidayDays ?? '-'}
                        </td>
                        <td className="px-4 py-4 font-semibold text-emerald-700">
                          {summary?.payableDays ?? input.amountOrValue}
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">
                          {summary?.notes ?? 'Frozen payroll snapshot'}
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={buildAttendanceHref(input.employeeId, data.period.startDate, data.period.endDate)}
                              className="btn-secondary no-underline"
                            >
                              Attendance
                            </Link>
                            <Link href={`/app/employees/${input.employeeId}`} className="btn-secondary no-underline">
                              Profile
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--text-muted)]">
                Showing {visibleFreezeRows.length} of {freezeRows.length} frozen records.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={freezeCurrentPage <= 1}
                  onClick={() => {
                    setFreezePage((current) => Math.max(1, current - 1));
                  }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={freezeCurrentPage >= freezeTotalPages}
                  onClick={() => {
                    setFreezePage((current) => Math.min(freezeTotalPages, current + 1));
                  }}
                >
                  Next
                </button>
              </div>
            </div>
            </>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              {frozenAttendanceInputs.length} frozen attendance records are available. Expand the section to view the table.
            </p>
          )
        )}
      </SectionCard>
      ) : null}

      {activeTab === 'captured-inputs' ? (
      <SectionCard
        title="Captured payroll inputs"
        description="Manual employee-period payroll inputs saved for this period, excluding the frozen attendance snapshot."
      >
        {manualInputs.length === 0 ? (
          <p className="text-sm text-[color:var(--text-muted)]">
            No additional payroll inputs have been captured yet.
          </p>
        ) : (
          <>
            <div className="mb-4 grid gap-3 md:grid-cols-4">
              <input
                value={inputSearch}
                onChange={(event) => {
                  setInputSearch(event.target.value);
                  setInputPage(1);
                }}
                className="control-input"
                placeholder="Search employee, code, type, or note"
              />
              <select
                value={inputDirectionFilter}
                onChange={(event) => {
                  setInputDirectionFilter(event.target.value as 'all' | AdjustmentDirection);
                  setInputPage(1);
                }}
                className="control-input"
              >
                <option value="all">All adjustment types</option>
                <option value="earning">Earning</option>
                <option value="deduction">Deduction</option>
              </select>
              <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                Records: {manualInputRows.length}
              </div>
              <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                Page {manualInputCurrentPage} of {manualInputTotalPages}
              </div>
            </div>
            <div className="table-shell overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleInputSort('employeeName'); }}>Employee</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleInputSort('employeeCode'); }}>Code</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleInputSort('inputType'); }}>Adjustment</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleInputSort('direction'); }}>Type</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleInputSort('amountOrValue'); }}>Amount</button></th>
                    <th className="px-4 py-3 font-semibold">Notes</th>
                    <th className="px-4 py-3 font-semibold">Navigation</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleManualInputRows.map((input) => (
                    <tr key={input.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4 font-medium text-slate-900">{input.employeeName ?? input.employeeId}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{input.employeeCode ?? 'No employee code'}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{formatInputTypeLabel(input.inputType)}</td>
                      <td className="px-4 py-4">
                        <span className={input.direction === 'deduction' ? 'status-pill-neutral' : 'status-pill-success'}>
                          {input.direction === 'deduction' ? 'Deduction' : 'Earning'}
                        </span>
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-900">{Math.abs(input.amountOrValue).toFixed(2)}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{input.notes ?? '-'}</td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={buildAttendanceHref(input.employeeId, data.period.startDate, data.period.endDate)}
                            className="btn-secondary no-underline"
                          >
                            Attendance
                          </Link>
                          <Link href={`/app/employees/${input.employeeId}`} className="btn-secondary no-underline">
                            Profile
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--text-muted)]">
                Showing {visibleManualInputRows.length} of {manualInputRows.length} saved adjustments.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={manualInputCurrentPage <= 1}
                  onClick={() => {
                    setInputPage((current) => Math.max(1, current - 1));
                  }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={manualInputCurrentPage >= manualInputTotalPages}
                  onClick={() => {
                    setInputPage((current) => Math.min(manualInputTotalPages, current + 1));
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </SectionCard>
      ) : null}

      {activeTab === 'preview' ? (
      <SectionCard title="Payroll preview" description="Open the month's calculated preview to review and approve payroll.">
        {data.runs.length === 0 ? (
          <p className="text-sm text-[color:var(--text-muted)]">No payroll preview has been generated yet.</p>
        ) : (
          <>
            <div className="mb-4 grid gap-3 md:grid-cols-4">
              <input
                value={runSearch}
                onChange={(event) => {
                  setRunSearch(event.target.value);
                  setRunPage(1);
                }}
                className="control-input"
                placeholder="Search run status or date"
              />
              <select
                value={runStatusFilter}
                onChange={(event) => {
                  setRunStatusFilter(event.target.value);
                  setRunPage(1);
                }}
                className="control-input"
              >
                <option value="all">All statuses</option>
                {runStatusOptions.map((status) => (
                <option key={status} value={status}>
                    {getPayrollRunStatusLabel(status)}
                  </option>
                ))}
              </select>
              <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                Runs: {visibleRuns.length}
              </div>
              <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
                Page {runCurrentPage} of {runTotalPages}
              </div>
            </div>
            <div className="table-shell overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleRunSort('createdAt'); }}>Created</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleRunSort('status'); }}>Status</button></th>
                    <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleRunSort('employeeCount'); }}>Employees</button></th>
                    <th className="px-4 py-3 font-semibold">Review</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRuns.map((run) => (
                    <tr
                      key={run.id}
                      className={
                        lopWarningInputs.length > 0
                          ? 'border-t border-rose-200 bg-rose-50/30'
                          : 'border-t border-[color:var(--border)]'
                      }
                    >
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {formatDisplayDateTime(run.createdAt)}
                      </td>
                      <td className="px-4 py-4">
                        <span className="status-pill-brand">{getPayrollRunStatusLabel(run.status)}</span>
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-900">{run.employeeCount}</td>
                      <td className="px-4 py-4">
                        <Link href={`/app/payroll/runs/${run.id}`} className="btn-secondary no-underline">
                          Review preview
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {lopWarningInputs.length > 0 ? (
              <p className="mt-3 text-sm font-medium text-rose-700">
                {lopWarningInputs.length} employee records have LOP greater than or equal to 0.5.
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--text-muted)]">
                Showing {paginatedRuns.length} of {visibleRuns.length} payroll previews.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={runCurrentPage <= 1}
                  onClick={() => {
                    setRunPage((current) => Math.max(1, current - 1));
                  }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={runCurrentPage >= runTotalPages}
                  onClick={() => {
                    setRunPage((current) => Math.min(runTotalPages, current + 1));
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </SectionCard>
      ) : null}

      {pendingAction ? (
        <ConfirmModal
          open={Boolean(pendingAction)}
          title={getActionConfirmation().title}
          message={getActionConfirmation().message}
          confirmLabel={getActionConfirmation().confirmLabel}
          confirmButtonClassName={getActionConfirmation().confirmButtonClassName}
          pending={pending}
          onConfirm={confirmPendingAction}
          onCancel={() => {
            setPendingAction(null);
          }}
        />
      ) : null}
    </div>
  );
}
