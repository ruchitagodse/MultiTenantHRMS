import { ExitCaseStatus, ExitDocumentStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError } from '@/shared/errors';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { createTenantDocumentRecord } from '@/modules/document-management';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { getExitDocumentPolicy } from './exit-document-policy.service';

type Context = TenantScopedSession;
export const getExitDocumentTypes = (exitReason: string) => {
  const common = ['final_settlement_sheet', 'asset_handover_form', 'no_dues_acknowledgement', 'payment_acknowledgement', 'cheque_copy'];
  if (exitReason === 'termination') return ['termination_letter', 'relieving_letter', 'experience_letter', ...common];
  if (exitReason === 'absconding') return ['absconding_no_contact_notice', ...common];
  return ['resignation_letter', 'resignation_acceptance_letter', 'relieving_letter', 'experience_letter', 'exit_interview_form', ...common];
};

const ensureAdmin = (ctx: Context) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required for exit document management');
};
const audit = (action: string, exitCaseId: string, tenantId: string, documentType: string, ctx: Context) =>
  writeAuditEvent(prisma, { tenantId, module: 'exit-documents', action, entityType: 'exit_case', entityId: exitCaseId, summary: `Exit document ${action.replace('exit.document.', '').replaceAll('_', ' ')}`, actor: { userId: ctx.userId, membershipId: ctx.membershipId, role: ctx.role }, metadata: { documentType } });

const getCase = async (exitCaseId: string, tenantId: string) => {
  const item = await prisma.exitCase.findFirst({ where: { id: exitCaseId, tenantId }, select: { id: true, status: true, exitReason: true, confirmedLastWorkingDay: true, proposedLastWorkingDay: true, employee: true } });
  if (!item) throw new NotFoundError('Exit case', exitCaseId);
  return item;
};

export const getExitDocumentReadiness = async (exitCaseId: string, tenantId: string, ctx: Context) => {
  ensureAdmin(ctx);
  const exitCase = await getCase(exitCaseId, tenantId);
  const policy = await getExitDocumentPolicy(tenantId, ctx);
  const records = await prisma.exitDocument.findMany({ where: { exitCaseId, tenantId }, include: { document: { select: { id: true, fileName: true, fileUrl: true } } }, orderBy: { documentType: 'asc' } });
  const byType = new Map(records.map((item) => [item.documentType, item]));
  const documents = getExitDocumentTypes(exitCase.exitReason).map((documentType) => {
    const record = byType.get(documentType);
    return record ? {
      documentType,
      status: record.status,
      documentId: record.documentId,
      isGenerated: record.isGenerated,
      issuedAt: record.issuedAt ? record.issuedAt.toISOString() : null,
      archivedAt: record.archivedAt ? record.archivedAt.toISOString() : null,
      document: record.document ? { id: record.document.id, fileName: record.document.fileName, fileUrl: record.document.fileUrl } : null,
      isRequired: policy[documentType] !== false
    } : {
      documentType,
      status: ExitDocumentStatus.missing,
      documentId: null,
      isGenerated: false,
      issuedAt: null,
      archivedAt: null,
      document: null,
      isRequired: policy[documentType] !== false
    };
  });
  return { documents, ready: documents.every((item) => !item.isRequired || item.status === ExitDocumentStatus.ready || item.status === ExitDocumentStatus.issued) };
};

