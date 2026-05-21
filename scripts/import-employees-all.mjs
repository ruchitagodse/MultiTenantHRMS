import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_FILE_PATH = 'C:\\Users\\Admin\\Downloads\\Book(Sheet1) (1).csv';
const DEFAULT_COUNTRY = 'India';
const DEFAULT_TIMEZONE = 'Asia/Calcutta';

const tenantRouting = new Map([
  ['ujustbe enterprise', 'cmp27nk7j0002uuggtprw8t5w'],
  ['ujustconnect', 'cmp27nk7j0002uuggtprw8t5w'],
  ['ujustcreate services pvt. ltd.', 'cmp27nk7j0002uuggtprw8t5w'],
  ['karuyaki solutions pvt. ltd.', 'cmp27ofpx0005uugg6acdg6ux']
]);

const fixedTenantIds = [...new Set([...tenantRouting.values()])];

const columns = [
  'email',
  'employeeNumber',
  'employeeName',
  'currentStatus',
  'joiningCompanyName',
  'panNumber',
  'aadhaarNumber',
  'gender',
  'joinDate',
  'plannedConfirmationDate',
  'oneYearCompletionDate',
  'resignationDate',
  'lastWorkingDay',
  'epsAccountNumber',
  'designation',
  'departmentName',
  'location',
  'workMode',
  'uanNumber',
  'bankName',
  'bankIfscCode',
  'bankAccountNumber',
  'standardWorkingDays',
  'experienceLetterSerialNumber',
  'relievingLetterSerialNumber',
  'dateOfBirth',
  'phone',
  'fullAndFinalSettlementDate',
  'oneYearSalaryRevisionDate',
  'actualConfirmationDate'
];

const usage = `
Usage:
  node --env-file=.env scripts/import-employees-all.mjs [--file PATH] [--dry-run]
  node --env-file=.env scripts/import-employees-all.mjs [--file PATH] --apply

Options:
  --file      CSV path. Defaults to: ${DEFAULT_FILE_PATH}
  --dry-run   Validate and print report only (default mode when --apply is not passed)
  --apply     Perform database writes
  --help      Show this help
`;

const parseArgs = (argv) => {
  const parsed = {
    filePath: DEFAULT_FILE_PATH,
    mode: 'dry-run'
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];

    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }

    if (current === '--file') {
      parsed.filePath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--apply') {
      parsed.mode = 'apply';
      continue;
    }

    if (current === '--dry-run') {
      parsed.mode = 'dry-run';
      continue;
    }
  }

  return parsed;
};

const normalizeWhitespace = (value) =>
  value
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeNullableString = (value) => {
  if (value == null) {
    return null;
  }

  const normalized = normalizeWhitespace(String(value));
  if (!normalized) {
    return null;
  }

  if (/^(na|n\/a|null|undefined|nil)$/i.test(normalized)) {
    return null;
  }

  return normalized;
};

const stripTrailingDecimal = (value) => {
  if (!value) {
    return value;
  }

  return value.replace(/^(-?\d+)\.0+$/, '$1');
};

const normalizeIdentifier = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }
  return stripTrailingDecimal(normalized);
};

const monthMap = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11
};

const parseDate = (value, warnings, field, rowNumber) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  const m = normalized.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = monthMap[m[2].toLowerCase()];
    const yearRaw = m[3];
    const year =
      yearRaw.length === 2
        ? Number(yearRaw) <= 69
          ? 2000 + Number(yearRaw)
          : 1900 + Number(yearRaw)
        : Number(yearRaw);

    if (month != null) {
      const parsed = new Date(Date.UTC(year, month, day));
      if (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month &&
        parsed.getUTCDate() === day
      ) {
        return parsed;
      }
    }
  }

  const fallback = new Date(normalized);
  if (!Number.isNaN(fallback.getTime())) {
    return fallback;
  }

  warnings.push(`Row ${rowNumber}: invalid date "${normalized}" in ${field}; stored as null.`);
  return null;
};

const parseCsvLine = (line) => {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
        continue;
      }

      inQuotes = !inQuotes;
      continue;
    }

    if (char === ',' && !inQuotes) {
      cells.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  cells.push(current);
  return cells;
};

const parseCsvContent = (content) => {
  const rawLines = content.split(/\r?\n/);
  const rows = [];

  for (const rawLine of rawLines) {
    if (!rawLine) {
      continue;
    }
    rows.push(parseCsvLine(rawLine));
  }

  return rows;
};

