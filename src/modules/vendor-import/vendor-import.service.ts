import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { vendorMasterUtils } from '@/modules/vendor-master';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const currentYear = new Date().getFullYear();

const VENDOR_IMPORT_HEADERS = [
  'Vendor ID',
  'Vendor Name',
  'Service Category',
  'Sub category',
  'Owner Name',
  'Owner Number',
  'Contact Person',
  'Email',
  'POC Phone number',
  'GST Number',
  'PAN',
  'Bank Account No.',
  'Account Name',
  'IFSC Code',
  'Payment Terms',
  'Rate Card Reference',
  'TDS Percentage Applicable',
  'Billing Address',
  'Current City',
  'Service location',
  'Established Year',
  'Vendor Rating',
  'Introduced by',
  'Remarks'
] as const;

type VendorImportRow = {
  rowNumber: number;
  values: Record<string, string>;
};

type VendorImportIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

type PreparedVendorImportRow = {
  rowNumber: number;
  action: 'create' | 'update' | 'skip';
  existingVendorId: string | null;
  vendorCode: string | null;
  vendorName: string | null;
  serviceCategory: string | null;
  subCategory: string | null;
  ownerName: string | null;
  ownerNumber: string | null;
  contactPerson: string | null;
  email: string | null;
  pocPhoneNumber: string | null;
  gstNumber: string | null;
  pan: string | null;
  bankAccountNo: string | null;
  accountName: string | null;
  ifscCode: string | null;
  paymentTerms: string | null;
  rateCardReference: string | null;
  tdsPercentageApplicable: number | null;
  billingAddress: string | null;
  currentCity: string | null;
  serviceLocation: string | null;
  establishedYear: number | null;
  vendorRating: number | null;
  introducedBy: string | null;
  remarks: string | null;
  valid: boolean;
  errors: string[];
  warnings: string[];
};

type VendorImportPreviewRow = {
  rowNumber: number;
  action: 'create' | 'update' | 'skip';
  vendorCode: string | null;
  vendorName: string | null;
  serviceCategory: string | null;
  subCategory: string | null;
  contactPerson: string | null;
  currentCity: string | null;
  gstNumber: string | null;
  vendorRating: number | null;
  establishedYear: number | null;
  valid: boolean;
  errors: string[];
  warnings: string[];
};

type VendorImportPreviewSummary = {
  totalRows: number;
  validRows: number;
  createRows: number;
  updateRows: number;
  skippedRows: number;
  errorCount: number;
};

type VendorImportPreview = {
  summary: VendorImportPreviewSummary;
  rows: VendorImportPreviewRow[];
  issues: VendorImportIssue[];
};

type VendorImportCommitResult = VendorImportPreview & {
  importedRows: number;
};

const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

const parseCsv = (text: string) => {
  const rows: string[][] = [];
  let current = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      row.push(current);
      current = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        index += 1;
      }
      row.push(current);
      current = '';
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    current += char;
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current);
    if (row.some((cell) => cell.trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
};

const buildCsvHeadersLine = () => VENDOR_IMPORT_HEADERS.join(',');

const normalizeImportCell = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (lower === 'na' || lower === 'n/a' || lower === 'nil' || lower === 'null' || lower === '-') {
    return null;
  }

  return trimmed.replace(/\s+/g, ' ');
};

const normalizeLookupKey = (value: string | null | undefined) => {
  const normalized = normalizeImportCell(value);
  return normalized ? normalized.toLowerCase() : null;
};

const parseOptionalInteger = (value: string | null | undefined, label: string, min: number, max: number) => {
  const normalized = normalizeImportCell(value);
  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new ValidationError(`${label} must be an integer between ${String(min)} and ${String(max)}.`);
  }

  return parsed;
};

const parseOptionalDecimal = (value: string | null | undefined, label: string, min: number, max: number) => {
  const normalized = normalizeImportCell(value);
  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new ValidationError(`${label} must be a number between ${String(min)} and ${String(max)}.`);
  }

  return parsed;
};

