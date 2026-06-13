import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_REPORT_PATH = 'data/asset-category-backfill.report.json';

const usage = `
Backfill legacy asset category text into governed asset categories.

What it does:
  - Finds assets whose assetCategoryId is still null.
  - Reuses an existing AssetCategory when the legacy category text already exists.
  - Otherwise creates a tenant-scoped AssetCategory for the legacy name.
  - Links assetCategoryId on the asset row.
  - Preserves the legacy assetCategory text field as historical display data.

Usage:
  node --env-file=.env scripts/backfill-asset-categories.mjs [--tenant-id TENANT_ID] [--apply] [--report PATH]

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

const normalizeCategoryName = (value) => normalizeWhitespace(value);

const normalizeCategoryCode = (value) =>
  normalizeWhitespace(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');

const buildCategoryCodeCandidate = (categoryName, suffix) => {
  const baseCode = normalizeCategoryCode(categoryName.replace(/\s+/g, '-')) || 'CATEGORY';
  const suffixText = suffix > 0 ? `-${String(suffix + 1)}` : '';
  const candidate = `${baseCode}${suffixText}`.slice(0, 32);
  return candidate.replace(/-+$/g, '') || 'CATEGORY';
};

const normalizeKey = (value) => {
  const normalized = normalizeCategoryName(value);
  return normalized ? normalized.toLowerCase() : null;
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
      const [assets, categories] = await Promise.all([
        prisma.asset.findMany({
          where: {
            tenantId: tenant.id,
            assetCategoryId: null
          },
          select: {
            id: true,
            assetTag: true,
            assetCode: true,
            assetName: true,
            assetCategory: true,
            archivedAt: true
          },
          orderBy: [{ assetCategory: 'asc' }, { assetName: 'asc' }]
        }),
        prisma.assetCategory.findMany({
          where: { tenantId: tenant.id },
          select: {
            id: true,
            categoryName: true,
            categoryCode: true,
            isActive: true,
            archivedAt: true
          }
        })
      ]);

      const categoryByName = new Map();
      const categoryByCode = new Map();
      for (const category of categories) {
        const nameKey = normalizeKey(category.categoryName);
        const codeKey = normalizeKey(category.categoryCode);
        if (nameKey && !categoryByName.has(nameKey)) {
          categoryByName.set(nameKey, category);
        }
        if (codeKey && !categoryByCode.has(codeKey)) {
          categoryByCode.set(codeKey, category);
        }
      }

      const assetsByCategory = new Map();
      for (const asset of assets) {
        const categoryName = normalizeCategoryName(asset.assetCategory);
        if (!categoryName) {
          continue;
        }
        const key = categoryName.toLowerCase();
        const list = assetsByCategory.get(key) ?? [];
        list.push(asset);
        assetsByCategory.set(key, list);
      }

      const tenantReport = {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        scannedAssets: assets.length,
        legacyCategories: assetsByCategory.size,
        categoriesCreated: 0,
        categoriesReused: 0,
        assetsLinked: 0,
        assetsSkipped: 0,
        categoryMappings: []
      };

      for (const [legacyCategoryKey, groupedAssets] of assetsByCategory.entries()) {
        const legacyCategoryName = normalizeCategoryName(groupedAssets[0]?.assetCategory);
        let category = categoryByName.get(legacyCategoryKey);

        if (!category) {
          for (let suffix = 0; suffix < 25; suffix += 1) {
            const candidateCode = buildCategoryCodeCandidate(legacyCategoryName, suffix);
            const codeKey = candidateCode.toLowerCase();

            if (categoryByCode.has(codeKey)) {
              continue;
            }

            if (!apply) {
              category = {
                id: `dry-run:${legacyCategoryName}:${candidateCode}`,
                categoryName: legacyCategoryName,
                categoryCode: candidateCode,
                isActive: true,
                archivedAt: null
              };
              tenantReport.categoriesCreated += 1;
              break;
            }

            category = await prisma.assetCategory.create({
              data: {
                tenantId: tenant.id,
                categoryName: legacyCategoryName,
                categoryCode: candidateCode,
                generationTemplate: '{categoryCode}/{counter}',
                counterNextValue: 1,
                counterPadding: 4,
                description: null
              },
              select: {
                id: true,
                categoryName: true,
                categoryCode: true,
                isActive: true,
                archivedAt: true
              }
            });
            categoryByCode.set(codeKey, category);
            categoryByName.set(legacyCategoryKey, category);
            tenantReport.categoriesCreated += 1;
            break;
          }
        } else {
          tenantReport.categoriesReused += 1;
        }

        if (!category) {
          tenantReport.assetsSkipped += groupedAssets.length;
          tenantReport.categoryMappings.push({
            legacyCategory: legacyCategoryName,
            assetCount: groupedAssets.length,
            status: 'skipped'
          });
          continue;
        }

        tenantReport.categoryMappings.push({
          legacyCategory: legacyCategoryName,
          categoryId: category.id,
          categoryName: category.categoryName,
          categoryCode: category.categoryCode,
          assetCount: groupedAssets.length,
          status: 'linked'
        });

        if (!apply) {
          tenantReport.assetsLinked += groupedAssets.length;
          continue;
        }

        for (const asset of groupedAssets) {
          await prisma.asset.update({
            where: { id: asset.id },
            data: {
              assetCategoryId: category.id
            }
          });
        }

        tenantReport.assetsLinked += groupedAssets.length;
      }

      report.tenants.push(tenantReport);
      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} (${tenant.id}) ` +
          `assets=${tenantReport.scannedAssets} ` +
          `legacyCategories=${tenantReport.legacyCategories} ` +
          `created=${tenantReport.categoriesCreated} ` +
          `reused=${tenantReport.categoriesReused} ` +
          `linked=${tenantReport.assetsLinked} ` +
          `skipped=${tenantReport.assetsSkipped}`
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
