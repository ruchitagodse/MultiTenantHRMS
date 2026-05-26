import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_INPUT_PATH = 'data/asset-master-raw.json';
const DEFAULT_RECORDS_OUTPUT_PATH = 'data/asset-master.records.json';
const DEFAULT_VALIDATION_OUTPUT_PATH = 'data/asset-master.validation.json';
const DEFAULT_FORCE_STATUS = 'not_in_use';

const usage = `
Usage:
  node --env-file=.env scripts/import-assets-master.mjs [--input PATH] [--tenant-id TENANT] [--dry-run]
  node --env-file=.env scripts/import-assets-master.mjs [--input PATH] --tenant-id TENANT --apply

Options:
  --input                 Raw JSON input path (default: ${DEFAULT_INPUT_PATH})
  --records-output        Prepared records output path (default: ${DEFAULT_RECORDS_OUTPUT_PATH})
  --validation-output     Validation report output path (default: ${DEFAULT_VALIDATION_OUTPUT_PATH})
  --tenant-id             Target tenant id for preview/apply
  --force-status          Force imported status (default: ${DEFAULT_FORCE_STATUS})
  --dry-run               Prepare + validate + preview only (default)
  --apply                 Upsert to database
  --help                  Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    mode: 'dry-run',
    inputPath: DEFAULT_INPUT_PATH,
    recordsOutputPath: DEFAULT_RECORDS_OUTPUT_PATH,
    validationOutputPath: DEFAULT_VALIDATION_OUTPUT_PATH,
    tenantId: process.env.ASSET_IMPORT_TENANT_ID ?? null,
    forceStatus: DEFAULT_FORCE_STATUS
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }
    if (current === '--apply') {
      parsed.mode = 'apply';
      continue;
    }
    if (current === '--dry-run') {
      parsed.mode = 'dry-run';
      continue;
    }
    if (current === '--input') {
      parsed.inputPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--records-output') {
      parsed.recordsOutputPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--validation-output') {
      parsed.validationOutputPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--force-status') {
      parsed.forceStatus = argv[index + 1] ?? DEFAULT_FORCE_STATUS;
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
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }
  return normalized.toUpperCase();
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
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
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

const parseTsvWithQuotes = (input) => {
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

    if (char === '\t' && !inQuotes) {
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

const mapLegacyStatus = (value) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();
  if (!normalized) {
    return 'not_in_use';
  }
  if (normalized === 'in use') {
    return 'in_use';
  }
  if (normalized === 'returned') {
    return 'returned';
  }
  if (normalized === 'in storage') {
    return 'in_storage';
  }
  if (normalized === 'not in use') {
    return 'not_in_use';
  }
  if (normalized === 'inventory') {
    return 'inventory';
  }
  if (normalized === 'faulty') {
    return 'faulty';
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
  return 'not_in_use';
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

const buildPreparedRecords = (rawRows, forceStatus) => {
  const header = rawRows[0] ?? [];
  const body = rawRows.slice(1);
  const records = [];
  const warnings = [];
  let autoTagCounter = 1;

  body.forEach((row, index) => {
    const rowNumber = index + 2;
    const values = {};
    for (let c = 0; c < header.length; c += 1) {
      values[header[c]] = row[c] ?? '';
    }

    let assetTag = normalizeTag(values['Asset Tag']);
    if (!assetTag) {
      assetTag = `AUTO-ASSET-${String(autoTagCounter).padStart(4, '0')}`;
      autoTagCounter += 1;
      warnings.push(`Row ${rowNumber}: missing Asset Tag, generated ${assetTag}.`);
    }

    const legacyStatus = mapLegacyStatus(values.Status);
    const status = forceStatus || legacyStatus;
    const parsedDate = parseDateDdMmYyyy(values['Purchase date/ Use Date']);
    const price = parseCurrency(values['Purchase / Rental price']);

    records.push({
      rowNumber,
      source: {
        assetTagRaw: values['Asset Tag'] ?? null,
        statusRaw: values.Status ?? null
      },
      assetTag,
      assetName:
        normalizeNullableString(values['Asset Description']) ??
        normalizeNullableString(values['Asset type']),
      itemType: normalizeNullableString(values['Item Type']),
      assetCategory:
        normalizeNullableString(values['Asset type']) ??
        normalizeNullableString(values['Item Type']),
      assetCode: assetTag,
      serialNumber: normalizeNullableString(values['Serial number']),
      ownerName: normalizeNullableString(values.Owner),
      currentUserDisplayName: normalizeNullableString(values['Current user']),
      previousUserDisplayName: normalizeNullableString(values['Previous user']),
      manufacturer: normalizeNullableString(values.Manufacturer),
      model: normalizeNullableString(values.Model),
      color: normalizeNullableString(values.Colour),
      conditionStatus: mapCondition(values.is),
      contents: normalizeNullableString(values.Contents),
      specifications: normalizeNullableString(values['Asset Specifications']),
      purchaseOrRentalPrice: price,
      isRental: false,
      orderNumber: normalizeNullableString(values['Order Number']),
      vendorDetails: normalizeNullableString(values['Vendor Details']),
      remarks: normalizeNullableString(values.Remarks),
      assignableToEmployee: true,
      description: normalizeNullableString(values.Remarks),
      status,
      legacyStatus,
      procuredOn: parsedDate,
      ignoredDevicePhoto: normalizeNullableString(values['Device/Equipment Photo'])
    });
  });

  return { records, warnings };
};

const validateRecords = (records) => {
  const errors = [];
  const warnings = [];
  const tagMap = new Map();

  for (const record of records) {
    if (!record.assetName) {
      errors.push(`Row ${record.rowNumber}: missing Asset Description / asset name.`);
    }
    if (!record.assetCategory) {
      errors.push(`Row ${record.rowNumber}: missing Asset type / category.`);
    }
    if (!record.assetTag) {
      errors.push(`Row ${record.rowNumber}: missing Asset Tag after normalization.`);
    }

    const key = record.assetTag.toLowerCase();
    const list = tagMap.get(key) ?? [];
    list.push(record.rowNumber);
    tagMap.set(key, list);

    if (record.source.statusRaw && !record.legacyStatus) {
      warnings.push(`Row ${record.rowNumber}: unmapped status "${record.source.statusRaw}".`);
    }
  }

  for (const [tag, rows] of tagMap.entries()) {
    if (rows.length > 1) {
      rows.forEach((rowNumber) => {
        errors.push(`Row ${rowNumber}: duplicate Asset Tag in file (${tag}).`);
      });
    }
  }

  return { errors, warnings };
};

const summarizeForPreview = async (prisma, tenantId, records) => {
  const tags = [...new Set(records.map((record) => record.assetTag).filter(Boolean))];
  const existing = await prisma.asset.findMany({
    where: {
      tenantId,
      assetTag: {
        in: tags
      }
    },
    select: {
      id: true,
      assetTag: true
    }
  });
  const existingTagSet = new Set(
    existing
      .map((item) => item.assetTag)
      .filter(Boolean)
      .map((item) => item.toLowerCase())
  );

  let createRows = 0;
  let updateRows = 0;
  for (const record of records) {
    if (existingTagSet.has(record.assetTag.toLowerCase())) {
      updateRows += 1;
    } else {
      createRows += 1;
    }
  }

  return {
    createRows,
    updateRows,
    existingRows: existing.length
  };
};

const upsertRecords = async (prisma, tenantId, records) => {
  let createRows = 0;
  let updateRows = 0;

  for (const record of records) {
    const existing = await prisma.asset.findUnique({
      where: {
        tenantId_assetTag: {
          tenantId,
          assetTag: record.assetTag
        }
      },
      select: { id: true }
    });

    await prisma.asset.upsert({
      where: {
        tenantId_assetTag: {
          tenantId,
          assetTag: record.assetTag
        }
      },
      create: {
        tenantId,
        assetTag: record.assetTag,
        assetName: record.assetName,
        itemType: record.itemType,
        assetCategory: record.assetCategory,
        assetCode: record.assetCode,
        serialNumber: record.serialNumber,
        ownerName: record.ownerName,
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
      },
      update: {
        assetName: record.assetName,
        itemType: record.itemType,
        assetCategory: record.assetCategory,
        assetCode: record.assetCode,
        serialNumber: record.serialNumber,
        ownerName: record.ownerName,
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

    if (existing) {
      updateRows += 1;
    } else {
      createRows += 1;
    }
  }

  return { createRows, updateRows };
};

const args = parseArgs(process.argv.slice(2));
if (!args.inputPath) {
  console.error('Missing --input argument value.');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const inputPath = path.resolve(args.inputPath);
  const recordsOutputPath = path.resolve(args.recordsOutputPath);
  const validationOutputPath = path.resolve(args.validationOutputPath);

  const rawInputJson = await fs.readFile(inputPath, 'utf8');
  const payload = JSON.parse(rawInputJson.replace(/^\uFEFF/, ''));
  const rawTableTsv = payload.rawTableTsv ?? '';
  if (!rawTableTsv) {
    throw new Error('Input JSON does not contain rawTableTsv.');
  }

  const parsedRows = parseTsvWithQuotes(rawTableTsv);
  const prepared = buildPreparedRecords(parsedRows, args.forceStatus);
  const validation = validateRecords(prepared.records);

  await fs.writeFile(
    recordsOutputPath,
    JSON.stringify(
      {
        sourceFile: inputPath,
        generatedAt: new Date().toISOString(),
        forceStatus: args.forceStatus,
        totalRows: prepared.records.length,
        records: prepared.records
      },
      null,
      2
    )
  );

  const preview =
    args.tenantId && validation.errors.length === 0
      ? await summarizeForPreview(prisma, args.tenantId, prepared.records)
      : null;

  await fs.writeFile(
    validationOutputPath,
    JSON.stringify(
      {
        sourceFile: inputPath,
        generatedAt: new Date().toISOString(),
        totalRows: prepared.records.length,
        preparedWarnings: prepared.warnings,
        validationWarnings: validation.warnings,
        validationErrors: validation.errors,
        preview
      },
      null,
      2
    )
  );

  let applyResult = null;
  if (args.mode === 'apply') {
    if (!args.tenantId) {
      throw new Error('Missing --tenant-id for apply mode.');
    }
    if (validation.errors.length > 0) {
      throw new Error('Validation errors found. Fix errors before --apply.');
    }
    applyResult = await upsertRecords(prisma, args.tenantId, prepared.records);
  }

  const report = {
    mode: args.mode,
    inputPath,
    recordsOutputPath,
    validationOutputPath,
    tenantId: args.tenantId,
    forceStatus: args.forceStatus,
    totalRows: prepared.records.length,
    preparedWarningsCount: prepared.warnings.length,
    validationWarningsCount: validation.warnings.length,
    validationErrorsCount: validation.errors.length,
    preview,
    applyResult
  };

  console.log(JSON.stringify(report, null, 2));
  if (validation.errors.length > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown asset import error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