const parseOptionalEmail = (value: string | null | undefined) => {
  const normalized = normalizeImportCell(value);
  if (!normalized) {
    return null;
  }

  const result = z.string().trim().email().safeParse(normalized);
  if (!result.success) {
    throw new ValidationError('Email must be a valid email address.');
  }

  return normalized.toLowerCase();
};

const getColumnValue = (
  row: string[],
  headerIndex: Map<string, number>,
  headers: string[]
) => {
  for (const header of headers) {
    const index = headerIndex.get(normalizeHeader(header));
    if (index !== undefined) {
      return row[index] ?? '';
    }
  }

  return '';
};

const parseVendorImportCsvRows = (buffer: Buffer): VendorImportRow[] => {
  const csvRows = parseCsv(buffer.toString('utf8'));
  if (csvRows.length < 2) {
    throw new ValidationError('CSV must contain a header row and at least one data row');
  }

  const headers = csvRows[0].map((header) => header.trim());
  const headerIndex = new Map(headers.map((header, index) => [normalizeHeader(header), index] as const));

  if (!headerIndex.has(normalizeHeader('Vendor ID'))) {
    throw new ValidationError('Vendor import CSV is missing the "Vendor ID" column');
  }

  if (!headerIndex.has(normalizeHeader('Vendor Name'))) {
    throw new ValidationError('Vendor import CSV is missing the "Vendor Name" column');
  }

  return csvRows.slice(1).map((row, rowIndex) => {
    const values: Record<string, string> = {};
    for (const header of VENDOR_IMPORT_HEADERS) {
      values[header] = getColumnValue(row, headerIndex, [header]);
    }

    return {
      rowNumber: rowIndex + 2,
      values
    };
  });
};

const ensureVendorImportAccess = (tenantId: string, session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for vendor import');
  }

  if (session.tenantId !== tenantId) {
    throw new ValidationError('Tenant context is required');
  }
};

