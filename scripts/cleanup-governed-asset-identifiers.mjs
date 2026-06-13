import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_REPORT_PATH = 'data/governed-asset-identifier-cleanup.report.json';

const usage = `
Cleanup governed asset identifiers so assetTag and assetCode stay aligned.

What it does:
  - Scans all assets linked to an assetCategoryId.
  - Uses the existing governed assetTag as the canonical identifier.
  - Falls back to assetCode when assetTag is missing.
  - Writes the canonical identifier to both assetTag and assetCode.
  - Skips rows that would conflict with another asset's unique identifier.
  - Leaves legacy free-text assets untouched.

Usage:
  node --env-file=.env scripts/cleanup-governed-asset-identifiers.mjs [--tenant-id TENANT_ID] [--apply] [--report PATH]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it the script runs as a dry-run report.
  --report      Write a JSON report file (default: ${DEFAULT_REPORT_PATH})
  --help        Show this help
`;

const parseArgs = (argv) => {
  const parsed = {
    tenantId: null,
    apply: false,
    reportPath: DEFAULT_REPORT_PATH
  };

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
      continue;
    }
    if (current === '--report') {
      parsed.reportPath = argv[index + 1] ?? DEFAULT_REPORT_PATH;
      index += 1;
      continue;
    }
  }

  return parsed;
};

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeCode = (value) =>
  normalizeWhitespace(value)
    .toUpperCase()
    .replace(/[^A-Z0-9/._-]/g, '');

const pushIdentifier = (map, key, assetId) => {
  if (!key) {
    return;
  }
  const list = map.get(key) ?? [];
  list.push(assetId);
  map.set(key, list);
};

const main = async () => {
  const { tenantId, apply, reportPath } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const tenants = tenantId
      ? await prisma.tenant.findMany({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true }
        })
      : await prisma.tenant.findMany({
          select: { id: true, name: true, slug: true },
          orderBy: { name: 'asc' }
        });

    if (tenantId && tenants.length === 0) {
      throw new Error(`Tenant not found: ${tenantId}`);
    }

    const report = {
      mode: apply ? 'apply' : 'dry-run',
      generatedAt: new Date().toISOString(),
      tenants: []
    };

    for (const tenant of tenants) {
      const assets = await prisma.asset.findMany({
        where: {
          tenantId: tenant.id,
          assetCategoryId: {
            not: null
          }
        },
        select: {
          id: true,
          assetName: true,
          assetCategoryId: true,
          assetTag: true,
          assetCode: true,
          assetCategory: true,
          archivedAt: true
        },
        orderBy: [{ assetCategory: 'asc' }, { assetName: 'asc' }]
      });

      const tagOwners = new Map();
      const codeOwners = new Map();
      for (const asset of assets) {
        pushIdentifier(tagOwners, normalizeCode(asset.assetTag), asset.id);
        pushIdentifier(codeOwners, normalizeCode(asset.assetCode), asset.id);
      }

      const assetReports = [];
      let scannedAssets = 0;
      let assetsChanged = 0;
      let assetsSkipped = 0;
      let assetsBlocked = 0;

      for (const asset of assets) {
        scannedAssets += 1;

        const currentTag = normalizeCode(asset.assetTag);
        const currentCode = normalizeCode(asset.assetCode);
        const canonicalIdentifier = currentTag || currentCode;

        if (!canonicalIdentifier) {
          assetsSkipped += 1;
          assetReports.push({
            assetId: asset.id,
            assetName: asset.assetName,
            assetCategoryId: asset.assetCategoryId,
            currentAssetTag: asset.assetTag,
            currentAssetCode: asset.assetCode,
            targetAssetTag: null,
            targetAssetCode: null,
            changed: false,
            status: 'skipped',
            reason: 'missing_identifier'
          });
          continue;
        }

        const targetAssetTag = canonicalIdentifier;
        const targetAssetCode = canonicalIdentifier;

        const tagConflicts = (tagOwners.get(targetAssetTag) ?? []).filter((id) => id !== asset.id);
        const codeConflicts = (codeOwners.get(targetAssetCode) ?? []).filter((id) => id !== asset.id);
        const hasConflict = tagConflicts.length > 0 || codeConflicts.length > 0;
        const changed =
          currentTag !== targetAssetTag || currentCode !== targetAssetCode;

        if (hasConflict) {
          assetsBlocked += 1;
          assetReports.push({
            assetId: asset.id,
            assetName: asset.assetName,
            assetCategoryId: asset.assetCategoryId,
            currentAssetTag: asset.assetTag,
            currentAssetCode: asset.assetCode,
            targetAssetTag,
            targetAssetCode,
            changed,
            status: 'blocked',
            reason: {
              tagConflicts,
              codeConflicts
            }
          });
          continue;
        }

        if (!changed) {
          assetReports.push({
            assetId: asset.id,
            assetName: asset.assetName,
            assetCategoryId: asset.assetCategoryId,
            currentAssetTag: asset.assetTag,
            currentAssetCode: asset.assetCode,
            targetAssetTag,
            targetAssetCode,
            changed: false,
            status: 'unchanged'
          });
          continue;
        }

        if (apply) {
          await prisma.asset.update({
            where: { id: asset.id },
            data: {
              assetTag: targetAssetTag,
              assetCode: targetAssetCode
            }
          });
          assetsChanged += 1;
        }

        assetReports.push({
          assetId: asset.id,
          assetName: asset.assetName,
          assetCategoryId: asset.assetCategoryId,
          currentAssetTag: asset.assetTag,
          currentAssetCode: asset.assetCode,
          targetAssetTag,
          targetAssetCode,
          changed: true,
          status: apply ? 'updated' : 'dry-run'
        });
      }

      report.tenants.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        scannedAssets,
        assetsChanged,
        assetsSkipped,
        assetsBlocked,
        assetReports
      });

      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} (${tenant.id}) ` +
          `scanned=${scannedAssets} ` +
          `changed=${assetsChanged} ` +
          `blocked=${assetsBlocked} ` +
          `skipped=${assetsSkipped}`
      );
    }

    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

    console.log(`\nReport written to ${reportPath}`);
    if (!apply) {
      console.log('Dry-run only. Re-run with --apply to persist changes.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
