import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const PRODUCTION_CONFIRMED = process.argv.includes('--production');
const LOCAL_CONFIRMED = process.argv.includes('--local');
const documentTypeByTitle = new Map([
  ['resignation letter', 'resignation_letter'], ['resignation acceptance letter', 'resignation_acceptance_letter'],
  ['relieving letter', 'relieving_letter'], ['experience letter', 'experience_letter'],
  ['final settlement sheet', 'final_settlement_sheet'], ['asset handover form', 'asset_handover_form'],
  ['exit interview form', 'exit_interview_form'], ['no dues acknowledgement', 'no_dues_acknowledgement'],
  ['payment acknowledgement', 'payment_acknowledgement'], ['cheque copy', 'cheque_copy']
]);
const getExitCaseId = (description) => /^Exit case ([^:]+):/i.exec(description ?? '')?.[1] ?? null;
const sameFile = (source, target) => source.fileName === target.fileName && source.fileUrl === target.fileUrl && source.storagePath === target.storagePath && source.mimeType === target.mimeType && source.fileSizeBytes === target.fileSizeBytes;
const fail = (message) => { throw new Error(message); };

try {
  const legacyDocuments = await prisma.tenantDocument.findMany({
    where: { archivedAt: null, description: { startsWith: 'Exit case ' } },
    select: { id: true, tenantId: true, title: true, description: true, fileName: true, fileUrl: true, storagePath: true, mimeType: true, fileSizeBytes: true, createdAt: true },
    orderBy: [{ tenantId: 'asc' }, { createdAt: 'desc' }]
  });
  const candidates = legacyDocuments.map((legacyDocument) => {
    const exitCaseId = getExitCaseId(legacyDocument.description);
    const documentType = documentTypeByTitle.get(legacyDocument.title.trim().toLowerCase());
    if (!exitCaseId || !documentType) fail(`Legacy record ${legacyDocument.id} (${legacyDocument.title}) cannot be mapped safely.`);
    return { legacyDocument, exitCaseId, documentType };
  });
  const exitCaseIds = [...new Set(candidates.map((candidate) => candidate.exitCaseId))];
  const [exitCases, exitDocuments] = await Promise.all([
    prisma.exitCase.findMany({ where: { id: { in: exitCaseIds } }, select: { id: true, tenantId: true } }),
    prisma.exitDocument.findMany({ where: { archivedAt: null, exitCaseId: { in: exitCaseIds } }, select: { id: true, tenantId: true, exitCaseId: true, documentType: true, fileName: true, fileUrl: true, storagePath: true, mimeType: true, fileSizeBytes: true } })
  ]);
  const exitCaseById = new Map(exitCases.map((exitCase) => [exitCase.id, exitCase]));
  const exitDocumentByKey = new Map(exitDocuments.map((document) => [`${document.tenantId}:${document.exitCaseId}:${document.documentType}`, document]));
  const candidatesByKey = new Map();
  for (const candidate of candidates) {
    const key = `${candidate.legacyDocument.tenantId}:${candidate.exitCaseId}:${candidate.documentType}`;
    const group = candidatesByKey.get(key) ?? [];
    group.push(candidate);
    candidatesByKey.set(key, group);
  }

  const actions = [];
  for (const [key, group] of candidatesByKey) {
    const first = group[0];
    const exitCase = exitCaseById.get(first.exitCaseId);
    if (!exitCase) {
      for (const candidate of group) actions.push({ ...candidate, exitDocument: null, action: 'delete orphan' });
      continue;
    }
    if (exitCase.tenantId !== first.legacyDocument.tenantId) fail(`Exit Case tenant mismatch for ${first.exitCaseId}.`);
    const exitDocument = exitDocumentByKey.get(key) ?? null;
    let canonical = first;
    if (exitDocument?.fileUrl) {
      const matches = group.filter((candidate) => sameFile(candidate.legacyDocument, exitDocument));
      if (matches.length === 0) fail(`Exit Document already has a different file for ${first.exitCaseId} (${first.documentType}).`);
      canonical = matches[0];
    }
    actions.push({ ...canonical, exitDocument, action: !exitDocument ? 'create newest, then delete' : !exitDocument.fileUrl ? 'copy newest, then delete' : 'already copied; delete' });
    for (const candidate of group) if (candidate.legacyDocument.id !== canonical.legacyDocument.id) actions.push({ ...candidate, exitDocument, action: 'delete older duplicate' });
  }

  console.table(actions.map(({ legacyDocument, exitCaseId, documentType, action }) => ({ tenantId: legacyDocument.tenantId, exitCaseId, title: legacyDocument.title, createdAt: legacyDocument.createdAt.toISOString(), exitDocumentType: documentType, action })));
  if (!APPLY) {
    console.log(`\nDry run complete: ${actions.length} legacy Exit Documents would be processed.`);
    console.log('For duplicate files, the newest one is copied; older ones are deleted.');
    console.log('Warning: --apply permanently deletes the old tenant document records.');
    console.log('No data was changed.');
    console.log('To execute locally: node scripts/backfill-production-exit-documents.mjs --local --apply');
    console.log('To execute on Production: node scripts/backfill-production-exit-documents.mjs --production --apply');
    process.exit(0);
  }
  if (!PRODUCTION_CONFIRMED && !LOCAL_CONFIRMED) {
    fail('Refusing to write. Add --local or --production to confirm the target database.');
  }

  if (LOCAL_CONFIRMED && !/^postgresql:\/\/[^@]+@(?:localhost|127\.0\.0\.1)(?::\d+)?\//i.test(process.env.DATABASE_URL ?? '')) {
    fail('The --local flag was used, but DATABASE_URL is not a local PostgreSQL connection.');
  }
  await prisma.$transaction(async (transaction) => {
    for (const { legacyDocument, exitCaseId, documentType, exitDocument, action } of actions) {
      if (action === 'create newest, then delete') {
        await transaction.exitDocument.create({ data: { tenantId: legacyDocument.tenantId, exitCaseId, documentType, status: 'issued', isGenerated: false, fileName: legacyDocument.fileName, fileUrl: legacyDocument.fileUrl, storagePath: legacyDocument.storagePath, mimeType: legacyDocument.mimeType, fileSizeBytes: legacyDocument.fileSizeBytes } });
      } else if (action === 'copy newest, then delete' && exitDocument) {
        await transaction.exitDocument.update({ where: { id: exitDocument.id }, data: { fileName: legacyDocument.fileName, fileUrl: legacyDocument.fileUrl, storagePath: legacyDocument.storagePath, mimeType: legacyDocument.mimeType, fileSizeBytes: legacyDocument.fileSizeBytes } });
      }
      await transaction.tenantDocument.delete({ where: { id: legacyDocument.id } });
    }
  });
  console.log(`Success: processed ${actions.length} legacy Exit Documents.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
