import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const PRODUCTION_CONFIRMED = process.argv.includes('--production');

const documentTypeByTitle = new Map([
  ['resignation letter', 'resignation_letter'],
  ['resignation acceptance letter', 'resignation_acceptance_letter'],
  ['relieving letter', 'relieving_letter'],
  ['experience letter', 'experience_letter'],
  ['final settlement sheet', 'final_settlement_sheet'],
  ['asset handover form', 'asset_handover_form'],
  ['exit interview form', 'exit_interview_form'],
  ['no dues acknowledgement', 'no_dues_acknowledgement'],
  ['payment acknowledgement', 'payment_acknowledgement'],
  ['cheque copy', 'cheque_copy']
]);

const getExitCaseId = (description) => /^Exit case ([^:]+):/i.exec(description ?? '')?.[1] ?? null;

const sameFile = (source, target) =>
  source.fileName === target.fileName &&
  source.fileUrl === target.fileUrl &&
  source.storagePath === target.storagePath &&
  source.mimeType === target.mimeType &&
  source.fileSizeBytes === target.fileSizeBytes;

const fail = (message) => {
  throw new Error(message);
};

try {
  const legacyDocuments = await prisma.tenantDocument.findMany({
    where: {
      archivedAt: null,
      description: { startsWith: 'Exit case ' }
    },
    select: {
      id: true,
      tenantId: true,
      title: true,
      description: true,
      fileName: true,
      fileUrl: true,
      storagePath: true,
      mimeType: true,
      fileSizeBytes: true
    },
    orderBy: [{ tenantId: 'asc' }, { title: 'asc' }]
  });

  const exitDocuments = await prisma.exitDocument.findMany({
    where: { archivedAt: null },
    select: {
      id: true,
      tenantId: true,
      exitCaseId: true,
      documentType: true,
      fileName: true,
      fileUrl: true,
      storagePath: true,
      mimeType: true,
      fileSizeBytes: true
    }
  });

  const exitDocumentByKey = new Map(
    exitDocuments.map((document) => [
      `${document.tenantId}:${document.exitCaseId}:${document.documentType}`,
      document
    ])
  );

  const actions = legacyDocuments.map((legacyDocument) => {
    const exitCaseId = getExitCaseId(legacyDocument.description);
    const documentType = documentTypeByTitle.get(legacyDocument.title.trim().toLowerCase());
    const exitDocument =
      exitCaseId && documentType
        ? exitDocumentByKey.get(`${legacyDocument.tenantId}:${exitCaseId}:${documentType}`)
        : undefined;

    if (!exitCaseId || !documentType || !exitDocument) {
      fail(`No matching Exit Document exists for legacy record ${legacyDocument.id} (${legacyDocument.title}).`);
    }

    if (exitDocument.fileUrl && !sameFile(legacyDocument, exitDocument)) {
      fail(`Exit Document already has a different file for legacy record ${legacyDocument.id} (${legacyDocument.title}).`);
    }

    return { legacyDocument, exitDocument, needsCopy: !exitDocument.fileUrl };
  });

  console.table(
    actions.map(({ legacyDocument, exitDocument, needsCopy }) => ({
      tenantId: legacyDocument.tenantId,
      exitCaseId: getExitCaseId(legacyDocument.description),
      title: legacyDocument.title,
      exitDocumentType: exitDocument.documentType,
      action: needsCopy ? 'copy then archive' : 'already copied; archive only'
    }))
  );

  if (!APPLY) {
    console.log(`\nDry run complete: ${actions.length} legacy Exit Documents would be processed.`);
    console.log('No data was changed.');
    console.log('To execute on Production: node scripts/backfill-production-exit-documents.mjs --production --apply');
    process.exit(0);
  }

  if (!PRODUCTION_CONFIRMED) {
    fail('Refusing to write. Add --production to confirm this is the Production database.');
  }

  await prisma.$transaction(async (transaction) => {
    for (const { legacyDocument, exitDocument, needsCopy } of actions) {
      if (needsCopy) {
        await transaction.exitDocument.update({
          where: { id: exitDocument.id },
          data: {
            fileName: legacyDocument.fileName,
            fileUrl: legacyDocument.fileUrl,
            storagePath: legacyDocument.storagePath,
            mimeType: legacyDocument.mimeType,
            fileSizeBytes: legacyDocument.fileSizeBytes
          }
        });
      }

      await transaction.tenantDocument.update({
        where: { id: legacyDocument.id },
        data: { archivedAt: new Date() }
      });
    }
  });

  console.log(`Success: copied/verified and archived ${actions.length} legacy Exit Documents.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
