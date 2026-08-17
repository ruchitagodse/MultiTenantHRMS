'use client';

import { useEffect, useMemo, useState } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate } from '@/shared/config/date-display';

type Actor = { id: string; user: { displayName: string | null; email: string } } | null;

type MasterValue = {
  id: string;
  value: string;
  noteRequired?: boolean;
};

type ActivityEvent = {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actorMembership: Actor;
};

type ConversionEvent = {
  id: string;
  notifiedDate: string;
  windowEndDate: string | null;
  withinWindow: boolean;
  feeEventId: string | null;
  feeBasis: string | null;
  feeValueComputedInr: string | null;
  transitionDate: string | null;
  newPayrollRelationship: string;
  conversionLetterRef: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type Offboarding = {
  id: string;
  lastWorkingDay: string | null;
  initiationRemarks: string | null;
  assetReturnChecklistRef: string | null;
  assetReturnComplete: boolean;
  accessDeprovisionComplete: boolean;
  finalInvoiceId: string | null;
  finalSettlementStatus: string;
  finalSettlementRecordedAt: string | null;
  finalSettlementRemarks: string | null;
  exitInterviewDone: boolean;
  exitInterviewRemarks: string | null;
  abscondingFlagSet: boolean;
  replacementGuaranteeOutcome: string | null;
  status: string;
  offboardingReason: {
    id: string;
    value: string;
    category: string;
    noteRequired: boolean;
    behaviorFlags: Record<string, unknown> | null;
  };
};

type Contract = {
  id: string;
  status: string;
  conversionEligible: boolean;
  windowBasis: string | null;
  windowDays: number | null;
  feeBasis: string | null;
  feeValue: string | null;
  billingCycleDay: number | null;
  lastWorkingDay: string | null;
  clientBillingRateMonthlyInr: string | null;
  candidateCostMonthlyInr: string | null;
  overheadPercent: string | null;
  createdAt: string;
  updatedAt: string;
  employee: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
  };
  client: {
    id: string;
    name: string;
    code: string;
  };
  currentTerm: {
    id: string;
    version: number;
    startDate: string;
    endDate: string | null;
    clientBillingRateMonthlyInr: string | null;
    candidateCostMonthlyInr: string | null;
    isCurrent: boolean;
  } | null;
  terms: Array<{
    id: string;
    version: number;
    startDate: string;
    endDate: string | null;
    clientBillingRateMonthlyInr: string | null;
    candidateCostMonthlyInr: string | null;
    isCurrent: boolean;
  }>;
  placement: {
    id: string;
    placementType: string;
    payrollRelationship: string;
    placementDate: string;
    replacementGuaranteeStartDate: string | null;
    replacementGuaranteeDays: number | null;
    onboardingCase: {
      id: string;
      overallStatus: string;
      assetAllocations: Array<{
        id: string;
        providedBy: string;
        status: string;
        assetAccessType: {
          id: string;
          name: string;
        };
      }>;
    } | null;
    candidateRequisition: {
      id: string;
      candidate: {
        id: string;
        fullName: string;
        email: string | null;
        phone: string | null;
      };
      requisition: {
        id: string;
        requisitionCode: string;
        positionTitle: string;
        commercialModel: string;
        payrollRelationship: string;
        client: {
          id: string;
          name: string;
          code: string;
        };
      };
    };
  };
  activityEvents?: ActivityEvent[];
  conversionEvents?: ConversionEvent[];
  offboarding: Offboarding | null;
  derivedAlerts?: {
    conversionWindow: {
      windowEndDate: string | null;
      daysRemaining: number | null;
      isExpired: boolean;
      shouldAlertD30: boolean;
    };
    contractEnd: {
      endDate: string | null;
      daysRemaining: number | null;
      shouldAlertD45: boolean;
      shouldAlertD15: boolean;
      isExpired: boolean;
    };
  };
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

const statusLabel = (value: string | null | undefined) =>
  value ? value.replace(/_/g, ' ') : '-';



const formatMoney = (value: string | null | undefined) => {
  if (!value) {
    return '-';
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return '-';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

const describeDaysRemaining = (daysRemaining: number | null) => {
  if (daysRemaining === null) {
    return '-';
  }
  if (daysRemaining < 0) {
    return `${Math.abs(daysRemaining)} day(s) ago`;
  }
  if (daysRemaining === 0) {
    return 'Today';
  }
  return `${daysRemaining} day(s) left`;
};

const isConvertedContract = (contract: Pick<Contract, 'conversionEvents'>) =>
  Boolean(contract.conversionEvents?.some((event) => Boolean(event.transitionDate)));

const getContractClosureLabel = (contract: Pick<Contract, 'conversionEvents'>) =>
  isConvertedContract(contract) ? 'Transitioned' : 'LWD';

const getContractClosureFieldLabel = (contract: Pick<Contract, 'conversionEvents'>) =>
  isConvertedContract(contract) ? 'Transition date' : 'LWD';

const actorLabel = (actor: Actor) =>
  actor?.user.displayName?.trim() || actor?.user.email || 'System';

const InlineSpinner = () => (
  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent align-[-0.125em]" />
);

const contractEventLabel = (eventType: string) => {
  const labels: Record<string, string> = {
    hire_contract_created: 'Contract created',
    hire_contract_hold: 'Contract put on hold',
    hire_contract_resumed: 'Contract resumed',
    hire_contract_extended: 'Contract extended',
    hire_contract_lwd_recorded: 'Last working day updated',
    hire_contract_terminated: 'Contract terminated',
    hire_offboarding_initiated: 'Offboarding initiated',
    hire_offboarding_lwd_confirmed: 'Offboarding LWD confirmed',
    hire_offboarding_assets_updated: 'Asset return updated',
    hire_offboarding_access_deprovisioned: 'Access de-provisioned',
    hire_offboarding_final_settlement_recorded: 'Final settlement recorded',
    hire_offboarding_exit_interview_recorded: 'Exit interview recorded',
    hire_offboarding_absconding_flagged: 'Absconding flag set',
    hire_offboarding_completed: 'Offboarding completed'
  };

  return labels[eventType] ?? statusLabel(eventType);
};

const toDateInputValue = (value: string | null | undefined) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString().slice(0, 10);
};

type ContractAction =
  | 'hold'
  | 'resume'
  | 'extend'
  | 'lwd'
  | 'terminate'
  | 'offboarding-initiate'
  | 'offboarding-update'
  | 'conversion-initiate'
  | 'conversion-assess'
  | 'conversion-transition'
  | 'conversion-letter'
  | null;

export function HireContractsManager() {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return '-';
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const [contracts, setContracts] = useState<Contract[]>([]);
  const [offboardingReasons, setOffboardingReasons] = useState<MasterValue[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'overview' | 'conversion' | 'offboarding' | 'actions' | 'audit'>('overview');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<ContractAction>(null);
  const [holdReason, setHoldReason] = useState('');
  const [resumeReason, setResumeReason] = useState('');
  const [extendStartDate, setExtendStartDate] = useState('');
  const [extendEndDate, setExtendEndDate] = useState('');
  const [extendBillingRate, setExtendBillingRate] = useState('');
  const [extendCandidateCost, setExtendCandidateCost] = useState('');
  const [extendRemarks, setExtendRemarks] = useState('');
  const [lastWorkingDay, setLastWorkingDay] = useState('');
  const [lastWorkingDayRemarks, setLastWorkingDayRemarks] = useState('');
  const [offboardingReasonId, setOffboardingReasonId] = useState('');
  const [offboardingLastWorkingDay, setOffboardingLastWorkingDay] = useState('');
  const [offboardingRemarks, setOffboardingRemarks] = useState('');
  const [offboardingChecklistRef, setOffboardingChecklistRef] = useState('');
  const [offboardingSettlementStatus, setOffboardingSettlementStatus] = useState('pending');
  const [offboardingSettlementRemarks, setOffboardingSettlementRemarks] = useState('');
  const [offboardingExitRemarks, setOffboardingExitRemarks] = useState('');
  const [conversionNotifiedDate, setConversionNotifiedDate] = useState('');
  const [conversionPayrollRelationship, setConversionPayrollRelationship] = useState('client_payroll');
  const [conversionRemarks, setConversionRemarks] = useState('');
  const [conversionTransitionDate, setConversionTransitionDate] = useState('');

  const updateConversionNotifiedDate = (value: string) => {
    setConversionNotifiedDate(value);
  };

  const updateConversionTransitionDate = (value: string) => {
    setConversionTransitionDate(value);
  };

  const normalizedSearch = search.trim();

  const selectedContract = contracts.find((contract) => contract.id === selectedContractId) ?? null;
  const activeConversion = selectedContract?.conversionEvents?.[0] ?? null;
  const agencyAssets =
    selectedContract?.placement.onboardingCase?.assetAllocations.filter(
      (asset) => asset.providedBy === 'agency'
    ) ?? [];
  const isOffboardingLocked = selectedContract?.offboarding?.status === 'completed';

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      const query = new URLSearchParams();
      if (search.trim()) {
        query.set('search', search.trim());
      }
      if (status) {
        query.set('status', status);
      }

      const response = await requestJson<{ contracts: Contract[] }>(
        `/api/v1/hire/contracts${query.toString() ? `?${query.toString()}` : ''}`
      );
      setContracts(response.contracts);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load contracts');
    } finally {
      setLoading(false);
    }
  };

  const replaceContract = (updated: Contract) => {
    setContracts((current) =>
      current.map((contract) => (contract.id === updated.id ? updated : contract))
    );
  };

  const resolveOffboardingLastWorkingDayInput = () => {
    if (offboardingLastWorkingDay) {
      return offboardingLastWorkingDay;
    }
    if (lastWorkingDay) {
      return lastWorkingDay;
    }
    return toDateInputValue(selectedContract?.offboarding?.lastWorkingDay ?? selectedContract?.lastWorkingDay);
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadData();
    }, normalizedSearch ? 250 : 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [normalizedSearch, status]);

  useEffect(() => {
    const loadOffboardingReasons = async () => {
      try {
        const response = await requestJson<{ values: MasterValue[] }>(
          '/api/v1/hire/masters/reasons?reasonKind=offboarding'
        );
        setOffboardingReasons(response.values);
      } catch {
        setOffboardingReasons([]);
      }
    };

    void loadOffboardingReasons();
  }, []);

  useEffect(() => {
    if (!selectedContract) {
      setActionError(null);
      return;
    }

    setHoldReason('');
    setResumeReason('');
    setExtendStartDate(selectedContract.currentTerm?.endDate ? toDateInputValue(selectedContract.currentTerm.endDate) : '');
    setExtendEndDate('');
    setExtendBillingRate(selectedContract.clientBillingRateMonthlyInr ?? '');
    setExtendCandidateCost(selectedContract.candidateCostMonthlyInr ?? '');
    setExtendRemarks('');
    setLastWorkingDay(toDateInputValue(selectedContract.lastWorkingDay));
    setLastWorkingDayRemarks('');
    setOffboardingReasonId(selectedContract.offboarding?.offboardingReason.id ?? '');
    setOffboardingLastWorkingDay(
      toDateInputValue(selectedContract.offboarding?.lastWorkingDay ?? selectedContract.lastWorkingDay)
    );
    setOffboardingRemarks(selectedContract.offboarding?.initiationRemarks ?? '');
    setOffboardingChecklistRef(selectedContract.offboarding?.assetReturnChecklistRef ?? '');
    setOffboardingSettlementStatus(selectedContract.offboarding?.finalSettlementStatus ?? 'pending');
    setOffboardingSettlementRemarks(selectedContract.offboarding?.finalSettlementRemarks ?? '');
    setOffboardingExitRemarks(selectedContract.offboarding?.exitInterviewRemarks ?? '');
    setConversionNotifiedDate(toDateInputValue(new Date().toISOString()));
    setConversionPayrollRelationship('client_payroll');
    setConversionRemarks('');
    setConversionTransitionDate('');
    setActionError(null);
  }, [selectedContract]);

  const submitContractAction = async (
    action: Exclude<ContractAction, null>,
    path: string,
    body: Record<string, unknown>
  ) => {
    if (!selectedContractId) {
      return;
    }

    setActionLoading(action);
    setActionError(null);

    try {
      const response = await requestJson<{ contract: Contract }>(
        `/api/v1/hire/contracts/${selectedContractId}/${path}`,
        {
          method: path === 'last-working-day' ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        }
      );
      replaceContract(response.contract);
    } catch (submitError) {
      setActionError(submitError instanceof Error ? submitError.message : 'Unable to update contract');
    } finally {
      setActionLoading(null);
    }
  };

  const submitConversionAction = async (
    action: Extract<
      ContractAction,
      'conversion-initiate' | 'conversion-assess' | 'conversion-transition' | 'conversion-letter'
    >,
    endpoint: string,
    body?: Record<string, unknown>
  ) => {
    setActionLoading(action);
    setActionError(null);

    try {
      const response = await requestJson<{ contract: Contract }>(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: body ? JSON.stringify(body) : undefined
      });
      replaceContract(response.contract);
    } catch (submitError) {
      setActionError(
        submitError instanceof Error ? submitError.message : 'Unable to update conversion'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const submitOffboardingInitiation = async () => {
    if (!selectedContract) {
      return;
    }

    setActionLoading('offboarding-initiate');
    setActionError(null);

    try {
      const response = await requestJson<{ contract: Contract }>(
        `/api/v1/hire/placements/${selectedContract.placement.id}/offboarding`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            offboardingReasonId,
            lastWorkingDay: offboardingLastWorkingDay || null,
            initiationRemarks: offboardingRemarks || null
          })
        }
      );
      replaceContract(response.contract);
    } catch (submitError) {
      setActionError(
        submitError instanceof Error ? submitError.message : 'Unable to initiate offboarding'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const submitOffboardingUpdate = async (body: Record<string, unknown>) => {
    if (!selectedContract?.offboarding) {
      return;
    }

    setActionLoading('offboarding-update');
    setActionError(null);

    try {
      const response = await requestJson<{ contract: Contract }>(
        `/api/v1/hire/offboardings/${selectedContract.offboarding.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        }
      );
      replaceContract(response.contract);
    } catch (submitError) {
      setActionError(
        submitError instanceof Error ? submitError.message : 'Unable to update offboarding'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const submitLastWorkingDay = async () => {
    if (!selectedContract) {
      return;
    }

    if (!lastWorkingDay) {
      setActionError('Last working day is required before you can save this update.');
      return;
    }

    if (selectedContract.offboarding) {
      setOffboardingLastWorkingDay(lastWorkingDay);
      await submitOffboardingUpdate({
        lastWorkingDay,
        exitInterviewRemarks: selectedContract.offboarding.exitInterviewRemarks ?? null
      });
      return;
    }

    await submitContractAction('lwd', 'last-working-day', {
      lastWorkingDay,
      remarks: lastWorkingDayRemarks
    });
  };

  const activeCount = useMemo(
    () => contracts.filter((contract) => contract.status === 'active').length,
    [contracts]
  );
  const conversionEligibleCount = useMemo(
    () => contracts.filter((contract) => contract.conversionEligible).length,
    [contracts]
  );
  const endingSoonCount = useMemo(
    () =>
      contracts.filter((contract) => {
        const endDate = contract.currentTerm?.endDate;
        if (!endDate) {
          return false;
        }
        const diff = new Date(endDate).getTime() - Date.now();
        return diff >= 0 && diff <= 1000 * 60 * 60 * 24 * 45;
      }).length,
    [contracts]
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Active contracts" value={activeCount} hint="Currently billable or running contractor deployments." tone="success" />
        <StatCard label="Conversion eligible" value={conversionEligibleCount} hint="Contracts that can move into a conversion flow later." />
        <StatCard label="Ending in 45 days" value={endingSoonCount} hint="Useful for extension and conversion planning." tone="warning" />
      </div>

      <SectionCard
        title="Contract book"
      >
        <div className="grid gap-3 border-b border-slate-200 px-5 py-4 md:grid-cols-[minmax(0,1.2fr)_0.95fr_0.8fr_0.8fr_0.8fr]">
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Search</span>
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); }}
              placeholder="Candidate, requisition, client"
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Status</span>
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value); }}
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="extended">Extended</option>
              <option value="on_hold">On hold</option>
              <option value="conversion_in_progress">Conversion in progress</option>
              <option value="completed">Completed</option>
              <option value="terminated">Terminated</option>
            </select>
          </label>
          <div className="md:col-span-3 flex items-end justify-end gap-3">
            <button type="button" onClick={() => void loadData()} className="btn-primary">
              Refresh contracts
            </button>
          </div>
        </div>

        {error ? (
          <div className="px-5 py-4 text-sm font-medium text-red-600">{error}</div>
        ) : null}

        <div className="table-grid mt-5">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.2fr)_0.95fr_0.8fr_0.8fr_0.8fr]">
            <span>Contract</span>
            <span>Commercial</span>
            <span>Current term</span>
            <span>Status</span>
            <span>Action</span>
          </div>

          {loading ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">Loading contracts...</div>
          ) : contracts.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No contracts found yet.</div>
          ) : (
            contracts.map((contract) => (
              <div
                key={contract.id}
                className="table-grid-row items-start lg:grid-cols-[minmax(0,1.2fr)_0.95fr_0.8fr_0.8fr_0.8fr]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {contract.placement.candidateRequisition.candidate.fullName}
                  </p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {contract.placement.candidateRequisition.requisition.requisitionCode} / {contract.placement.candidateRequisition.requisition.positionTitle}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {contract.client.name} ({contract.client.code}) / employee {contract.employee.employeeCode ?? contract.employee.displayName}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{statusLabel(contract.placement.placementType)}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    Billing {formatMoney(contract.clientBillingRateMonthlyInr)} / Cost {formatMoney(contract.candidateCostMonthlyInr)}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    Conversion {contract.conversionEligible ? 'eligible' : 'not eligible'}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{formatShortDate(contract.currentTerm?.startDate ?? null)}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    End {formatShortDate(contract.currentTerm?.endDate ?? null)}
                  </p>
                </div>
                <div>
                  <span className={contract.status === 'active' ? 'status-pill-success' : contract.status === 'on_hold' ? 'status-pill-warning' : 'status-pill-neutral'}>
                    {statusLabel(contract.status)}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {contract.derivedAlerts?.conversionWindow.shouldAlertD30 ? (
                      <span className="status-pill-warning">Conversion window D-30</span>
                    ) : null}
                    {contract.derivedAlerts?.contractEnd.shouldAlertD15 ? (
                      <span className="status-pill-warning">End date D-15</span>
                    ) : contract.derivedAlerts?.contractEnd.shouldAlertD45 ? (
                      <span className="status-pill-neutral">End date D-45</span>
                    ) : null}
                  </div>
                  {contract.lastWorkingDay ? (
                    <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                      {getContractClosureLabel(contract)} {formatShortDate(contract.lastWorkingDay)}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedContractId(contract.id);
                      setDrawerTab('overview');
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

      {selectedContract ? (
        <>
          <button type="button" aria-label="Close contract detail" className="app-drawer-backdrop" onClick={() => { setSelectedContractId(null); }} />
          <aside className="app-drawer-panel max-w-4xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Contract</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {selectedContract.placement.candidateRequisition.requisition.requisitionCode}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                  {selectedContract.placement.candidateRequisition.candidate.fullName} / {selectedContract.client.name}
                </p>
              </div>
              <button type="button" onClick={() => { setSelectedContractId(null); }} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="flex border-b border-[color:var(--border-soft)] mb-6 gap-6 mt-4" role="tablist" aria-label="Contract detail tabs">
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'overview'}
                onClick={() => { setDrawerTab('overview'); }}
                className={`tab-button ${drawerTab === 'overview' ? 'tab-button-active' : ''}`}
              >
                Overview & Terms
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'conversion'}
                onClick={() => { setDrawerTab('conversion'); }}
                className={`tab-button ${drawerTab === 'conversion' ? 'tab-button-active' : ''}`}
              >
                Conversion
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'offboarding'}
                onClick={() => { setDrawerTab('offboarding'); }}
                className={`tab-button ${drawerTab === 'offboarding' ? 'tab-button-active' : ''}`}
              >
                Offboarding
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'actions'}
                onClick={() => { setDrawerTab('actions'); }}
                className={`tab-button ${drawerTab === 'actions' ? 'tab-button-active' : ''}`}
              >
                Actions
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'audit'}
                onClick={() => { setDrawerTab('audit'); }}
                className={`tab-button ${drawerTab === 'audit' ? 'tab-button-active' : ''}`}
              >
                Audit Log
              </button>
            </div>

            {drawerTab === 'overview' || drawerTab === 'conversion' ? (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {drawerTab === 'overview' ? (
                  <>
                    <div className="surface-muted p-4">
                      <p className="section-label">Overview</p>
                      <dl className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Placement type</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedContract.placement.placementType)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Payroll</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedContract.placement.payrollRelationship)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Status</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedContract.status)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Placement date</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedContract.placement.placementDate)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Onboarding</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedContract.placement.onboardingCase?.overallStatus)}</dd></div>
                      </dl>
                    </div>
                    <div className="surface-muted p-4">
                      <p className="section-label">Commercial</p>
                      <dl className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Client billing</dt><dd className="font-semibold text-slate-900">{formatMoney(selectedContract.clientBillingRateMonthlyInr)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Candidate cost</dt><dd className="font-semibold text-slate-900">{formatMoney(selectedContract.candidateCostMonthlyInr)}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Overhead</dt><dd className="font-semibold text-slate-900">{selectedContract.overheadPercent ? `${selectedContract.overheadPercent}%` : '-'}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Billing cycle day</dt><dd className="font-semibold text-slate-900">{selectedContract.billingCycleDay ?? '-'}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">{getContractClosureFieldLabel(selectedContract)}</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedContract.lastWorkingDay)}</dd></div>
                      </dl>
                    </div>
                  </>
                ) : null}
                {drawerTab === 'conversion' ? (
                  <div className="surface-muted p-4">
                    <p className="section-label">Conversion clause</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Eligible</dt><dd className="font-semibold text-slate-900">{selectedContract.conversionEligible ? 'Yes' : 'No'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Window</dt><dd className="font-semibold text-slate-900">{selectedContract.windowBasis ? `${statusLabel(selectedContract.windowBasis)} / ${selectedContract.windowDays ?? '-'} days` : '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Window end</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedContract.derivedAlerts?.conversionWindow.windowEndDate ?? null)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Window remaining</dt><dd className="font-semibold text-slate-900">{describeDaysRemaining(selectedContract.derivedAlerts?.conversionWindow.daysRemaining ?? null)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Fee basis</dt><dd className="font-semibold text-slate-900">{statusLabel(selectedContract.feeBasis)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Fee value</dt><dd className="font-semibold text-slate-900">{formatMoney(selectedContract.feeValue)}</dd></div>
                    </dl>
                  </div>
                ) : null}
                {drawerTab === 'overview' ? (
                  <div className="surface-muted p-4">
                    <p className="section-label">Current term</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Version</dt><dd className="font-semibold text-slate-900">{selectedContract.currentTerm?.version ?? '-'}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">Start</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedContract.currentTerm?.startDate)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">End</dt><dd className="font-semibold text-slate-900">{formatShortDate(selectedContract.currentTerm?.endDate)}</dd></div>
                      <div className="flex justify-between gap-4"><dt className="text-slate-500">End remaining</dt><dd className="font-semibold text-slate-900">{describeDaysRemaining(selectedContract.derivedAlerts?.contractEnd.daysRemaining ?? null)}</dd></div>
                    </dl>
                  </div>
                ) : null}
              </div>
            ) : null}

            {drawerTab === 'conversion' || drawerTab === 'overview' ? (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {drawerTab === 'conversion' ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="section-label !text-amber-700">Conversion alert</p>
                    <p className="mt-2 text-sm text-amber-900">
                      {selectedContract.derivedAlerts?.conversionWindow.shouldAlertD30
                        ? `Account owner follow-up is due. Conversion window closes in ${describeDaysRemaining(
                            selectedContract.derivedAlerts?.conversionWindow.daysRemaining ?? null
                          ).toLowerCase()}.`
                        : selectedContract.derivedAlerts?.conversionWindow.isExpired
                          ? 'Conversion window has already expired for this contract.'
                          : 'No immediate conversion-window alert on this contract.'}
                    </p>
                  </div>
                ) : null}
                {drawerTab === 'overview' ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="section-label">Contract-end alert</p>
                    <p className="mt-2 text-sm text-slate-700">
                      {selectedContract.derivedAlerts?.contractEnd.shouldAlertD15
                        ? `Urgent follow-up: contract end is in ${describeDaysRemaining(
                            selectedContract.derivedAlerts?.contractEnd.daysRemaining ?? null
                          ).toLowerCase()}.`
                        : selectedContract.derivedAlerts?.contractEnd.shouldAlertD45
                          ? `Upcoming follow-up: contract end is in ${describeDaysRemaining(
                              selectedContract.derivedAlerts?.contractEnd.daysRemaining ?? null
                            ).toLowerCase()}.`
                          : selectedContract.derivedAlerts?.contractEnd.isExpired
                            ? 'Contract term end date is already past.'
                            : 'No immediate contract-end alert on this contract.'}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {drawerTab === 'conversion' ? (
              <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Conversion workflow</p>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Track notice, fee impact, payroll transition, and confirmation letter in one place.
                    </p>
                  </div>
                  <span
                    className={
                      activeConversion?.status === 'closed'
                        ? 'status-pill-success'
                        : activeConversion
                          ? 'status-pill-warning'
                          : 'status-pill-neutral'
                    }
                  >
                    {activeConversion ? statusLabel(activeConversion.status) : 'Not started'}
                  </span>
                </div>

                {!selectedContract.conversionEligible ? (
                  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    This contract is not marked conversion eligible, so the transition workflow stays unavailable.
                  </div>
                ) : !activeConversion ? (
                  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <label className="space-y-2">
                      <FormLabel>Client notified date</FormLabel>
                      <input
                        type="date"
                        value={conversionNotifiedDate}
                        onChange={(event) => { updateConversionNotifiedDate(event.target.value); }}
                        onInput={(event) => { updateConversionNotifiedDate((event.target as HTMLInputElement).value); }}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                      />
                    </label>
                    <label className="space-y-2">
                      <FormLabel>New payroll relationship</FormLabel>
                      <select
                        value={conversionPayrollRelationship}
                        onChange={(event) => { setConversionPayrollRelationship(event.target.value); }}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                      >
                        <option value="client_payroll">Client payroll</option>
                        <option value="internal">Internal payroll</option>
                      </select>
                    </label>
                    <label className="space-y-2 md:col-span-2 xl:col-span-3">
                      <FormLabel>Remarks</FormLabel>
                      <textarea
                        value={conversionRemarks}
                        onChange={(event) => { setConversionRemarks(event.target.value); }}
                        rows={3}
                        placeholder="Capture what triggered the conversion request."
                        className="min-h-[92px] w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                      />
                    </label>
                    <div className="md:col-span-2 xl:col-span-3">
                      <button
                        type="button"
                        disabled={actionLoading !== null}
                        onClick={() =>
                          selectedContractId
                            ? void submitConversionAction(
                                'conversion-initiate',
                                `/api/v1/hire/contracts/${selectedContractId}/conversion`,
                                {
                                  notifiedDate: conversionNotifiedDate,
                                  newPayrollRelationship: conversionPayrollRelationship,
                                  remarks: conversionRemarks
                                }
                              )
                            : undefined
                        }
                        className="btn-primary inline-flex items-center gap-2"
                      >
                        {actionLoading === 'conversion-initiate' ? <InlineSpinner /> : null}
                        Initiate conversion
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Notified</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {formatShortDate(activeConversion.notifiedDate)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Window end</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {formatShortDate(activeConversion.windowEndDate)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Fee</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {activeConversion.feeValueComputedInr
                            ? `${formatMoney(activeConversion.feeValueComputedInr)} (${statusLabel(activeConversion.feeBasis)})`
                            : activeConversion.withinWindow
                              ? 'Pending assessment'
                              : 'Outside window'}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Target payroll</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {statusLabel(activeConversion.newPayrollRelationship)}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-sm font-semibold text-slate-900">Assess fee impact</p>
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                          This decides whether the case is within the conversion clause or outside it.
                        </p>
                        <button
                          type="button"
                          disabled={actionLoading !== null || activeConversion.status !== 'notified'}
                          onClick={() =>
                            void submitConversionAction(
                              'conversion-assess',
                              `/api/v1/hire/conversions/${activeConversion.id}/assess`,
                              { remarks: conversionRemarks }
                            )
                          }
                          className="btn-secondary mt-4 inline-flex items-center gap-2"
                        >
                          {actionLoading === 'conversion-assess' ? <InlineSpinner /> : null}
                          Assess fee impact
                        </button>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-sm font-semibold text-slate-900">Mark payroll transition</p>
                        <div className="mt-3 space-y-3">
                          <label className="space-y-2">
                            <FormLabel>Transition date</FormLabel>
                            <input
                              type="date"
                              value={conversionTransitionDate}
                              onChange={(event) => { updateConversionTransitionDate(event.target.value); }}
                              onInput={(event) => { updateConversionTransitionDate((event.target as HTMLInputElement).value); }}
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={
                              actionLoading !== null ||
                              !['fee_assessed_within_window', 'fee_assessed_outside_window', 'invoice_raised'].includes(
                                activeConversion.status
                              )
                            }
                            onClick={() =>
                              void submitConversionAction(
                                'conversion-transition',
                                `/api/v1/hire/conversions/${activeConversion.id}/transition`,
                                {
                                  transitionDate: conversionTransitionDate,
                                  remarks: conversionRemarks
                                }
                              )
                            }
                            className="btn-primary inline-flex items-center gap-2"
                          >
                            {actionLoading === 'conversion-transition' ? <InlineSpinner /> : null}
                            Mark transitioned
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Confirmation letter</p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            Create the conversion letter reference after the transition is complete.
                          </p>
                          {!activeConversion.transitionDate ? (
                            <p className="mt-2 text-xs font-semibold text-red-650">
                              Please mark the payroll transition date before generating the letter reference.
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          disabled={actionLoading !== null || !activeConversion.transitionDate}
                          onClick={() =>
                            void submitConversionAction(
                              'conversion-letter',
                              `/api/v1/hire/conversions/${activeConversion.id}/letter`
                            )
                          }
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'conversion-letter' ? <InlineSpinner /> : null}
                          Generate letter ref
                        </button>
                      </div>
                      {activeConversion.transitionDate ? (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                          <p className="text-sm text-slate-700 font-medium">
                            Transitioned on {formatShortDate(activeConversion.transitionDate)}
                          </p>
                          {activeConversion.conversionLetterRef ? (
                            <a
                              href={`/public/conversions/${activeConversion.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-850 hover:underline"
                            >
                              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                              </svg>
                              Download Confirmation Letter
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {drawerTab === 'actions' ? (
              <div className="mt-6 surface-muted p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="section-label">Actions</p>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Keep the running contract updated without leaving this drawer.
                    </p>
                  </div>
                  <span className={selectedContract.status === 'active' ? 'status-pill-success' : selectedContract.status === 'on_hold' ? 'status-pill-warning' : 'status-pill-neutral'}>
                    {statusLabel(selectedContract.status)}
                  </span>
                </div>

                {actionError ? (
                  <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {actionError}
                  </div>
                ) : null}

                <div className="mt-4 grid gap-4 xl:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">Hold or resume</p>
                    <div className="mt-3 space-y-3">
                      <label className="space-y-2">
                        <FormLabel>Reason</FormLabel>
                        <textarea
                          value={selectedContract.status === 'on_hold' ? resumeReason : holdReason}
                          onChange={(event) => {
                            if (selectedContract.status === 'on_hold') {
                              setResumeReason(event.target.value);
                            } else {
                              setHoldReason(event.target.value);
                            }
                          }}
                          rows={3}
                          placeholder={selectedContract.status === 'on_hold' ? 'Why is this contract resuming?' : 'Why is this contract going on hold?'}
                          className="min-h-[92px] w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      {selectedContract.status === 'on_hold' ? (
                        <button
                          type="button"
                          disabled={actionLoading !== null}
                          onClick={() => void submitContractAction('resume', 'resume', { reason: resumeReason })}
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'resume' ? <InlineSpinner /> : null}
                          Resume contract
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={actionLoading !== null || selectedContract.status === 'terminated' || selectedContract.status === 'completed'}
                          onClick={() => void submitContractAction('hold', 'hold', { reason: holdReason })}
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'hold' ? <InlineSpinner /> : null}
                          Put on hold
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate-900">Record last working day</p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <label className="space-y-2">
                        <FormLabel>Last working day</FormLabel>
                        <input
                          type="date"
                          value={lastWorkingDay}
                          onChange={(event) => { setLastWorkingDay(event.target.value); }}
                          className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <label className="space-y-2 md:col-span-2">
                        <FormLabel>Remarks</FormLabel>
                        <textarea
                          value={lastWorkingDayRemarks}
                          onChange={(event) => { setLastWorkingDayRemarks(event.target.value); }}
                          rows={3}
                          placeholder="Capture why this exit date changed."
                          className="min-h-[92px] w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          disabled={actionLoading !== null || selectedContract.status === 'terminated'}
                          onClick={() => void submitLastWorkingDay()}
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'lwd' ? <InlineSpinner /> : null}
                          Save LWD
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 xl:col-span-2">
                    <p className="text-sm font-semibold text-slate-900">Extend contract term</p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <label className="space-y-2">
                        <FormLabel>New term start</FormLabel>
                        <input
                          type="date"
                          value={extendStartDate}
                          onChange={(event) => { setExtendStartDate(event.target.value); }}
                          className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <label className="space-y-2">
                        <FormLabel>New term end</FormLabel>
                        <input
                          type="date"
                          value={extendEndDate}
                          onChange={(event) => { setExtendEndDate(event.target.value); }}
                          className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <label className="space-y-2">
                        <FormLabel>Client billing monthly</FormLabel>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={extendBillingRate}
                          onChange={(event) => { setExtendBillingRate(event.target.value); }}
                          placeholder="Monthly billing"
                          className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <label className="space-y-2">
                        <FormLabel>Candidate cost monthly</FormLabel>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={extendCandidateCost}
                          onChange={(event) => { setExtendCandidateCost(event.target.value); }}
                          placeholder="Monthly cost"
                          className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <label className="space-y-2 md:col-span-2 xl:col-span-4">
                        <FormLabel>Remarks</FormLabel>
                        <textarea
                          value={extendRemarks}
                          onChange={(event) => { setExtendRemarks(event.target.value); }}
                          rows={3}
                          placeholder="What changed in this renewed term?"
                          className="min-h-[92px] w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                        />
                      </label>
                      <div className="xl:col-span-4">
                        <button
                          type="button"
                          disabled={actionLoading !== null || selectedContract.status === 'terminated' || selectedContract.status === 'completed'}
                          onClick={() =>
                            void submitContractAction('extend', 'extend', {
                              startDate: extendStartDate,
                              endDate: extendEndDate || null,
                              clientBillingRateMonthlyInr: extendBillingRate === '' ? null : Number(extendBillingRate),
                              candidateCostMonthlyInr: extendCandidateCost === '' ? null : Number(extendCandidateCost),
                              remarks: extendRemarks
                            })
                          }
                          className="btn-primary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'extend' ? <InlineSpinner /> : null}
                          Add new term
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {drawerTab === 'offboarding' ? (
              <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-rose-700">Offboarding workflow</p>
                    <p className="mt-1 text-sm text-rose-900/80">
                      Capture exit reason, agency asset recovery, access closure, settlement, and final completion.
                    </p>
                  </div>
                  <span className="status-pill-neutral">
                    {selectedContract.offboarding ? statusLabel(selectedContract.offboarding.status) : 'Not started'}
                  </span>
                </div>

                {!selectedContract.offboarding ? (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <label className="space-y-2">
                      <FormLabel>Offboarding reason</FormLabel>
                      <select
                        value={offboardingReasonId}
                        onChange={(event) => { setOffboardingReasonId(event.target.value); }}
                        className="w-full rounded-2xl border border-rose-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-rose-300"
                      >
                        <option value="">Select offboarding reason</option>
                        {offboardingReasons.map((reason) => (
                          <option key={reason.id} value={reason.id}>
                            {reason.value}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-2">
                      <FormLabel>Last working day</FormLabel>
                      <input
                        type="date"
                        value={offboardingLastWorkingDay}
                        onChange={(event) => { setOffboardingLastWorkingDay(event.target.value); }}
                        className="w-full rounded-2xl border border-rose-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-rose-300"
                      />
                    </label>
                    <label className="space-y-2 md:col-span-2">
                      <FormLabel>Initiation remarks</FormLabel>
                      <textarea
                        value={offboardingRemarks}
                        onChange={(event) => { setOffboardingRemarks(event.target.value); }}
                        rows={3}
                        placeholder="Why is this placement exiting?"
                        className="min-h-[92px] w-full rounded-2xl border border-rose-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-rose-300"
                      />
                    </label>
                    <div className="md:col-span-2">
                      <button
                        type="button"
                        disabled={actionLoading !== null || !offboardingReasonId}
                        onClick={() => void submitOffboardingInitiation()}
                        className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actionLoading === 'offboarding-initiate' ? <InlineSpinner /> : null}
                        Start offboarding
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-2xl border border-rose-200 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Reason</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {selectedContract.offboarding.offboardingReason.value}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-rose-200 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">LWD</p>
                        <div className="mt-3 space-y-3">
                          <input
                            type="date"
                            value={offboardingLastWorkingDay}
                            onChange={(event) => { setOffboardingLastWorkingDay(event.target.value); }}
                            disabled={isOffboardingLocked}
                            className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300 disabled:cursor-not-allowed disabled:bg-slate-50"
                          />
                          <button
                            type="button"
                            disabled={actionLoading !== null || isOffboardingLocked || !offboardingLastWorkingDay}
                            onClick={() =>
                              void submitOffboardingUpdate({
                                lastWorkingDay: offboardingLastWorkingDay
                              })
                            }
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            {actionLoading === 'offboarding-update' ? <InlineSpinner /> : null}
                            Save offboarding LWD
                          </button>
                        </div>
                      </div>
                      <div className="rounded-2xl border border-rose-200 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Settlement</p>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {statusLabel(selectedContract.offboarding.finalSettlementStatus)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-rose-200 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Guarantee</p>
                        <div className="mt-2">
                          {selectedContract.offboarding.replacementGuaranteeOutcome ? (
                            selectedContract.offboarding.replacementGuaranteeOutcome === 'replacement_due' ? (
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                                ⚠️ Replacement Due
                              </span>
                            ) : (
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-200">
                                ✓ {statusLabel(selectedContract.offboarding.replacementGuaranteeOutcome)}
                              </span>
                            )
                          ) : (
                            <span className="text-sm font-semibold text-slate-600">No breach</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                      <div className="rounded-2xl border border-rose-200 bg-white p-4">
                        <p className="text-sm font-semibold text-slate-900">Asset clearance</p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          Only agency-provided onboarding assets need recovery before completion.
                        </p>
                        {agencyAssets.length === 0 ? (
                          <p className="mt-3 text-sm text-slate-600">No agency-provided assets were issued on this case.</p>
                        ) : (
                          <div className="mt-3 space-y-3">
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                              {agencyAssets.map((asset) => asset.assetAccessType.name).join(', ')}
                            </div>
                            <label className="space-y-2">
                              <FormLabel>Checklist reference</FormLabel>
                              <input
                                value={offboardingChecklistRef}
                                onChange={(event) => { setOffboardingChecklistRef(event.target.value); }}
                                placeholder="Asset return checklist ref"
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={actionLoading !== null || isOffboardingLocked}
                              onClick={() =>
                                void submitOffboardingUpdate({
                                  assetReturnChecklistRef: offboardingChecklistRef || null,
                                  assetReturnComplete: true
                                })
                              }
                              className="btn-secondary inline-flex items-center gap-2"
                            >
                              {actionLoading === 'offboarding-update' ? <InlineSpinner /> : null}
                              Mark assets returned
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="rounded-2xl border border-rose-200 bg-white p-4">
                        <p className="text-sm font-semibold text-slate-900">Access and settlement</p>
                        <div className="mt-3 space-y-3">
                          <button
                            type="button"
                            disabled={
                              actionLoading !== null ||
                              selectedContract.offboarding.accessDeprovisionComplete ||
                              isOffboardingLocked
                            }
                            onClick={() =>
                              void submitOffboardingUpdate({
                                accessDeprovisionComplete: true
                              })
                            }
                            className="btn-secondary inline-flex items-center gap-2"
                          >
                            {actionLoading === 'offboarding-update' ? <InlineSpinner /> : null}
                            {selectedContract.offboarding.accessDeprovisionComplete
                              ? 'Access de-provisioned'
                              : 'Mark access de-provisioned'}
                          </button>

                          <label className="space-y-2">
                            <FormLabel>Final settlement status</FormLabel>
                            <select
                              value={offboardingSettlementStatus}
                              onChange={(event) => { setOffboardingSettlementStatus(event.target.value); }}
                              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In progress</option>
                              <option value="completed">Completed</option>
                              <option value="waived">Waived</option>
                            </select>
                          </label>
                          <label className="space-y-2">
                            <FormLabel>Settlement remarks</FormLabel>
                            <textarea
                              value={offboardingSettlementRemarks}
                              onChange={(event) => { setOffboardingSettlementRemarks(event.target.value); }}
                              rows={3}
                              placeholder="Pro-rata settlement or final payout note"
                              className="min-h-[92px] w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                            />
                          </label>
                          <div className="flex flex-wrap gap-3">
                            <button
                              type="button"
                              disabled={actionLoading !== null || isOffboardingLocked}
                              onClick={() =>
                                void submitOffboardingUpdate({
                                  finalSettlementStatus: offboardingSettlementStatus,
                                  finalSettlementRemarks: offboardingSettlementRemarks || null
                                })
                              }
                              className="btn-secondary inline-flex items-center gap-2"
                            >
                              {actionLoading === 'offboarding-update' ? <InlineSpinner /> : null}
                              Save settlement
                            </button>
                            {!selectedContract.offboarding.abscondingFlagSet ? (
                              <button
                                type="button"
                                disabled={actionLoading !== null || isOffboardingLocked}
                                onClick={() =>
                                  void submitOffboardingUpdate({
                                    setAbscondingFlag: true
                                  })
                                }
                                className="inline-flex items-center gap-2 rounded-full border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                              >
                                Mark absconding
                              </button>
                            ) : (
                              <span className="status-pill-warning">Absconding flag active</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-rose-200 bg-white p-4">
                      <p className="text-sm font-semibold text-slate-900">Exit interview and closure</p>
                      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
                        <label className="space-y-2 md:col-span-3">
                          <FormLabel>Exit interview notes</FormLabel>
                          <textarea
                            value={offboardingExitRemarks}
                            onChange={(event) => { setOffboardingExitRemarks(event.target.value); }}
                            rows={3}
                            placeholder="Capture feedback, risks, or recovery notes"
                            className="min-h-[92px] w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={actionLoading !== null || isOffboardingLocked}
                          onClick={() => {
                            const resolvedLastWorkingDay = resolveOffboardingLastWorkingDayInput();
                            void submitOffboardingUpdate({
                              lastWorkingDay: resolvedLastWorkingDay || null,
                              exitInterviewDone: true,
                              exitInterviewRemarks: offboardingExitRemarks || null
                            });
                          }}
                          className="btn-secondary inline-flex items-center gap-2"
                        >
                          {actionLoading === 'offboarding-update' ? <InlineSpinner /> : null}
                          Record exit interview
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading !== null || isOffboardingLocked}
                          onClick={() => {
                            const resolvedLastWorkingDay = resolveOffboardingLastWorkingDayInput();
                            if (!resolvedLastWorkingDay && !selectedContract.offboarding?.lastWorkingDay) {
                              setActionError(
                                'Last working day is required before offboarding can be completed.'
                              );
                              return;
                            }
                            void submitOffboardingUpdate({
                              lastWorkingDay: resolvedLastWorkingDay || null,
                              complete: true
                            });
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actionLoading === 'offboarding-update' ? <InlineSpinner /> : null}
                          Complete offboarding
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
            {drawerTab === 'overview' ? (
              <div className="mt-6 surface-muted p-4 rounded-2xl">
                <p className="section-label">Term history</p>
                <div className="mt-3 space-y-3">
                  {selectedContract.terms.map((term) => (
                    <div key={term.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-900">Version {term.version}</span>
                        {term.isCurrent ? <span className="status-pill-success">Current</span> : <span className="status-pill-neutral">History</span>}
                      </div>
                      <p className="mt-2 text-[color:var(--text-muted)]">
                        {formatShortDate(term.startDate)} to {formatShortDate(term.endDate)}
                      </p>
                      <p className="mt-1 text-[color:var(--text-muted)]">
                        Billing {formatMoney(term.clientBillingRateMonthlyInr)} / Cost {formatMoney(term.candidateCostMonthlyInr)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {drawerTab === 'audit' ? (
              <div className="mt-6 surface-muted p-4 rounded-2xl">
                <p className="section-label">Audit log</p>
                <div className="mt-3 space-y-3">
                  {(selectedContract.activityEvents ?? []).map((event) => (
                    <div key={event.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-slate-900">{contractEventLabel(event.eventType)}</p>
                          <p className="mt-1 text-[color:var(--text-muted)]">By {actorLabel(event.actorMembership)}</p>
                          {event.metadata ? (
                            <p className="mt-2 text-xs leading-5 text-[color:var(--text-muted)]">
                              {Object.entries(event.metadata)
                                .filter(([, value]) => value !== null && value !== '')
                                .slice(0, 3)
                                .map(([key, value]) => `${statusLabel(key)}: ${String(value)}`)
                                .join(' | ')}
                            </p>
                          ) : null}
                        </div>
                        <p className="text-xs text-[color:var(--text-muted)]">{formatShortDate(event.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                  {(selectedContract.activityEvents ?? []).length === 0 ? (
                    <p className="text-sm text-[color:var(--text-muted)]">No contract events recorded yet.</p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </aside>
        </>
      ) : null}
    </div>
  );
}
