import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const TENANT_ID = 'cmp27ofpx0005uugg6acdg6ux';
const EXIT_CASE_ID = 'cmsoby876001fl5043dqi0okk';
const APPLY = process.argv.includes('--apply');
const STAGING_CONFIRMED = process.argv.includes('--staging');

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
  const [legacyDocuments, exitDocuments] = await Promise.all([
    prisma.tenantDocument.findMany({
      where: {
        tenantId: TENANT_ID,
        archivedAt: null,
        description: { startsWith: `Exit case ${EXIT_CASE_ID}:` }
      },
      select: {
        id: true,
        title: true,
        fileName: true,
        fileUrl: true,
        storagePath: true,
        mimeType: true,
        fileSizeBytes: true
      },
      orderBy: { title: 'asc' }
    }),
    prisma.exitDocument.findMany({
      where: { exitCaseId: EXIT_CASE_ID, archivedAt: null },
      select: {
        id: true,
        documentType: true,
        fileName: true,
        fileUrl: true,
        storagePath: true,
        mimeType: true,
        fileSizeBytes: true
      },
      orderBy: { documentType: 'asc' }
    })
  ]);

  const exitDocumentByType = new Map(exitDocuments.map((document) => [document.documentType, document]));
  const actions = legacyDocuments.map((legacyDocument) => {
    const documentType = documentTypeByTitle.get(legacyDocument.title.trim().toLowerCase());
    const exitDocument = documentType ? exitDocumentByType.get(documentType) : undefined;

    if (!documentType || !exitDocument) {
      fail(`No matching Exit Document exists for legacy document: ${legacyDocument.title}`);
    }

    if (exitDocument.fileUrl && !sameFile(legacyDocument, exitDocument)) {
      fail(`Exit Document already has a different file for: ${legacyDocument.title}`);
    }

    return {
      legacyDocument,
      exitDocument,
      needsCopy: !exitDocument.fileUrl
    };
  });

  if (legacyDocuments.length !== 10 || actions.length !== 10) {
    fail(`Safety check failed: expected exactly 10 legacy files, found ${legacyDocuments.length}.`);
  }

  console.table(
    actions.map(({ legacyDocument, exitDocument, needsCopy }) => ({
      title: legacyDocument.title,
      exitDocumentType: exitDocument.documentType,
      action: needsCopy ? 'copy then archive' : 'already copied; archive only'
    }))
  );

  if (!APPLY) {
    console.log('\nPreview only. No data was changed.');
    console.log('To execute on Staging: node scripts/backfill-staging-exit-documents.mjs --staging --apply');
    process.exit(0);
  }

  if (!STAGING_CONFIRMED) {
    fail('Refusing to write. Add --staging to confirm this is the Staging database.');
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

  const [remainingLegacyDocuments, filledExitDocuments] = await Promise.all([
    prisma.tenantDocument.count({
      where: {
        tenantId: TENANT_ID,
        archivedAt: null,
        description: { startsWith: `Exit case ${EXIT_CASE_ID}:` }
      }
    }),
    prisma.exitDocument.count({
      where: { exitCaseId: EXIT_CASE_ID, archivedAt: null, fileUrl: { not: null } }
    })
  ]);

  if (remainingLegacyDocuments !== 0 || filledExitDocuments !== 10) {
    fail(
      `Post-check failed: ${remainingLegacyDocuments} active legacy files and ${filledExitDocuments} filled Exit Documents.`
    );
  }

  console.log('Success: copied 10 files to Exit Documents and archived 10 old HR Policy records.');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
