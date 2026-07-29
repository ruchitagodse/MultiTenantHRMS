import { notFound } from 'next/navigation';
import { prisma } from '@/shared/db/prisma';
import PrintButton from './print-button';

type PageProps = {
  params: Promise<{
    invoiceId: string;
  }>;
};

export default async function PublicInvoicePage({ params }: PageProps) {
  const { invoiceId } = await params;

  const invoice = await prisma.hireInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          code: true,
          contacts: {
            where: {
              isPrimary: true,
              status: 'active'
            },
            select: {
              email: true,
              name: true
            }
          }
        }
      },
      lines: {
        include: {
          feeEvent: {
            include: {
              feeType: {
                select: {
                  id: true,
                  type: true,
                  calcRuleRef: true
                }
              },
              placement: {
                select: {
                  candidateRequisition: {
                    select: {
                      candidate: {
                        select: {
                          fullName: true
                        }
                      },
                      requisition: {
                        select: {
                          requisitionCode: true,
                          positionTitle: true
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      payments: true
    }
  });

  if (!invoice) {
    notFound();
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: invoice.tenantId }
  });

  const formatMoney = (val: unknown) => {
    const num =
      val && typeof val === 'object' && 'toNumber' in val
        ? (val as { toNumber: () => number }).toNumber()
        : Number(val || 0);
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(num);
  };

  const statusColors: Record<string, string> = {
    draft: 'bg-slate-100 text-slate-800 border-slate-200',
    approved: 'bg-blue-50 text-blue-700 border-blue-100',
    dispatched: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    voided: 'bg-rose-50 text-rose-700 border-rose-100',
    partially_paid: 'bg-amber-50 text-amber-700 border-amber-100',
    overdue: 'bg-rose-50 text-rose-700 border-rose-100',
    disputed: 'bg-amber-50 text-amber-700 border-amber-100',
    credit_note_issued: 'bg-amber-50 text-amber-700 border-amber-100'
  };

  const statusLabel: Record<string, string> = {
    draft: 'Draft',
    approved: 'Approved',
    dispatched: 'Dispatched / Sent',
    paid: 'Paid',
    voided: 'Voided',
    partially_paid: 'Partially Paid',
    overdue: 'Overdue',
    disputed: 'Disputed',
    credit_note_issued: 'Credit Note Issued'
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      {/* Top Action Bar (Hidden on print) */}
      <div className="max-w-4xl mx-auto mb-6 flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <p className="text-sm font-medium text-slate-700">Official Invoice Portal</p>
        </div>
        <PrintButton />
      </div>

      {/* Invoice Document */}
      <div className="max-w-4xl mx-auto bg-white p-8 sm:p-12 rounded-2xl border border-slate-200 shadow-sm print:border-none print:shadow-none print:p-0">
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-6 border-b border-slate-100 pb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-indigo-600 tracking-tight">{tenant?.name || 'SaasHRMS'}</h1>
            <p className="mt-1 text-sm text-slate-500">Talent Acquisition Services</p>
          </div>
          <div className="text-left sm:text-right">
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${statusColors[invoice.status] || statusColors.draft} mb-3`}>
              {statusLabel[invoice.status] || 'Draft'}
            </span>
            <h2 className="text-xl font-bold text-slate-900">Invoice: {invoice.invoiceNumber}</h2>
            <div className="mt-2 space-y-1 text-sm text-slate-500">
              <p>Date: {invoice.invoiceDate.toLocaleDateString('en-IN')}</p>
              <p>Due Date: {invoice.dueDate.toLocaleDateString('en-IN')}</p>
            </div>
          </div>
        </div>

        {/* Billing Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-8 border-b border-slate-100">
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Billed To</p>
            <p className="mt-2 text-lg font-bold text-slate-900">{invoice.client.name}</p>
            <p className="text-sm text-slate-500 mt-1">Code: {invoice.client.code}</p>
            {invoice.client.contacts?.[0] && (
              <div className="mt-3 text-sm text-slate-600">
                <p className="font-medium text-slate-700">{invoice.client.contacts[0].name}</p>
                <p className="mt-0.5">{invoice.client.contacts[0].email}</p>
              </div>
            )}
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Payment Instructions</p>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Please process payment on or before the due date. For wire transfers, include the invoice reference code <strong>{invoice.invoiceNumber}</strong>.
            </p>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="py-8">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Line Items</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-3 px-4 w-12 text-left">#</th>
                  <th className="py-3 px-4 text-left">Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {invoice.lines.map((line, idx) => {
                  const candidateName = line.feeEvent?.placement?.candidateRequisition?.candidate?.fullName;
                  const requisitionCode = line.feeEvent?.placement?.candidateRequisition?.requisition?.requisitionCode;
                  const designation = line.feeEvent?.placement?.candidateRequisition?.requisition?.positionTitle;

                  return (
                    <tr key={line.id}>
                      <td className="py-4 px-4 text-slate-400 align-top">{idx + 1}</td>
                      <td className="py-4 px-4 align-top">
                        <p className="font-semibold text-slate-900">{line.description}</p>
                        {candidateName && (
                          <p className="text-xs text-slate-500 mt-1">
                            Candidate: {candidateName} | Role: {designation || 'Tester'} ({requisitionCode || 'REQ'})
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-slate-900 align-top">
                        {formatMoney(line.amountInr)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Summary Totals */}
        <div className="flex justify-end pt-4">
          <div className="w-full sm:w-80 space-y-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-medium text-slate-900">{formatMoney(invoice.subtotalInr)}</span>
            </div>
            {Number(invoice.cgstInr) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>CGST:</span>
                <span className="font-medium text-slate-900">{formatMoney(invoice.cgstInr)}</span>
              </div>
            )}
            {Number(invoice.sgstInr) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>SGST:</span>
                <span className="font-medium text-slate-900">{formatMoney(invoice.sgstInr)}</span>
              </div>
            )}
            {Number(invoice.igstInr) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>IGST:</span>
                <span className="font-medium text-slate-900">{formatMoney(invoice.igstInr)}</span>
              </div>
            )}
            {Number(invoice.tdsAmountInr) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>TDS Withheld:</span>
                <span className="font-medium text-slate-900">- {formatMoney(invoice.tdsAmountInr)}</span>
              </div>
            )}
            <div className="border-t border-slate-200 pt-3 flex justify-between text-base font-extrabold text-slate-900">
              <span>Total Due:</span>
              <span className="text-indigo-600">{formatMoney(invoice.totalInr)}</span>
            </div>
            {Number(invoice.balanceInr) !== Number(invoice.totalInr) && (
              <div className="flex justify-between text-sm text-slate-500">
                <span>Balance:</span>
                <span className="font-bold">{formatMoney(invoice.balanceInr)}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