const toTitleCaseName = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  return normalized
    .split(' ')
    .map((part) => {
      if (!part) {
        return part;
      }
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(' ');
};

const splitName = (fullName) => {
  const normalized = normalizeNullableString(fullName);
  if (!normalized) {
    return {
      firstName: null,
      lastName: null,
      displayName: null
    };
  }

  const parts = normalized.split(' ').filter(Boolean);
  const firstName = toTitleCaseName(parts[0]);
  const lastName = parts.length > 1 ? toTitleCaseName(parts.slice(1).join(' ')) : null;
  const displayName = toTitleCaseName(normalized);

  return {
    firstName,
    lastName,
    displayName
  };
};

const mapGender = (value) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();
  if (!normalized) {
    return null;
  }

  if (normalized === 'male') {
    return 'male';
  }
  if (normalized === 'female') {
    return 'female';
  }
  if (normalized === 'other') {
    return 'other';
  }
  if (normalized === 'prefer_not_to_say') {
    return 'prefer_not_to_say';
  }

  return null;
};

const mapWorkMode = (value) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();
  if (!normalized) {
    return null;
  }

  if (normalized === 'wfh') {
    return 'wfh';
  }
  if (normalized === 'wfo') {
    return 'wfo';
  }
  if (normalized === 'hybrid') {
    return 'hybrid';
  }

  return null;
};

const mapEmploymentStatus = (value, warnings, rowNumber) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();

  if (!normalized) {
    warnings.push(
      `Row ${rowNumber}: empty current status; mapped to employmentStatus=inactive.`
    );
    return 'inactive';
  }

  if (normalized === 'active') {
    return 'active';
  }
  if (normalized === 'resigned') {
    return 'resigned';
  }
  if (normalized === 'terminated') {
    return 'terminated';
  }
  if (normalized === 'absconding') {
    return 'absconding';
  }
  if (normalized === 'transferred') {
    return 'inactive';
  }

  warnings.push(
    `Row ${rowNumber}: unknown current status "${normalized}"; mapped to employmentStatus=inactive.`
  );
  return 'inactive';
};

const toRouteKey = (value) => normalizeNullableString(value)?.toLowerCase() ?? '';

