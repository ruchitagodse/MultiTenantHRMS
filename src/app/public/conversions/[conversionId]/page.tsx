import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/shared/db/prisma';
import PrintButton from './print-button';

type PageProps = {
  params: Promise<{
    conversionId: string;
  }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { conversionId } = await params;
  const conversion = await prisma.hireConversionEvent.findUnique({
    where: { id: conversionId },
    include: {
      contract: {
        include: {
          placement: {
            include: {
              candidateRequisition: {
                include: {
                  candidate: {
                    select: {
                      fullName: true
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!conversion) {
    return {
      title: 'Conversion Confirmation Letter'
    };
  }

  const candidateName = conversion.contract.placement.candidateRequisition.candidate.fullName;
  return {
    title: `Conversion Confirmation Letter - ${candidateName}`
  };
}

export default async function PublicConversionLetterPage({ params }: PageProps) {
  const { conversionId } = await params;

  const conversion = await prisma.hireConversionEvent.findUnique({
    where: { id: conversionId },
    include: {
      contract: {
        include: {
          client: {
            select: {
              name: true,
              code: true
            }
          },
          placement: {
            include: {
              candidateRequisition: {
                include: {
                  candidate: {
                    select: {
                      fullName: true,
                      email: true,
                      phone: true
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
  });

  if (!conversion) {
    notFound();
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: conversion.tenantId }
  });

  const candidateName = conversion.contract.placement.candidateRequisition.candidate.fullName;
  const positionTitle = conversion.contract.placement.candidateRequisition.requisition.positionTitle;
  const clientName = conversion.contract.client.name;
  const transitionDate = conversion.transitionDate;
  const feeValue = conversion.feeValueComputedInr;

  const formatMoney = (val: unknown) => {
    const num =
      val && typeof val === 'object' && 'toNumber' in val
        ? (val as { toNumber: () => number }).toNumber()
        : Number(val || 0);
    return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  };

  const formatShortDate = (d: Date | null | undefined) => {
    if (!d) return '-';
    // Format deterministically using UTC to avoid server-client timezone/locale hydration mismatches
    const day = d.getUTCDate();
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = months[d.getUTCMonth()];
    const year = d.getUTCFullYear();
    return `${day} ${month} ${year}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 print:bg-white print:py-0 print:px-0">
      {/* Top Action Bar (hidden when printing) */}
      <div className="mx-auto max-w-3xl mb-6 flex items-center justify-between border-b border-slate-200 pb-4 print:hidden">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold text-slate-800">SaasHRMS</span>
          <span className="text-sm font-semibold text-slate-400">/</span>
          <span className="text-sm text-slate-500 font-medium">Conversion Confirmation Letter</span>
        </div>
        <PrintButton />
      </div>

      {/* Main Letter Sheet */}
      <article className="mx-auto max-w-3xl border border-slate-200 bg-white p-12 shadow-sm rounded-2xl print:border-0 print:p-0 print:shadow-none print:rounded-none">
        {/* Letterhead Logo & Company Title */}
        <div className="flex justify-between items-start border-b-2 border-slate-100 pb-8 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{tenant?.name || 'SaasHRMS'}</h1>
            <p className="text-xs text-slate-500 font-semibold mt-1">Contract-to-Hire Transition Division</p>
          </div>
          <div className="text-right">
            <span className="bg-sky-50 text-sky-700 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
              Official Reference
            </span>
            <p className="text-xs text-slate-400 font-semibold mt-1.5">ID: {conversionId}</p>
          </div>
        </div>

        {/* Date and Address Details */}
        <div className="text-sm text-slate-600 mb-8 space-y-1">
          <p className="font-semibold text-slate-800">Date: {formatShortDate(conversion.createdAt)}</p>
          <p><span className="font-medium">Client:</span> {clientName}</p>
          <p><span className="font-medium">Candidate:</span> {candidateName}</p>
          <p><span className="font-medium">Position:</span> {positionTitle}</p>
        </div>

        {/* Title */}
        <div className="mb-6">
          <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2">
            Subject: Permanent Payroll Conversion Handoff & Confirmation
          </h2>
        </div>

        {/* Body Content */}
        <div className="text-sm text-slate-700 space-y-4 leading-relaxed">
          <p>Dear Partners,</p>

          <p>
            We are writing to officially confirm and document the transition of **{candidateName}** from their contractual staffing deployment to a permanent placement on **{clientName}** payroll.
          </p>

          <p>
            Following official notice and agreement between all involved parties, the contractor deployment terms under contract reference **{conversion.contractId}** are completed. This conversion is finalized under the following terms:
          </p>

          {/* Details Table */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 my-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3.5">
              Transition Terms & Details
            </h3>
            <div className="grid grid-cols-2 gap-y-3.5 gap-x-6 text-sm">
              <div>
                <p className="text-xs text-slate-400 font-semibold">Candidate Name</p>
                <p className="font-semibold text-slate-800 mt-0.5">{candidateName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-semibold">Position Title</p>
                <p className="font-semibold text-slate-800 mt-0.5">{positionTitle}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-semibold">Effective Transition Date</p>
                <p className="font-semibold text-slate-800 mt-0.5">{formatShortDate(transitionDate)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-semibold">New Payroll Scope</p>
                <p className="font-semibold text-slate-800 mt-0.5 capitalize">{conversion.newPayrollRelationship.replace(/_/g, ' ')}</p>
              </div>
              <div className="col-span-2 border-t border-slate-200 pt-3 mt-1.5">
                <p className="text-xs text-slate-400 font-semibold">Conversion Settlement Fee</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">
                  {feeValue ? formatMoney(feeValue) : 'N/A'}
                  {conversion.feeBasis ? ` (${conversion.feeBasis})` : ''}
                </p>
              </div>
            </div>
          </div>

          <p>
            Accordingly, effective **{formatShortDate(transitionDate)}**, all operational liability, payroll management, and statutory responsibilities for **{candidateName}** transition fully to **{clientName}**.
          </p>

          <p>
            We thank you for your partnership and cooperation throughout this deployment and transition process. If you require any additional information or documentation regarding this transition, please reach out to the Finance and Operations team.
          </p>
        </div>

        {/* Signatures */}
        <div className="mt-14 border-t border-slate-100 pt-8 flex justify-between items-end">
          <div>
            <div className="h-10"></div>
            <p className="text-sm font-bold text-slate-800">Authorized Signatory</p>
            <p className="text-xs text-slate-400 font-semibold mt-0.5">{tenant?.name || 'SaasHRMS'} Operations</p>
          </div>
          <div className="text-right">
            <div className="h-10"></div>
            <p className="text-sm font-bold text-slate-800">Recipient Confirmation</p>
            <p className="text-xs text-slate-400 font-semibold mt-0.5">HR Representative, {clientName}</p>
          </div>
        </div>
      </article>
    </div>
  );
}
