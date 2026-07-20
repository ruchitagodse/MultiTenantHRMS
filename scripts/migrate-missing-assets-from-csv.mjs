import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_CSV_PATH =
  'D:/documents/HRMS/assest master/UJustCreate Asset Master File(UJustCreate Asset Master).csv';
const DEFAULT_OUTPUT_DIR = 'outputs';

const usage = `
Usage:
  node --env-file=.env scripts/migrate-missing-assets-from-csv.mjs --tenant-subdomain karuyaki
  node --env-file=.env scripts/migrate-missing-assets-from-csv.mjs --tenant-id TENANT_ID --apply

Options:
  --csv-path PATH             CSV file path (default: ${DEFAULT_CSV_PATH})
  --tenant-id ID              Target tenant id
  --tenant-subdomain NAME     Target tenant subdomain
  --output-dir PATH           Output directory (default: ${DEFAULT_OUTPUT_DIR})
  --allow-placeholder-tags    Include placeholder tags like NA/N/A
  --skip-asset-tag TAG        Skip one asset tag from migration (repeatable)
  --apply                     Create only missing asset rows in DB
  --help                      Show help
`;

const PLACEHOLDER_TAGS = new Set(['NA', 'N/A', 'NULL', 'UNDEFINED', '-']);

const parseArgs = (argv) => {
  const parsed = {
    csvPath: DEFAULT_CSV_PATH,
    outputDir: DEFAULT_OUTPUT_DIR,
    tenantId: '',
    tenantSubdomain: '',
    allowPlaceholderTags: false,
    skipAssetTags: [],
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
    if (current === '--allow-placeholder-tags') {
      parsed.allowPlaceholderTags = true;
      continue;
    }
    if (current === '--skip-asset-tag') {
      parsed.skipAssetTags.push(argv[index + 1] ?? '');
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

const normalizeTag = (value) => {
  const normalized = normalizeWhitespace(value).toUpperCase();
  return normalized || null;
};

const parseCurrency = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }
  const numeric = normalized.replace(/[^0-9.-]/g, '');
  if (!numeric || numeric === '-' || numeric === '.' || numeric === '-.') {
    return null;
  }
  const parsed = Number(numeric);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseDateDdMmYyyy = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  const ddmmyyyy = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddmmyyyy) {
    const day = Number(ddmmyyyy[1]);
    const month = Number(ddmmyyyy[2]);
    const year = Number(ddmmyyyy[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() + 1 === month &&
      parsed.getUTCDate() === day
    ) {
      return parsed.toISOString();
    }
    return null;
  }

  const fallback = new Date(normalized);
  if (Number.isNaN(fallback.getTime())) {
    return null;
  }
  return fallback.toISOString();
};

const mapLegacyStatus = (value) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();
  if (!normalized) {
    return 'available';
  }
  if (
    normalized === 'returned' ||
    normalized === 'in storage' ||
    normalized === 'not in use' ||
    normalized === 'inventory'
  ) {
    return 'available';
  }
  if (normalized === 'in use') {
    return 'allocated';
  }
  if (normalized === 'faulty') {
    return 'under_maintenance';
  }
  if (normalized === 'available') {
    return 'available';
  }
  if (normalized === 'allocated') {
    return 'allocated';
  }
  if (normalized === 'under maintenance' || normalized === 'under_maintenance') {
    return 'under_maintenance';
  }
  if (normalized === 'retired') {
    return 'retired';
  }
  if (normalized === 'disposed') {
    return 'disposed';
  }
  return 'available';
};

const mapCondition = (value) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();
  if (!normalized) {
    return 'unknown';
  }
  if (normalized === 'working') {
    return 'working';
  }
  if (normalized === 'repaired') {
    return 'repaired';
  }
  if (normalized === 'not working') {
    return 'not_working';
  }
  return 'unknown';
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