const buildRecordFromRow = (row, rowNumber, warnings, errors) => {
  const mapped = {};
  for (let index = 0; index < columns.length; index += 1) {
    mapped[columns[index]] = row[index] ?? '';
  }

  const trailing = row.slice(columns.length).map((value) => normalizeNullableString(value));
  if (trailing.some(Boolean)) {
    warnings.push(`Row ${rowNumber}: extra trailing columns detected and ignored.`);
  }

  const routingKey = toRouteKey(mapped.joiningCompanyName);
  const tenantId = tenantRouting.get(routingKey) ?? null;
  if (!tenantId) {
    errors.push(
      `Row ${rowNumber}: unsupported company "${normalizeNullableString(
        mapped.joiningCompanyName
      ) ?? ''}".`
    );
  }

  const email = normalizeNullableString(mapped.email)?.toLowerCase() ?? null;
  const employeeCode = normalizeIdentifier(mapped.employeeNumber)?.toUpperCase() ?? null;
  const { firstName, lastName, displayName } = splitName(mapped.employeeName);
  const departmentName = normalizeNullableString(mapped.departmentName);
  const designation = normalizeNullableString(mapped.designation);
  const location = normalizeNullableString(mapped.location);

  if (!email) {
    errors.push(`Row ${rowNumber}: missing Email.`);
  }

  if (!displayName) {
    errors.push(`Row ${rowNumber}: missing Employee Name.`);
  }

  if (!employeeCode && !email) {
    errors.push(`Row ${rowNumber}: missing identity key (employee code/email).`);
  }

  const standardWorkingDaysRaw = normalizeNullableString(mapped.standardWorkingDays);
  let standardWorkingDays = null;
  if (standardWorkingDaysRaw) {
    const parsed = Number(stripTrailingDecimal(standardWorkingDaysRaw));
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 31) {
      standardWorkingDays = parsed;
    } else {
      warnings.push(
        `Row ${rowNumber}: invalid Standard Working days "${standardWorkingDaysRaw}"; stored as null.`
      );
    }
  }

  const gender = mapGender(mapped.gender);
  if (normalizeNullableString(mapped.gender) && !gender) {
    warnings.push(`Row ${rowNumber}: unsupported gender "${mapped.gender}", stored as null.`);
  }

  const workMode = mapWorkMode(mapped.workMode);
  if (normalizeNullableString(mapped.workMode) && !workMode) {
    warnings.push(`Row ${rowNumber}: unsupported work mode "${mapped.workMode}", stored as null.`);
  }

  return {
    rowNumber,
    tenantId,
    rawCompanyName: normalizeNullableString(mapped.joiningCompanyName),
    employee: {
      employeeCode,
      firstName,
      lastName,
      displayName,
      email,
      dateOfBirth: parseDate(mapped.dateOfBirth, warnings, 'Date of Birth', rowNumber),
      gender,
      joiningCompanyName: normalizeNullableString(mapped.joiningCompanyName),
      designation,
      employeeStatus: 'active',
      employmentStatus: mapEmploymentStatus(mapped.currentStatus, warnings, rowNumber),
      joinDate: parseDate(mapped.joinDate, warnings, 'DOJ', rowNumber),
      workMode,
      standardWorkingDays,
      plannedConfirmationDate: parseDate(
        mapped.plannedConfirmationDate,
        warnings,
        'Planned Date of Confirmation',
        rowNumber
      ),
      actualConfirmationDate: parseDate(
        mapped.actualConfirmationDate,
        warnings,
        'Actual Date of Confirmation',
        rowNumber
      ),
      oneYearCompletionDate: parseDate(
        mapped.oneYearCompletionDate,
        warnings,
        'Planned 1-Year Completion date',
        rowNumber
      ),
      oneYearSalaryRevisionDate: parseDate(
        mapped.oneYearSalaryRevisionDate,
        warnings,
        '1-Year Salary Revision Date',
        rowNumber
      ),
      office: location,
      lineManagerName: null,
      managerEmployeeId: null,
      phone: normalizeIdentifier(mapped.phone),
      timezone: null,
      address: null
    },
    statutoryDetails: {
      panNumber: normalizeNullableString(mapped.panNumber),
      aadhaarNumber: normalizeIdentifier(mapped.aadhaarNumber),
      uanNumber: normalizeIdentifier(mapped.uanNumber),
      epsAccountNumber: normalizeNullableString(mapped.epsAccountNumber)
    },
    bankDetails: {
      bankName: normalizeNullableString(mapped.bankName),
      bankIfscCode: normalizeNullableString(mapped.bankIfscCode),
      bankAccountNumber: normalizeIdentifier(mapped.bankAccountNumber)
    },
    exitDetails: {
      resignationDate: parseDate(mapped.resignationDate, warnings, 'Resignation Date', rowNumber),
      lastWorkingDay: parseDate(mapped.lastWorkingDay, warnings, 'Last working day', rowNumber),
      fullAndFinalSettlementDate: parseDate(
        mapped.fullAndFinalSettlementDate,
        warnings,
        'F&F Settlement Date',
        rowNumber
      ),
      experienceLetterSerialNumber: normalizeNullableString(
        mapped.experienceLetterSerialNumber
      ),
      relievingLetterSerialNumber: normalizeNullableString(mapped.relievingLetterSerialNumber)
    },
    references: {
      departmentName,
      officeName: location,
      jobTitle: designation
    }
  };
};

const hasAnyNonNull = (obj) => Object.values(obj).some((value) => value != null);

const ensureRequiredTenants = async (prisma) => {
  const tenants = await prisma.tenant.findMany({
    where: {
      id: {
        in: fixedTenantIds
      }
    },
    select: {
      id: true,
      name: true
    }
  });

  const found = new Set(tenants.map((tenant) => tenant.id));
  const missing = fixedTenantIds.filter((id) => !found.has(id));

  if (missing.length > 0) {
    throw new Error(`Missing fixed tenant IDs in database: ${missing.join(', ')}`);
  }

  return tenants;
};

const upsertDepartments = async (prisma, records, counters) => {
  const cache = new Map();

  for (const record of records) {
    const name = record.references.departmentName;
    if (!name || !record.tenantId) {
      continue;
    }

    const key = `${record.tenantId}::${name.toLowerCase()}`;
    if (cache.has(key)) {
      continue;
    }

    const existing = await prisma.department.findFirst({
      where: {
        tenantId: record.tenantId,
        name: {
          equals: name,
          mode: 'insensitive'
        }
      },
      select: {
        id: true
      }
    });

    if (existing) {
      cache.set(key, existing.id);
      counters.departmentReused += 1;
      continue;
    }

    const created = await prisma.department.create({
      data: {
        tenantId: record.tenantId,
        name,
        timezone: DEFAULT_TIMEZONE
      },
      select: {
        id: true
      }
    });
    cache.set(key, created.id);
    counters.departmentCreated += 1;
  }

  return cache;
};

