'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';
import { formatDisplayDateTime } from '@/shared/config/date-display';
import {
  getPayrollPeriodCurrentStage,
  getPayrollPeriodJourney,
  getPayrollPeriodNextAction,
  getPayrollPeriodProgress,
  getPayrollRunStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

type FrozenAttendanceSummary = {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  monthDays: number;
  employmentWindowCalendarDays?: number;
  preJoiningNonServiceDays?: number;
  workingDays: number;
  offDays: number;
  payableDays: number;
  lopDays: number;
  halfDayDays: number;
  paidLeaveDays: number;
  presentDays: number;
  absentDays: number;
  holidayDays: number;
  lateMarkCount: number;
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
      inputBehavior: 'per_payroll' | 'employee_recurring' | null;
      valueMode: 'amount' | 'percent';
      configuredValue: number;
      savedAmount: number | null;
    }>
  >;
};

type EmployeeOption = {
  id: string;
  displayName: string;
};

const getHalfDayCount = (halfDayDays: number) => Math.round(halfDayDays * 2);
type AdjustmentDirection = 'earning' | 'deduction';
type InputSortField = 'employeeName' | 'employeeCode' | 'inputType' | 'direction' | 'amountOrValue';
type RunSortField = 'createdAt' | 'status' | 'employeeCount';
type WorkspaceStage = 'attendance' | 'adjustments' | 'preview';

const getPayrollInputLookupKey = (employeeId: string, inputType: string) =>
  `${employeeId}:${inputType.trim().toLowerCase()}`;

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

