'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate, formatDisplayDateTime } from '@/shared/config/date-display';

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
  gstSplitKind: string;
  cgstInr: string;
  sgstInr: string;
  igstInr: string;
  tdsSection?: string | null;
  tdsAmountInr: string;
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
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return '-';
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const [tenantSettings, setTenantSettings] = useState<{
    brandingName?: string;
    logoUrl?: string | null;
    panNumber?: string | null;
    gstNumber?: string | null;
  } | null>(null);

  useEffect(() => {
    fetch('/api/tenant/settings', { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.settings) {
          setTenantSettings(data.settings);
        }
      })
      .catch(() => {});
  }, []);

  const handlePrintInvoice = (invoice: Invoice) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Popup blocker prevented opening the invoice print view. Please allow popups for this site.');
      return;
    }

    const linesHtml = invoice.lines.map((line, idx) => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px; text-align: left; font-size: 14px; color: #475569;">${idx + 1}</td>
        <td style="padding: 12px; text-align: left; font-size: 14px; color: #1e293b; font-weight: 500;">${line.description}</td>
        <td style="padding: 12px; text-align: right; font-size: 14px; color: #1e293b; font-weight: 600;">${formatMoney(line.amountInr)}</td>
      </tr>
    `).join('');

    const subtotal = Number(invoice.subtotalInr);
    const cgst = Number(invoice.cgstInr);
    const sgst = Number(invoice.sgstInr);
    const igst = Number(invoice.igstInr);
    const tds = Number(invoice.tdsAmountInr);
    const total = Number(invoice.totalInr);
    const balance = Number(invoice.balanceInr);

    let taxRows = '';
    if (cgst > 0) {
      taxRows += `
        <tr>
          <td colspan="2" style="padding: 8px 12px; text-align: right; color: #64748b; font-size: 13px;">CGST:</td>
          <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: #1e293b; font-size: 13px;">${formatMoney(invoice.cgstInr)}</td>
        </tr>
      `;
    }
    if (sgst > 0) {
      taxRows += `
        <tr>
          <td colspan="2" style="padding: 8px 12px; text-align: right; color: #64748b; font-size: 13px;">SGST:</td>
          <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: #1e293b; font-size: 13px;">${formatMoney(invoice.sgstInr)}</td>
        </tr>
      `;
    }
    if (igst > 0) {
      taxRows += `
        <tr>
          <td colspan="2" style="padding: 8px 12px; text-align: right; color: #64748b; font-size: 13px;">IGST:</td>
          <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: #1e293b; font-size: 13px;">${formatMoney(invoice.igstInr)}</td>
        </tr>
      `;
    }

    const tdsRow = tds > 0 ? `
      <tr>
        <td colspan="2" style="padding: 8px 12px; text-align: right; color: #64748b; font-size: 13px;">TDS Withheld ${invoice.tdsSection ? `(${invoice.tdsSection})` : ''}:</td>
        <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: #ef4444; font-size: 13px;">-${formatMoney(invoice.tdsAmountInr)}</td>
      </tr>
    ` : '';

    const companyName = tenantSettings?.brandingName || 'SaasHRMS Solutions';
    const logoHtml = tenantSettings?.logoUrl 
      ? `<img src="${tenantSettings.logoUrl}" alt="${companyName}" style="max-height: 50px; max-width: 180px; object-fit: contain; margin-bottom: 8px;" />`
      : `<div style="font-size: 24px; font-weight: 800; color: #ef4444; letter-spacing: -0.025em;">${companyName}</div>`;

    const companyGstHtml = tenantSettings?.gstNumber ? `<div><strong>GSTIN:</strong> ${tenantSettings.gstNumber}</div>` : '';
    const companyPanHtml = tenantSettings?.panNumber ? `<div><strong>PAN:</strong> ${tenantSettings.panNumber}</div>` : '';

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Invoice ${invoice.invoiceNumber}</title>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            color: #334155;
            line-height: 1.5;
            padding: 40px;
            margin: 0;
            background-color: #ffffff;
          }
          .invoice-box {
            max-width: 800px;
            margin: auto;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 40px;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -2px rgba(0,0,0,0.05);
            position: relative;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #f1f5f9;
            padding-bottom: 24px;
            margin-bottom: 24px;
          }
          .company-details {
            font-size: 13px;
            color: #64748b;
            margin-top: 6px;
            line-height: 1.6;
          }
          .invoice-title {
            font-size: 28px;
            font-weight: 800;
            color: #0f172a;
            text-align: right;
            margin: 0;
            letter-spacing: -0.025em;
          }
          .meta-info {
            text-align: right;
            margin-top: 12px;
            font-size: 14px;
            color: #475569;
            line-height: 1.6;
          }
          .details-grid {
            display: grid;
            grid-template-columns: 1.2fr 0.8fr;
            gap: 24px;
            margin-bottom: 32px;
          }
          .details-card {
            background-color: #f8fafc;
            border-radius: 12px;
            padding: 20px;
            border: 1px solid #f1f5f9;
          }
          .details-title {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            color: #64748b;
            letter-spacing: 0.05em;
            margin-bottom: 8px;
          }
          .details-content {
            font-size: 14px;
            color: #1e293b;
            font-weight: 500;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 32px;
          }
          th {
            background-color: #f1f5f9;
            color: #475569;
            font-weight: 600;
            font-size: 13px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            padding: 12px;
            text-align: left;
            border-bottom: 2px solid #e2e8f0;
          }
          .total-box {
            display: flex;
            justify-content: flex-end;
          }
          .total-table {
            width: auto;
            min-width: 320px;
            margin-bottom: 0;
          }
          .grand-total {
            font-size: 18px;
            font-weight: 800;
            color: #0f172a;
            border-top: 2px solid #e2e8f0;
            padding-top: 12px;
          }
          .bank-details {
            margin-top: 40px;
            border-top: 1px dashed #e2e8f0;
            padding-top: 24px;
          }
          .bank-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            font-size: 13px;
            color: #475569;
            margin-top: 8px;
          }
          .footer {
            margin-top: 48px;
            text-align: center;
            font-size: 12px;
            color: #94a3b8;
            border-top: 1px solid #f1f5f9;
            padding-top: 16px;
          }
          @media print {
            body {
              padding: 0;
            }
            .invoice-box {
              border: none;
              box-shadow: none;
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
          .btn-print {
            background-color: #ef4444;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            font-size: 14px;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          }
          .btn-print:hover {
            background-color: #dc2626;
          }
          .print-header {
            display: flex;
            justify-content: flex-end;
            margin-bottom: 16px;
          }
        </style>
      </head>
      <body>
        <div class="print-header no-print">
          <button class="btn-print" onclick="window.print()">
            Print / Save as PDF
          </button>
        </div>
        <div class="invoice-box">
          <div class="header">
            <div>
              ${logoHtml}
              <div class="company-details">
                <strong>${companyName}</strong><br>
                ${companyGstHtml}
                ${companyPanHtml}
              </div>
            </div>
            <div>
              <h1 class="invoice-title">TAX INVOICE</h1>
              <div class="meta-info">
                <strong>Invoice Number:</strong> ${invoice.invoiceNumber}<br>
                <strong>Invoice Date:</strong> ${formatShortDate(invoice.invoiceDate)}<br>
                <strong>Due Date:</strong> ${formatShortDate(invoice.dueDate)}
              </div>
            </div>
          </div>

          <div class="details-grid">
            <div class="details-card">
              <div class="details-title">Billed To</div>
              <div class="details-content" style="font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 4px;">
                ${invoice.client.name}
              </div>
              <div class="details-content" style="color: #475569; line-height: 1.6;">
                <strong>Client Code:</strong> ${invoice.client.code}<br>
                <strong>Currency:</strong> INR
              </div>
            </div>
            <div class="details-card">
              <div class="details-title">Payment Summary</div>
              <div class="details-content" style="font-size: 15px; font-weight: 700; color: #1e293b; margin-bottom: 8px;">
                Status: <span style="text-transform: capitalize; color: ${invoice.status === 'paid' ? '#10b981' : '#f59e0b'};">${invoice.status}</span>
              </div>
              <div class="details-content" style="color: #475569; line-height: 1.5; font-size: 13px;">
                <strong>Total Amount:</strong> ${formatMoney(invoice.totalInr)}<br>
                <strong>Balance Due:</strong> <span style="font-weight: 700; color: #0f172a;">${formatMoney(invoice.balanceInr)}</span>
              </div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 50px;">#</th>
                <th>Item Description</th>
                <th style="text-align: right; width: 160px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${linesHtml}
            </tbody>
          </table>

          <div class="total-box">
            <table class="total-table">
              <tbody>
                <tr>
                  <td colspan="2" style="padding: 8px 12px; text-align: right; color: #64748b; font-size: 13px;">Subtotal:</td>
                  <td style="padding: 8px 12px; text-align: right; font-weight: 600; color: #1e293b; font-size: 13px;">${formatMoney(invoice.subtotalInr)}</td>
                </tr>
                ${taxRows}
                ${tdsRow}
                <tr>
                  <td colspan="2" style="padding: 12px; text-align: right; font-weight: bold; color: #0f172a;" class="grand-total">Total Invoice Amount:</td>
                  <td style="padding: 12px; text-align: right; font-weight: 800; color: #0f172a;" class="grand-total">${formatMoney(invoice.totalInr)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="bank-details">
            <div class="details-title">Payment Instructions</div>
            <div class="bank-grid">
              <div>
                <strong>Beneficiary Bank:</strong> HDFC Bank Ltd<br>
                <strong>Account Name:</strong> ${companyName}<br>
                <strong>Account Number:</strong> 50200088192011
              </div>
              <div>
                <strong>IFSC Code:</strong> HDFC0000123<br>
                <strong>Branch Address:</strong> Bandra West, Mumbai, MH<br>
                <strong>Payment Terms:</strong> Net 7 Days
              </div>
            </div>
          </div>

          <div class="footer">
            Thank you for partnering with us. This is a system-generated invoice document and does not require a physical signature.
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
          }
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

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
  const [generatingInvoiceEventId, setGeneratingInvoiceEventId] = useState<string | null>(null);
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

  const handleGenerateInvoice = async (feeEventId: string) => {
    setGeneratingInvoiceEventId(feeEventId);
    setError(null);

    try {
      await requestJson('/api/v1/hire/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          feeEventIds: [feeEventId]
        })
      });
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to generate invoice');
    } finally {
      setGeneratingInvoiceEventId(null);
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
            <div className="table-grid-header lg:grid-cols-[1.1fr_1fr_0.8fr_0.8fr_0.6fr_0.8fr]">
              <span>Candidate</span>
              <span>Event</span>
              <span>Client</span>
              <span>Amount</span>
              <span>Status</span>
              <span>Action</span>
            </div>
            {feeEvents.map((event) => (
              <div key={event.id} className="table-grid-row gap-4 lg:grid-cols-[1.1fr_1fr_0.8fr_0.8fr_0.6fr_0.8fr]">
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
                <div>
                  {event.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => handleGenerateInvoice(event.id)}
                      disabled={generatingInvoiceEventId !== null}
                      className="btn-secondary !px-3 !py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {generatingInvoiceEventId === event.id ? <InlineSpinner /> : null}
                      {generatingInvoiceEventId === event.id ? 'Generating...' : 'Generate invoice'}
                    </button>
                  ) : null}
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
                    <button
                      type="button"
                      onClick={() => handlePrintInvoice(invoice)}
                      className="btn-secondary !px-3 !py-2 inline-flex items-center gap-1.5"
                    >
                      <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Download PDF
                    </button>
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
