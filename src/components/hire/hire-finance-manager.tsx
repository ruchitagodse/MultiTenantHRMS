'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type FeeEvent = {
  id: string;
  sourceTrigger: string;
  basis: string;
  computedAmountInr: string;
  status: string;
  client: {
    id: string;
    name: string;
    code: string;
  };
  feeType: {
    id: string;
    type: string;
    calcRuleRef: string | null;
  };
  placement: {
    id: string;
    candidateRequisition: {
      candidate: {
        fullName: string;
      };
      requisition: {
        requisitionCode: string;
        positionTitle: string;
      };
    };
  };
  invoiceLines: Array<{
    id: string;
    invoiceId: string;
  }>;
  createdAt: string;
};

type Invoice = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotalInr: string;
  totalInr: string;
  balanceInr: string;
  status: string;
  dispatchedAt?: string | null;
  createdBy?: {
    id: string;
    user: {
      displayName: string | null;
      email: string | null;
    };
  } | null;
  approvedBy?: {
    id: string;
    user: {
      displayName: string | null;
      email: string | null;
    };
  } | null;
  client: {
    id: string;
    name: string;
    code: string;
  };
  lines: Array<{
    id: string;
    description: string;
    amountInr: string;
    feeEvent: {
      id: string;
      feeType: {
        type: string;
      };
    };
  }>;
  payments: Array<{
    id: string;
    amountInr: string;
    paymentDate: string;
    reference?: string | null;
    tdsWithheldInr: string;
    paymentMode: {
      id: string;
      mode: string;
    };
    recordedBy?: {
      id: string;
      user: {
        displayName: string | null;
        email: string | null;
      };
    } | null;
  }>;
  creditNotes: Array<{
    id: string;
    amountInr: string;
    reason: string;
    createdAt: string;
    createdBy?: {
      id: string;
      user: {
        displayName: string | null;
        email: string | null;
      };
    } | null;
  }>;
};

type PaymentMode = {
  id: string;
  mode: string;
};

type AgingInvoiceRow = {
  id: string;
  invoiceNumber: string;
  dueDate: string;
  balanceInr: string;
  agingDays: number;
  agingBucket: 'current' | '1_30' | '31_60' | '61_90' | '90_plus';
  client: {
    id: string;
    name: string;
    code: string;
  };
};

