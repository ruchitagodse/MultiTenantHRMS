import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_CSV_PATH =
  'D:/documents/HRMS/assest master/UJustCreate Asset Master File(UJustCreate Asset Master).csv';
const DEFAULT_OUTPUT_DIR = 'outputs';
const DEFAULT_TEMPLATE = '{categoryCode}/{counter}';
const DEFAULT_PADDING = 4;
const DEFAULT_COUNTER = 1;

const usage = `
Usage:
  node --env-file=.env scripts/migrate-missing-asset-categories-from-csv.mjs --tenant-subdomain karuyaki
  node --env-file=.env scripts/migrate-missing-asset-categories-from-csv.mjs --tenant-id TENANT_ID --apply

Options:
  --csv-path PATH             CSV file path (default: ${DEFAULT_CSV_PATH})
  --tenant-id ID              Target tenant id
  --tenant-subdomain NAME     Target tenant subdomain
  --output-dir PATH           Output directory (default: ${DEFAULT_OUTPUT_DIR})
  --apply                     Create only missing categories in DB
  --help                      Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    csvPath: DEFAULT_CSV_PATH,
    outputDir: DEFAULT_OUTPUT_DIR,
    tenantId: '',
    tenantSubdomain: '',
    apply: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }
    if (current === '--csv-path') {
      parsed.csvPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--output-dir') {
      parsed.outputDir = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--tenant-subdomain') {
      parsed.tenantSubdomain = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--apply') {
      parsed.apply = true;
    }
  }

  return parsed;
};

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeNullableString = (value) => {
  const normalized = normalizeWhitespace(value);
  if (!normalized) {
    return null;
  }
  if (/^(na|n\/a|null|undefined|nil|-)$/i.test(normalized)) {
    return null;
  }
  return normalized;
};

const normalizeCategoryName = (value) => normalizeNullableString(value);

const normalizeCategoryCode = (value) =>
  normalizeWhitespace(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');

const normalizeKey = (value) => {
  const normalized = normalizeCategoryName(value);
  return normalized ? normalized.toLowerCase() : null;
};

const buildCategoryCodeCandidate = (categoryName, suffix) => {
  const baseCode = normalizeCategoryCode(categoryName.replace(/\s+/g, '-')) || 'CATEGORY';
  const suffixText = suffix > 0 ? `-${String(suffix + 1)}` : '';
  const candidate = `${baseCode}${suffixText}`.slice(0, 32);
  return candidate.replace(/-+$/g, '') || 'CATEGORY';
};

const parseCsv = (input) => {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        index += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }

    if (char === ',' && !inQuotes) {
      row.push(cell);
      cell = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        index += 1;
      }
      row.push(cell);
      const hasAnyValue = row.some((value) => value.length > 0);
      if (hasAnyValue) {
        rows.push(row);
      }
      row = [];
      cell = '';
      continue;
    }

    cell += char;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    const hasAnyValue = row.some((value) => value.length > 0);
    if (hasAnyValue) {
      rows.push(row);
    }
  }

  return rows;
};

const collectCsvCategories = (rawRows) => {
  const header = rawRows[0] ?? [];
  const body = rawRows.slice(1);
  const categoryMap = new Map();
  const skippedRows = [];

  body.forEach((row, index) => {
    const rowNumber = index + 2;
    const values = {};
    for (let c = 0; c < header.length; c += 1) {
      values[header[c]] = row[c] ?? '';
    }

    const categoryName =
      normalizeCategoryName(values['Asset type']) ??
      normalizeCategoryName(values['Item Type']);

    if (!categoryName) {
      skippedRows.push({
        rowNumber,
        reason: 'Missing Asset type and Item Type'
      });
      return;
    }

    const key = categoryName.toLowerCase();
    const existing = categoryMap.get(key);
    if (existing) {
      existing.rowNumbers.push(rowNumber);
      existing.assetTags.push(normalizeNullableString(values['Asset Tag']));
      return;
    }

    categoryMap.set(key, {
      categoryName,
      rowNumbers: [rowNumber],
      assetTags: [normalizeNullableString(values['Asset Tag'])]
    });
  });

  return {
    categories: [...categoryMap.values()].sort((left, right) =>
      left.categoryName.localeCompare(right.categoryName)
    ),
    skippedRows
  };
};

const toCsv = (rows) => {
  if (rows.length === 0) {
    return 'categoryName,categoryCode,rowCount\n';
  }

  const headers = ['categoryName', 'categoryCode', 'rowCount', 'sampleAssetTag'];
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(','))
  ].join('\n');
};

const args = parseArgs(process.argv.slice(2));
if (!args.tenantId && !args.tenantSubdomain) {
  console.error('Provide --tenant-id or --tenant-subdomain.');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const csvPath = path.resolve(args.csvPath);
  const outputDir = path.resolve(args.outputDir);
  await fs.mkdir(outputDir, { recursive: true });

  const tenant = args.tenantId
    ? await prisma.tenant.findUnique({
        where: { id: args.tenantId },
        select: { id: true, name: true, subdomain: true, status: true }
      })
    : await prisma.tenant.findUnique({
        where: { subdomain: args.tenantSubdomain },
        select: { id: true, name: true, subdomain: true, status: true }
      });

  if (!tenant) {
    throw new Error('Target tenant not found.');
  }

  const rawCsv = await fs.readFile(csvPath, 'utf8');
  const parsedRows = parseCsv(rawCsv.replace(/^\uFEFF/, ''));
  const fromCsv = collectCsvCategories(parsedRows);

  const existingCategories = await prisma.assetCategory.findMany({
    where: { tenantId: tenant.id },
    select: {
      id: true,
      categoryName: true,
      categoryCode: true,
      generationTemplate: true,
      isActive: true,
      archivedAt: true
    },
    orderBy: [{ categoryName: 'asc' }]
  });

  const categoryByName = new Map();
  const categoryByCode = new Map();
  for (const category of existingCategories) {
    const nameKey = normalizeKey(category.categoryName);
    const codeKey = normalizeKey(category.categoryCode);
    if (nameKey && !categoryByName.has(nameKey)) {
      categoryByName.set(nameKey, category);
    }
    if (codeKey && !categoryByCode.has(codeKey)) {
      categoryByCode.set(codeKey, category);
    }
  }

  const missingCategories = [];
  for (const csvCategory of fromCsv.categories) {
    const key = csvCategory.categoryName.toLowerCase();
    if (categoryByName.has(key)) {
      continue;
    }

    let candidateCode = null;
    for (let suffix = 0; suffix < 50; suffix += 1) {
      const nextCode = buildCategoryCodeCandidate(csvCategory.categoryName, suffix);
      if (!categoryByCode.has(nextCode.toLowerCase())) {
        candidateCode = nextCode;
        categoryByCode.set(nextCode.toLowerCase(), {
          id: `planned:${nextCode}`,
          categoryName: csvCategory.categoryName,
          categoryCode: nextCode
        });
        break;
      }
    }

    if (!candidateCode) {
      throw new Error(`Unable to generate a category code for ${csvCategory.categoryName}`);
    }

    missingCategories.push({
      categoryName: csvCategory.categoryName,
      categoryCode: candidateCode,
      rowCount: csvCategory.rowNumbers.length,
      sampleAssetTag: csvCategory.assetTags.find(Boolean) ?? '',
      rowNumbers: csvCategory.rowNumbers
    });
  }

  let applied = null;
  if (args.apply) {
    const created = [];
    for (const category of missingCategories) {
      const createdCategory = await prisma.assetCategory.create({
        data: {
          tenantId: tenant.id,
          categoryName: category.categoryName,
          categoryCode: category.categoryCode,
          generationTemplate: DEFAULT_TEMPLATE,
          counterNextValue: DEFAULT_COUNTER,
          counterPadding: DEFAULT_PADDING,
          description: null
        },
        select: {
          id: true,
          categoryName: true,
          categoryCode: true
        }
      });
      created.push(createdCategory);
    }
    applied = {
      createdCount: created.length,
      created
    };
  }

  const reportBaseName = `asset-category-migration-${tenant.subdomain}-${args.apply ? 'apply' : 'dry-run'}`;
  const reportJsonPath = path.join(outputDir, `${reportBaseName}.json`);
  const reportCsvPath = path.join(outputDir, `${reportBaseName}-candidates.csv`);

  const report = {
    generatedAt: new Date().toISOString(),
    mode: args.apply ? 'apply' : 'dry-run',
    tenant,
    csvPath,
    summary: {
      totalCsvRows: Math.max(parsedRows.length - 1, 0),
      derivedCsvCategories: fromCsv.categories.length,
      skippedCsvRows: fromCsv.skippedRows.length,
      existingCategoriesInDb: existingCategories.length,
      missingCategoriesCount: missingCategories.length
    },
    skippedRows: fromCsv.skippedRows,
    missingCategories,
    applied
  };

  await fs.writeFile(reportJsonPath, JSON.stringify(report, null, 2));
  await fs.writeFile(reportCsvPath, toCsv(missingCategories));

  console.log(
    JSON.stringify(
      {
        reportJsonPath,
        reportCsvPath,
        summary: report.summary,
        applied
      },
      null,
      2
    )
  );
} finally {
  await prisma.$disconnect();
}