const upsertOffices = async (prisma, records, counters) => {
  const cache = new Map();

  for (const record of records) {
    const name = record.references.officeName;
    if (!name || !record.tenantId) {
      continue;
    }

    const key = `${record.tenantId}::${name.toLowerCase()}`;
    if (cache.has(key)) {
      continue;
    }

    const existing = await prisma.office.findFirst({
      where: {
        tenantId: record.tenantId,
        name: {
          equals: name,
          mode: 'insensitive'
        }
      },
      select: {
        id: true
      }
    });

    if (existing) {
      cache.set(key, existing.id);
      counters.officeReused += 1;
      continue;
    }

    const created = await prisma.office.create({
      data: {
        tenantId: record.tenantId,
        name,
        country: DEFAULT_COUNTRY,
        timezone: DEFAULT_TIMEZONE
      },
      select: {
        id: true
      }
    });
    cache.set(key, created.id);
    counters.officeCreated += 1;
  }

  return cache;
};

const upsertJobTitles = async (prisma, records, counters) => {
  const cache = new Set();

  for (const record of records) {
    const title = record.references.jobTitle;
    if (!title || !record.tenantId) {
      continue;
    }

    const key = `${record.tenantId}::${title.toLowerCase()}`;
    if (cache.has(key)) {
      continue;
    }

    const existing = await prisma.jobTitle.findFirst({
      where: {
        tenantId: record.tenantId,
        title: {
          equals: title,
          mode: 'insensitive'
        }
      },
      select: {
        id: true
      }
    });

    if (existing) {
      cache.add(key);
      counters.jobTitleReused += 1;
      continue;
    }

    await prisma.jobTitle.create({
      data: {
        tenantId: record.tenantId,
        title
      }
    });
    cache.add(key);
    counters.jobTitleCreated += 1;
  }
};

const syncStatutoryDetails = async (prisma, tenantId, employeeId, details) => {
  if (!hasAnyNonNull(details)) {
    await prisma.employeeStatutoryDetails.deleteMany({
      where: {
        employeeId
      }
    });
    return 'deleted';
  }

  await prisma.employeeStatutoryDetails.upsert({
    where: {
      employeeId
    },
    update: details,
    create: {
      tenantId,
      employeeId,
      ...details
    }
  });
  return 'upserted';
};

const syncBankDetails = async (prisma, tenantId, employeeId, details) => {
  if (!hasAnyNonNull(details)) {
    await prisma.employeeBankDetails.deleteMany({
      where: {
        employeeId
      }
    });
    return 'deleted';
  }

  await prisma.employeeBankDetails.upsert({
    where: {
      employeeId
    },
    update: details,
    create: {
      tenantId,
      employeeId,
      ...details
    }
  });
  return 'upserted';
};

const syncExitDetails = async (prisma, tenantId, employeeId, details) => {
  if (!hasAnyNonNull(details)) {
    await prisma.employeeExitDetails.deleteMany({
      where: {
        employeeId
      }
    });
    return 'deleted';
  }

  await prisma.employeeExitDetails.upsert({
    where: {
      employeeId
    },
    update: details,
    create: {
      tenantId,
      employeeId,
      ...details
    }
  });
  return 'upserted';
};

const upsertEmployee = async (prisma, record, departmentMap) => {
  const departmentKey =
    record.references.departmentName && record.tenantId
      ? `${record.tenantId}::${record.references.departmentName.toLowerCase()}`
      : null;
  const departmentId = departmentKey ? departmentMap.get(departmentKey) ?? null : null;

  const employeeData = {
    tenantId: record.tenantId,
    membershipId: null,
    departmentId,
    accessRole: null,
    allowPasswordLogin: false,
    allowGoogleLogin: false,
    allowMicrosoftLogin: false,
    firstName: record.employee.firstName,
    lastName: record.employee.lastName,
    employeeCode: record.employee.employeeCode,
    displayName: record.employee.displayName,
    email: record.employee.email,
    dateOfBirth: record.employee.dateOfBirth,
    gender: record.employee.gender,
    joiningCompanyName: record.employee.joiningCompanyName,
    designation: record.employee.designation,
    employeeStatus: record.employee.employeeStatus,
    employmentStatus: record.employee.employmentStatus,
    joinDate: record.employee.joinDate,
    workMode: record.employee.workMode,
    standardWorkingDays: record.employee.standardWorkingDays,
    plannedConfirmationDate: record.employee.plannedConfirmationDate,
    actualConfirmationDate: record.employee.actualConfirmationDate,
    oneYearCompletionDate: record.employee.oneYearCompletionDate,
    oneYearSalaryRevisionDate: record.employee.oneYearSalaryRevisionDate,
    office: record.employee.office,
    lineManagerName: record.employee.lineManagerName,
    managerEmployeeId: record.employee.managerEmployeeId,
    phone: record.employee.phone,
    timezone: record.employee.timezone,
    address: record.employee.address
  };

  let existing = null;

  if (record.employee.employeeCode) {
    existing = await prisma.employee.findFirst({
      where: {
        tenantId: record.tenantId,
        employeeCode: {
          equals: record.employee.employeeCode,
          mode: 'insensitive'
        }
      },
      select: {
        id: true
      }
    });
  }

  if (!existing) {
    existing = await prisma.employee.findFirst({
      where: {
        tenantId: record.tenantId,
        email: {
          equals: record.employee.email,
          mode: 'insensitive'
        }
      },
      select: {
        id: true
      }
    });
  }

  if (existing) {
    const employee = await prisma.employee.update({
      where: {
        id: existing.id
      },
      data: employeeData,
      select: {
        id: true
      }
    });
    return {
      id: employee.id,
      action: 'updated'
    };
  }

  const employee = await prisma.employee.create({
    data: employeeData,
    select: {
      id: true
    }
  });
  return {
    id: employee.id,
    action: 'created'
  };
};