const resolveVendorImportRows = async (
  tx: Prisma.TransactionClient | typeof prisma,
  tenantId: string,
  rawRows: VendorImportRow[]
) => {
  const existingVendors = await tx.vendor.findMany({
    where: {
      tenantId
    },
    select: {
      id: true,
      vendorCode: true,
      vendorName: true,
      isActive: true,
      archivedAt: true
    }
  });

  const existingByCode = new Map(
    existingVendors
      .map((vendor) => {
        const key = normalizeLookupKey(vendor.vendorCode);
        return key ? ([key, vendor] as const) : null;
      })
      .filter((entry): entry is readonly [string, (typeof existingVendors)[number]] => Boolean(entry))
  );
  const existingByName = new Map(
    existingVendors
      .map((vendor) => {
        const key = normalizeLookupKey(vendor.vendorName);
        return key ? ([key, vendor] as const) : null;
      })
      .filter((entry): entry is readonly [string, (typeof existingVendors)[number]] => Boolean(entry))
  );

  const seenCodes = new Set<string>();
  const seenNames = new Set<string>();

  const preparedRows: PreparedVendorImportRow[] = [];

  for (const rawRow of rawRows) {
    const errors: string[] = [];
    const warnings: string[] = [];

    const vendorCode = vendorMasterUtils.normalizeVendorCode(rawRow.values['Vendor ID']);
    const vendorName = vendorMasterUtils.normalizeVendorName(
      normalizeImportCell(rawRow.values['Vendor Name']) ?? ''
    );

    const codeKey = normalizeLookupKey(vendorCode);
    const nameKey = normalizeLookupKey(vendorName);

    if (!vendorCode) {
      errors.push('Vendor ID is required.');
    }

    if (!vendorName) {
      errors.push('Vendor Name is required.');
    }

    if (codeKey) {
      if (seenCodes.has(codeKey)) {
        errors.push('This Vendor ID is duplicated in the upload file.');
      } else {
        seenCodes.add(codeKey);
      }
    }

    if (nameKey) {
      if (seenNames.has(nameKey)) {
        errors.push('This Vendor Name is duplicated in the upload file.');
      } else {
        seenNames.add(nameKey);
      }
    }

    let tdsPercentageApplicable: number | null = null;
    let establishedYear: number | null = null;
    let vendorRating: number | null = null;

    try {
      tdsPercentageApplicable = parseOptionalDecimal(
        rawRow.values['TDS Percentage Applicable'],
        'TDS Percentage Applicable',
        0,
        100
      );
      establishedYear = parseOptionalInteger(
        rawRow.values['Established Year'],
        'Established Year',
        1900,
        currentYear + 1
      );
      vendorRating = parseOptionalInteger(rawRow.values['Vendor Rating'], 'Vendor Rating', 1, 5);
    } catch (validationError) {
      errors.push(validationError instanceof Error ? validationError.message : 'Invalid vendor data');
    }

    let email: string | null = null;
    try {
      email = parseOptionalEmail(rawRow.values.Email);
    } catch (validationError) {
      errors.push(validationError instanceof Error ? validationError.message : 'Invalid vendor data');
    }

    const existingVendor = codeKey ? existingByCode.get(codeKey) ?? null : null;
    const vendorNameConflict = nameKey ? existingByName.get(nameKey) ?? null : null;

    if (existingVendor) {
      if (existingVendor.archivedAt || !existingVendor.isActive) {
        errors.push(
          `Vendor ID ${vendorCode ?? 'unknown'} belongs to an archived vendor. Restore it before importing.`
        );
      }

      if (vendorNameConflict && vendorNameConflict.id !== existingVendor.id) {
        errors.push(
          `Vendor Name ${vendorName} already exists for another vendor in this tenant.`
        );
      }
    } else if (vendorNameConflict) {
      errors.push(
        `Vendor Name ${vendorName} already exists for this tenant. Use the existing Vendor ID to update it.`
      );
    }

    const serviceCategory = normalizeImportCell(rawRow.values['Service Category']);
    const subCategory = normalizeImportCell(rawRow.values['Sub category']);
    const ownerName = normalizeImportCell(rawRow.values['Owner Name']);
    const ownerNumber = normalizeImportCell(rawRow.values['Owner Number']);
    const contactPerson = normalizeImportCell(rawRow.values['Contact Person']);
    const pocPhoneNumber = normalizeImportCell(rawRow.values['POC Phone number']);
    const gstNumber = normalizeImportCell(rawRow.values['GST Number']);
    const pan = normalizeImportCell(rawRow.values.PAN);
    const bankAccountNo = normalizeImportCell(rawRow.values['Bank Account No.']);
    const accountName = normalizeImportCell(rawRow.values['Account Name']);
    const ifscCode = normalizeImportCell(rawRow.values['IFSC Code']);
    const paymentTerms = normalizeImportCell(rawRow.values['Payment Terms']);
    const rateCardReference = normalizeImportCell(rawRow.values['Rate Card Reference']);
    const billingAddress = normalizeImportCell(rawRow.values['Billing Address']);
    const currentCity = normalizeImportCell(rawRow.values['Current City']);
    const serviceLocation = normalizeImportCell(rawRow.values['Service location']);
    const introducedBy = normalizeImportCell(rawRow.values['Introduced by']);
    const remarks = normalizeImportCell(rawRow.values.Remarks);

    const valid = errors.length === 0;
    const action: PreparedVendorImportRow['action'] = valid
      ? existingVendor
        ? 'update'
        : 'create'
      : 'skip';

    preparedRows.push({
      rowNumber: rawRow.rowNumber,
      action,
      existingVendorId: existingVendor?.id ?? null,
      vendorCode,
      vendorName,
      serviceCategory,
      subCategory,
      ownerName,
      ownerNumber,
      contactPerson,
      email,
      pocPhoneNumber,
      gstNumber,
      pan,
      bankAccountNo,
      accountName,
      ifscCode,
      paymentTerms,
      rateCardReference,
      tdsPercentageApplicable,
      billingAddress,
      currentCity,
      serviceLocation,
      establishedYear,
      vendorRating,
      introducedBy,
      remarks,
      valid,
      errors,
      warnings
    });
  }

  const previewRows: VendorImportPreviewRow[] = preparedRows.map((row) => ({
    rowNumber: row.rowNumber,
    action: row.action,
    vendorCode: row.vendorCode,
    vendorName: row.vendorName,
    serviceCategory: row.serviceCategory,
    subCategory: row.subCategory,
    contactPerson: row.contactPerson,
    currentCity: row.currentCity,
    gstNumber: row.gstNumber,
    vendorRating: row.vendorRating,
    establishedYear: row.establishedYear,
    valid: row.valid,
    errors: row.errors,
    warnings: row.warnings
  }));

  const summary = {
    totalRows: preparedRows.length,
    validRows: preparedRows.filter((row) => row.valid).length,
    createRows: preparedRows.filter((row) => row.action === 'create').length,
    updateRows: preparedRows.filter((row) => row.action === 'update').length,
    skippedRows: preparedRows.filter((row) => row.action === 'skip').length,
    errorCount: preparedRows.reduce((total, row) => total + row.errors.length, 0)
  };

  const issues: VendorImportIssue[] = preparedRows.flatMap((row) =>
    row.errors.map((message) => ({
      rowNumber: row.rowNumber,
      field:
        message.startsWith('Vendor ID')
          ? 'Vendor ID'
          : message.startsWith('Vendor Name')
            ? 'Vendor Name'
            : message.startsWith('TDS Percentage Applicable')
              ? 'TDS Percentage Applicable'
              : message.startsWith('Established Year')
                ? 'Established Year'
                : message.startsWith('Vendor Rating')
                  ? 'Vendor Rating'
                  : 'Vendor',
      message
    }))
  );

  return {
    preparedRows,
    preview: {
      summary,
      rows: previewRows,
      issues
    } satisfies VendorImportPreview
  };
};