const formatNumber = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
const PAGE_SIZE = 10;
const formatInputTypeLabel = (value: string) =>
  value
    .split('_')
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join(' ');
const getInputDirection = (amount: number): AdjustmentDirection => (amount < 0 ? 'deduction' : 'earning');
const compareText = (left: string, right: string) => left.localeCompare(right, undefined, { sensitivity: 'base' });
const buildAttendanceHref = (employeeId: string, startDate: string, endDate: string) => {
  const query = new URLSearchParams({
    employeeId,
    fromDate: startDate.slice(0, 10),
    toDate: endDate.slice(0, 10)
  });

  return `/app/attendance?${query.toString()}`;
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
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    'recalculate-attendance' | 'freeze-attendance' | 'freeze-inputs' | 'run' | 'approve' | 'restore' | 'delete' | null
  >(null);
  const [deleteInputTarget, setDeleteInputTarget] = useState<{
    employeeName: string;
    componentName: string;
    inputType: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [freezeSummaryOpen, setFreezeSummaryOpen] = useState(true);
  const [freezeSummarySearch, setFreezeSummarySearch] = useState('');
  const [freezePage, setFreezePage] = useState(1);
  const [inputSearch, setInputSearch] = useState('');
  const [inputDirectionFilter, setInputDirectionFilter] = useState<'all' | 'earning' | 'deduction'>('all');
  const [inputSortField, setInputSortField] = useState<InputSortField>('employeeName');
  const [inputSortDirection, setInputSortDirection] = useState<'asc' | 'desc'>('asc');
  const [inputPage, setInputPage] = useState(1);
  const [perPayrollPage, setPerPayrollPage] = useState(1);
  const [recurringPage, setRecurringPage] = useState(1);
  const [perPayrollSectionOpen, setPerPayrollSectionOpen] = useState(true);
  const [recurringSectionOpen, setRecurringSectionOpen] = useState(true);
  const [drawerEmployeeId, setDrawerEmployeeId] = useState('');
  const [drawerInputType, setDrawerInputType] = useState('');
  const [drawerInputBehavior, setDrawerInputBehavior] = useState<'per_payroll' | 'employee_recurring' | null>(null);
  const [drawerInputDirection, setDrawerInputDirection] = useState<AdjustmentDirection>('earning');
  const [drawerAmountOrValue, setDrawerAmountOrValue] = useState('');
  const [drawerNotes, setDrawerNotes] = useState('');
  const drawerAmountInputRef = useRef<HTMLInputElement>(null);
  const [runSearch, setRunSearch] = useState('');
  const [runStatusFilter, setRunStatusFilter] = useState('all');
  const [runSortField, setRunSortField] = useState<RunSortField>('createdAt');
  const [runSortDirection, setRunSortDirection] = useState<'asc' | 'desc'>('desc');
  const [runPage, setRunPage] = useState(1);
  const [workspaceStage, setWorkspaceStage] = useState<WorkspaceStage>(
    initialData.period.status === 'open'
      ? 'attendance'
      : initialData.period.status === 'draft_calculated' || initialData.period.status === 'approved' || initialData.period.status === 'finalized'
        ? 'preview'
        : 'adjustments'
  );
  const previewSectionRef = useRef<HTMLDivElement | null>(null);
  const attendanceSectionRef = useRef<HTMLDivElement | null>(null);
  const adjustmentsSectionRef = useRef<HTMLDivElement | null>(null);
  const journeyStageInitializedRef = useRef(false);
  const attendanceReportHref = `/app/attendance/report?month=${data.period.startDate.slice(0, 7)}`;

  const inputBasedEmployeeRows = useMemo(
    () =>
      employeeOptions.flatMap((employee) =>
        (data.variableComponentsByEmployee[employee.id] ?? []).map((component) => ({
          employeeId: employee.id,
          employeeName: employee.displayName,
          ...component
        }))
      ),
    [data.variableComponentsByEmployee, employeeOptions]
  );

  const inputBasedRowsByBehavior = useMemo(
    () => ({
      perPayroll: inputBasedEmployeeRows.filter((row) => row.inputBehavior === 'per_payroll'),
      recurring: inputBasedEmployeeRows.filter((row) => row.inputBehavior === 'employee_recurring')
    }),
    [inputBasedEmployeeRows]
  );

  const groupedInputBasedRowsByBehavior = useMemo(() => {
    const groupByEmployee = (
      rows: typeof inputBasedEmployeeRows
    ) =>
      rows.reduce<
        Array<{
          employeeId: string;
          employeeName: string;
          components: typeof inputBasedEmployeeRows;
        }>
      >((groups, row) => {
        const existing = groups.find((group) => group.employeeId === row.employeeId);

        if (existing) {
          existing.components.push(row);
          return groups;
        }

        groups.push({
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          components: [row]
        });
        return groups;
      }, []);

    return {
      perPayroll: groupByEmployee(inputBasedRowsByBehavior.perPayroll).sort((left, right) =>
        compareText(left.employeeName, right.employeeName)
      ),
      recurring: groupByEmployee(inputBasedRowsByBehavior.recurring).sort((left, right) =>
        compareText(left.employeeName, right.employeeName)
      )
    };
  }, [inputBasedRowsByBehavior.perPayroll, inputBasedRowsByBehavior.recurring]);

  const availableAdjustmentCodes = useMemo(
    () => data.variableComponentsByEmployee[drawerEmployeeId] ?? [],
    [data.variableComponentsByEmployee, drawerEmployeeId]
  );

  const clearDrawerInputFields = () => {
    setDrawerInputType('');
    setDrawerAmountOrValue('');
    setDrawerNotes('');
  };

  const openDrawerForEmployee = (
    employeeId: string,
    componentType: AdjustmentDirection,
    componentCode?: string,
    componentBehavior: 'per_payroll' | 'employee_recurring' = 'per_payroll'
  ) => {
    const nextComponentCode = componentCode ?? '';
    setDrawerEmployeeId(employeeId);
    setDrawerInputDirection(componentType);
    setDrawerInputBehavior(componentBehavior);
    setDrawerInputType(nextComponentCode);

    const existingInput = nextComponentCode
      ? recurringInputLookup.get(getPayrollInputLookupKey(employeeId, nextComponentCode)) ?? null
      : null;

    if (existingInput) {
      setDrawerAmountOrValue(String(Math.abs(existingInput.amountOrValue)));
      setDrawerNotes(existingInput.notes ?? '');
    } else {
      clearDrawerInputFields();
    }

    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setDrawerEmployeeId('');
    setDrawerInputDirection('earning');
    setDrawerInputBehavior(null);
    clearDrawerInputFields();
  };

  const chooseDrawerComponent = (component: (typeof availableAdjustmentCodes)[number]) => {
    const existingInput = recurringInputLookup.get(getPayrollInputLookupKey(drawerEmployeeId, component.code)) ?? null;

    setDrawerInputDirection(component.componentType);
    setDrawerInputType(component.code);
    setDrawerAmountOrValue(existingInput ? String(Math.abs(existingInput.amountOrValue)) : '');
    setDrawerNotes(existingInput?.notes ?? '');
    window.setTimeout(() => drawerAmountInputRef.current?.focus(), 0);
  };

  const frozenAttendanceInputs = data.inputs.filter((input) => input.inputType === 'attendance_summary');
  const manualInputs = data.inputs.filter((input) => input.inputType !== 'attendance_summary');
  const lopWarningInputs = frozenAttendanceInputs.filter((input) => {
    const summary = input.attendanceSummary ?? parseFrozenAttendance(input.notes);
    return (summary?.lopDays ?? 0) >= 0.5;
  });
  const attendanceSummaryPrepared = frozenAttendanceInputs.length > 0;
  const attendanceFinalized = Boolean(data.period.attendanceFrozenAt);

  const recurringInputLookup = new Map<string, { amountOrValue: number; notes: string | null }>();

  manualInputs.forEach((input) => {
    recurringInputLookup.set(getPayrollInputLookupKey(input.employeeId, input.inputType), {
      amountOrValue: input.amountOrValue,
      notes: input.notes
    });
  });
  const drawerExistingInput =
    drawerEmployeeId && drawerInputType
      ? recurringInputLookup.get(getPayrollInputLookupKey(drawerEmployeeId, drawerInputType)) ?? null
      : null;

  useEffect(() => {
    if (!journeyStageInitializedRef.current) {
      journeyStageInitializedRef.current = true;
      return;
    }

    const targetRef =
      workspaceStage === 'attendance'
        ? attendanceSectionRef
        : workspaceStage === 'adjustments'
          ? adjustmentsSectionRef
          : previewSectionRef;

    targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [workspaceStage]);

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
        const response = await requestJson<PayrollPeriodDetail | { period: PayrollPeriodDetail['period'] }>(path, {
          method: 'POST'
        });

        if ('period' in response && response.period.status === 'attendance_frozen') {
          setWorkspaceStage('adjustments');
        }

        if (
          'period' in response &&
          (response.period.status === 'input_frozen' ||
            response.period.status === 'draft_calculated' ||
            response.period.status === 'approved' ||
            response.period.status === 'finalized')
        ) {
          setWorkspaceStage('preview');
        }

        setStatusMessage(successMessage);
        load();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to complete payroll action');
      }
    });
  };

  const recalculateAttendance = () => {
    setStatusMessage(null);
    setError(null);
    setPendingAction(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/periods/${periodId}/recalculate-attendance`, {
          method: 'POST'
        });
        setStatusMessage('Attendance summary recalculated.');
        load();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to recalculate attendance summary');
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

  const getActionConfirmation = () => {
    const names =
      frozenAttendanceInputs.map((input) => input.attendanceSummary?.employeeName ?? input.employeeName ?? input.employeeId);
    const highlightedNames = names.slice(0, 5);
    const count = frozenAttendanceInputs.length;

    if (pendingAction === 'freeze-attendance') {
      return {
        title: 'Confirm attendance finalization',
        confirmLabel: 'Finalize attendance',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
              <p className="text-sm font-semibold text-sky-900">Employees in scope: {employeeOptions.length}</p>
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

    if (pendingAction === 'recalculate-attendance') {
      return {
        title:
          data.period.status === 'attendance_frozen'
            ? 'Confirm frozen attendance refresh'
            : 'Confirm attendance recalculation',
        confirmLabel: 'Recalculate attendance',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
              <p className="text-sm font-semibold text-sky-900">Summary records: {count}</p>
              <p className="mt-1 text-sm text-sky-800">
                This will recalculate the frozen attendance snapshot from the latest attendance, leave, holiday, and
                schedule data.
              </p>
            </div>
            <p>
              The refreshed snapshot will replace the current frozen attendance values without changing the rest of the
              payroll period workflow.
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

    if (pendingAction === 'freeze-inputs') {
      return {
        title: 'Confirm adjustment lock',
        confirmLabel: 'Lock adjustments',
        confirmButtonClassName: 'btn-primary',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm font-semibold text-amber-900">Frozen employee records: {count}</p>
              <p className="mt-1 text-sm text-amber-800">
                This closes the adjustment step for the month and moves payroll to preview generation.
              </p>
              <p className="mt-2 text-sm font-medium text-amber-900">
                Employees with LOP warning: {lopWarningInputs.length}
              </p>
            </div>
            <p>Use this after you finish all payroll additions, deductions, and other month-level input changes.</p>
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
                These names are shown because the checkpoint restore will remove payroll calculations tied to this month.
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
              This will remove payroll calculation data and move the month back to the attendance checkpoint so the
              attendance report can be edited again.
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
    if (pendingAction === 'recalculate-attendance') {
      recalculateAttendance();
      return;
    }

    if (pendingAction === 'freeze-attendance') {
      setPendingAction(null);
      runAction(
        `/api/tenant/payroll/periods/${periodId}/freeze-attendance`,
        'Attendance finalized. Opening the adjustment stage.'
      );
      return;
    }

    if (pendingAction === 'freeze-inputs') {
      setPendingAction(null);
      runAction(
        `/api/tenant/payroll/periods/${periodId}/freeze-inputs`,
        'Adjustments locked. Payroll can now move to preview.'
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
        router.push(attendanceReportHref);
        router.refresh();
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
      const parsed = JSON.parse(notesValue) as Partial<FrozenAttendanceSummary>;
      return {
        employeeId: parsed.employeeId ?? '',
        employeeName: parsed.employeeName ?? '',
        employeeCode: parsed.employeeCode ?? null,
        monthDays: parsed.monthDays ?? 0,
        workingDays: parsed.workingDays ?? 0,
        offDays: parsed.offDays ?? 0,
        payableDays: parsed.payableDays ?? 0,
        lopDays: parsed.lopDays ?? 0,
        halfDayDays: parsed.halfDayDays ?? 0,
        paidLeaveDays: parsed.paidLeaveDays ?? 0,
        presentDays: parsed.presentDays ?? 0,
        absentDays: parsed.absentDays ?? 0,
        holidayDays: parsed.holidayDays ?? 0,
        lateMarkCount: parsed.lateMarkCount ?? 0,
        notes: parsed.notes ?? ''
      };
    } catch {
      return null;
    }
  };

  const frozenAttendanceSummaries = frozenAttendanceInputs
    .map((input) => input.attendanceSummary ?? parseFrozenAttendance(input.notes))
    .filter((summary): summary is FrozenAttendanceSummary => Boolean(summary))
    .sort((left, right) => left.employeeName.localeCompare(right.employeeName));
  const visibleFrozenAttendanceSummaries = freezeSummarySearch.trim().toLowerCase()
    ? frozenAttendanceSummaries.filter((summary) => {
        const searchTerm = freezeSummarySearch.trim().toLowerCase();
        return (
          summary.employeeName.toLowerCase().includes(searchTerm) ||
          (summary.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
          summary.notes.toLowerCase().includes(searchTerm)
        );
      })
    : frozenAttendanceSummaries;
  const filteredFrozenAttendanceSummaries = visibleFrozenAttendanceSummaries;
  const freezeTotalPages = Math.max(1, Math.ceil(filteredFrozenAttendanceSummaries.length / PAGE_SIZE));
  const freezeCurrentPage = Math.min(freezePage, freezeTotalPages);
  const visibleFreezeRows = filteredFrozenAttendanceSummaries.slice(
    (freezeCurrentPage - 1) * PAGE_SIZE,
    freezeCurrentPage * PAGE_SIZE
  );
  const canRecalculateAttendance =
    attendanceSummaryPrepared &&
    (data.period.status === 'open' || data.period.status === 'attendance_frozen');
  const isRecalculatingAttendance = pending && pendingAction === null && canRecalculateAttendance;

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

      const matchesDirection = inputDirectionFilter === 'all' || input.direction === inputDirectionFilter;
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

  const runStatusOptions = Array.from(new Set(data.runs.map((run) => run.status))).sort(compareText);
  const normalizedRunSearch = runSearch.trim().toLowerCase();
  const visibleRuns = [...data.runs]
    .filter((run) => {
      const matchesSearch =
        normalizedRunSearch.length === 0 ||
        [run.status, run.runType, new Date(run.createdAt).toLocaleString()]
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

      return (new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()) * direction;
    });
  const runTotalPages = Math.max(1, Math.ceil(visibleRuns.length / PAGE_SIZE));
  const runCurrentPage = Math.min(runPage, runTotalPages);
  const paginatedRuns = visibleRuns.slice((runCurrentPage - 1) * PAGE_SIZE, runCurrentPage * PAGE_SIZE);
  const perPayrollTotalPages = Math.max(1, Math.ceil(groupedInputBasedRowsByBehavior.perPayroll.length / PAGE_SIZE));
  const recurringTotalPages = Math.max(1, Math.ceil(groupedInputBasedRowsByBehavior.recurring.length / PAGE_SIZE));
  const perPayrollCurrentPage = Math.min(perPayrollPage, perPayrollTotalPages);
  const recurringCurrentPage = Math.min(recurringPage, recurringTotalPages);
  const visiblePerPayrollEmployeeRows = groupedInputBasedRowsByBehavior.perPayroll.slice(
    (perPayrollCurrentPage - 1) * PAGE_SIZE,
    perPayrollCurrentPage * PAGE_SIZE
  );
  const visibleRecurringEmployeeRows = groupedInputBasedRowsByBehavior.recurring.slice(
    (recurringCurrentPage - 1) * PAGE_SIZE,
    recurringCurrentPage * PAGE_SIZE
  );
  const drawerPerPayrollComponents = useMemo(
    () => availableAdjustmentCodes.filter((component) => component.inputBehavior === 'per_payroll'),
    [availableAdjustmentCodes]
  );
  const drawerRecurringComponents = useMemo(
    () => availableAdjustmentCodes.filter((component) => component.inputBehavior === 'employee_recurring'),
    [availableAdjustmentCodes]
  );
  const drawerSelectedComponent = useMemo(
    () =>
      availableAdjustmentCodes.find(
        (component) =>
          component.code === drawerInputType &&
          (drawerInputBehavior == null || component.inputBehavior === drawerInputBehavior)
      ) ?? null,
    [availableAdjustmentCodes, drawerInputBehavior, drawerInputType]
  );
  const drawerSelectedValue = drawerSelectedComponent?.savedAmount ?? null;
  const drawerSelectedBehavior = drawerSelectedComponent?.inputBehavior ?? null;
  const drawerIsRecurringOnly = drawerInputBehavior === 'employee_recurring' || drawerSelectedBehavior === 'employee_recurring';
  const drawerPerPayrollLimit =
    drawerSelectedBehavior === 'per_payroll' && drawerSelectedValue != null && drawerSelectedValue > 0
      ? drawerSelectedValue
      : null;
  const drawerEmployee = employeeOptions.find((employee) => employee.id === drawerEmployeeId) ?? null;

  const saveInput = () => {
    setStatusMessage(null);
    setError(null);

    if (drawerIsRecurringOnly) {
      setError('Employee recurring values are shown here for reference only.');
      return;
    }

    const parsedAmount = Number(drawerAmountOrValue);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid positive amount for the payroll adjustment.');
      return;
    }

    if (!drawerEmployeeId) {
      setError('Select an employee before saving the payroll adjustment.');
      return;
    }

    if (!drawerInputType.trim()) {
      setError('Select an input-based component before saving the payroll adjustment.');
      return;
    }

    if (drawerPerPayrollLimit != null && parsedAmount > drawerPerPayrollLimit) {
      setError(`Enter an amount not greater than ${formatNumber(drawerPerPayrollLimit)}.`);
      return;
    }

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/payroll/inputs', {
          method: 'POST',
          body: JSON.stringify({
            payrollPeriodId: periodId,
            employeeId: drawerEmployeeId,
            inputType: drawerInputType,
            amountOrValue:
              drawerInputDirection === 'deduction' ? -Math.abs(parsedAmount) : Math.abs(parsedAmount),
            notes: drawerNotes || null
          })
        });
        setStatusMessage(
          drawerInputDirection === 'deduction' ? 'Payroll deduction saved.' : 'Payroll earning adjustment saved.'
        );
        setDrawerAmountOrValue('');
        setDrawerNotes('');
        load();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save payroll input');
      }
    });
  };

  const deleteInput = () => {
    if (!deleteInputTarget || !drawerEmployeeId || !drawerInputType) {
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/payroll/inputs', {
          method: 'DELETE',
          body: JSON.stringify({
            payrollPeriodId: periodId,
            employeeId: drawerEmployeeId,
            inputType: drawerInputType
          })
        });
        setDeleteInputTarget(null);
        clearDrawerInputFields();
        setStatusMessage('Payroll adjustment deleted.');
        load();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete payroll adjustment');
      }
    });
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

  const journeySteps = getPayrollPeriodJourney(data.period.status);
  const latestRunId = data.runs[0]?.id ?? null;
  const stageTwoPrimaryAction =
    data.period.status === 'open' && frozenAttendanceInputs.length > 0
      ? {
          label: 'Finalize attendance',
          action: () => {
            setPendingAction('freeze-attendance');
          }
        }
      : data.period.status === 'attendance_frozen'
        ? {
            label: 'Open adjustments',
            action: () => {
              setWorkspaceStage('adjustments');
            }
          }
      : data.period.status === 'input_frozen' || data.period.status === 'draft_calculated'
        ? {
            label: data.period.status === 'draft_calculated' ? 'Recalculate payroll preview' : 'Generate payroll preview',
            action: () => {
              setPendingAction('run');
            }
          }
        : null;
  const showStageTwoRestore = data.period.status !== 'open' && data.period.status !== 'finalized';
  const getJourneyTargetStage = (stepKey: string): WorkspaceStage | null => {
    if (stepKey === 'attendance' || stepKey === 'adjustments' || stepKey === 'preview') {
      return stepKey;
    }

    return null;
  };
  const jumpToWorkspaceStage = (stage: WorkspaceStage) => {
    setWorkspaceStage(stage);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payroll period"
        title={data.period.periodLabel}
        subtitle="Follow the monthly payroll journey. The stage workspace switches between attendance, adjustments, preview, approval, and closure."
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
          value={getPayrollPeriodCurrentStage(data.period.status)}
          hint="The current business stage for this payroll period."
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

      <SectionCard
        title="Payroll journey"
        description="These five stages show the monthly payroll path from attendance to closure."
      >
        <div className="grid gap-3 md:grid-cols-5">
          {journeySteps.map((step) => {
            const targetStage = getJourneyTargetStage(step.key);
            const isSelected = targetStage === workspaceStage;
            const isClickable = targetStage !== null;
            const stateLabel =
              step.state === 'complete' ? 'Completed' : step.state === 'current' ? 'Current step' : 'Pending';
            const cardClassName = [
              'w-full h-full rounded-[var(--radius-lg)] border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2',
              isSelected
                ? 'border-[color:var(--brand)] bg-violet-50/70 shadow-sm'
                : step.state === 'current'
                  ? 'border-violet-200 bg-violet-50/30'
                  : step.state === 'complete'
                    ? 'border-[color:var(--border)] bg-[color:var(--surface-muted)] hover:border-slate-300'
                    : 'border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] opacity-85'
            ].join(' ');

            const stepCard = (
              <>
                <p
                  className={`text-xs uppercase tracking-[0.18em] ${
                    isSelected
                      ? 'text-[color:var(--brand)]'
                      : step.state === 'complete'
                        ? 'text-slate-500'
                        : step.state === 'current'
                          ? 'text-[color:var(--brand)]'
                          : 'text-[color:var(--text-soft)]'
                  }`}
                >
                  {stateLabel}
                </p>
                <p className="mt-2 font-semibold text-slate-900">{step.label}</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">{step.description}</p>
              </>
            );

            if (!isClickable) {
              return (
                <div key={step.key} className={cardClassName} aria-disabled="true" title="This step is informational only">
                  {stepCard}
                </div>
              );
            }

            return (
              <button
                key={step.key}
                type="button"
                className={cardClassName}
                aria-current={isSelected ? 'step' : undefined}
                onClick={() => {
                  jumpToWorkspaceStage(targetStage);
                }}
              >
                {stepCard}
              </button>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        label="Stage workspace"
        variant={workspaceStage === 'attendance' ? 'default' : 'muted'}
        title={
          workspaceStage === 'attendance'
            ? 'Finalize attendance'
            : workspaceStage === 'adjustments'
              ? 'Lock adjustments'
              : 'Generate payroll preview'
        }
        description={
          workspaceStage === 'attendance'
            ? 'This workspace now focuses only on the attendance handoff steps.'
            : workspaceStage === 'adjustments'
              ? 'This workspace now focuses on the adjustment stage before payroll preview.'
              : 'This workspace now shows the preview generation stage after adjustments are locked.'
        }
      >
        {workspaceStage === 'attendance' ? (
          <div ref={attendanceSectionRef} className="grid gap-4 lg:grid-cols-3">
            <div
              className={`rounded-[var(--radius-lg)] border p-5 transition ${
                attendanceSummaryPrepared
                  ? 'border-slate-200 bg-slate-50/80 opacity-75'
                  : 'border-[color:var(--border)] bg-white'
              }`}
            >
              <p
                className={`section-label ${
                  attendanceSummaryPrepared ? 'text-slate-400 line-through decoration-2 decoration-slate-300' : ''
                }`}
              >
                1. Finalize attendance report
              </p>
              {attendanceSummaryPrepared ? (
                <>
                  <p className="mt-2 text-sm leading-7 text-slate-500">
                    {attendanceFinalized
                      ? 'This attendance report is closed for payroll. The final summary is shown here for review.'
                      : 'This attendance report has been approved for payroll. Review the summary here, then finalize it into payroll.'}
                  </p>
                  <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                    <p>Summary records: {frozenAttendanceInputs.length}</p>
                    <p>LOP warnings: {lopWarningInputs.length}</p>
                    <p>
                      {attendanceFinalized ? 'Finalized at: ' : 'Ready for finalization: '}
                      {data.period.attendanceFrozenAt
                        ? formatDisplayDateTime(data.period.attendanceFrozenAt)
                        : 'Pending'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                    Finish the month on the attendance report page before payroll starts using the frozen snapshot.
                  </p>
                  <button
                    type="button"
                    className="btn-primary mt-4"
                    disabled={pending}
                    onClick={() => {
                      router.push(attendanceReportHref);
                    }}
                  >
                    Open attendance report
                  </button>
                </>
              )}
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-5">
              <p className="section-label">2. View summary</p>
              <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                After the report is finalized, payroll uses the frozen month summary instead of the live editable
                attendance.
              </p>
              <div className="mt-4 grid gap-3 text-sm text-[color:var(--text-muted)]">
                <p>Summary records: {frozenAttendanceInputs.length}</p>
                <p>LOP warnings: {lopWarningInputs.length}</p>
                <p>
                  {attendanceFinalized ? 'Finalized at: ' : 'Ready for finalization: '}
                  {data.period.attendanceFrozenAt
                    ? formatDisplayDateTime(data.period.attendanceFrozenAt)
                    : 'Pending'}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                {stageTwoPrimaryAction ? (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={pending}
                    onClick={stageTwoPrimaryAction.action}
                  >
                    {pending ? 'Processing...' : stageTwoPrimaryAction.label}
                  </button>
                ) : null}
                {canRecalculateAttendance ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={pending}
                    onClick={() => {
                      setPendingAction('recalculate-attendance');
                    }}
                  >
                    {isRecalculatingAttendance ? 'Recalculating attendance...' : 'Recalculate attendance'}
                  </button>
                ) : null}
                {showStageTwoRestore ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={pending}
                    onClick={() => {
                      setPendingAction('restore');
                    }}
                  >
                    Restore checkpoint
                  </button>
                ) : null}
              </div>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-5">
              <p className="section-label">3. Finalize attendance</p>
              <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                This is the final attendance handoff point where the approved report summary becomes the locked payroll
                snapshot.
              </p>
              <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                Click finalize in step 2 once the summary looks correct. After that, the adjustment stage opens automatically.
              </p>
            </div>
          </div>
        ) : workspaceStage === 'adjustments' ? (
          <div ref={adjustmentsSectionRef} className="space-y-4">
            <SectionCard
              label="Input-based setup"
              title="Employee input-based components"
              description="Tables below show the employees who have input-based salary components, grouped by whether they run per payroll or stay employee recurring."
              actions={
                <div className="flex flex-wrap gap-2">
                  {data.period.status === 'attendance_frozen' ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={pending}
                      onClick={() => {
                        setPendingAction('freeze-inputs');
                      }}
                    >
                      {pending && pendingAction === null ? 'Locking adjustments...' : 'Lock adjustments'}
                    </button>
                  ) : null}
                </div>
              }
            >
              <div className="flex flex-col space-y-4">
                <div className="order-2 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="section-label">Per payroll</p>
                      <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                        Each employee appears once. The row summarizes all per payroll components for that employee.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-[color:var(--text-muted)]">
                        Records: {groupedInputBasedRowsByBehavior.perPayroll.length}
                      </p>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          setPerPayrollSectionOpen((current) => !current);
                        }}
                      >
                        {perPayrollSectionOpen ? 'Collapse' : 'Expand'}
                      </button>
                    </div>
                  </div>

                  {perPayrollSectionOpen ? (
                    groupedInputBasedRowsByBehavior.perPayroll.length === 0 ? (
                      <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                        No per payroll input-based components are linked yet.
                      </div>
                    ) : (
                      <>
                        <div className="table-shell mt-4 overflow-x-auto rounded-2xl border border-[color:var(--border)] bg-white">
                          <table className="min-w-full text-sm">
                            <thead className="bg-slate-50 text-left text-slate-600">
                              <tr>
                                <th className="px-4 py-3 font-semibold">Employee</th>
                                <th className="px-4 py-3 font-semibold">Components</th>
                                <th className="px-4 py-3 font-semibold">Behavior</th>
                                <th className="px-4 py-3 font-semibold text-center">Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visiblePerPayrollEmployeeRows.map((row) => {
                                const componentCodes = row.components.map((component) => component.code).join(', ');
                                const componentNames = row.components.map((component) => component.name).join(', ');
                                const componentTypeLabels = Array.from(
                                  new Set(row.components.map((component) => component.componentType))
                                ).map((type) => (type === 'deduction' ? 'Deduction' : 'Earning'));
                                const primaryComponent = row.components[0];

                                return (
                                  <tr key={`per-payroll-${row.employeeId}`} className="border-t   border-[color:var(--border)]">
                                    <td className="px-4 py-4 font-medium text-slate-900">{row.employeeName}</td>
                                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                      <div className="space-y-1">
                                        <p>{componentCodes}</p>
                                        <p className="text-xs text-[color:var(--text-soft)]">{componentNames}</p>
                                      </div>
                                    </td>
                                    <td className="px-4 py-4">
                                      <span className="status-pill-brand">Per payroll</span>
                                    </td>
                                    <td className="px-4 py-4">
                                      <div className="flex flex-wrap gap-2 justify-center">
                                        {componentTypeLabels.map((label) => (
                                          <span
                                            key={`${row.employeeId}-${label}`}
                                            className={label === 'Deduction' ? 'status-pill-neutral' : 'status-pill-success'}
                                          >
                                            {label}
                                          </span>
                                        ))}
                                        <button
                                          type="button"
                                          className="btn-secondary"
                                          onClick={() => {
                                            openDrawerForEmployee(
                                              row.employeeId,
                                              primaryComponent.componentType,
                                              primaryComponent.code,
                                              primaryComponent.inputBehavior ?? 'per_payroll'
                                            );
                                          }}
                                        >
                                          Add/Edit adjustment
                                        </button>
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
                            Showing {visiblePerPayrollEmployeeRows.length} of {groupedInputBasedRowsByBehavior.perPayroll.length} employees.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={perPayrollCurrentPage <= 1}
                              onClick={() => {
                                setPerPayrollPage((current) => Math.max(1, current - 1));
                              }}
                            >
                              Previous
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={perPayrollCurrentPage >= perPayrollTotalPages}
                              onClick={() => {
                                setPerPayrollPage((current) => Math.min(perPayrollTotalPages, current + 1));
                              }}
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      </>
                    )
                  ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                      {groupedInputBasedRowsByBehavior.perPayroll.length} employee
                      {groupedInputBasedRowsByBehavior.perPayroll.length === 1 ? '' : 's'} hidden
                    </div>
                  )}
                </div>

                <div className="order-1 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="section-label">Employee recurring</p>
                      <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                        Existing saved values are shown here for reference and flow into payroll as-is.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-[color:var(--text-muted)]">
                        Records: {groupedInputBasedRowsByBehavior.recurring.length}
                      </p>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          setRecurringSectionOpen((current) => !current);
                        }}
                      >
                        {recurringSectionOpen ? 'Collapse' : 'Expand'}
                      </button>
                    </div>
                  </div>

                  {recurringSectionOpen ? (
                    groupedInputBasedRowsByBehavior.recurring.length === 0 ? (
                      <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                        No employee recurring input-based components are linked yet.
                      </div>
                    ) : (
                      <>
                        <div className="table-shell mt-4 overflow-x-auto rounded-2xl border border-[color:var(--border)] bg-white">
                          <table className="min-w-full text-sm">
                            <thead className="bg-slate-50 text-left text-slate-600">
                              <tr>
                                <th className="px-4 py-3 font-semibold">Employee</th>
                                <th className="px-4 py-3 font-semibold">Components</th>
                                <th className="px-4 py-3 font-semibold">Behavior</th>
                                <th className="px-4 py-3 font-semibold">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visibleRecurringEmployeeRows.map((row) => {
                                const componentCodes = row.components.map((component) => component.code).join(', ');
                                const componentNames = row.components.map((component) => component.name).join(', ');

                                return (
                                  <tr key={`recurring-${row.employeeId}`} className="border-t border-[color:var(--border)]">
                                    <td className="px-4 py-4 font-medium text-slate-900">{row.employeeName}</td>
                                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                      <div className="space-y-1">
                                        <p>{componentCodes}</p>
                                        <p className="text-xs text-[color:var(--text-soft)]">{componentNames}</p>
                                      </div>
                                    </td>
                                    <td className="px-4 py-4">
                                      <span className="status-pill-neutral">Employee recurring</span>
                                    </td>
                                    <td className="px-4 py-4">
                                      <button
                                        type="button"
                                        className="btn-secondary"
                                          onClick={() => {
                                            const primaryComponent = row.components[0];
                                            openDrawerForEmployee(
                                              row.employeeId,
                                              primaryComponent.componentType,
                                              primaryComponent.code,
                                              primaryComponent.inputBehavior ?? 'per_payroll'
                                            );
                                          }}
                                        >
                                        View
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <p className="text-sm text-[color:var(--text-muted)]">
                            Showing {visibleRecurringEmployeeRows.length} of {groupedInputBasedRowsByBehavior.recurring.length} employees.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={recurringCurrentPage <= 1}
                              onClick={() => {
                                setRecurringPage((current) => Math.max(1, current - 1));
                              }}
                            >
                              Previous
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={recurringCurrentPage >= recurringTotalPages}
                              onClick={() => {
                                setRecurringPage((current) => Math.min(recurringTotalPages, current + 1));
                              }}
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      </>
                    )
                  ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                      {groupedInputBasedRowsByBehavior.recurring.length} employee
                      {groupedInputBasedRowsByBehavior.recurring.length === 1 ? '' : 's'} hidden
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>

            <div className="grid gap-4 ">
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
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleInputSort('employeeName'); }}>
                                Employee
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleInputSort('employeeCode'); }}>
                                Code
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleInputSort('inputType'); }}>
                                Adjustment
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleInputSort('direction'); }}>
                                Type
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleInputSort('amountOrValue'); }}>
                                Amount
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">Notes</th>
                            <th className="px-4 py-3 font-semibold">Navigation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleManualInputRows.map((input) => (
                            <tr key={input.id} className="border-t border-[color:var(--border)]">
                              <td className="px-4 py-4 font-medium text-slate-900">
                                {input.employeeName ?? input.employeeId}
                              </td>
                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                {input.employeeCode ?? 'No employee code'}
                              </td>
                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                {formatInputTypeLabel(input.inputType)}
                              </td>
                              <td className="px-4 py-4">
                                <span
                                  className={input.direction === 'deduction' ? 'status-pill-neutral' : 'status-pill-success'}
                                >
                                  {input.direction === 'deduction' ? 'Deduction' : 'Earning'}
                                </span>
                              </td>
                              <td className="px-4 py-4 font-semibold text-slate-900">
                                {Math.abs(input.amountOrValue).toFixed(2)}
                              </td>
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
            </div>
          </div>
        ) : (
          <div ref={previewSectionRef} className="space-y-4">
            <SectionCard
              title="Payroll preview"
              description="Open the month's calculated preview to review and approve payroll."
              actions={
                stageTwoPrimaryAction ? (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={pending}
                    onClick={stageTwoPrimaryAction.action}
                  >
                    {stageTwoPrimaryAction.label}
                  </button>
                ) : null
              }
            >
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
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleRunSort('createdAt'); }}>
                                Created
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleRunSort('status'); }}>
                                Status
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              <button type="button" onClick={() => { toggleRunSort('employeeCount'); }}>
                                Employees
                              </button>
                            </th>
                            <th className="px-4 py-3 font-semibold">Review</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedRuns.map((run) => (
                            <tr key={run.id} className="border-t border-[color:var(--border)]">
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
          </div>
        )}
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close additional payroll inputs drawer"
            className="app-drawer-backdrop"
            onClick={closeDrawer}
          />
          <aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Payroll adjustment">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">{drawerIsRecurringOnly ? 'Employee recurring' : 'Per payroll adjustment'}</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {drawerIsRecurringOnly
                    ? 'View recurring value'
                    : drawerExistingInput
                      ? 'Edit payroll adjustment'
                      : 'Add payroll adjustment'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  {drawerIsRecurringOnly
                    ? 'This recurring assignment is read only. Review the saved component value here.'
                    : 'Enter a one-time earning or deduction for this payroll period. It will not change the employee\'s recurring salary assignment.'}
                </p>
              </div>
              <button type="button" onClick={closeDrawer} className="btn-secondary">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-6">
              {error ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">
                  {error}
                </div>
              ) : null}

              {drawerEmployeeId ? (
                drawerIsRecurringOnly ? (
                  <div className="space-y-4">
                    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="section-label">Recurring components</p>
                          <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                            These values come from the employee assignment and are shown read only.
                          </p>
                        </div>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Components: {drawerRecurringComponents.length}
                        </p>
                      </div>

                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3">
                          <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Employee</p>
                          <p className="mt-2 font-semibold text-slate-900">
                            {employeeOptions.find((employee) => employee.id === drawerEmployeeId)?.displayName ?? drawerEmployeeId}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3">
                          <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Selected code</p>
                          <p className="mt-2 text-2xl font-semibold text-slate-900">
                            {drawerInputType || 'All recurring'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 overflow-x-auto rounded-2xl border border-[color:var(--border)] bg-white">
                        <table className="min-w-full text-sm">
                          <thead className="bg-slate-50 text-left text-slate-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Code</th>
                              <th className="px-4 py-3 font-semibold">Name</th>
                              <th className="px-4 py-3 font-semibold">Type</th>
                              <th className="px-4 py-3 font-semibold">Saved amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {drawerRecurringComponents.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-6 text-center text-[color:var(--text-muted)]">
                                  No recurring components are available for this employee yet.
                                </td>
                              </tr>
                            ) : (
                              drawerRecurringComponents.map((component) => (
                                <tr key={`${component.componentId}-${component.code}`} className="border-t border-[color:var(--border)]">
                                  <td className="px-4 py-3 font-semibold text-slate-900">{component.code}</td>
                                  <td className="px-4 py-3 text-slate-700">{component.name}</td>
                                  <td className="px-4 py-3">
                                    <span
                                      className={
                                        component.componentType === 'earning'
                                          ? 'status-pill-success'
                                          : 'status-pill-neutral'
                                      }
                                    >
                                      {component.componentType === 'earning' ? 'Earning' : 'Deduction'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-slate-900">
                                    {component.savedAmount != null ? formatNumber(component.savedAmount) : 'Not set'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-4 rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                        Select a recurring value above to inspect its saved amount. All listed recurring components flow
                        into payroll as-is.
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mb-4 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-950">
                      <p className="font-semibold">
                        {drawerExistingInput ? 'Updating' : 'Adding'} a one-time adjustment
                      </p>
                      <p className="mt-1">
                        {drawerEmployee?.displayName ?? drawerEmployeeId}
                        {drawerSelectedComponent ? ` → ${drawerSelectedComponent.name}` : ' → Select a component'}
                        {drawerSelectedComponent
                          ? ` (${drawerSelectedComponent.componentType === 'earning' ? 'Earning' : 'Deduction'})`
                          : ''}
                      </p>
                    </div>
                  </>
                )
              ) : null}

              <div className="space-y-4 text-sm text-[color:var(--text-muted)]">
                {drawerEmployeeId ? (
                  <>
                    {drawerExistingInput && !drawerIsRecurringOnly ? (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
                        <p className="font-semibold">Existing value loaded</p>
                        <p className="mt-1 text-sm">
                          The saved one-time amount is loaded below. Saving will replace it for this payroll period.
                        </p>
                      </div>
                    ) : null}

                    {!drawerIsRecurringOnly ? (
                      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="section-label">Per payroll</p>
                            <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                              Select the component to adjust. Its earning or deduction type is applied automatically.
                              Configured value comes from the salary structure; payroll input is specific to this
                              payroll period.
                            </p>
                          </div>
                          <p className="text-sm text-[color:var(--text-muted)]">
                            Records: {drawerPerPayrollComponents.length}
                          </p>
                        </div>

                        {drawerPerPayrollComponents.length === 0 ? (
                          <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                            No per payroll components are available for this employee yet.
                          </div>
                        ) : (
                          <>
                            <div className="table-shell mt-4 overflow-x-auto rounded-2xl border border-[color:var(--border)] bg-white">
                            <table className="min-w-full text-sm">
                              <thead className="bg-slate-50 text-left text-slate-600">
                                <tr>
                                  <th className="px-4 py-3 font-semibold">Code</th>
                                  <th className="px-4 py-3 font-semibold">Name</th>
                                  <th className="px-4 py-3 font-semibold">Type</th>
                                  <th className="px-4 py-3 font-semibold">Configured value</th>
                                  <th className="px-4 py-3 font-semibold">Payroll input</th>
                                  <th className="px-4 py-3 font-semibold">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {drawerPerPayrollComponents.map((component) => {
                                  const isSelected = drawerInputType === component.code;
                                  const existingValue = recurringInputLookup.get(
                                    getPayrollInputLookupKey(drawerEmployeeId, component.code)
                                  );

                                  return (
                                    <tr
                                      key={`${component.componentId}-${component.code}`}
                                      className={isSelected ? 'bg-violet-50/80' : 'border-t border-[color:var(--border)]'}
                                    >
                                      <td className="px-4 py-3 font-semibold text-slate-900">{component.code}</td>
                                      <td className="px-4 py-3 text-slate-700">{component.name}</td>
                                      <td className="px-4 py-3">
                                        <span
                                          className={
                                            component.componentType === 'earning'
                                              ? 'status-pill-success'
                                              : 'status-pill-neutral'
                                          }
                                        >
                                          {component.componentType === 'earning' ? 'Earning' : 'Deduction'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 text-slate-700">
                                        {component.valueMode === 'percent'
                                          ? `${component.configuredValue.toFixed(2)}% (${component.savedAmount?.toFixed(2) ?? '0.00'})`
                                          : component.configuredValue.toFixed(2)}
                                      </td>
                                      <td className="px-4 py-3 text-slate-700">
                                        {existingValue ? Math.abs(existingValue.amountOrValue).toFixed(2) : 'Not entered'}
                                      </td>
                                      <td className="px-4 py-3">
                                        <button
                                          type="button"
                                          className={isSelected ? 'btn-primary' : 'btn-secondary'}
                                          onClick={() => {
                                            chooseDrawerComponent(component);
                                          }}
                                        >
                                          {isSelected ? 'Editing value' : 'Enter value'}
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                            </div>
                            {drawerSelectedComponent ? (
                              <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50/60 p-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div>
                                    <p className="section-label">Enter adjustment value</p>
                                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                                      {drawerSelectedComponent.name} ·{' '}
                                      {drawerSelectedComponent.componentType === 'earning' ? 'Earning' : 'Deduction'}
                                    </p>
                                  </div>
                                  {drawerPerPayrollLimit != null ? (
                                    <p className="text-sm text-[color:var(--text-muted)]">
                                      Maximum: {formatNumber(drawerPerPayrollLimit)}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="mt-4 grid gap-4 md:grid-cols-2">
                                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                                    Amount for this payroll
                                    <input
                                      ref={drawerAmountInputRef}
                                      value={drawerAmountOrValue}
                                      onChange={(event) => {
                                        setDrawerAmountOrValue(event.target.value.replace(/[^0-9]/g, ''));
                                      }}
                                      className="control-input"
                                      type="text"
                                      inputMode="numeric"
                                      pattern="[0-9]*"
                                      placeholder="e.g. 5000"
                                    />
                                  </label>
                                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                                    Notes (optional)
                                    <input
                                      value={drawerNotes}
                                      onChange={(event) => {
                                        setDrawerNotes(event.target.value);
                                      }}
                                      className="control-input"
                                      placeholder="Add a reason or reference"
                                    />
                                  </label>
                                </div>
                                <div className="mt-4 flex flex-wrap gap-3">
                                  <button
                                    type="button"
                                    onClick={saveInput}
                                    disabled={!drawerAmountOrValue || pending}
                                    className="btn-primary"
                                  >
                                    {pending ? 'Saving...' : drawerExistingInput ? 'Update adjustment' : 'Save adjustment'}
                                  </button>
                                  {drawerExistingInput ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeleteInputTarget({
                                          employeeName: drawerEmployee?.displayName ?? drawerEmployeeId,
                                          componentName: drawerSelectedComponent.name,
                                          inputType: drawerInputType
                                        });
                                      }}
                                      disabled={pending}
                                      className="btn-secondary text-rose-700"
                                    >
                                      Delete adjustment
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                    Pick an employee first, then the per payroll and employee recurring sections will appear here.
                  </div>
                )}
              </div>

              {!drawerIsRecurringOnly ? (
                <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                  Select an employee and component, then enter a positive amount. The selected component determines
                  whether the adjustment is an earning or deduction. A deduction is recorded automatically with the
                  correct payroll sign.
                </p>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={closeDrawer} className="btn-secondary" disabled={pending}>
                  Close
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

              {attendanceSummaryPrepared ? (
        <SectionCard
          label="Payroll snapshot"
          title={data.period.status === 'open' ? 'Prepared attendance summary' : 'Frozen attendance summary'}
          description={
            workspaceStage === 'adjustments' || workspaceStage === 'preview'
              ? 'This frozen attendance snapshot is loaded from payroll because attendance has already been finalized.'
              : 'Attendance, leave, holidays, and payable days are snapshot when attendance is frozen.'
          }
          actions={
            <div className="flex flex-wrap gap-2">
              {canRecalculateAttendance ? (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    setPendingAction('recalculate-attendance');
                  }}
                >
                  {isRecalculatingAttendance ? 'Recalculating attendance...' : 'Recalculate attendance'}
                </button>
              ) : null}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setFreezeSummaryOpen((current) => !current);
                }}
              >
                {freezeSummaryOpen ? 'Collapse freeze data' : 'Expand freeze data'}
              </button>
            </div>
          }
        >
          {freezeSummaryOpen ? (
            <div className="space-y-4">
              <div className="rounded-[var(--radius-lg)] border border-rose-200 bg-rose-50 px-4 py-4 text-rose-900">
                <p className="font-semibold">LOP warning records: {lopWarningInputs.length}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {lopWarningInputs.slice(0, 6).map((input) => {
                    const summary = input.attendanceSummary ?? parseFrozenAttendance(input.notes);
                    const label = summary?.employeeName ?? input.employeeName ?? input.employeeId;

                    return (
                      <span
                        key={input.id}
                        className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-700"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <input
                  type="search"
                  value={freezeSummarySearch}
                  onChange={(event) => {
                    setFreezeSummarySearch(event.target.value);
                  }}
                  placeholder="Search employee or code"
                  className="control-input min-w-0"
                />
                <div className="rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-[color:var(--text-muted)]">
                  Records: {visibleFrozenAttendanceSummaries.length}
                </div>
                <div className="rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-[color:var(--text-muted)]">
                  Page 1 of 1
                </div>
                <div className="rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-[color:var(--text-muted)]">
                  Freeze note view
                </div>
              </div>

              <div className="table-shell max-h-[520px] overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                      <th className="px-4 py-3 font-semibold">
                        Employee
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Code
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Month days
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Pre-joining
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Window working
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Off day
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Present
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Half day count
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Paid leave
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        LOP
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Absent
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Holiday
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Working payable
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Late marks
                      </th>
                      {/* <th className="px-4 py-3 font-semibold">
                        Freeze note
                      </th> */}
                      <th className="px-4 py-3 font-semibold">Navigation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFreezeRows.length === 0 ? (
                      <tr>
                        <td colSpan={15} className="px-4 py-8 text-center text-[color:var(--text-muted)]">
                          No frozen attendance records match the current filters.
                        </td>
                      </tr>
                    ) : (
                      visibleFreezeRows.map((summary) => {
                        const hasLopWarning = summary.lopDays >= 0.5;

                        return (
                          <tr
                            key={summary.employeeId}
                            className={hasLopWarning ? 'bg-rose-50/60' : 'bg-white'}
                          >
                            <th className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-left font-medium text-slate-900">
                              <span className="block">{summary.employeeName}</span>
                              <span
                                className={`mt-2 inline-flex rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] ${
                                  hasLopWarning
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {hasLopWarning ? 'LOP alert' : 'Clear'}
                              </span>
                            </th>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-slate-700">
                              {summary.employeeCode ?? 'No code'}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.monthDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.preJoiningNonServiceDays ?? 0}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.workingDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.offDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.presentDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {getHalfDayCount(summary.halfDayDays)}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.paidLeaveDays}
                            </td>
                            <td className={`border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center font-semibold ${hasLopWarning ? 'text-rose-700' : 'text-slate-900'}`}>
                              {summary.lopDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.absentDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.holidayDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center font-semibold text-emerald-700">
                              {summary.payableDays}
                            </td>
                            <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                              {summary.lateMarkCount}
                            </td>
                            {/* <td className="border-b border-[color:var(--border-soft)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                              {summary.notes}
                            </td> */}
                            <td className="border-b border-[color:var(--border-soft)] px-4 py-3">
                              <div className="flex flex-wrap gap-2">
                                <Link
                                  href={buildAttendanceHref(
                                    summary.employeeId,
                                    data.period.startDate,
                                    data.period.endDate
                                  )}
                                  className="btn-secondary no-underline"
                                >
                                  Attendance
                                </Link>
                                <Link href={`/app/employees/${summary.employeeId}`} className="btn-secondary no-underline">
                                  Profile
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[color:var(--text-muted)]">
                  Showing {visibleFreezeRows.length} of {filteredFrozenAttendanceSummaries.length} frozen records.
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
            </div>
          ) : null}
        </SectionCard>
      ) : null}

      {pendingAction ? (
        <ConfirmModal
          open={Boolean(pendingAction)}
          title={getActionConfirmation().title}
          message={getActionConfirmation().message}
          confirmLabel={pending ? 'Processing...' : getActionConfirmation().confirmLabel}
          confirmButtonClassName={getActionConfirmation().confirmButtonClassName}
          pending={pending}
          onConfirm={confirmPendingAction}
          onCancel={() => {
            setPendingAction(null);
          }}
        />
      ) : null}
      {deleteInputTarget ? (
        <ConfirmModal
          open
          title="Delete payroll adjustment?"
          message={
            <p>
              This will remove the saved <strong>{deleteInputTarget.componentName}</strong> adjustment for{' '}
              <strong>{deleteInputTarget.employeeName}</strong> from this payroll period.
            </p>
          }
          confirmLabel={pending ? 'Deleting...' : 'Delete adjustment'}
          confirmButtonClassName="btn-secondary text-rose-700"
          pending={pending}
          onConfirm={deleteInput}
          onCancel={() => {
            setDeleteInputTarget(null);
          }}
        />
      ) : null}
      <ActionFeedbackModal
        open={Boolean(statusMessage || error)}
        kind={error ? 'error' : 'success'}
        title={error ? 'Payroll action failed' : 'Payroll action completed'}
        message={error ?? statusMessage ?? ''}
        onClose={() => {
          setStatusMessage(null);
          setError(null);
        }}
      />
    </div>
  );
}
