'use client';

import { useEffect, useMemo, useState } from 'react';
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
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, { ...init, credentials: 'include' });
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

export function HireFinanceManager() {
  const [feeEvents, setFeeEvents] = useState<FeeEvent[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const [feeEventResponse, invoiceResponse] = await Promise.all([
          requestJson<{ feeEvents: FeeEvent[] }>('/api/v1/hire/fee-events'),
          requestJson<{ invoices: Invoice[] }>('/api/v1/hire/invoices')
        ]);

        setFeeEvents(feeEventResponse.feeEvents);
        setInvoices(invoiceResponse.invoices);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load hire finance');
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, []);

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

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Fee events" value={feeEvents.length} hint="Billable moments currently captured in Hire finance." />
        <StatCard label="Pending fee events" value={pendingFeeEvents} hint="Events still waiting for invoice creation or follow-up." tone="warning" />
        <StatCard label="Outstanding invoices" value={formatMoney(String(totalOutstanding))} hint="Open receivable balance from the current Hire invoice ledger." tone="success" />
      </div>

      {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

      <SectionCard
        label="Finance"
        title="Fee events"
        description="Every billable hire moment should land here exactly once before it moves into invoicing."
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
        description="Draft invoices created from fee events. Approval, dispatch, and payment workflows can build on this ledger."
      >
        {loading ? (
          <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[color:var(--text-muted)]">No hire invoices yet.</div>
        ) : (
          <div className="table-grid">
            <div className="table-grid-header lg:grid-cols-[0.9fr_1fr_0.7fr_0.7fr_0.7fr]">
              <span>Invoice</span>
              <span>Client</span>
              <span>Total</span>
              <span>Balance</span>
              <span>Status</span>
            </div>
            {invoices.map((invoice) => (
              <div key={invoice.id} className="table-grid-row lg:grid-cols-[0.9fr_1fr_0.7fr_0.7fr_0.7fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{invoice.invoiceNumber}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {formatShortDate(invoice.invoiceDate)} / due {formatShortDate(invoice.dueDate)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{invoice.client.name}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{invoice.lines.length} line(s)</p>
                </div>
                <div className="text-sm font-semibold text-slate-900">{formatMoney(invoice.totalInr)}</div>
                <div className="text-sm font-semibold text-slate-900">{formatMoney(invoice.balanceInr)}</div>
                <div>
                  <span className={invoice.status === 'draft' ? 'status-pill-warning' : 'status-pill-success'}>
                    {statusLabel(invoice.status)}
                  </span>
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
    </div>
  );
}