const toVendorCreateData = (row: PreparedVendorImportRow, tenantId: string) => ({
  tenantId,
  vendorName: row.vendorName ?? '',
  vendorCode: row.vendorCode ?? '',
  serviceCategory: vendorMasterUtils.normalizeNullableText(row.serviceCategory),
  subCategory: vendorMasterUtils.normalizeNullableText(row.subCategory),
  ownerName: vendorMasterUtils.normalizeNullableText(row.ownerName),
  ownerNumber: vendorMasterUtils.normalizeNullableText(row.ownerNumber),
  contactPerson: vendorMasterUtils.normalizeNullableText(row.contactPerson),
  email: row.email,
  phone: null,
  pocPhoneNumber: vendorMasterUtils.normalizeNullableText(row.pocPhoneNumber),
  gstNumber: vendorMasterUtils.normalizeNullableText(row.gstNumber),
  pan: vendorMasterUtils.normalizeNullableText(row.pan),
  bankAccountNo: vendorMasterUtils.normalizeNullableText(row.bankAccountNo),
  accountName: vendorMasterUtils.normalizeNullableText(row.accountName),
  ifscCode: vendorMasterUtils.normalizeNullableText(row.ifscCode),
  paymentTerms: vendorMasterUtils.normalizeNullableText(row.paymentTerms),
  rateCardReference: vendorMasterUtils.normalizeNullableText(row.rateCardReference),
  tdsPercentageApplicable:
    row.tdsPercentageApplicable === null ? null : new Prisma.Decimal(row.tdsPercentageApplicable),
  billingAddress: vendorMasterUtils.normalizeNullableText(row.billingAddress),
  currentCity: vendorMasterUtils.normalizeNullableText(row.currentCity),
  serviceLocation: vendorMasterUtils.normalizeNullableText(row.serviceLocation),
  establishedYear: row.establishedYear,
  vendorRating: row.vendorRating,
  introducedBy: vendorMasterUtils.normalizeNullableText(row.introducedBy),
  addressLine1: null,
  addressLine2: null,
  city: null,
  state: null,
  postalCode: null,
  country: null,
  taxId: null,
  website: null,
  notes: vendorMasterUtils.normalizeNullableText(row.remarks)
});

