import { ExitCaseStatus, ExitDocumentStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError } from '@/shared/errors';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { getExitDocumentPolicy } from './exit-document-policy.service';

type Context = TenantScopedSession;
export const getExitDocumentTypes = (exitReason: string) => {
  const normalizedReason = exitReason.trim().toLowerCase();
  const common = ['final_settlement_sheet', 'asset_handover_form', 'no_dues_acknowledgement', 'payment_acknowledgement', 'cheque_copy'];
  if (normalizedReason === 'termination') return ['termination_letter', 'relieving_letter', 'experience_letter', ...common];
  if (normalizedReason === 'absconding') return ['absconding_no_contact_notice', ...common];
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

const assertValidDocumentTypeForExitReason = (exitReason: string, documentType: string) => {
  const normalizedDocumentType = documentType.trim();
  if (!getExitDocumentTypes(exitReason).includes(normalizedDocumentType)) {
    throw new ConflictError(`Document type '${normalizedDocumentType}' is not valid for a ${exitReason.trim().toLowerCase()} exit`);
  }
  return normalizedDocumentType;
};

export const getExitDocumentReadiness = async (exitCaseId: string, tenantId: string, ctx: Context) => {
  ensureAdmin(ctx);
  const exitCase = await getCase(exitCaseId, tenantId);
  const policy = await getExitDocumentPolicy(tenantId, ctx);
  const records = await prisma.exitDocument.findMany({ where: { exitCaseId, tenantId }, orderBy: { documentType: 'asc' } });
  const byType = new Map(records.map((item) => [item.documentType, item]));
  const documents = getExitDocumentTypes(exitCase.exitReason).map((documentType) => {
    const record = byType.get(documentType);
    return record ? {
      documentType,
      status: record.status,
      documentId: record.id,
      isGenerated: record.isGenerated,
      issuedAt: record.issuedAt ? record.issuedAt.toISOString() : null,
      archivedAt: record.archivedAt ? record.archivedAt.toISOString() : null,
      document: record.fileUrl && record.fileName ? { id: record.id, fileName: record.fileName, fileUrl: record.fileUrl } : null,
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

export const uploadExitDocument = async (exitCaseId: string, tenantId: string, documentType: string, file: File, ctx: Context) => {
  ensureAdmin(ctx);
  const exitCase = await getCase(exitCaseId, tenantId);
  if (exitCase.status === ExitCaseStatus.completed || exitCase.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  const validDocumentType = assertValidDocumentTypeForExitReason(exitCase.exitReason, documentType);
  const buffer = Buffer.from(await file.arrayBuffer());
  const storagePath = `tenants/${tenantId}/exit-documents/${randomUUID()}-${file.name}`;
  let fileUrl = `https://storage.googleapis.com/ujustgrow-mock/${storagePath}`;
  try {
    const storageFile = getFirebaseAdminStorage().bucket().file(storagePath);
    await storageFile.save(buffer, { resumable: false, metadata: { contentType: file.type || 'application/octet-stream' } });
    [fileUrl] = await storageFile.getSignedUrl({ action: 'read', expires: '03-01-2500' });
  } catch (storageError) {
    console.error('Failed to save exit document to Firebase Storage:', storageError);
  }
  const record = await prisma.exitDocument.upsert({
    where: { exitCaseId_documentType: { exitCaseId, documentType: validDocumentType } },
    create: { tenantId, exitCaseId, documentType: validDocumentType, fileName: file.name, fileUrl, storagePath, mimeType: file.type || null, fileSizeBytes: file.size, status: ExitDocumentStatus.ready, isGenerated: false },
    update: { fileName: file.name, fileUrl, storagePath, mimeType: file.type || null, fileSizeBytes: file.size, status: ExitDocumentStatus.ready, isGenerated: false, archivedAt: null }
  });
  await audit('exit.document.uploaded', exitCaseId, tenantId, validDocumentType, ctx);
  return record;
};

export const issueExitDocument = async (exitCaseId: string, tenantId: string, documentType: string, ctx: Context) => {
  ensureAdmin(ctx);
  const exitCase = await getCase(exitCaseId, tenantId);
  const validDocumentType = assertValidDocumentTypeForExitReason(exitCase.exitReason, documentType);
  const record = await prisma.exitDocument.findFirst({ where: { exitCaseId, tenantId, documentType: validDocumentType } });
  if (!record?.fileUrl) throw new ConflictError('Upload a document before issuing it');
  const updated = await prisma.exitDocument.update({ where: { id: record.id }, data: { status: ExitDocumentStatus.issued, issuedAt: new Date() } });
  await audit('exit.document.issued', exitCaseId, tenantId, validDocumentType, ctx);
  return updated;
};

function getLetterTemplate(documentType: string, employeeName: string, employeeCode: string, lwd: string, reason: string) {
  const companyName = "UJustGrow";
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const normalizedReason = reason.trim().toLowerCase();
  const separationReference = normalizedReason === 'resignation'
    ? `This has reference to your resignation from the services of <strong>${companyName}</strong>. Your resignation has been accepted by the management.`
    : normalizedReason === 'termination'
      ? `This letter confirms that your employment with <strong>${companyName}</strong> concluded following the termination decision communicated by the company.`
      : `This letter confirms that your employment with <strong>${companyName}</strong> concluded following the recorded separation process.`;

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
  <p>${separationReference}</p>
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
  <p>Their employment with ${companyName} concluded on <strong>${lwd}</strong>.</p>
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
  const validDocumentType = assertValidDocumentTypeForExitReason(exitCase.exitReason, documentType);

  const employeeName = exitCase.employee.displayName;
  const employeeCode = exitCase.employee.employeeCode ?? 'N/A';
  const lwdStr = exitCase.confirmedLastWorkingDay?.toLocaleDateString('en-US') ?? exitCase.proposedLastWorkingDay?.toLocaleDateString('en-US') ?? new Date().toLocaleDateString('en-US');
  const reason = exitCase.exitReason;

  const htmlContent = getLetterTemplate(validDocumentType, employeeName, employeeCode, lwdStr, reason);
  const buffer = Buffer.from(htmlContent, 'utf-8');

  const storagePath = `tenants/${tenantId}/exit-documents/${randomUUID()}-${validDocumentType}.html`;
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

  const record = await prisma.exitDocument.upsert({
    where: { exitCaseId_documentType: { exitCaseId, documentType: validDocumentType } },
    create: {
      tenantId,
      exitCaseId,
      documentType: validDocumentType,
      fileName: `${validDocumentType}.html`, fileUrl, storagePath, mimeType: 'text/html', fileSizeBytes: buffer.length,
      status: ExitDocumentStatus.ready,
      isGenerated: true
    },
    update: {
      fileName: `${validDocumentType}.html`, fileUrl, storagePath, mimeType: 'text/html', fileSizeBytes: buffer.length,
      status: ExitDocumentStatus.ready,
      isGenerated: true,
      archivedAt: null
    }
  });
  await audit('exit.document.generated', exitCaseId, tenantId, validDocumentType, ctx);
  return record;
};

export const archiveExitDocument = async (
  exitCaseId: string,
  tenantId: string,
  documentType: string,
  ctx: Context
) => {
  ensureAdmin(ctx);
  const exitCase = await getCase(exitCaseId, tenantId);
  const validDocumentType = assertValidDocumentTypeForExitReason(exitCase.exitReason, documentType);
  const exitDoc = await prisma.exitDocument.findFirst({
    where: { exitCaseId, tenantId, documentType: validDocumentType }
  });
  if (!exitDoc) throw new NotFoundError('Exit document', validDocumentType);
  const updated = await prisma.exitDocument.update({
    where: { id: exitDoc.id },
    data: {
      status: ExitDocumentStatus.archived,
      archivedAt: new Date()
    }
  });
  await audit('exit.document.archived', exitCaseId, tenantId, validDocumentType, ctx);
  return updated;
};

export const deleteExitDocument = async (
  exitCaseId: string,
  tenantId: string,
  documentType: string,
  ctx: Context
) => {
  return archiveExitDocument(exitCaseId, tenantId, documentType, ctx);
};
