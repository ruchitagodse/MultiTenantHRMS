import { PrismaClient } from '@prisma/client';

const usage = `
Backfill employee document attachments from legacy single-file document rows.

What it does:
  - Finds employee documents without attachment rows.
  - Creates one attachment row from the legacy document file fields.
  - Syncs the document's primary file fields from the first attachment row.
  - Restricts to one tenant when --tenant-id is provided.

Usage:
  node --env-file=.env scripts/backfill-employee-document-attachments.mjs [--tenant-id TENANT_ID] [--apply]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it the script runs as a dry-run report.
  --help        Show this help
`;

const parseArgs = (argv) => {
  const parsed = { tenantId: null, apply: false };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];

    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }

    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--apply') {
      parsed.apply = true;
    }
  }

  return parsed;
};

const main = async () => {
  const { tenantId, apply } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const documents = await prisma.employeeDocument.findMany({
      where: {
        ...(tenantId ? { tenantId } : {})
      },
      include: {
        attachments: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      },
      orderBy: [{ tenantId: 'asc' }, { employeeId: 'asc' }, { createdAt: 'asc' }]
    });

    let createdAttachments = 0;
    let syncedDocuments = 0;

    for (const document of documents) {
      if (document.attachments.length === 0) {
        createdAttachments += 1;
        console.log(
          `[${apply ? 'apply' : 'dry-run'}] ${document.title} (${document.id}) -> create attachment`
        );

        if (apply) {
          await prisma.employeeDocumentAttachment.create({
            data: {
              tenantId: document.tenantId,
              employeeId: document.employeeId,
              documentId: document.id,
              fileName: document.fileName,
              fileUrl: document.fileUrl,
              storagePath: null,
              mimeType: document.mimeType,
              fileSizeBytes: null,
              sortOrder: 0
            }
          });
        }
      }

      const primaryAttachment = document.attachments[0];
      if (primaryAttachment) {
        const needsSync =
          document.fileName !== primaryAttachment.fileName ||
          document.fileUrl !== primaryAttachment.fileUrl ||
          document.mimeType !== primaryAttachment.mimeType;

        if (needsSync) {
          syncedDocuments += 1;
          console.log(
            `[${apply ? 'apply' : 'dry-run'}] ${document.title} (${document.id}) -> sync primary file fields`
          );

          if (apply) {
            await prisma.employeeDocument.update({
              where: { id: document.id },
              data: {
                fileName: primaryAttachment.fileName,
                fileUrl: primaryAttachment.fileUrl,
                mimeType: primaryAttachment.mimeType
              }
            });
          }
        }
      }
    }

    console.log('\nSummary');
    console.log(`  documents scanned      : ${documents.length}`);
    console.log(`  attachments ${apply ? 'created' : 'to create'} : ${createdAttachments}`);
    console.log(`  documents ${apply ? 'synced' : 'to sync'}     : ${syncedDocuments}`);
    if (!apply) {
      console.log('\nDry-run only. Re-run with --apply to persist changes.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