const toVendorUpdateData = (
  existingVendor: {
    tenantId: string;
    vendorName: string;
    vendorCode: string | null;
    serviceCategory: string | null;
    subCategory: string | null;
    ownerName: string | null;
    ownerNumber: string | null;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
    pocPhoneNumber: string | null;
    gstNumber: string | null;
    pan: string | null;
    bankAccountNo: string | null;
    accountName: string | null;
    ifscCode: string | null;
    paymentTerms: string | null;
    rateCardReference: string | null;
    tdsPercentageApplicable: Prisma.Decimal | null;
    billingAddress: string | null;
    currentCity: string | null;
    serviceLocation: string | null;
    establishedYear: number | null;
    vendorRating: number | null;
    introducedBy: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
    taxId: string | null;
    website: string | null;
    notes: string | null;
  },
  row: PreparedVendorImportRow
) => ({
  vendorName: row.vendorName ?? existingVendor.vendorName,
  vendorCode: row.vendorCode ?? existingVendor.vendorCode ?? '',
  serviceCategory:
    row.serviceCategory === null
      ? existingVendor.serviceCategory
      : vendorMasterUtils.normalizeNullableText(row.serviceCategory),
  subCategory:
    row.subCategory === null
      ? existingVendor.subCategory
      : vendorMasterUtils.normalizeNullableText(row.subCategory),
  ownerName:
    row.ownerName === null ? existingVendor.ownerName : vendorMasterUtils.normalizeNullableText(row.ownerName),
  ownerNumber:
    row.ownerNumber === null
      ? existingVendor.ownerNumber
      : vendorMasterUtils.normalizeNullableText(row.ownerNumber),
  contactPerson:
    row.contactPerson === null
      ? existingVendor.contactPerson
      : vendorMasterUtils.normalizeNullableText(row.contactPerson),
  email: row.email === null ? existingVendor.email : row.email,
  phone: existingVendor.phone,
  pocPhoneNumber:
    row.pocPhoneNumber === null
      ? existingVendor.pocPhoneNumber
      : vendorMasterUtils.normalizeNullableText(row.pocPhoneNumber),
  gstNumber: row.gstNumber === null ? existingVendor.gstNumber : vendorMasterUtils.normalizeNullableText(row.gstNumber),
  pan: row.pan === null ? existingVendor.pan : vendorMasterUtils.normalizeNullableText(row.pan),
  bankAccountNo:
    row.bankAccountNo === null
      ? existingVendor.bankAccountNo
      : vendorMasterUtils.normalizeNullableText(row.bankAccountNo),
  accountName:
    row.accountName === null
      ? existingVendor.accountName
      : vendorMasterUtils.normalizeNullableText(row.accountName),
  ifscCode: row.ifscCode === null ? existingVendor.ifscCode : vendorMasterUtils.normalizeNullableText(row.ifscCode),
  paymentTerms:
    row.paymentTerms === null
      ? existingVendor.paymentTerms
      : vendorMasterUtils.normalizeNullableText(row.paymentTerms),
  rateCardReference:
    row.rateCardReference === null
      ? existingVendor.rateCardReference
      : vendorMasterUtils.normalizeNullableText(row.rateCardReference),
  tdsPercentageApplicable:
    row.tdsPercentageApplicable === null
      ? existingVendor.tdsPercentageApplicable
      : new Prisma.Decimal(row.tdsPercentageApplicable),
  billingAddress:
    row.billingAddress === null
      ? existingVendor.billingAddress
      : vendorMasterUtils.normalizeNullableText(row.billingAddress),
  currentCity:
    row.currentCity === null
      ? existingVendor.currentCity
      : vendorMasterUtils.normalizeNullableText(row.currentCity),
  serviceLocation:
    row.serviceLocation === null
      ? existingVendor.serviceLocation
      : vendorMasterUtils.normalizeNullableText(row.serviceLocation),
  establishedYear: row.establishedYear === null ? existingVendor.establishedYear : row.establishedYear,
  vendorRating: row.vendorRating === null ? existingVendor.vendorRating : row.vendorRating,
  introducedBy:
    row.introducedBy === null
      ? existingVendor.introducedBy
      : vendorMasterUtils.normalizeNullableText(row.introducedBy),
  addressLine1: existingVendor.addressLine1,
  addressLine2: existingVendor.addressLine2,
  city: existingVendor.city,
  state: existingVendor.state,
  postalCode: existingVendor.postalCode,
  country: existingVendor.country,
  taxId: existingVendor.taxId,
  website: existingVendor.website,
  notes: row.remarks === null ? existingVendor.notes : vendorMasterUtils.normalizeNullableText(row.remarks)
});

