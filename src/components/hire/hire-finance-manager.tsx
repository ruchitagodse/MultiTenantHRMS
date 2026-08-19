'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate } from '@/shared/config/date-display';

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
    contacts?: Array<{
      email: string | null;
      name: string;
    }>;
  };
  lines: Array<{
    id: string;
    description: string;
    amountInr: string;
    workStartDate: string | null;
    workEndDate: string | null;
    workingDays: string | null;
    feeEvent?: {
      id: string;
      feeType: {
        type: string;
      };
      placement?: {
        candidateRequisition: {
          candidate: {
            fullName: string;
          };
          requisition: {
            requisitionCode: string;
            positionTitle: string;
          };
        };
      } | null;
    } | null;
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

  const [session, setSession] = useState<{
    membershipId?: string;
    role?: string;
    scope?: string;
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

    fetch('/api/auth/session', { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.session) {
          setSession(data.session);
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
        <td style="padding: 12px; text-align: left; font-size: 13px; color: #475569;">${line.feeEvent?.placement?.candidateRequisition.candidate.fullName ?? '-'}</td>
        <td style="padding: 12px; text-align: left; font-size: 13px; color: #475569;">${formatShortDate(line.workStartDate)}</td>
        <td style="padding: 12px; text-align: left; font-size: 13px; color: #475569;">${formatShortDate(line.workEndDate)}</td>
        <td style="padding: 12px; text-align: center; font-size: 13px; color: #475569;">${line.workingDays ?? '-'}</td>
        <td style="padding: 12px; text-align: right; font-size: 14px; color: #1e293b; font-weight: 600;">${formatMoney(line.amountInr)}</td>
      </tr>
    `).join('');

    const cgst = Number(invoice.cgstInr);
    const sgst = Number(invoice.sgstInr);
    const igst = Number(invoice.igstInr);
    const tds = Number(invoice.tdsAmountInr);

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
                Status: <span style="text-transform: capitalize; color: ${invoice.status === 'paid' ? '#10b981' : '#f59e0b'};">${statusLabel(invoice.status)}</span>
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
                <th>Employee</th>
                <th>Work start date</th>
                <th>Work end date</th>
                <th style="text-align: center; width: 90px;">Working days</th>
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
      </body>
      </html>
    `;

    printWindow.document.open();
    // eslint-disable-next-line @typescript-eslint/no-deprecated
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
  const [activeInvoiceDrawerId, setActiveInvoiceDrawerId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'details' | 'payment' | 'credit'>('details');
  const [paymentDraft, setPaymentDraft] = useState({
    paymentModeId: '',
    amountInr: '',
    paymentDate: '',
    reference: '',
    tdsWithheldInr: ''
  });
  const [creditDraft, setCreditDraft] = useState({
    amountInr: '',
    reason: '',
    settlementType: 'store_credit',
    refundPaymentModeId: '',
    refundReference: '',
    refundDate: ''
  });
  const [confirmState, setConfirmState] = useState<{
    type: 'payment' | 'credit';
    invoiceId: string;
  } | null>(null);
  const [generatingInvoiceEventId, setGeneratingInvoiceEventId] = useState<string | null>(null);
  const [editingInvoiceLineId, setEditingInvoiceLineId] = useState<string | null>(null);
  const [invoiceLineActionId, setInvoiceLineActionId] = useState<string | null>(null);
  const [invoiceLineDraft, setInvoiceLineDraft] = useState({ workStartDate: '', workEndDate: '', workingDays: '' });
  const [bypassSameActorRestriction, setBypassSameActorRestriction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'events' | 'invoices' | 'credits' | 'jobs'>('events');
  const [financeFilters, setFinanceFilters] = useState({ clientId: '', status: '', dateFrom: '', dateTo: '' });

  const loadFinance = async () => {
    setLoading(true);
    setError(null);

    try {
      const [feeEventResponse, invoiceResponse, referenceData, agingResponse] = await Promise.all([
        requestJson<{ feeEvents: FeeEvent[] }>('/api/v1/hire/fee-events'),
        requestJson<{ invoices: Invoice[] }>('/api/v1/hire/invoices'),
        requestJson<{ paymentModes: PaymentMode[]; bypassSameActorRestriction?: boolean }>('/api/v1/hire/finance/reference-data'),
        requestJson<AgingResponse>('/api/v1/hire/finance/aging')
      ]);

      setFeeEvents(feeEventResponse.feeEvents);
      setInvoices(invoiceResponse.invoices);
      setPaymentModes(referenceData.paymentModes);
      setBypassSameActorRestriction(!!referenceData.bypassSameActorRestriction);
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

  const saveInvoiceLineWorkDetails = async (invoiceId: string, lineId: string) => {
    setInvoiceLineActionId(lineId);
    setError(null);
    try {
      await requestJson(`/api/v1/hire/invoices/${invoiceId}/lines/${lineId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workStartDate: invoiceLineDraft.workStartDate || null,
          workEndDate: invoiceLineDraft.workEndDate || null,
          workingDays: invoiceLineDraft.workingDays === '' ? null : Number(invoiceLineDraft.workingDays)
        })
      });
      setEditingInvoiceLineId(null);
      await loadFinance();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to update invoice work details');
    } finally {
      setInvoiceLineActionId(null);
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
    setActiveInvoiceDrawerId(null);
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
      reason: '',
      settlementType: 'store_credit',
      refundPaymentModeId: '',
      refundReference: '',
      refundDate: ''
    });
  };

  const openPaymentForm = (invoiceId: string) => {
    setActiveCreditInvoiceId(null);
    setConfirmState(null);
    setActivePaymentInvoiceId(invoiceId);
    setActiveInvoiceDrawerId(invoiceId);
    setDrawerTab('payment');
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
    setActiveInvoiceDrawerId(invoiceId);
    setDrawerTab('credit');
    setCreditDraft({
      amountInr: '',
      reason: '',
      settlementType: 'store_credit',
      refundPaymentModeId: paymentModes[0]?.id ?? '',
      refundReference: '',
      refundDate: formatDateInputValue(new Date())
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
          reason: JSON.stringify({
            text: creditDraft.reason,
            settlementType: creditDraft.settlementType,
            refundPaymentModeId: creditDraft.settlementType === 'direct_refund' ? creditDraft.refundPaymentModeId : null,
            refundReference: creditDraft.settlementType === 'direct_refund' ? creditDraft.refundReference : null,
            refundDate: creditDraft.settlementType === 'direct_refund' ? creditDraft.refundDate : null
          })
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

  const creditNotes = useMemo(() => {
    return invoices.flatMap((invoice) =>
      invoice.creditNotes.map((note) => ({
        ...note,
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          totalInr: invoice.totalInr,
          status: invoice.status,
        },
        client: invoice.client,
      }))
    ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [invoices]);

  const matchesFinanceFilters = (clientId: string, status: string, date: string) =>
    (!financeFilters.clientId || clientId === financeFilters.clientId) &&
    (!financeFilters.status || status === financeFilters.status) &&
    (!financeFilters.dateFrom || date.slice(0, 10) >= financeFilters.dateFrom) &&
    (!financeFilters.dateTo || date.slice(0, 10) <= financeFilters.dateTo);
  const financeClients = [...new Map(invoices.map((invoice) => [invoice.client.id, invoice.client])).values()];
  const filteredInvoices = invoices.filter((invoice) => matchesFinanceFilters(invoice.client.id, invoice.status, invoice.invoiceDate));
  const filteredFeeEvents = feeEvents.filter((event) => matchesFinanceFilters(event.client.id, event.status, event.createdAt));
  const filteredCreditNotes = creditNotes.filter((note) => matchesFinanceFilters(note.client.id, note.invoice.status, note.createdAt));

  const creditKPIs = useMemo(() => {
    let totalCredits = 0;
    let totalRefunds = 0;
    let totalStoreCredits = 0;

    invoices.forEach((invoice) => {
      invoice.creditNotes.forEach((note) => {
        const amt = Number(note.amountInr);
        totalCredits += amt;

        try {
          const parsed = JSON.parse(note.reason);
          if (parsed && typeof parsed === 'object' && parsed.settlementType === 'direct_refund') {
            totalRefunds += amt;
          } else {
            totalStoreCredits += amt;
          }
        } catch {
          totalStoreCredits += amt;
        }
      });
    });

    return {
      totalCredits,
      totalRefunds,
      totalStoreCredits
    };
  }, [invoices]);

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
  const totalInvoiceAmount = activeCreditInvoice ? Number(activeCreditInvoice.totalInr) : null;
  const existingCreditsSum = activeCreditInvoice
    ? activeCreditInvoice.creditNotes.reduce((sum, note) => sum + Number(note.amountInr), 0)
    : 0;

  const maxAllowedCredit =
    creditDraft.settlementType === 'store_credit'
      ? creditBalance
      : (totalInvoiceAmount !== null ? totalInvoiceAmount - existingCreditsSum : null);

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
            : maxAllowedCredit !== null && creditAmount > maxAllowedCredit
              ? creditDraft.settlementType === 'store_credit'
                ? `Store credit amount cannot exceed the pending invoice balance of ${formatMoney(String(maxAllowedCredit))}.`
                : `Direct refund amount cannot exceed the remaining invoice limit of ${formatMoney(String(maxAllowedCredit))}.`
              : null,
    reason:
      creditDraft.reason.trim().length === 0
        ? 'Enter the adjustment reason.'
        : creditDraft.reason.trim().length < 3
          ? 'Reason should be a little more descriptive.'
          : null,
    refundPaymentModeId:
      creditDraft.settlementType === 'direct_refund' && !creditDraft.refundPaymentModeId
        ? 'Select a refund payment mode.'
        : null,
    refundReference:
      creditDraft.settlementType === 'direct_refund' && creditDraft.refundReference.trim().length === 0
        ? 'Enter the refund transaction reference.'
        : null,
    refundDate:
      creditDraft.settlementType === 'direct_refund' && !creditDraft.refundDate
        ? 'Enter the refund date.'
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
      {/* Tabs Selector */}
      <div className="flex border-b border-[color:var(--border-soft)] mb-6 gap-6" role="tablist" aria-label="Finance tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'events'}
          onClick={() => { setActiveTab('events'); }}
          className={`tab-button ${activeTab === 'events' ? 'tab-button-active' : ''}`}
        >
          Fee Events
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'invoices'}
          onClick={() => { setActiveTab('invoices'); }}
          className={`tab-button ${activeTab === 'invoices' ? 'tab-button-active' : ''}`}
        >
          Invoices
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'credits'}
          onClick={() => { setActiveTab('credits'); }}
          className={`tab-button ${activeTab === 'credits' ? 'tab-button-active' : ''}`}
        >
          Credit Notes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'jobs'}
          onClick={() => { setActiveTab('jobs'); }}
          className={`tab-button ${activeTab === 'jobs' ? 'tab-button-active' : ''}`}
        >
          Manual / Cron Jobs
        </button>
      </div>

      {error ? (
        <div className="mb-6 mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-3">
            <svg className="h-5 w-5 text-rose-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="font-semibold">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => { setError(null); }}
            className="ml-3 shrink-0 rounded-lg p-1 text-rose-500 hover:bg-rose-100 hover:text-rose-700 transition"
            aria-label="Dismiss error"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ) : null}

      {activeTab !== 'jobs' ? (
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-4">
          <select value={financeFilters.clientId} onChange={(event) => { setFinanceFilters({ ...financeFilters, clientId: event.target.value }); }} className="control-input"><option value="">All clients</option>{financeClients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select>
          <select value={financeFilters.status} onChange={(event) => { setFinanceFilters({ ...financeFilters, status: event.target.value }); }} className="control-input"><option value="">All statuses</option>{['pending','draft','approved','dispatched','partially_paid','paid','overdue','credit_note_issued'].map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select>
          <input type="date" value={financeFilters.dateFrom} onChange={(event) => { setFinanceFilters({ ...financeFilters, dateFrom: event.target.value }); }} className="control-input" aria-label="From date" />
          <div className="flex gap-2"><input type="date" value={financeFilters.dateTo} onChange={(event) => { setFinanceFilters({ ...financeFilters, dateTo: event.target.value }); }} className="control-input" aria-label="To date" /><button type="button" onClick={() => { setFinanceFilters({ clientId: '', status: '', dateFrom: '', dateTo: '' }); }} className="btn-secondary whitespace-nowrap">Clear</button></div>
        </div>
      ) : null}

      {activeTab === 'events' && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <StatCard label="Fee events" value={feeEvents.length} hint="Billable moments currently captured in Hire finance." />
            <StatCard label="Pending fee events" value={pendingFeeEvents} hint="Events still waiting for invoice creation or follow-up." tone="warning" />
          </div>

      <SectionCard
        title="Fee events"
        description="Every billable hire moment should land here exactly once before it moves into invoicing."
        descriptionDisplay="popover"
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
            {filteredFeeEvents.map((event) => (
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
        </div>
      )}

      {/* Tab: Invoices */}
      {activeTab === 'invoices' && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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

          <SectionCard
            title="Invoices"
            description="Invoice approval, dispatch, collections, credit notes, and aging now live in one ledger."
            descriptionDisplay="popover"
          >
        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 px-5 py-12 text-sm font-semibold text-[color:var(--text-muted)]"
          >
            <InlineSpinner />
            <span>Loading invoices…</span>
          </div>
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
            {filteredInvoices.map((invoice) => (
              <div key={invoice.id} className="table-grid-row gap-4 lg:grid-cols-[0.9fr_1fr_0.7fr_0.7fr_0.7fr_1.1fr]">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveInvoiceDrawerId(invoice.id);
                      setDrawerTab('details');
                    }}
                    className="text-sm font-semibold text-sky-700 hover:text-sky-850 hover:underline text-left"
                  >
                    {invoice.invoiceNumber}
                  </button>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {formatShortDate(invoice.invoiceDate)} / due {formatShortDate(invoice.dueDate)}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    Created by {invoice.createdBy?.user.displayName ?? invoice.createdBy?.user.email ?? '-'}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{invoice.client.name}</p>
                  {(() => {
                    const candidateNames = [...new Set(
                      invoice.lines
                        .map((line) => line.feeEvent?.placement?.candidateRequisition?.candidate?.fullName)
                        .filter(Boolean)
                    )];
                    if (candidateNames.length > 0) {
                      return (
                        <p className="mt-1 text-xs font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded inline-block">
                          For: {candidateNames.join(', ')}
                        </p>
                      );
                    }
                    return null;
                  })()}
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
                      onClick={() => { handlePrintInvoice(invoice); }}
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
                      disabled={invoiceActionId === invoice.id || (!bypassSameActorRestriction && (session?.membershipId ? invoice.createdBy?.id === session.membershipId : false))}
                      className="btn-secondary !px-3 !py-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      title={!bypassSameActorRestriction && session?.membershipId && invoice.createdBy?.id === session.membershipId ? "Creator cannot approve their own invoice" : undefined}
                    >
                      {invoiceActionId === invoice.id ? 'Approving...' : 'Approve'}
                    </button>
                  ) : null}
                  {invoice.status === 'approved' ? (
                    <button
                      type="button"
                      onClick={() => handleDispatchInvoice(invoice.id)}
                      disabled={invoiceActionId === invoice.id || (!bypassSameActorRestriction && (session?.membershipId ? invoice.createdBy?.id === session.membershipId : false))}
                      className="btn-secondary !px-3 !py-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      title={!bypassSameActorRestriction && session?.membershipId && invoice.createdBy?.id === session.membershipId ? "Creator cannot dispatch their own invoice" : undefined}
                    >
                      {invoiceActionId === invoice.id ? 'Dispatching...' : 'Dispatch'}
                    </button>
                  ) : null}
                  {invoice.status === 'dispatched' ? (
                    <p className="text-xs text-[color:var(--text-muted)]">
                      Sent {formatShortDate(invoice.dispatchedAt ?? null)}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {invoice.status !== 'draft' && invoice.status !== 'voided' && invoice.status !== 'paid' ? (
                      <button
                        type="button"
                        onClick={() => { openPaymentForm(invoice.id); }}
                        disabled={
                          invoiceActionId === invoice.id || 
                          (!bypassSameActorRestriction && (session?.membershipId ? (invoice.createdBy?.id === session.membershipId || invoice.approvedBy?.id === session.membershipId) : false))
                        }
                        className="btn-secondary !px-3 !py-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        title={
                          !bypassSameActorRestriction && session?.membershipId && (invoice.createdBy?.id === session.membershipId || invoice.approvedBy?.id === session.membershipId)
                            ? "Actors involved in invoice creation/approval cannot record payment"
                            : undefined
                        }
                      >
                        Record payment
                      </button>
                    ) : null}
                    {invoice.status !== 'draft' && invoice.status !== 'voided' ? (
                      <button
                        type="button"
                        onClick={() => { openCreditForm(invoice.id); }}
                        disabled={
                          invoiceActionId === invoice.id || 
                          (!bypassSameActorRestriction && (session?.membershipId ? (invoice.createdBy?.id === session.membershipId || invoice.approvedBy?.id === session.membershipId) : false))
                        }
                        className="btn-secondary !px-3 !py-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        title={
                          !bypassSameActorRestriction && session?.membershipId && (invoice.createdBy?.id === session.membershipId || invoice.approvedBy?.id === session.membershipId)
                            ? "Actors involved in invoice creation/approval cannot issue credit notes"
                            : undefined
                        }
                      >
                        Issue credit note
                      </button>
                    ) : null}
                  </div>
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
                        {invoice.creditNotes.slice(0, 5).map((note) => {
                          let displayReason = note.reason;
                          let settlementText = '';
                          try {
                            const parsed = JSON.parse(note.reason);
                            if (parsed && typeof parsed === 'object' && parsed.text) {
                              displayReason = parsed.text;
                              if (parsed.settlementType === 'direct_refund') {
                                const modeName = paymentModes.find((m) => m.id === parsed.refundPaymentModeId)?.mode ?? 'Bank';
                                settlementText = ` (Refunded via ${modeName} - Ref: ${parsed.refundReference || '-'} on ${formatShortDate(parsed.refundDate)})`;
                              } else {
                                settlementText = ' (Store Credit)';
                              }
                            }
                          } catch {
                            // Not a JSON string, keep as is
                          }
                          return (
                            <div key={note.id}>
                              <p className="font-medium">{formatMoney(note.amountInr)}</p>
                              <p>
                                {displayReason}
                                {settlementText ? <span className="font-semibold text-amber-950">{settlementText}</span> : null}
                              </p>
                            </div>
                          );
                        })}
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
        </div>
      )}

      {/* Tab: Credit Notes */}
      {activeTab === 'credits' && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard
              label="Total credits issued"
              value={formatMoney(String(creditKPIs.totalCredits))}
              hint="Sum of all adjustment and candidate replacement credits issued."
              tone="warning"
            />
            <StatCard
              label="Direct refunds processed"
              value={formatMoney(String(creditKPIs.totalRefunds))}
              hint="Amount refunded back directly to client bank accounts."
            />
            <StatCard
              label="Store credits retained"
              value={formatMoney(String(creditKPIs.totalStoreCredits))}
              hint="Credits held on client accounts to offset future billings."
            />
          </div>

          <SectionCard
            title="Credit notes"
            description="View and manage customer adjustment credits and replacement credit notes."
            descriptionDisplay="popover"
          >
            {creditNotes.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-[color:var(--text-muted)]">
                No credit notes have been issued yet.
              </div>
            ) : (
              <div className="table-grid">
                <div className="table-grid-header lg:grid-cols-[0.8fr_1fr_1.2fr_0.9fr_1.5fr_1.3fr_0.8fr]">
                  <span>Credit note date</span>
                  <span>Original Invoice</span>
                  <span>Client</span>
                  <span>Amount</span>
                  <span>Settlement</span>
                  <span>Reason</span>
                  <span>Created By</span>
                </div>
                {filteredCreditNotes.map((note) => {
                  let displayReason = note.reason;
                  let settlementText = 'Store Credit';
                  let isRefund = false;
                  let refundDetails = '';
                  try {
                    const parsed = JSON.parse(note.reason);
                    if (parsed && typeof parsed === 'object' && parsed.text) {
                      displayReason = parsed.text;
                      if (parsed.settlementType === 'direct_refund') {
                        isRefund = true;
                        const modeName = paymentModes.find((m) => m.id === parsed.refundPaymentModeId)?.mode ?? 'Bank';
                        settlementText = 'Direct Refund';
                        refundDetails = `${modeName} (Ref: ${parsed.refundReference || '-'} on ${formatShortDate(parsed.refundDate)})`;
                      }
                    }
                  } catch {
                    // Not JSON, keep as is
                  }

                  return (
                    <div key={note.id} className="table-grid-row gap-4 lg:grid-cols-[0.8fr_1fr_1.2fr_0.9fr_1.5fr_1.3fr_0.8fr]">
                      <div className="text-sm font-medium text-slate-800">
                        {formatShortDate(note.createdAt)}
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveInvoiceDrawerId(note.invoice.id);
                            setDrawerTab('details');
                          }}
                          className="text-sm font-semibold text-sky-700 hover:text-sky-850 hover:underline text-left"
                        >
                          {note.invoice.invoiceNumber}
                        </button>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{note.client.name}</p>
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">{note.client.code}</p>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {formatMoney(note.amountInr)}
                      </div>
                      <div>
                        <span className={`status-pill ${isRefund ? 'status-pill-success' : 'status-pill-warning'}`}>
                          {settlementText}
                        </span>
                        {refundDetails ? (
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">{refundDetails}</p>
                        ) : null}
                      </div>
                      <div className="text-sm text-slate-700 truncate max-w-[200px]" title={displayReason}>
                        {displayReason}
                      </div>
                      <div className="text-xs text-[color:var(--text-muted)]">
                        {note.createdBy?.user.displayName ?? note.createdBy?.user.email ?? '-'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* Tab: Manual / Cron Jobs */}
      {activeTab === 'jobs' && (
        <SectionCard
          title="Manual / Cron Jobs"
          description="Run operations billing jobs and manual recovery/backfill tasks."
          descriptionDisplay="popover"
        >
          <div className="divide-y divide-slate-100">
            {/* Job 1 */}
            <div className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="max-w-2xl">
                <h4 className="text-sm font-semibold text-slate-900">Backfill commission fees</h4>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Retrospectively scans past placement bookings (successful candidate joins) and automatically generates any missing/unrecorded commission fee ledger events that occurred in the past.
                </p>
                <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                  <strong>Use case:</strong> Used when commission configuration rules are updated and you need to bring historical accounts up to date.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackfillCommissionFees}
                disabled={loading || backfillingCommissionFees || runningBillingCycle}
                className="btn-secondary min-w-[220px] inline-flex items-center justify-center gap-2 flex-shrink-0"
              >
                {backfillingCommissionFees ? <InlineSpinner /> : null}
                {backfillingCommissionFees ? 'Backfilling...' : 'Backfill commission fees'}
              </button>
            </div>

            {/* Job 2 */}
            <div className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="max-w-2xl">
                <h4 className="text-sm font-semibold text-slate-900">Backfill replacement credits</h4>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Scans past candidate terminations (early departures) and generates replacement credit notes in accordance with client agreement terms (e.g. refunding or crediting commission fees if a candidate left within 30/90 days of joining).
                </p>
                <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                  <strong>Use case:</strong> Used to adjust historical client billing balances when placement guarantees are claimed retrospectively.
                </p>
              </div>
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
                className="btn-secondary min-w-[220px] inline-flex items-center justify-center gap-2 flex-shrink-0"
              >
                {backfillingReplacementCredits ? <InlineSpinner /> : null}
                {backfillingReplacementCredits ? 'Backfilling credits...' : 'Backfill replacement credits'}
              </button>
            </div>

            {/* Job 3 */}
            <div className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="max-w-2xl">
                <h4 className="text-sm font-semibold text-slate-900">Run billing cycle</h4>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Triggers the billing processor to group all un-invoiced, billable events (such as contractor hours, client milestones, and placement fees) and automatically drafts new invoices ready for dispatch.
                </p>
                <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                  <strong>Use case:</strong> Typically run at the end of a billing period (weekly or monthly) to generate invoice drafts.
                </p>
              </div>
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
                className="btn-secondary min-w-[220px] inline-flex items-center justify-center gap-2 flex-shrink-0"
              >
                {runningBillingCycle ? <InlineSpinner /> : null}
                {runningBillingCycle ? 'Running cycle...' : 'Run billing cycle'}
              </button>
            </div>

            {/* Job 4 */}
            <div className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="max-w-2xl">
                <h4 className="text-sm font-semibold text-slate-900">Run due alerts</h4>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Scans the ledger for unpaid invoices that are approaching their payment due date and automatically sends friendly payment reminders/alerts to client billing contacts.
                </p>
                <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                  <strong>Use case:</strong> Run daily or weekly to maintain cashflow and reduce outstanding aging balances.
                </p>
              </div>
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
                className="btn-secondary min-w-[220px] inline-flex items-center justify-center gap-2 flex-shrink-0"
              >
                {runningDueAlerts ? <InlineSpinner /> : null}
                {runningDueAlerts ? 'Running due alerts...' : 'Run due alerts'}
              </button>
            </div>

            {/* Job 5 */}
            <div className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="max-w-2xl">
                <h4 className="text-sm font-semibold text-slate-900">Run overdue +30 escalation</h4>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  Identifies invoices that have remained unpaid for 30+ days past their due date and triggers escalation rules (such as notifying account managers, sending strong reminder emails, or flagging client accounts as late payers).
                </p>
                <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                  <strong>Use case:</strong> Run periodically to escalate serious overdue accounts to account managers.
                </p>
              </div>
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
                className="btn-secondary min-w-[220px] inline-flex items-center justify-center gap-2 flex-shrink-0"
              >
                {runningOverdueEscalation ? <InlineSpinner /> : null}
                {runningOverdueEscalation ? 'Running escalation...' : 'Run overdue +30 escalation'}
              </button>
            </div>
          </div>
        </SectionCard>
      )}      {/* Slide-over Details Drawer */}
      {activeInvoiceDrawerId ? (() => {
        const drawerInvoice = invoices.find((inv) => inv.id === activeInvoiceDrawerId);
        if (!drawerInvoice) return null;

        return (
          <div className="app-drawer-overlay" onClick={resetInlineForms}>
            <aside className="app-drawer-panel max-w-3xl" onClick={(ev) => { ev.stopPropagation(); }}>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{drawerInvoice.invoiceNumber}</h3>
                  <p className="text-sm text-[color:var(--text-muted)]">{drawerInvoice.client.name}</p>
                </div>
                <button
                  type="button"
                  onClick={resetInlineForms}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-500"
                >
                  <span className="sr-only">Close drawer</span>
                  {/* Close Icon (X) */}
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Drawer Tabs */}
              <div className="mt-4 border-b border-slate-200">
                <nav className="-mb-px flex gap-6" aria-label="Tabs">
                  <button
                    type="button"
                    onClick={() => { setDrawerTab('details'); }}
                    className={`border-b-2 py-4 text-sm font-semibold ${
                      drawerTab === 'details'
                        ? 'border-sky-500 text-sky-600'
                        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                    }`}
                  >
                    Overview & History
                  </button>

                  {drawerInvoice.status !== 'draft' && drawerInvoice.status !== 'voided' && drawerInvoice.status !== 'paid' ? (
                    <button
                      type="button"
                      onClick={() => { setDrawerTab('payment'); }}
                      className={`border-b-2 py-4 text-sm font-semibold ${
                        drawerTab === 'payment'
                          ? 'border-sky-500 text-sky-600'
                          : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                      }`}
                    >
                      Record Payment
                    </button>
                  ) : null}

                  {drawerInvoice.status !== 'draft' && drawerInvoice.status !== 'voided' ? (
                    <button
                      type="button"
                      onClick={() => { setDrawerTab('credit'); }}
                      className={`border-b-2 py-4 text-sm font-semibold ${
                        drawerTab === 'credit'
                          ? 'border-sky-500 text-sky-600'
                          : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                      }`}
                    >
                      Issue Credit Note
                    </button>
                  ) : null}
                </nav>
              </div>

              {/* Tab Contents */}
              <div className="mt-6 flex-1 overflow-y-auto space-y-6 pr-1">
                {drawerTab === 'details' && (
                  <div className="space-y-6">
                    {/* Invoice Overview Card */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <h4 className="text-sm font-bold text-slate-900 mb-3">Invoice Details</h4>
                      <div className="grid gap-4 text-sm md:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Invoice Date</p>
                          <p className="font-medium text-slate-800">{formatShortDate(drawerInvoice.invoiceDate)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Due Date</p>
                          <p className="font-medium text-slate-800">{formatShortDate(drawerInvoice.dueDate)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Total Invoice Amount</p>
                          <p className="font-medium text-slate-800">{formatMoney(drawerInvoice.totalInr)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Remaining Balance</p>
                          <p className="font-semibold text-slate-900">{formatMoney(drawerInvoice.balanceInr)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Status</p>
                          <span
                            className={`status-pill inline-block mt-1 ${
                              drawerInvoice.status === 'draft' || drawerInvoice.status === 'overdue'
                                ? 'status-pill-warning'
                                : 'status-pill-success'
                            }`}
                          >
                            {statusLabel(drawerInvoice.status)}
                          </span>
                        </div>
                        {(() => {
                          const candidateNames = [...new Set(
                            drawerInvoice.lines
                              .map((line) => line.feeEvent?.placement?.candidateRequisition?.candidate?.fullName)
                              .filter(Boolean)
                          )];
                          if (candidateNames.length > 0) {
                            return (
                              <div className="md:col-span-2 border-t border-slate-200 pt-3 mt-1">
                                <p className="text-xs font-semibold text-slate-500">Candidates / Placements</p>
                                <p className="font-semibold text-slate-900 mt-1">{candidateNames.join(', ')}</p>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>

                    {/* Simulated Dispatch Activity Log */}
                    {drawerInvoice.status !== 'draft' && drawerInvoice.status !== 'approved' ? (() => {
                      const primaryContact = drawerInvoice.client.contacts?.find(() => true) ?? null;
                      const contactEmail = primaryContact?.email ?? `primary@${drawerInvoice.client.name.toLowerCase().replace(/\s+/g, '')}.com`;
                      const contactName = primaryContact?.name ? ` (${primaryContact.name})` : '';

                      return (
                        <div className="rounded-2xl border border-sky-100 bg-sky-50/50 px-4 py-3.5 text-sm text-sky-900 flex gap-3 items-start">
                          <span className="text-xl">📧</span>
                          <div className="space-y-1">
                            <p className="font-semibold text-sky-950">Dispatched via Simulated Email</p>
                            <p className="text-xs text-sky-700 leading-relaxed">
                              This invoice was automatically dispatched to the client&apos;s primary contact <strong>{contactEmail}</strong>{contactName} on {formatShortDate(drawerInvoice.dispatchedAt ?? drawerInvoice.invoiceDate)}.
                            </p>
                          </div>
                        </div>
                      );
                    })() : null}

                    {/* Line Items */}
                    <div className="rounded-2xl border border-slate-200 p-4 bg-white">
                      <h4 className="text-sm font-bold text-slate-900 mb-3">Line Items ({drawerInvoice.lines.length})</h4>
                      <div className="divide-y divide-slate-100">
                        {drawerInvoice.lines.map((line) => (
                          <div key={line.id} className="py-3 text-sm">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                              <p className="font-medium text-slate-800">{line.description}</p>
                              {line.feeEvent ? (
                                <p className="text-xs text-[color:var(--text-muted)]">
                                  {line.feeEvent.placement?.candidateRequisition.candidate.fullName ?? 'Employee not set'} / {line.feeEvent.feeType.type}
                                </p>
                              ) : null}
                              </div>
                              <span className="font-semibold text-slate-950">{formatMoney(line.amountInr)}</span>
                            </div>
                            {editingInvoiceLineId === line.id ? (
                              <div className="mt-3 grid gap-2 md:grid-cols-3">
                                <input type="date" value={invoiceLineDraft.workStartDate} onChange={(event) => { setInvoiceLineDraft({ ...invoiceLineDraft, workStartDate: event.target.value }); }} className="control-input" aria-label="Work start date" />
                                <input type="date" value={invoiceLineDraft.workEndDate} onChange={(event) => { setInvoiceLineDraft({ ...invoiceLineDraft, workEndDate: event.target.value }); }} className="control-input" aria-label="Work end date" />
                                <input type="number" min="0" step="0.5" value={invoiceLineDraft.workingDays} onChange={(event) => { setInvoiceLineDraft({ ...invoiceLineDraft, workingDays: event.target.value }); }} className="control-input" placeholder="Working days" />
                                <div className="md:col-span-3 flex gap-2">
                                  <button type="button" onClick={() => { void saveInvoiceLineWorkDetails(drawerInvoice.id, line.id); }} disabled={invoiceLineActionId === line.id} className="btn-secondary !px-3 !py-2">
                                    {invoiceLineActionId === line.id ? 'Saving…' : 'Save work details'}
                                  </button>
                                  <button type="button" onClick={() => { setEditingInvoiceLineId(null); }} className="btn-secondary !px-3 !py-2">Cancel</button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[color:var(--text-muted)]">
                                <span>Work: {formatShortDate(line.workStartDate)} – {formatShortDate(line.workEndDate)}</span>
                                <span>Working days: {line.workingDays ?? '-'}</span>
                                {drawerInvoice.status === 'draft' ? (
                                  <button type="button" onClick={() => { setEditingInvoiceLineId(line.id); setInvoiceLineDraft({ workStartDate: line.workStartDate?.slice(0, 10) ?? '', workEndDate: line.workEndDate?.slice(0, 10) ?? '', workingDays: line.workingDays ?? '' }); }} className="font-semibold text-blue-700 underline underline-offset-2">Edit work details</button>
                                ) : null}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Past Payments Log */}
                    <div className="rounded-2xl border border-slate-200 p-4 bg-white">
                      <h4 className="text-sm font-bold text-slate-900 mb-3">Payments ({drawerInvoice.payments.length})</h4>
                      {drawerInvoice.payments.length > 0 ? (
                        <div className="divide-y divide-slate-100">
                          {drawerInvoice.payments.map((payment) => (
                            <div key={payment.id} className="py-2.5 flex items-center justify-between text-sm">
                              <div>
                                <p className="font-medium text-slate-900">
                                  {formatMoney(payment.amountInr)} via {payment.paymentMode.mode}
                                </p>
                                <p className="text-xs text-[color:var(--text-muted)]">
                                  Received: {formatShortDate(payment.paymentDate)} {payment.reference ? ` / Ref: ${payment.reference}` : ''}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[color:var(--text-muted)]">No payments recorded yet.</p>
                      )}
                    </div>

                    {/* Past Credit Notes Log */}
                    <div className="rounded-2xl border border-slate-200 p-4 bg-white">
                      <h4 className="text-sm font-bold text-slate-900 mb-3">Credit Notes ({drawerInvoice.creditNotes.length})</h4>
                      {drawerInvoice.creditNotes.length > 0 ? (
                        <div className="divide-y divide-slate-100">
                          {drawerInvoice.creditNotes.map((note) => {
                            let displayReason = note.reason;
                            let settlementText = '';
                            try {
                              const parsed = JSON.parse(note.reason);
                              if (parsed && typeof parsed === 'object' && parsed.text) {
                                displayReason = parsed.text;
                                if (parsed.settlementType === 'direct_refund') {
                                  const modeName = paymentModes.find((m) => m.id === parsed.refundPaymentModeId)?.mode ?? 'Bank';
                                  settlementText = ` (Refunded via ${modeName} - Ref: ${parsed.refundReference || '-'} on ${formatShortDate(parsed.refundDate)})`;
                                } else {
                                  settlementText = ' (Store Credit)';
                                }
                              }
                            } catch {
                              // Not JSON
                            }
                            return (
                              <div key={note.id} className="py-2.5 flex items-center justify-between text-sm">
                                <div>
                                  <p className="font-medium text-amber-850">{formatMoney(note.amountInr)}</p>
                                  <p className="text-xs text-slate-700">
                                    {displayReason}
                                    {settlementText ? <span className="font-semibold text-amber-950">{settlementText}</span> : null}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-[color:var(--text-muted)]">No credit notes issued yet.</p>
                      )}
                    </div>
                  </div>
                )}

                {drawerTab === 'payment' && (
                  <div className="space-y-4">
                    <p className="text-sm text-slate-600">
                      Record a client payment transaction to reduce the outstanding balance of this invoice.
                    </p>

                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="space-y-1 text-sm text-slate-600">
                        <span>Payment mode *</span>
                        <select
                          value={paymentDraft.paymentModeId}
                          onChange={(event) =>
                            { setPaymentDraft((current) => ({
                              ...current,
                              paymentModeId: event.target.value
                            })); }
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
                            { setPaymentDraft((current) => ({
                              ...current,
                              amountInr: event.target.value
                            })); }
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
                            { setPaymentDraft((current) => ({
                              ...current,
                              paymentDate: event.target.value
                            })); }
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
                            { setPaymentDraft((current) => ({
                              ...current,
                              tdsWithheldInr: event.target.value
                            })); }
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
                            { setPaymentDraft((current) => ({
                              ...current,
                              reference: event.target.value
                            })); }
                          }
                          className="w-full rounded-2xl border border-slate-200 px-3 py-2"
                          placeholder="UTR / cheque / transaction reference"
                        />
                      </label>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>Current balance</span>
                        <span className="font-semibold text-slate-900">
                          {formatMoney(drawerInvoice.balanceInr)}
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

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => { setConfirmState({ type: 'payment', invoiceId: drawerInvoice.id }); }}
                        disabled={invoiceActionId === drawerInvoice.id || paymentFormHasErrors}
                        className="btn-secondary !px-4"
                      >
                        {invoiceActionId === drawerInvoice.id ? 'Saving...' : 'Review payment'}
                      </button>
                      <button type="button" onClick={resetInlineForms} className="btn-secondary !bg-white">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {drawerTab === 'credit' && (
                  <div className="space-y-4">
                    <p className="text-sm text-slate-600">
                      Issue a credit note adjustment against this invoice. This can be applied as Store Credit or processed as a Direct Refund.
                    </p>

                    <div className="grid gap-4">
                      <label className="space-y-1 text-sm text-slate-600">
                        <span>Credit amount *</span>
                        <input
                          value={creditDraft.amountInr}
                          onChange={(event) =>
                            { setCreditDraft((current) => ({
                              ...current,
                              amountInr: event.target.value
                            })); }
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
                        <span>Settlement type *</span>
                        <select
                          value={creditDraft.settlementType}
                          onChange={(event) =>
                            { setCreditDraft((current) => ({
                              ...current,
                              settlementType: event.target.value as 'store_credit' | 'direct_refund'
                            })); }
                          }
                          className="w-full rounded-2xl border border-slate-200 px-3 py-2 bg-white"
                        >
                          <option value="store_credit">Store Credit (Carried on account)</option>
                          <option value="direct_refund">Direct Refund (Paid back to client)</option>
                        </select>
                      </label>

                      {creditDraft.settlementType === 'direct_refund' ? (
                        <div className="grid gap-4 md:grid-cols-3">
                          <label className="space-y-1 text-sm text-slate-600">
                            <span>Refund payment mode *</span>
                            <select
                              value={creditDraft.refundPaymentModeId}
                              onChange={(event) =>
                                { setCreditDraft((current) => ({
                                  ...current,
                                  refundPaymentModeId: event.target.value
                                })); }
                              }
                              className={`w-full rounded-2xl px-3 py-2 ${creditValidationErrors.refundPaymentModeId ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                            >
                              <option value="">Select mode</option>
                              {paymentModes.map((mode) => (
                                <option key={mode.id} value={mode.id}>
                                  {mode.mode}
                                </option>
                              ))}
                            </select>
                            {creditValidationErrors.refundPaymentModeId ? (
                              <p className="text-xs text-rose-600">{creditValidationErrors.refundPaymentModeId}</p>
                            ) : null}
                          </label>

                          <label className="space-y-1 text-sm text-slate-600">
                            <span>Refund reference / UTR *</span>
                            <input
                              value={creditDraft.refundReference}
                              onChange={(event) =>
                                { setCreditDraft((current) => ({
                                  ...current,
                                  refundReference: event.target.value
                                })); }
                              }
                              className={`w-full rounded-2xl px-3 py-2 ${creditValidationErrors.refundReference ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                              placeholder="Txn ID, reference, check ref"
                            />
                            {creditValidationErrors.refundReference ? (
                              <p className="text-xs text-rose-600">{creditValidationErrors.refundReference}</p>
                            ) : null}
                          </label>

                          <label className="space-y-1 text-sm text-slate-600">
                            <span>Refund date *</span>
                            <input
                              type="date"
                              value={creditDraft.refundDate}
                              onChange={(event) =>
                                { setCreditDraft((current) => ({
                                  ...current,
                                  refundDate: event.target.value
                                })); }
                              }
                              className={`w-full rounded-2xl px-3 py-2 ${creditValidationErrors.refundDate ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                            />
                            {creditValidationErrors.refundDate ? (
                              <p className="text-xs text-rose-600">{creditValidationErrors.refundDate}</p>
                            ) : null}
                          </label>
                        </div>
                      ) : null}

                      <label className="space-y-1 text-sm text-slate-600">
                        <span>Reason *</span>
                        <textarea
                          value={creditDraft.reason}
                          onChange={(event) =>
                            { setCreditDraft((current) => ({
                              ...current,
                              reason: event.target.value
                            })); }
                          }
                          className={`min-h-24 w-full rounded-2xl px-3 py-2 ${creditValidationErrors.reason ? 'border border-rose-300 bg-rose-50/40' : 'border border-slate-200'}`}
                          placeholder="Adjustment reason"
                        />
                        {creditValidationErrors.reason ? (
                          <p className="text-xs text-rose-600">{creditValidationErrors.reason}</p>
                        ) : null}
                      </label>
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>Current balance</span>
                        <span className="font-semibold">{formatMoney(drawerInvoice.balanceInr)}</span>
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

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => { setConfirmState({ type: 'credit', invoiceId: drawerInvoice.id }); }}
                        disabled={invoiceActionId === drawerInvoice.id || creditFormHasErrors}
                        className="btn-secondary !px-4"
                      >
                        {invoiceActionId === drawerInvoice.id ? 'Saving...' : 'Review credit note'}
                      </button>
                      <button type="button" onClick={resetInlineForms} className="btn-secondary !bg-white">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        );
      })() : null}

      <ConfirmModal
        open={Boolean(confirmState && confirmInvoice)}
        title={confirmState?.type === 'payment' ? 'Confirm payment entry' : 'Confirm credit note'}
        confirmLabel={confirmState?.type === 'payment' ? 'Save payment' : 'Save credit note'}
        pending={Boolean(confirmState && invoiceActionId === confirmState.invoiceId)}
        onCancel={() => { setConfirmState(null); }}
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
                      <p><span className="font-semibold text-slate-900">Settlement:</span> {creditDraft.settlementType === 'direct_refund' ? 'Direct Refund' : 'Store Credit'}</p>
                      {creditDraft.settlementType === 'direct_refund' ? (
                        <>
                          <p><span className="font-semibold text-slate-900">Refund Mode:</span> {paymentModes.find((m) => m.id === creditDraft.refundPaymentModeId)?.mode ?? '-'}</p>
                          <p><span className="font-semibold text-slate-900">Reference/UTR:</span> {creditDraft.refundReference || '-'}</p>
                          <p><span className="font-semibold text-slate-900">Refund Date:</span> {formatShortDate(creditDraft.refundDate)}</p>
                        </>
                      ) : null}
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