const buildPreparedRecords = (rawRows, allowPlaceholderTags) => {
  const header = rawRows[0] ?? [];
  const body = rawRows.slice(1);
  const records = [];
  const skippedRows = [];

  body.forEach((row, index) => {
    const rowNumber = index + 2;
    const values = {};
    for (let c = 0; c < header.length; c += 1) {
      values[header[c]] = row[c] ?? '';
    }

    const assetTag = normalizeTag(values['Asset Tag']);
    if (!assetTag) {
      skippedRows.push({ rowNumber, reason: 'Missing asset tag' });
      return;
    }

    if (!allowPlaceholderTags && PLACEHOLDER_TAGS.has(assetTag)) {
      skippedRows.push({ rowNumber, assetTag, reason: 'Placeholder asset tag' });
      return;
    }

    records.push({
      rowNumber,
      assetTag,
      assetName:
        normalizeNullableString(values['Asset Description']) ??
        normalizeNullableString(values['Asset type']),
      itemType: normalizeNullableString(values['Item Type']),
      assetCategory:
        normalizeNullableString(values['Asset type']) ??
        normalizeNullableString(values['Item Type']) ??
        'Uncategorized',
      assetCode: assetTag,
      serialNumber: normalizeNullableString(values['Serial number']),
      currentUserDisplayName: normalizeNullableString(values['Current user']),
      previousUserDisplayName: normalizeNullableString(values['Previous user']),
      manufacturer: normalizeNullableString(values.Manufacturer),
      model: normalizeNullableString(values.Model),
      color: normalizeNullableString(values.Colour),
      conditionStatus: mapCondition(values.is),
      contents: normalizeNullableString(values.Contents),
      specifications: normalizeNullableString(values['Asset Specifications']),
      purchaseOrRentalPrice: parseCurrency(values['Purchase / Rental price']),
      isRental: false,
      orderNumber: normalizeNullableString(values['Order Number']),
      vendorDetails: normalizeNullableString(values['Vendor Details']),
      remarks: normalizeNullableString(values.Remarks),
      assignableToEmployee: true,
      description: normalizeNullableString(values.Remarks),
      status: mapLegacyStatus(values.Status),
      procuredOn: parseDateDdMmYyyy(values['Purchase date/ Use Date']),
      source: {
        assetDescription: normalizeNullableString(values['Asset Description']),
        itemType: normalizeNullableString(values['Item Type']),
        assetType: normalizeNullableString(values['Asset type']),
        statusRaw: normalizeNullableString(values.Status)
      }
    });
  });

  return { records, skippedRows };
};

const toCsv = (rows) => {
  if (rows.length === 0) {
    return 'rowNumber,assetTag,assetName,status\n';
  }

  const headers = [
    'rowNumber',
    'assetTag',
    'assetName',
    'itemType',
    'assetCategory',
    'serialNumber',
    'status',
    'manufacturer',
    'model',
    'procuredOn'
  ];
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(','))
  ].join('\n');
};