export const linkExitDocument = async (exitCaseId: string, tenantId: string, documentType: string, documentId: string, ctx: Context) => {
  ensureAdmin(ctx);
  const exitCase = await getCase(exitCaseId, tenantId);
  if (exitCase.status === ExitCaseStatus.completed || exitCase.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  const document = await prisma.tenantDocument.findFirst({ where: { id: documentId, tenantId }, select: { id: true } });
  if (!document) throw new NotFoundError('Document', documentId);
  const record = await prisma.exitDocument.upsert({
    where: { exitCaseId_documentType: { exitCaseId, documentType } },
    create: { tenantId, exitCaseId, documentId, documentType, status: ExitDocumentStatus.ready, isGenerated: false },
    update: { documentId, status: ExitDocumentStatus.ready, isGenerated: false, archivedAt: null }
  });
  await audit('exit.document.linked', exitCaseId, tenantId, documentType, ctx);
  return record;
};

export const issueExitDocument = async (exitCaseId: string, tenantId: string, documentType: string, ctx: Context) => {
  ensureAdmin(ctx);
  const record = await prisma.exitDocument.findFirst({ where: { exitCaseId, tenantId, documentType } });
  if (!record?.documentId) throw new ConflictError('Link a document before issuing it');
  const updated = await prisma.exitDocument.update({ where: { id: record.id }, data: { status: ExitDocumentStatus.issued, issuedAt: new Date() } });
  await audit('exit.document.issued', exitCaseId, tenantId, documentType, ctx);
  return updated;
};

function getLetterTemplate(documentType: string, employeeName: string, employeeCode: string, lwd: string, reason: string) {
  const companyName = "UJustGrow";
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  if (documentType === 'resignation_letter') {
    return `<!DOCTYPE html>
<html>
<head><title>Resignation Letter</title><style>body{font-family:sans-serif;padding:40px;line-height:1.6;}</style></head>
<body>
  <p><strong>Date:</strong> ${dateStr}</p>
  <p><strong>From:</strong><br>${employeeName}<br>Employee Code: ${employeeCode}</p>
  <p><strong>To:</strong><br>HR Department<br>${companyName}</p>
  <p><strong>Subject: Resignation from the position of Employee</strong></p>
  <p>Dear HR Team,</p>
  <p>Please accept this letter as formal notification that I am resigning from my position. My last working day will be ${lwd} as per the confirmed separation schedule.</p>
  <p>Reason for departure: ${reason}</p>
  <p>Thank you for the support during my employment.</p>
  <br>
  <p>Sincerely,</p>
  <p><strong>${employeeName}</strong></p>
</body>
</html>`;
  }

  if (documentType === 'relieving_letter') {
    return `<!DOCTYPE html>
<html>
<head><title>Relieving Letter</title><style>body{font-family:sans-serif;padding:40px;line-height:1.6;}</style></head>
<body>
  <div style="text-align:center;margin-bottom:30px;"><h2>${companyName}</h2><p>Relieving Letter</p></div>
  <p><strong>Date:</strong> ${dateStr}</p>
  <p><strong>To,</strong><br>${employeeName}<br>Employee Code: ${employeeCode}</p>
  <p>Dear ${employeeName},</p>
  <p>This has reference to your resignation from the services of <strong>${companyName}</strong>. Your resignation has been accepted by the management.</p>
  <p>We confirm that you are officially relieved from your duties at ${companyName} with effect from the close of business hours on <strong>${lwd}</strong>.</p>
  <p>We thank you for your services and wish you success in your future endeavors.</p>
  <br><br>
  <p>For ${companyName},</p>
  <p>Authorized Signatory</p>
</body>
</html>`;
  }

  if (documentType === 'experience_letter') {
    return `<!DOCTYPE html>
<html>
<head><title>Experience Certificate</title><style>body{font-family:sans-serif;padding:40px;line-height:1.6;}</style></head>
<body>
  <div style="text-align:center;margin-bottom:30px;"><h2>${companyName}</h2><p>Experience Certificate</p></div>
  <p style="text-align:right;"><strong>Date:</strong> ${dateStr}</p>
  <p><strong>TO WHOMSOEVER IT MAY CONCERN</strong></p>
  <p>This is to certify that <strong>${employeeName}</strong> (Employee Code: ${employeeCode}) was employed with <strong>${companyName}</strong>.</p>
  <p>During their tenure, they performed their responsibilities with diligence and sincerity. We found them to be hard-working and committed to their role.</p>
  <p>Their services are terminated / completed due to resignation with confirmed last working day as <strong>${lwd}</strong>.</p>
  <p>We wish them all the best in their future endeavors.</p>
  <br><br>
  <p>For ${companyName},</p>
  <p>Authorized Signatory</p>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html>
<head><title>${documentType.replaceAll('_', ' ')}</title><style>body{font-family:sans-serif;padding:40px;line-height:1.6;}</style></head>
<body>
  <div style="text-align:center;margin-bottom:30px;"><h2>${companyName}</h2><p>${documentType.replaceAll('_', ' ')}</p></div>
  <p><strong>Date:</strong> ${dateStr}</p>
  <p>This document serves as the official <strong>${documentType.replaceAll('_', ' ')}</strong> record for employee <strong>${employeeName}</strong> (Employee Code: ${employeeCode}) at <strong>${companyName}</strong> on last working day <strong>${lwd}</strong>.</p>
  <br><br>
  <p>Acknowledged by: ________________________</p>
</body>
</html>`;
}

export const generateExitDocument = async (
  exitCaseId: string,
  tenantId: string,
  documentType: string,
  ctx: Context
) => {
  ensureAdmin(ctx);
  const exitCase = await prisma.exitCase.findFirst({
    where: { id: exitCaseId, tenantId },
    include: { employee: true }
  });
  if (!exitCase) throw new NotFoundError('Exit case', exitCaseId);
  if (exitCase.status === ExitCaseStatus.completed || exitCase.status === ExitCaseStatus.cancelled) {
    throw new ConflictError('Closed exit cases cannot be changed');
  }

  const employeeName = exitCase.employee.displayName;
  const employeeCode = exitCase.employee.employeeCode ?? 'N/A';
  const lwdStr = exitCase.confirmedLastWorkingDay?.toLocaleDateString('en-US') ?? exitCase.proposedLastWorkingDay?.toLocaleDateString('en-US') ?? new Date().toLocaleDateString('en-US');
  const reason = exitCase.exitReason;

  const htmlContent = getLetterTemplate(documentType, employeeName, employeeCode, lwdStr, reason);
  const buffer = Buffer.from(htmlContent, 'utf-8');

  const storagePath = `tenants/${tenantId}/exit-documents/${randomUUID()}-${documentType}.html`;
  let fileUrl = `https://storage.googleapis.com/ujustgrow-mock/${storagePath}`;

  try {
    const bucket = getFirebaseAdminStorage().bucket();
    const storageFile = bucket.file(storagePath);
    await storageFile.save(buffer, {
      resumable: false,
      metadata: {
        contentType: 'text/html'
      }
    });
    const [signedUrl] = await storageFile.getSignedUrl({
      action: 'read',
      expires: '03-01-2500'
    });
    fileUrl = signedUrl;
  } catch (storageError) {
    console.error('Failed to save exit document to Firebase Storage:', storageError);
  }

  const docRecord = await createTenantDocumentRecord({
    tenantId,
    title: `${documentType.replaceAll('_', ' ')} - ${employeeName}`,
    description: `Auto-generated exit document for exit case ${exitCaseId}`,
    fileName: `${documentType}.html`,
    fileUrl,
    storagePath,
    mimeType: 'text/html',
    fileSizeBytes: buffer.length,
    visibleToEmployee: true
  }, ctx);

  const record = await prisma.exitDocument.upsert({
    where: { exitCaseId_documentType: { exitCaseId, documentType } },
    create: {
      tenantId,
      exitCaseId,
      documentId: docRecord.id,
      documentType,
      status: ExitDocumentStatus.ready,
      isGenerated: true
    },
    update: {
      documentId: docRecord.id,
      status: ExitDocumentStatus.ready,
      isGenerated: true,
      archivedAt: null
    }
  });
  await audit('exit.document.generated', exitCaseId, tenantId, documentType, ctx);
  return record;
};

export const archiveExitDocument = async (
  exitCaseId: string,
  tenantId: string,
  documentType: string,
  ctx: Context
) => {
  ensureAdmin(ctx);
  const exitDoc = await prisma.exitDocument.findFirst({
    where: { exitCaseId, tenantId, documentType }
  });
  if (!exitDoc) throw new NotFoundError('Exit document', documentType);
  if (exitDoc.documentId) {
    await prisma.tenantDocument.update({
      where: { id: exitDoc.documentId },
      data: { archivedAt: new Date() }
    });
  }
  const updated = await prisma.exitDocument.update({
    where: { id: exitDoc.id },
    data: {
      status: ExitDocumentStatus.missing,
      archivedAt: new Date()
    }
  });
  await audit('exit.document.archived', exitCaseId, tenantId, documentType, ctx);
  return updated;
};

export const deleteExitDocument = async (
  exitCaseId: string,
  tenantId: string,
  documentType: string,
  ctx: Context
) => {
  ensureAdmin(ctx);
  const exitDoc = await prisma.exitDocument.findFirst({ where: { exitCaseId, tenantId, documentType } });
  if (!exitDoc) throw new NotFoundError('Exit document', documentType);
  const result = await prisma.$transaction(async (tx) => {
    if (exitDoc.documentId) await tx.tenantDocument.update({ where: { id: exitDoc.documentId }, data: { archivedAt: new Date() } });
    await tx.exitDocument.delete({ where: { id: exitDoc.id } });
    return { documentType, deleted: true };
  });
  await audit('exit.document.deleted', exitCaseId, tenantId, documentType, ctx);
  return result;
};
