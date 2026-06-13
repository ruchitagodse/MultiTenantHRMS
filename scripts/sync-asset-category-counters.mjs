import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_REPORT_PATH = 'data/asset-category-counter-sync.report.json';

const usage = `
Sync governed asset category counters from existing assets.

What it does:
  - Scans asset categories with linked assets.
  - Derives the next counter from the current assets under each category.
  - Uses the highest generated counter it can find from existing asset codes.
  - Falls back to asset count + 1 when no generated code pattern is present.
  - Never rewrites legacy asset identity.

Usage:
  node --env-file=.env scripts/sync-asset-category-counters.mjs [--tenant-id TENANT_ID] [--apply] [--report PATH]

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

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseCounterFromCode = (code, categoryCode) => {
  const normalizedCode = normalizeCode(code);
  const normalizedCategoryCode = normalizeCode(categoryCode);
  if (!normalizedCode || !normalizedCategoryCode) {
    return null;
  }

  const prefixPattern = new RegExp(
    `^${escapeRegex(normalizedCategoryCode)}(?:[\\/_-]?)(\\d+)$`,
    'i'
  );
  const prefixMatch = normalizedCode.match(prefixPattern);
  if (prefixMatch) {
    return Number(prefixMatch[1]);
  }

  const containsPattern = new RegExp(
    `${escapeRegex(normalizedCategoryCode)}(?:[\\/_-]?)(\\d+)$`,
    'i'
  );
  const containsMatch = normalizedCode.match(containsPattern);
  if (containsMatch) {
    return Number(containsMatch[1]);
  }

  return null;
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
      const [categories, assets] = await Promise.all([
        prisma.assetCategory.findMany({
          where: { tenantId: tenant.id },
          select: {
            id: true,
            categoryName: true,
            categoryCode: true,
            counterNextValue: true,
            counterPadding: true,
            generationTemplate: true,
            isActive: true,
            archivedAt: true
          },
          orderBy: [{ categoryName: 'asc' }]
        }),
        prisma.asset.findMany({
          where: {
            tenantId: tenant.id,
            assetCategoryId: {
              not: null
            }
          },
          select: {
            id: true,
            assetCategoryId: true,
            assetCode: true,
            assetTag: true,
            assetCategory: true,
            status: true
          }
        })
      ]);

      const assetsByCategoryId = new Map();
      for (const asset of assets) {
        const list = assetsByCategoryId.get(asset.assetCategoryId) ?? [];
        list.push(asset);
        assetsByCategoryId.set(asset.assetCategoryId, list);
      }

      const categoryReports = [];
      let categoriesUpdated = 0;

      for (const category of categories) {
        const categoryAssets = assetsByCategoryId.get(category.id) ?? [];
        if (categoryAssets.length === 0) {
          continue;
        }

        let maxObservedCounter = 0;
        for (const asset of categoryAssets) {
          const candidateCounters = [
            parseCounterFromCode(asset.assetCode, category.categoryCode),
            parseCounterFromCode(asset.assetTag, category.categoryCode)
          ].filter((value) => Number.isFinite(value));
          for (const candidate of candidateCounters) {
            if (candidate > maxObservedCounter) {
              maxObservedCounter = candidate;
            }
          }
        }

        const fallbackNextCounter = categoryAssets.length + 1;
        const derivedNextCounter = maxObservedCounter > 0 ? maxObservedCounter + 1 : fallbackNextCounter;
        const nextCounter = Math.max(category.counterNextValue, derivedNextCounter);
        const changed = nextCounter !== category.counterNextValue;

        categoryReports.push({
          categoryId: category.id,
          categoryName: category.categoryName,
          categoryCode: category.categoryCode,
          assetCount: categoryAssets.length,
          currentCounterNextValue: category.counterNextValue,
          derivedNextCounter,
          nextCounter,
          changed
        });

        if (changed && apply) {
          await prisma.assetCategory.update({
            where: { id: category.id },
            data: {
              counterNextValue: nextCounter
            }
          });
          categoriesUpdated += 1;
        } else if (changed) {
          categoriesUpdated += 1;
        }
      }

      report.tenants.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        categoriesScanned: categories.length,
        categoriesWithAssets: categoryReports.length,
        categoriesUpdated,
        categoryReports
      });

      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} (${tenant.id}) ` +
          `categories=${categories.length} ` +
          `withAssets=${categoryReports.length} ` +
          `updated=${categoriesUpdated}`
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