type AgingResponse = {
  asOfDate: string;
  summary: {
    totalOutstandingInr: string;
    currentInr: string;
    days1To30Inr: string;
    days31To60Inr: string;
    days61To90Inr: string;
    days90PlusInr: string;
  };
  invoices: AgingInvoiceRow[];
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

const formatShortDate = (value: string | null | undefined) => {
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
    year: 'numeric'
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
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

const statusLabel = (value: string | null | undefined) =>
  value ? value.replace(/_/g, ' ') : '-';

const formatDateInputValue = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseAmount = (value: string) => {
  const normalized = value.trim();
  if (!normalized) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
  />
);

export function HireFinanceManager() {
  const [feeEvents, setFeeEvents] = useState<FeeEvent[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [paymentModes, setPaymentModes] = useState<PaymentMode[]>([]);
  const [aging, setAging] = useState<AgingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningBillingCycle, setRunningBillingCycle] = useState(false);
  const [backfillingCommissionFees, setBackfillingCommissionFees] = useState(false);
  const [backfillingReplacementCredits, setBackfillingReplacementCredits] = useState(false);
  const [runningDueAlerts, setRunningDueAlerts] = useState(false);
  const [runningOverdueEscalation, setRunningOverdueEscalation] = useState(false);
  const [invoiceActionId, setInvoiceActionId] = useState<string | null>(null);
  const [activePaymentInvoiceId, setActivePaymentInvoiceId] = useState<string | null>(null);
  const [activeCreditInvoiceId, setActiveCreditInvoiceId] = useState<string | null>(null);
  const [paymentDraft, setPaymentDraft] = useState({
    paymentModeId: '',
    amountInr: '',
    paymentDate: '',
    reference: '',
    tdsWithheldInr: ''
  });
  const [creditDraft, setCreditDraft] = useState({
    amountInr: '',
    reason: ''
  });
  const [confirmState, setConfirmState] = useState<{
    type: 'payment' | 'credit';
    invoiceId: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFinance = async () => {
    setLoading(true);
    setError(null);

    try {
      const [feeEventResponse, invoiceResponse, referenceData, agingResponse] = await Promise.all([
        requestJson<{ feeEvents: FeeEvent[] }>('/api/v1/hire/fee-events'),
        requestJson<{ invoices: Invoice[] }>('/api/v1/hire/invoices'),
        requestJson<{ paymentModes: PaymentMode[] }>('/api/v1/hire/finance/reference-data'),
        requestJson<AgingResponse>('/api/v1/hire/finance/aging')
      ]);

      setFeeEvents(feeEventResponse.feeEvents);
      setInvoices(invoiceResponse.invoices);
      setPaymentModes(referenceData.paymentModes);
      setAging(agingResponse);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load hire finance');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFinance();
  }, []);

  const handleRunBillingCycle = async () => {
    setRunningBillingCycle(true);
    setError(null);

    try {
      await requestJson('/api/v1/hire/finance/billing-cycle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to run billing cycle');
    } finally {
      setRunningBillingCycle(false);
    }
  };

  const handleBackfillCommissionFees = async () => {
    setBackfillingCommissionFees(true);
    setError(null);

    try {
      await requestJson('/api/v1/hire/finance/backfill-commission-fees', {
        method: 'POST',
        credentials: 'include'
      });
      await loadFinance();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Unable to backfill commission placement fees'
      );
    } finally {
      setBackfillingCommissionFees(false);
    }
  };

  const handleBackfillReplacementCredits = async () => {
    setBackfillingReplacementCredits(true);
    setError(null);

    try {
      await requestJson('/api/v1/hire/finance/backfill-replacement-credits', {
        method: 'POST',
        credentials: 'include'
      });
      await loadFinance();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Unable to backfill replacement guarantee credits'
      );
    } finally {
      setBackfillingReplacementCredits(false);
    }
  };

  const handleRunDueAlerts = async () => {
    setRunningDueAlerts(true);
    setError(null);

    try {
      await requestJson('/api/v1/hire/finance/alerts/due', {
        method: 'POST',
        credentials: 'include'
      });
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to run due alerts');
    } finally {
      setRunningDueAlerts(false);
    }
  };

  const handleRunOverdueEscalation = async () => {
    setRunningOverdueEscalation(true);
    setError(null);

    try {
      await requestJson('/api/v1/hire/finance/alerts/overdue-escalation', {
        method: 'POST',
        credentials: 'include'
      });
      await loadFinance();
    } catch (actionError) {
      setError(
        actionError instanceof Error ? actionError.message : 'Unable to run overdue escalation'
      );
    } finally {
      setRunningOverdueEscalation(false);
    }
  };

  const handleApproveInvoice = async (invoiceId: string) => {
    setInvoiceActionId(invoiceId);
    setError(null);

    try {
      await requestJson(`/api/v1/hire/invoices/${invoiceId}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to approve invoice');
    } finally {
      setInvoiceActionId(null);
    }
  };

  const handleDispatchInvoice = async (invoiceId: string) => {
    setInvoiceActionId(invoiceId);
    setError(null);

    try {
      await requestJson(`/api/v1/hire/invoices/${invoiceId}/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to dispatch invoice');
    } finally {
      setInvoiceActionId(null);
    }
  };

  const resetInlineForms = () => {
    setActivePaymentInvoiceId(null);
    setActiveCreditInvoiceId(null);
    setConfirmState(null);
    setPaymentDraft({
      paymentModeId: paymentModes[0]?.id ?? '',
      amountInr: '',
      paymentDate: formatDateInputValue(new Date()),
      reference: '',
      tdsWithheldInr: ''
    });
    setCreditDraft({
      amountInr: '',
      reason: ''
    });
  };

  const openPaymentForm = (invoiceId: string) => {
    setActiveCreditInvoiceId(null);
    setConfirmState(null);
    setActivePaymentInvoiceId(invoiceId);
    setPaymentDraft({
      paymentModeId: paymentModes[0]?.id ?? '',
      amountInr: '',
      paymentDate: formatDateInputValue(new Date()),
      reference: '',
      tdsWithheldInr: ''
    });
  };

  const openCreditForm = (invoiceId: string) => {
    setActivePaymentInvoiceId(null);
    setConfirmState(null);
    setActiveCreditInvoiceId(invoiceId);
    setCreditDraft({
      amountInr: '',
      reason: ''
    });
  };

  const handleRecordPayment = async (invoiceId: string) => {
    setInvoiceActionId(invoiceId);
    setError(null);

    try {
      await requestJson(`/api/v1/hire/invoices/${invoiceId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          paymentModeId: paymentDraft.paymentModeId,
          amountInr: paymentDraft.amountInr,
          paymentDate: paymentDraft.paymentDate,
          reference: paymentDraft.reference,
          tdsWithheldInr: paymentDraft.tdsWithheldInr || 0
        })
      });
      resetInlineForms();
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to record payment');
    } finally {
      setInvoiceActionId(null);
    }
  };

  const handleIssueCreditNote = async (invoiceId: string) => {
    setInvoiceActionId(invoiceId);
    setError(null);

    try {
      await requestJson(`/api/v1/hire/invoices/${invoiceId}/credit-notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amountInr: creditDraft.amountInr,
          reason: creditDraft.reason
        })
      });
      resetInlineForms();
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to issue credit note');
    } finally {
      setInvoiceActionId(null);
    }
  };

  const pendingFeeEvents = useMemo(
    () => feeEvents.filter((event) => event.status === 'pending').length,
    [feeEvents]
  );
  const draftInvoices = useMemo(
    () => invoices.filter((invoice) => invoice.status === 'draft').length,
    [invoices]
  );
  const totalOutstanding = useMemo(
    () =>
      invoices.reduce((sum, invoice) => {
        const amount = Number(invoice.balanceInr);
        return Number.isFinite(amount) ? sum + amount : sum;
      }, 0),
    [invoices]
  );

  const activePaymentInvoice = useMemo(
    () => invoices.find((invoice) => invoice.id === activePaymentInvoiceId) ?? null,
    [activePaymentInvoiceId, invoices]
  );
  const activeCreditInvoice = useMemo(
    () => invoices.find((invoice) => invoice.id === activeCreditInvoiceId) ?? null,
    [activeCreditInvoiceId, invoices]
  );

  const paymentAmount = parseAmount(paymentDraft.amountInr);
  const paymentTds = parseAmount(paymentDraft.tdsWithheldInr);
  const paymentBalance = activePaymentInvoice ? Number(activePaymentInvoice.balanceInr) : null;
  const paymentProjectedBalance =
    paymentBalance !== null && paymentAmount !== null && Number.isFinite(paymentAmount)
      ? paymentBalance - paymentAmount
      : null;

  const paymentValidationErrors = {
    paymentModeId: paymentDraft.paymentModeId ? null : 'Select a payment mode.',
    amountInr:
      paymentDraft.amountInr.trim().length === 0
        ? 'Enter the received amount.'
        : paymentAmount === null || Number.isNaN(paymentAmount)
          ? 'Enter a valid payment amount.'
          : paymentAmount <= 0
            ? 'Payment amount must be greater than zero.'
            : paymentBalance !== null && paymentAmount > paymentBalance
              ? 'Payment amount cannot be more than the current balance.'
              : null,
    paymentDate: paymentDraft.paymentDate ? null : 'Choose the payment date.',
    tdsWithheldInr:
      paymentDraft.tdsWithheldInr.trim().length > 0 &&
      (paymentTds === null || Number.isNaN(paymentTds) || paymentTds < 0)
        ? 'TDS must be zero or a positive amount.'
        : null
  };

  const paymentFormHasErrors = Object.values(paymentValidationErrors).some(Boolean);

  const creditAmount = parseAmount(creditDraft.amountInr);
  const creditBalance = activeCreditInvoice ? Number(activeCreditInvoice.balanceInr) : null;
  const creditProjectedBalance =
    creditBalance !== null && creditAmount !== null && Number.isFinite(creditAmount)
      ? creditBalance - creditAmount
      : null;

  const creditValidationErrors = {
    amountInr:
      creditDraft.amountInr.trim().length === 0
        ? 'Enter the credit amount.'
        : creditAmount === null || Number.isNaN(creditAmount)
          ? 'Enter a valid credit amount.'
          : creditAmount <= 0
            ? 'Credit amount must be greater than zero.'
            : creditBalance !== null && creditAmount > creditBalance
              ? 'Credit amount cannot be more than the current balance.'
              : null,
    reason:
      creditDraft.reason.trim().length === 0
        ? 'Enter the adjustment reason.'
        : creditDraft.reason.trim().length < 3
          ? 'Reason should be a little more descriptive.'
          : null
  };

  const creditFormHasErrors = Object.values(creditValidationErrors).some(Boolean);

  const agingCards = aging?.summary
    ? [
        { label: 'Current', value: aging.summary.currentInr },
        { label: '1-30 days', value: aging.summary.days1To30Inr },
        { label: '31-60 days', value: aging.summary.days31To60Inr },
        { label: '61-90 days', value: aging.summary.days61To90Inr },
        { label: '90+ days', value: aging.summary.days90PlusInr }
      ]
    : [];

  const confirmInvoice = invoices.find((invoice) => invoice.id === confirmState?.invoiceId) ?? null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Fee events" value={feeEvents.length} hint="Billable moments currently captured in Hire finance." />
        <StatCard label="Pending fee events" value={pendingFeeEvents} hint="Events still waiting for invoice creation or follow-up." tone="warning" />
        <StatCard label="Outstanding invoices" value={formatMoney(String(totalOutstanding))} hint="Open receivable balance from the current Hire invoice ledger." tone="success" />
      </div>

      {agingCards.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-5">
          {agingCards.map((bucket) => (
            <StatCard
              key={bucket.label}
              label={bucket.label}
              value={formatMoney(bucket.value)}
              hint="Receivable aging bucket."
            />
          ))}
        </div>
      ) : null}

      {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

      <SectionCard
        label="Finance"
        title="Fee events"
        description="Every billable hire moment should land here exactly once before it moves into invoicing."
        actions={
          <>
            <button
              type="button"
              onClick={handleBackfillCommissionFees}
              disabled={loading || backfillingCommissionFees || runningBillingCycle}
              className="btn-secondary inline-flex items-center gap-2"
            >
              {backfillingCommissionFees ? <InlineSpinner /> : null}
              {backfillingCommissionFees ? 'Backfilling...' : 'Backfill commission fees'}
            </button>
            <button
              type="button"
              onClick={handleBackfillReplacementCredits}
              disabled={
                loading ||
                backfillingReplacementCredits ||
                backfillingCommissionFees ||
                runningBillingCycle ||
                runningDueAlerts ||
                runningOverdueEscalation
              }
              className="btn-secondary inline-flex items-center gap-2"
            >
              {backfillingReplacementCredits ? <InlineSpinner /> : null}
              {backfillingReplacementCredits
                ? 'Backfilling credits...'
                : 'Backfill replacement credits'}
            </button>
            <button
              type="button"
              onClick={handleRunBillingCycle}
              disabled={
                loading ||
                runningBillingCycle ||
                backfillingCommissionFees ||
                backfillingReplacementCredits ||
                runningDueAlerts ||
                runningOverdueEscalation
              }
              className="btn-secondary inline-flex items-center gap-2"
            >
              {runningBillingCycle ? <InlineSpinner /> : null}
              {runningBillingCycle ? 'Running cycle...' : 'Run billing cycle'}
            </button>
            <button
              type="button"
              onClick={handleRunDueAlerts}
              disabled={
                loading ||
                runningBillingCycle ||
                backfillingCommissionFees ||
                backfillingReplacementCredits ||
                runningDueAlerts ||
                runningOverdueEscalation
              }
              className="btn-secondary inline-flex items-center gap-2"
            >
              {runningDueAlerts ? <InlineSpinner /> : null}
              {runningDueAlerts ? 'Running due alerts...' : 'Run due alerts'}
            </button>
            <button
              type="button"
              onClick={handleRunOverdueEscalation}
              disabled={
                loading ||
                runningBillingCycle ||
                backfillingCommissionFees ||
                backfillingReplacementCredits ||
                runningDueAlerts ||
                runningOverdueEscalation
              }
              className="btn-secondary inline-flex items-center gap-2"
            >
              {runningOverdueEscalation ? <InlineSpinner /> : null}
              {runningOverdueEscalation
                ? 'Running escalation...'
                : 'Run overdue +30 escalation'}
            </button>
          </>
        }
      >
        {loading ? (
          <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">Loading fee events...</div>
        ) : feeEvents.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">No hire fee events yet.</div>
        ) : (
          <div className="table-grid">
            <div className="table-grid-header lg:grid-cols-[1.1fr_1fr_0.8fr_0.8fr_0.7fr]">
              <span>Candidate</span>
              <span>Event</span>
              <span>Client</span>
              <span>Amount</span>
              <span>Status</span>
            </div>
            {feeEvents.map((event) => (
              <div key={event.id} className="table-grid-row lg:grid-cols-[1.1fr_1fr_0.8fr_0.8fr_0.7fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {event.placement.candidateRequisition.candidate.fullName}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {event.placement.candidateRequisition.requisition.requisitionCode} / {event.placement.candidateRequisition.requisition.positionTitle}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{event.feeType.type}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {statusLabel(event.sourceTrigger)} / {statusLabel(event.basis)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{event.client.name}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{event.client.code}</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{formatMoney(event.computedAmountInr)}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{formatShortDate(event.createdAt)}</p>
                </div>
                <div>
                  <span className={event.status === 'invoiced' ? 'status-pill-success' : 'status-pill-warning'}>
                    {statusLabel(event.status)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        label="Finance"
        title="Invoices"
        description="Invoice approval, dispatch, collections, credit notes, and aging now live in one ledger."
      >
        {loading ? (
          <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">No hire invoices yet.</div>
        ) : (
          <div className="table-grid">
            <div className="table-grid-header lg:grid-cols-[0.9fr_1fr_0.7fr_0.7fr_0.7fr_1.1fr]">
              <span>Invoice</span>
              <span>Client</span>
              <span>Total</span>
              <span>Balance</span>
              <span>Status</span>
              <span>Action</span>
            </div>
            {invoices.map((invoice) => (
              <div key={invoice.id} className="table-grid-row gap-4 lg:grid-cols-[0.9fr_1fr_0.7fr_0.7fr_0.7fr_1.1fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{invoice.invoiceNumber}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {formatShortDate(invoice.invoiceDate)} / due {formatShortDate(invoice.dueDate)}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    Created by {invoice.createdBy?.user.displayName ?? invoice.createdBy?.user.email ?? '-'}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{invoice.client.name}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{invoice.lines.length} line(s)</p>
                </div>
                <div className="text-sm font-semibold text-slate-900">{formatMoney(invoice.totalInr)}</div>
                <div className="text-sm font-semibold text-slate-900">{formatMoney(invoice.balanceInr)}</div>
                <div>
                  <span
                    className={
                      invoice.status === 'draft' || invoice.status === 'overdue'
                        ? 'status-pill-warning'
                        : 'status-pill-success'
                    }
                  >
                    {statusLabel(invoice.status)}
                  </span>
                  {invoice.approvedBy ? (
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                      Approved by {invoice.approvedBy.user.displayName ?? invoice.approvedBy.user.email ?? '-'}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                  {invoice.status === 'draft' ? (
                    <button
                      type="button"
                      onClick={() => handleApproveInvoice(invoice.id)}
                      disabled={invoiceActionId === invoice.id}
                      className="btn-secondary !px-3 !py-2"
                    >
                      {invoiceActionId === invoice.id ? 'Approving...' : 'Approve'}
                    </button>
                  ) : null}
                  {invoice.status === 'approved' ? (
                    <button
                      type="button"
                      onClick={() => handleDispatchInvoice(invoice.id)}
                      disabled={invoiceActionId === invoice.id}
                      className="btn-secondary !px-3 !py-2"
                    >
                      {invoiceActionId === invoice.id ? 'Dispatching...' : 'Dispatch'}
                    </button>
                  ) : null}
                  {invoice.status === 'dispatched' ? (
                    <p className="text-xs text-[color:var(--text-muted)]">
                      Sent {formatShortDate(invoice.dispatchedAt ?? null)}
                    </p>
                  ) : null}
                  {invoice.status !== 'draft' && invoice.status !== 'paid' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openPaymentForm(invoice.id)}
                        disabled={invoiceActionId === invoice.id}
                        className="btn-secondary !px-3 !py-2"
                      >
                        Record payment
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreditForm(invoice.id)}
                        disabled={invoiceActionId === invoice.id}
                        className="btn-secondary !px-3 !py-2"
                      >
                        Issue credit note
                      </button>
                    </>
                  ) : null}
                  </div>

                  {invoice.payments.length > 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                        Payments
                      </p>
                      <div className="mt-2 space-y-2 text-xs text-slate-600">
                        {invoice.payments.slice(0, 2).map((payment) => (
                          <div key={payment.id}>
                            <p className="font-medium text-slate-900">
                              {formatMoney(payment.amountInr)} via {payment.paymentMode.mode}
                            </p>
                            <p>
                              {formatShortDate(payment.paymentDate)}
                              {payment.reference ? ` / ${payment.reference}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {invoice.creditNotes.length > 0 ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
                        Credit notes
                      </p>
                      <div className="mt-2 space-y-2 text-xs text-amber-800">
                        {invoice.creditNotes.slice(0, 2).map((note) => (
                          <div key={note.id}>
                            <p className="font-medium">{formatMoney(note.amountInr)}</p>
                            <p>{note.reason}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {activePaymentInvoiceId === invoice.id ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <p className="text-sm font-semibold text-slate-900">Record payment</p>
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <label className="space-y-1 text-sm text-slate-600">
                          <span>Payment mode *</span>
                          <select
                            value={paymentDraft.paymentModeId}
                            onChange={(event) =>
                              setPaymentDraft((current) => ({
                                ...current,
                                paymentModeId: event.target.value
                              }))
                            }
                            className={`w-full rounded-2xl px-3 py-2 ${paymentValidationErrors.paymentModeId ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                          >
                            <option value="">Select mode</option>
                            {paymentModes.map((mode) => (
                              <option key={mode.id} value={mode.id}>
                                {mode.mode}
                              </option>
                            ))}
                          </select>
                          {paymentValidationErrors.paymentModeId ? (
                            <p className="text-xs text-rose-600">{paymentValidationErrors.paymentModeId}</p>
                          ) : null}
                        </label>
                        <label className="space-y-1 text-sm text-slate-600">
                          <span>Amount received *</span>
                          <input
                            value={paymentDraft.amountInr}
                            onChange={(event) =>
                              setPaymentDraft((current) => ({
                                ...current,
                                amountInr: event.target.value
                              }))
                            }
                            className={`w-full rounded-2xl px-3 py-2 ${paymentValidationErrors.amountInr ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                            inputMode="decimal"
                            placeholder="0"
                          />
                          {paymentValidationErrors.amountInr ? (
                            <p className="text-xs text-rose-600">{paymentValidationErrors.amountInr}</p>
                          ) : null}
                        </label>
                        <label className="space-y-1 text-sm text-slate-600">
                          <span>Payment date *</span>
                          <input
                            type="date"
                            value={paymentDraft.paymentDate}
                            onChange={(event) =>
                              setPaymentDraft((current) => ({
                                ...current,
                                paymentDate: event.target.value
                              }))
                            }
                            className={`w-full rounded-2xl px-3 py-2 ${paymentValidationErrors.paymentDate ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                          />
                          {paymentValidationErrors.paymentDate ? (
                            <p className="text-xs text-rose-600">{paymentValidationErrors.paymentDate}</p>
                          ) : null}
                        </label>
                        <label className="space-y-1 text-sm text-slate-600">
                          <span>TDS withheld</span>
                          <input
                            value={paymentDraft.tdsWithheldInr}
                            onChange={(event) =>
                              setPaymentDraft((current) => ({
                                ...current,
                                tdsWithheldInr: event.target.value
                              }))
                            }
                            className={`w-full rounded-2xl px-3 py-2 ${paymentValidationErrors.tdsWithheldInr ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                            inputMode="decimal"
                            placeholder="0"
                          />
                          {paymentValidationErrors.tdsWithheldInr ? (
                            <p className="text-xs text-rose-600">{paymentValidationErrors.tdsWithheldInr}</p>
                          ) : (
                            <p className="text-xs text-slate-500">Optional. Recorded for reconciliation only.</p>
                          )}
                        </label>
                        <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                          <span>Reference</span>
                          <input
                            value={paymentDraft.reference}
                            onChange={(event) =>
                              setPaymentDraft((current) => ({
                                ...current,
                                reference: event.target.value
                              }))
                            }
                            className="w-full rounded-2xl border border-slate-200 px-3 py-2"
                            placeholder="UTR / cheque / transaction reference"
                          />
                        </label>
                      </div>
                      <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>Current balance</span>
                          <span className="font-semibold text-slate-900">
                            {formatMoney(activePaymentInvoice?.balanceInr ?? null)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span>Projected balance after payment</span>
                          <span className={`font-semibold ${paymentProjectedBalance !== null && paymentProjectedBalance < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                            {paymentProjectedBalance === null || !Number.isFinite(paymentProjectedBalance)
                              ? '-'
                              : formatMoney(String(paymentProjectedBalance))}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmState({ type: 'payment', invoiceId: invoice.id })}
                          disabled={invoiceActionId === invoice.id || paymentFormHasErrors}
                          className="btn-secondary"
                        >
                          {invoiceActionId === invoice.id ? 'Saving...' : 'Review payment'}
                        </button>
                        <button type="button" onClick={resetInlineForms} className="btn-secondary !bg-white">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {activeCreditInvoiceId === invoice.id ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <p className="text-sm font-semibold text-slate-900">Issue credit note</p>
                      <div className="mt-3 grid gap-3">
                        <label className="space-y-1 text-sm text-slate-600">
                          <span>Credit amount *</span>
                          <input
                            value={creditDraft.amountInr}
                            onChange={(event) =>
                              setCreditDraft((current) => ({
                                ...current,
                                amountInr: event.target.value
                              }))
                            }
                            className={`w-full rounded-2xl px-3 py-2 ${creditValidationErrors.amountInr ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                            inputMode="decimal"
                            placeholder="0"
                          />
                          {creditValidationErrors.amountInr ? (
                            <p className="text-xs text-rose-600">{creditValidationErrors.amountInr}</p>
                          ) : null}
                        </label>
                        <label className="space-y-1 text-sm text-slate-600">
                          <span>Reason *</span>
                          <textarea
                            value={creditDraft.reason}
                            onChange={(event) =>
                              setCreditDraft((current) => ({
                                ...current,
                                reason: event.target.value
                              }))
                            }
                            className={`min-h-24 w-full rounded-2xl px-3 py-2 ${creditValidationErrors.reason ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                            placeholder="Adjustment reason"
                          />
                          {creditValidationErrors.reason ? (
                            <p className="text-xs text-rose-600">{creditValidationErrors.reason}</p>
                          ) : null}
                        </label>
                      </div>
                      <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>Current balance</span>
                          <span className="font-semibold">
                            {formatMoney(activeCreditInvoice?.balanceInr ?? null)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span>Projected balance after credit note</span>
                          <span className={`font-semibold ${creditProjectedBalance !== null && creditProjectedBalance < 0 ? 'text-rose-700' : ''}`}>
                            {creditProjectedBalance === null || !Number.isFinite(creditProjectedBalance)
                              ? '-'
                              : formatMoney(String(creditProjectedBalance))}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmState({ type: 'credit', invoiceId: invoice.id })}
                          disabled={invoiceActionId === invoice.id || creditFormHasErrors}
                          className="btn-secondary"
                        >
                          {invoiceActionId === invoice.id ? 'Saving...' : 'Review credit note'}
                        </button>
                        <button type="button" onClick={resetInlineForms} className="btn-secondary !bg-white">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
        {!loading && draftInvoices > 0 ? (
          <p className="px-5 pb-5 text-sm text-[color:var(--text-muted)]">
            {draftInvoices} draft invoice(s) are now ready for the approval/dispatch workflow.
          </p>
        ) : null}
      </SectionCard>

      <ConfirmModal
        open={Boolean(confirmState && confirmInvoice)}
        title={confirmState?.type === 'payment' ? 'Confirm payment entry' : 'Confirm credit note'}
        confirmLabel={confirmState?.type === 'payment' ? 'Save payment' : 'Save credit note'}
        pending={Boolean(confirmState && invoiceActionId === confirmState.invoiceId)}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) {
            return;
          }
          if (confirmState.type === 'payment') {
            void handleRecordPayment(confirmState.invoiceId);
            return;
          }
          void handleIssueCreditNote(confirmState.invoiceId);
        }}
        message={
          confirmInvoice ? (
            <div className="space-y-3">
              <p className="text-slate-700">
                {confirmState?.type === 'payment'
                  ? 'Please confirm the payment entry before it is posted to the invoice ledger.'
                  : 'Please confirm the credit note before it is posted to the invoice ledger.'}
              </p>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="grid gap-2 text-sm text-slate-700 md:grid-cols-2">
                  <p><span className="font-semibold text-slate-900">Invoice:</span> {confirmInvoice.invoiceNumber}</p>
                  <p><span className="font-semibold text-slate-900">Client:</span> {confirmInvoice.client.name}</p>
                  {confirmState?.type === 'payment' ? (
                    <>
                      <p><span className="font-semibold text-slate-900">Mode:</span> {paymentModes.find((mode) => mode.id === paymentDraft.paymentModeId)?.mode ?? '-'}</p>
                      <p><span className="font-semibold text-slate-900">Amount:</span> {formatMoney(paymentDraft.amountInr)}</p>
                      <p><span className="font-semibold text-slate-900">Payment date:</span> {formatShortDate(paymentDraft.paymentDate)}</p>
                      <p><span className="font-semibold text-slate-900">Projected balance:</span> {paymentProjectedBalance === null || !Number.isFinite(paymentProjectedBalance) ? '-' : formatMoney(String(paymentProjectedBalance))}</p>
                      <p className="md:col-span-2"><span className="font-semibold text-slate-900">Reference:</span> {paymentDraft.reference.trim() || 'Not set'}</p>
                    </>
                  ) : (
                    <>
                      <p><span className="font-semibold text-slate-900">Credit amount:</span> {formatMoney(creditDraft.amountInr)}</p>
                      <p><span className="font-semibold text-slate-900">Projected balance:</span> {creditProjectedBalance === null || !Number.isFinite(creditProjectedBalance) ? '-' : formatMoney(String(creditProjectedBalance))}</p>
                      <p className="md:col-span-2"><span className="font-semibold text-slate-900">Reason:</span> {creditDraft.reason.trim()}</p>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : null
        }
      />
    </div>
  );
}