const args = parseArgs(process.argv.slice(2));

if (!args.filePath) {
  console.error('Missing --file argument value.');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const absoluteFilePath = path.resolve(args.filePath);
  const csv = await fs.readFile(absoluteFilePath, 'latin1');
  const rows = parseCsvContent(csv);

  const warnings = [];
  const errors = [];
  const records = rows.map((row, index) =>
    buildRecordFromRow(row, index + 1, warnings, errors)
  );

  const validRecords = records.filter((record) => {
    const rowErrors = errors.filter((item) => item.startsWith(`Row ${record.rowNumber}:`));
    return rowErrors.length === 0;
  });

  const tenantCounts = {};
  const statusCounts = {};
  for (const record of validRecords) {
    if (!record.tenantId) {
      continue;
    }
    tenantCounts[record.tenantId] = (tenantCounts[record.tenantId] ?? 0) + 1;
    const status = record.employee.employmentStatus;
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }

  const summary = {
    mode: args.mode,
    filePath: absoluteFilePath,
    totalRows: rows.length,
    validRows: validRecords.length,
    rejectedRows: rows.length - validRecords.length,
    warningsCount: warnings.length,
    errorsCount: errors.length,
    tenantCounts,
    statusCounts
  };

  const missingTenantError = await (async () => {
    try {
      await ensureRequiredTenants(prisma);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Unknown tenant validation error';
    }
  })();

  if (missingTenantError) {
    errors.push(missingTenantError);
  }

  const writeCounters = {
    departmentCreated: 0,
    departmentReused: 0,
    officeCreated: 0,
    officeReused: 0,
    jobTitleCreated: 0,
    jobTitleReused: 0,
    employeesCreated: 0,
    employeesUpdated: 0,
    statutoryUpserted: 0,
    statutoryDeleted: 0,
    bankUpserted: 0,
    bankDeleted: 0,
    exitUpserted: 0,
    exitDeleted: 0
  };

  if (args.mode === 'apply' && errors.length === 0) {
    const departmentMap = await upsertDepartments(prisma, validRecords, writeCounters);
    await upsertOffices(prisma, validRecords, writeCounters);
    await upsertJobTitles(prisma, validRecords, writeCounters);

    for (const record of validRecords) {
      const upserted = await upsertEmployee(prisma, record, departmentMap);
      if (upserted.action === 'created') {
        writeCounters.employeesCreated += 1;
      } else {
        writeCounters.employeesUpdated += 1;
      }

      const statutoryAction = await syncStatutoryDetails(
        prisma,
        record.tenantId,
        upserted.id,
        record.statutoryDetails
      );
      if (statutoryAction === 'upserted') {
        writeCounters.statutoryUpserted += 1;
      } else {
        writeCounters.statutoryDeleted += 1;
      }

      const bankAction = await syncBankDetails(
        prisma,
        record.tenantId,
        upserted.id,
        record.bankDetails
      );
      if (bankAction === 'upserted') {
        writeCounters.bankUpserted += 1;
      } else {
        writeCounters.bankDeleted += 1;
      }

      const exitAction = await syncExitDetails(
        prisma,
        record.tenantId,
        upserted.id,
        record.exitDetails
      );
      if (exitAction === 'upserted') {
        writeCounters.exitUpserted += 1;
      } else {
        writeCounters.exitDeleted += 1;
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        summary,
        writeCounters,
        warnings,
        errors
      },
      null,
      2
    )
  );

  if (errors.length > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown import error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