const applyPreparedVendorImport = async (
  tx: Prisma.TransactionClient | typeof prisma,
  tenantId: string,
  session: TenantScopedSession,
  preparedRows: PreparedVendorImportRow[]
) => {
  const invalidRows = preparedRows.filter((row) => !row.valid);
  if (invalidRows.length > 0) {
    throw new ValidationError(
      'Vendor import contains invalid rows. Fix row ' + String(invalidRows[0].rowNumber) + ' before importing.'
    );
  }

  const importedRows: PreparedVendorImportRow[] = [];

  for (const row of preparedRows) {
    if (row.action === 'skip') {
      continue;
    }

    if (row.action === 'create') {
      await tx.vendor.create({
        data: toVendorCreateData(row, tenantId)
      });
      importedRows.push(row);
      continue;
    }

    if (!row.existingVendorId) {
      throw new ValidationError(`Row ${String(row.rowNumber)} could not resolve an existing vendor to update.`);
    }

    const existingVendor = await tx.vendor.findFirst({
      where: {
        id: row.existingVendorId,
        tenantId
      }
    });

    if (!existingVendor) {
      throw new ValidationError(`Row ${String(row.rowNumber)} could not resolve an existing vendor to update.`);
    }

    await tx.vendor.update({
      where: {
        id: row.existingVendorId
      },
      data: toVendorUpdateData(existingVendor, row)
    });
    importedRows.push(row);
  }

  logger.info({
    service: 'vendor-import',
    auditEvent: true,
    message: 'Vendor import completed',
    tenantId,
    actorUserId: session.userId,
    importedRows: importedRows.length
  });

  return importedRows.length;
};

export const buildVendorImportSampleCsv = () => buildCsvHeadersLine() + '\n';

export const parseVendorImportCsv = (fileBuffer: Buffer) => parseVendorImportCsvRows(fileBuffer);

export const previewVendorImportCsv = async (input: {
  tenantId: string;
  fileBuffer: Buffer;
}) => {
  const rawRows = parseVendorImportCsvRows(input.fileBuffer);
  if (rawRows.length === 0) {
    throw new ValidationError('CSV does not contain importable rows');
  }

  const { preparedRows, preview } = await resolveVendorImportRows(prisma, input.tenantId, rawRows);
  return {
    preparedRows,
    preview
  };
};

export const importVendorCsv = async (input: {
  tenantId: string;
  fileBuffer: Buffer;
  session: TenantScopedSession;
}) => {
  ensureVendorImportAccess(input.tenantId, input.session);

  return prisma.$transaction(async (tx) => {
    const rawRows = parseVendorImportCsvRows(input.fileBuffer);
    if (rawRows.length === 0) {
      throw new ValidationError('CSV does not contain importable rows');
    }

    const { preparedRows, preview } = await resolveVendorImportRows(tx, input.tenantId, rawRows);
    const importedRows = await applyPreparedVendorImport(tx, input.tenantId, input.session, preparedRows);

    return {
      ...preview,
      importedRows
    } satisfies VendorImportCommitResult;
  });
};

export const parseVendorImportPreview = async (input: {
  tenantId: string;
  fileBuffer: Buffer;
}) => previewVendorImportCsv(input);

export const vendorImportUtils = {
  buildVendorImportSampleCsv,
  parseVendorImportCsv,
  previewVendorImportCsv,
  importVendorCsv
};