const uniqueBy = (rows, selector) => {
  const seen = new Set();
  const output = [];
  for (const row of rows) {
    const key = selector(row);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(row);
  }
  return output;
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
  const prepared = buildPreparedRecords(parsedRows, args.allowPlaceholderTags);
  const uniqueRecords = uniqueBy(prepared.records, (record) => record.assetTag.toLowerCase());
  const skippedAssetTagSet = new Set(
    args.skipAssetTags.map((assetTag) => normalizeTag(assetTag)).filter(Boolean)
  );

  const existingAssets = await prisma.asset.findMany({
    where: { tenantId: tenant.id },
    select: {
      id: true,
      assetTag: true,
      assetCode: true,
      serialNumber: true,
      assetName: true
    }
  });

  const existingByTag = new Map(
    existingAssets
      .filter((asset) => asset.assetTag)
      .map((asset) => [asset.assetTag.toLowerCase(), asset])
  );
  const existingBySerial = new Map(
    existingAssets
      .filter((asset) => asset.serialNumber)
      .map((asset) => [String(asset.serialNumber).toLowerCase(), asset])
  );

  const missingRecords = uniqueRecords.filter((record) => !existingByTag.has(record.assetTag.toLowerCase()));
  const skippedExisting = uniqueRecords.filter((record) => existingByTag.has(record.assetTag.toLowerCase()));
  const skippedByArgument = missingRecords.filter((record) =>
    skippedAssetTagSet.has(record.assetTag)
  );
  const serialConflicts = missingRecords
    .filter((record) => !skippedAssetTagSet.has(record.assetTag))
    .filter((record) => record.serialNumber)
    .map((record) => {
      const match = existingBySerial.get(String(record.serialNumber).toLowerCase());
      if (!match) {
        return null;
      }
      return {
        rowNumber: record.rowNumber,
        assetTag: record.assetTag,
        serialNumber: record.serialNumber,
        existingAssetTag: match.assetTag,
        existingAssetName: match.assetName
      };
    })
    .filter(Boolean);

  const safeCreateRecords = missingRecords.filter(
    (record) => !skippedAssetTagSet.has(record.assetTag)
  ).filter(
    (record) =>
      !serialConflicts.some(
        (conflict) =>
          conflict.assetTag === record.assetTag &&
          String(conflict.serialNumber).toLowerCase() === String(record.serialNumber).toLowerCase()
      )
  );

  const reportBaseName = `asset-migration-${tenant.subdomain}-${args.apply ? 'apply' : 'dry-run'}`;
  const reportJsonPath = path.join(outputDir, `${reportBaseName}.json`);
  const reportCsvPath = path.join(outputDir, `${reportBaseName}-candidates.csv`);

  const report = {
    generatedAt: new Date().toISOString(),
    mode: args.apply ? 'apply' : 'dry-run',
    tenant,
    csvPath,
    summary: {
      totalCsvRows: Math.max(parsedRows.length - 1, 0),
      preparedRows: prepared.records.length,
      uniquePreparedRows: uniqueRecords.length,
      skippedPlaceholderOrMissingTagRows: prepared.skippedRows.length,
      existingAssetRowsInDb: existingAssets.length,
      alreadyPresentByAssetTag: skippedExisting.length,
      missingByAssetTag: missingRecords.length,
      skippedByArgumentCount: skippedByArgument.length,
      serialConflictCount: serialConflicts.length,
      createCandidateCount: safeCreateRecords.length
    },
    skippedRows: prepared.skippedRows,
    skippedAssetTags: [...skippedAssetTagSet],
    skippedByArgument: skippedByArgument.map((record) => ({
      rowNumber: record.rowNumber,
      assetTag: record.assetTag,
      assetName: record.assetName
    })),
    serialConflicts,
    createCandidates: safeCreateRecords.map((record) => ({
      rowNumber: record.rowNumber,
      assetTag: record.assetTag,
      assetName: record.assetName,
      itemType: record.itemType,
      assetCategory: record.assetCategory,
      serialNumber: record.serialNumber,
      status: record.status,
      manufacturer: record.manufacturer,
      model: record.model,
      procuredOn: record.procuredOn
    }))
  };

  let applied = null;
  if (args.apply) {
    let createdCount = 0;
    const failures = [];

    for (const record of safeCreateRecords) {
      try {
        await prisma.asset.create({
          data: {
            tenantId: tenant.id,
            assetTag: record.assetTag,
            assetName: record.assetName ?? record.assetCategory ?? record.assetTag,
            itemType: record.itemType,
            assetCategory: record.assetCategory ?? 'Uncategorized',
            assetCode: record.assetCode,
            serialNumber: record.serialNumber,
            currentUserDisplayName: record.currentUserDisplayName,
            previousUserDisplayName: record.previousUserDisplayName,
            manufacturer: record.manufacturer,
            model: record.model,
            color: record.color,
            conditionStatus: record.conditionStatus,
            contents: record.contents,
            specifications: record.specifications,
            purchaseOrRentalPrice: record.purchaseOrRentalPrice,
            isRental: false,
            orderNumber: record.orderNumber,
            vendorDetails: record.vendorDetails,
            remarks: record.remarks,
            assignableToEmployee: true,
            description: record.description,
            status: record.status,
            procuredOn: record.procuredOn
          }
        });
        createdCount += 1;
      } catch (error) {
        failures.push({
          rowNumber: record.rowNumber,
          assetTag: record.assetTag,
          message: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    applied = {
      attemptedCreateCount: safeCreateRecords.length,
      createdCount,
      failureCount: failures.length,
      failures
    };
    report.applied = applied;
  }

  await fs.writeFile(reportJsonPath, JSON.stringify(report, null, 2));
  await fs.writeFile(reportCsvPath, toCsv(safeCreateRecords));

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
