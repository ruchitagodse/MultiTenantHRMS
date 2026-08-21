import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');
const documentSelect = {
  id: true,
  tenantId: true,
  fileName: true,
  fileUrl: true,
  storagePath: true,
  mimeType: true,
  fileSizeBytes: true,
  archivedAt: true
};

const fileData = (document) => ({
  fileName: document.fileName,
  fileUrl: document.fileUrl,
  storagePath: document.storagePath,
  mimeType: document.mimeType,
  fileSizeBytes: document.fileSizeBytes
});

const keyFor = (kind, itemId, documentId) => `${kind}:${itemId}:${documentId}`;

async function main() {
  const [assets, departments, accessItems, evidenceRows] = await Promise.all([
    prisma.exitClearanceAsset.findMany({ where: { documentId: { not: null } }, include: { document: { select: documentSelect }, evidence: true } }),
    prisma.exitClearanceDepartment.findMany({ where: { documentId: { not: null } }, include: { document: { select: documentSelect }, evidence: true } }),
    prisma.exitClearanceAccess.findMany({ where: { documentId: { not: null } }, include: { document: { select: documentSelect }, evidence: true } }),
    prisma.exitClearanceEvidence.findMany({ where: { documentId: { not: null } }, include: { document: { select: documentSelect } } })
  ]);

  const work = [];
  const legacyDocumentIds = new Set();
  const addItem = (kind, item) => {
    if (!item.document) return;
    legacyDocumentIds.add(item.document.id);
    const existing = item.evidence.find((entry) => entry.documentId === item.documentId);
    work.push({ kind, itemId: item.id, document: item.document, existingEvidenceId: existing?.id ?? null, clearItemDocument: true });
  };
  assets.forEach((item) => addItem('asset', item));
  departments.forEach((item) => addItem('department', item));
  accessItems.forEach((item) => addItem('access', item));
  for (const evidence of evidenceRows) {
    if (!evidence.document) continue;
    legacyDocumentIds.add(evidence.document.id);
    work.push({ kind: evidence.assetId ? 'asset' : evidence.departmentId ? 'department' : 'access', itemId: evidence.assetId ?? evidence.departmentId ?? evidence.accessId, document: evidence.document, existingEvidenceId: evidence.id, clearItemDocument: false });
  }

  const workByItem = new Map();
  for (const entry of work) {
    const key = keyFor(entry.kind, entry.itemId, entry.document.id);
    const previous = workByItem.get(key);
    workByItem.set(key, previous
      ? { ...entry, existingEvidenceId: previous.existingEvidenceId ?? entry.existingEvidenceId, clearItemDocument: previous.clearItemDocument || entry.clearItemDocument }
      : entry);
  }
  const uniqueWork = [...workByItem.values()];
  console.table(uniqueWork.map((entry) => ({ itemType: entry.kind, itemId: entry.itemId, fileName: entry.document.fileName, action: entry.existingEvidenceId ? 'copy file details to existing Exit evidence' : 'create Exit evidence and copy file details' })));
  console.log(`\nDry run: ${uniqueWork.length} clearance files will move out of Tenant Documents.`);
  console.log(`${legacyDocumentIds.size} Tenant Documents will be archived after every Exit link is removed.`);
  if (!apply) {
    console.log('No data changed. Run: node scripts/backfill-exit-clearance-evidence.mjs --apply');
    return;
  }

  await prisma.$transaction(async (tx) => {
    for (const entry of uniqueWork) {
      const directFile = fileData(entry.document);
      if (entry.existingEvidenceId) {
        await tx.exitClearanceEvidence.update({ where: { id: entry.existingEvidenceId }, data: { ...directFile, documentId: null } });
      } else {
        await tx.exitClearanceEvidence.create({
          data: {
            tenantId: entry.document.tenantId,
            ...directFile,
            ...(entry.kind === 'asset' ? { assetId: entry.itemId } : entry.kind === 'department' ? { departmentId: entry.itemId } : { accessId: entry.itemId })
          }
        });
      }
      if (entry.clearItemDocument) {
        if (entry.kind === 'asset') await tx.exitClearanceAsset.update({ where: { id: entry.itemId }, data: { documentId: null } });
        if (entry.kind === 'department') await tx.exitClearanceDepartment.update({ where: { id: entry.itemId }, data: { documentId: null } });
        if (entry.kind === 'access') await tx.exitClearanceAccess.update({ where: { id: entry.itemId }, data: { documentId: null } });
      }
    }

    for (const documentId of legacyDocumentIds) {
      const [assetRefs, departmentRefs, accessRefs, evidenceRefs] = await Promise.all([
        tx.exitClearanceAsset.count({ where: { documentId } }),
        tx.exitClearanceDepartment.count({ where: { documentId } }),
        tx.exitClearanceAccess.count({ where: { documentId } }),
        tx.exitClearanceEvidence.count({ where: { documentId } })
      ]);
      if (assetRefs + departmentRefs + accessRefs + evidenceRefs === 0) {
        await tx.tenantDocument.updateMany({ where: { id: documentId, archivedAt: null }, data: { archivedAt: new Date() } });
      }
    }
  });

  console.log(`Moved ${uniqueWork.length} clearance files to Exit Clearance and archived their old Tenant Document records.`);
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
