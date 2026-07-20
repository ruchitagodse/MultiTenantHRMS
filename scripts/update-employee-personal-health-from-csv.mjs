import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_FILE_PATH = 'C:\\Users\\Admin\\Downloads\\employees (2).csv';

const usage = `
Update employee personal and health detail tables from a CSV export.

This script only writes to:
  - employee_personal_details
  - employee_health_details

Safety behavior:
  - dry-run by default
  - matches employees by CSV id first, then employee_code, then email
  - ignores blank CSV values so existing database values are not cleared
  - skips rows when identity checks do not match

Usage:
  node --env-file=.env scripts/update-employee-personal-health-from-csv.mjs [--file PATH]
  node --env-file=.env scripts/update-employee-personal-health-from-csv.mjs [--file PATH] [--tenant-id TENANT_ID] --apply

Options:
  --file       CSV path. Defaults to: ${DEFAULT_FILE_PATH}
  --tenant-id  Restrict updates to one tenant
  --apply      Persist changes. Without this flag the script only reports changes
  --help       Show this help
`;

const PERSONAL_FIELDS = [
  'dateOfBirth',
  'gender',
  'phone',
  'currentAddressStreetName',
  'currentAddressLandmark',
  'currentAddressCity',
  'currentAddressDistrict',
  'currentAddressState',
  'currentAddressPostalCode',
  'currentAddressCountry',
  'commuteAddressStreetName',
  'commuteAddressLandmark',
  'commuteAddressCity',
  'commuteAddressDistrict',
  'commuteAddressState',
  'commuteAddressPostalCode',
  'commuteAddressCountry',
  'commuteAddressSameAsCurrent',
  'parentGuardianName',
  'parentGuardianPhone',
  'parentGuardianDateOfBirth',
  'secondParentGuardianName',
  'secondParentGuardianPhone',
  'secondParentGuardianDateOfBirth',
  'maritalStatus',
  'spouseName',
  'spouseContactNumber',
  'spouseDateOfBirth',
  'marriageAnniversaryDate',
  'bloodGroup'
];

const HEALTH_FIELDS = [
  'medicalContactPersonName',
  'emergencyMedicalContactNumber',
  'medicalConditions',
  'allergies',
  'currentMedicationsOrSupplements',
  'pastSurgeriesOrProcedures',
  'mentalHealthHistory',
  'immunizationStatus',
  'tobaccoUse',
  'tobaccoFrequencyType',
  'alcoholUse',
  'alcoholFrequencyQuantity',
  'exerciseFrequency',
  'exerciseRoutineDetails',
  'wakeUpTime',
  'sleepTime',
  'medicalNotes'
];

const FIELD_TO_CSV = {
  id: 'id',
  employeeCode: 'employee_code',
  email: 'email',
  dateOfBirth: 'date_of_birth',
  gender: 'gender',
  phone: 'phone',
  currentAddressStreetName: 'current_address_street_name',
  currentAddressLandmark: 'current_address_landmark',
  currentAddressCity: 'current_address_city',
  currentAddressDistrict: 'current_address_district',
  currentAddressState: 'current_address_state',
  currentAddressPostalCode: 'current_address_postal_code',
  currentAddressCountry: 'current_address_country',
  commuteAddressStreetName: 'commute_address_street_name',
  commuteAddressLandmark: 'commute_address_landmark',
  commuteAddressCity: 'commute_address_city',
  commuteAddressDistrict: 'commute_address_district',
  commuteAddressState: 'commute_address_state',
  commuteAddressPostalCode: 'commute_address_postal_code',
  commuteAddressCountry: 'commute_address_country',
  commuteAddressSameAsCurrent: 'commute_address_same_as_current',
  parentGuardianName: 'parent_guardian_name',
  parentGuardianPhone: 'parent_guardian_phone',
  parentGuardianDateOfBirth: 'parent_guardian_date_of_birth',
  secondParentGuardianName: 'second_parent_guardian_name',
  secondParentGuardianPhone: 'second_parent_guardian_phone',
  secondParentGuardianDateOfBirth: 'second_parent_guardian_date_of_birth',
  maritalStatus: 'marital_status',
  spouseName: 'spouse_name',
  spouseContactNumber: 'spouse_contact_number',
  spouseDateOfBirth: 'spouse_date_of_birth',
  marriageAnniversaryDate: 'marriage_anniversary_date',
  bloodGroup: 'blood_group',
  medicalContactPersonName: 'medical_contact_person_name',
  emergencyMedicalContactNumber: 'emergency_medical_contact_number',
  medicalConditions: 'medical_conditions',
  allergies: 'allergies',
  currentMedicationsOrSupplements: 'current_medications_or_supplements',
  pastSurgeriesOrProcedures: 'past_surgeries_or_procedures',
  mentalHealthHistory: 'mental_health_history',
  immunizationStatus: 'immunization_status',
  tobaccoUse: 'tobacco_use',
  tobaccoFrequencyType: 'tobacco_frequency_type',
  alcoholUse: 'alcohol_use',
  alcoholFrequencyQuantity: 'alcohol_frequency_quantity',
  exerciseFrequency: 'exercise_frequency',
  exerciseRoutineDetails: 'exercise_routine_details',
  wakeUpTime: 'wake_up_time',
  sleepTime: 'sleep_time',
  medicalNotes: 'medical_notes'
};

const DATE_FIELDS = new Set([
  'dateOfBirth',
  'parentGuardianDateOfBirth',
  'secondParentGuardianDateOfBirth',
  'spouseDateOfBirth',
  'marriageAnniversaryDate'
]);

const BOOLEAN_FIELDS = new Set(['commuteAddressSameAsCurrent']);
const PHONE_LIKE_FIELDS = new Set([
  'phone',
  'parentGuardianPhone',
  'secondParentGuardianPhone',
  'spouseContactNumber',
  'emergencyMedicalContactNumber'
]);

const parseArgs = (argv) => {
  const parsed = {
    apply: false,
    filePath: DEFAULT_FILE_PATH,
    tenantId: null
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

const normalizeWhitespace = (value) =>
  String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeNullableString = (value) => {
  if (value == null) {
    return null;
  }

  const normalized = normalizeWhitespace(value);
  if (!normalized) {
    return null;
  }

  if (/^(na|n\/a|null|undefined|nil)$/i.test(normalized)) {
    return null;
  }

  return normalized;
};

const normalizeIdentifier = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  return normalized.replace(/^(-?\d+)\.0+$/, '$1');
};

const normalizeEmail = (value) => normalizeNullableString(value)?.toLowerCase() ?? null;

const parseBoolean = (value) => {
  const normalized = normalizeNullableString(value)?.toLowerCase();
  if (!normalized) {
    return null;
  }

  if (['true', '1', 'yes', 'y'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'n'].includes(normalized)) {
    return false;
  }

  return null;
};

const parseDate = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?)?$/.test(normalized)) {
    const isoDate = normalized.slice(0, 10);
    const parsed = new Date(`${isoDate}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }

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
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) {
    return [];
  }

  const headers = parseCsvLine(lines[0]);

  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row = {};

    for (let index = 0; index < headers.length; index += 1) {
      row[headers[index]] = cells[index] ?? '';
    }

    return row;
  });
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
  if (normalized === 'transgender') {
    return 'transgender';
  }
  if (
    normalized === 'prefer_not_to_say' ||
    normalized === 'prefer not to say'
  ) {
    return 'prefer_not_to_say';
  }

  return null;
};

const parseFieldValue = (field, rawValue) => {
  if (BOOLEAN_FIELDS.has(field)) {
    return parseBoolean(rawValue);
  }

  if (DATE_FIELDS.has(field)) {
    return parseDate(rawValue);
  }

  if (field === 'gender') {
    return mapGender(rawValue);
  }

  if (PHONE_LIKE_FIELDS.has(field)) {
    return normalizeIdentifier(rawValue);
  }

  return normalizeNullableString(rawValue);
};

const pickNonBlankFields = (row, fields, warnings, rowNumber) => {
  const data = {};

  for (const field of fields) {
    const csvColumn = FIELD_TO_CSV[field];
    const rawValue = row[csvColumn];
    const parsedValue = parseFieldValue(field, rawValue);

    if (DATE_FIELDS.has(field) && normalizeNullableString(rawValue) && parsedValue === null) {
      warnings.push(`Row ${rowNumber}: invalid date in ${csvColumn}; skipped.`);
      continue;
    }

    if (field === 'gender' && normalizeNullableString(rawValue) && parsedValue === null) {
      warnings.push(`Row ${rowNumber}: unsupported gender "${rawValue}"; skipped.`);
      continue;
    }

    if (BOOLEAN_FIELDS.has(field) && normalizeNullableString(rawValue) && parsedValue === null) {
      warnings.push(`Row ${rowNumber}: invalid boolean in ${csvColumn}; skipped.`);
      continue;
    }

    if (parsedValue !== null) {
      data[field] = parsedValue;
    }
  }

  return data;
};

const diffFields = (existing, incoming) => {
  const changes = {};

  for (const [field, nextValue] of Object.entries(incoming)) {
    const currentValue = existing?.[field] ?? null;
    const currentComparable =
      currentValue instanceof Date ? currentValue.toISOString() : currentValue;
    const nextComparable =
      nextValue instanceof Date ? nextValue.toISOString() : nextValue;

    if (currentComparable !== nextComparable) {
      changes[field] = nextValue;
    }
  }

  return changes;
};

const countKeys = (object) => Object.keys(object).length;

const findEmployee = async (prisma, row, tenantId) => {
  const id = normalizeIdentifier(row[FIELD_TO_CSV.id]);
  const employeeCode = normalizeIdentifier(row[FIELD_TO_CSV.employeeCode]);
  const email = normalizeEmail(row[FIELD_TO_CSV.email]);

  if (id) {
    const byId = await prisma.employee.findFirst({
      where: {
        id,
        ...(tenantId ? { tenantId } : {})
      },
      select: {
        id: true,
        tenantId: true,
        employeeCode: true,
        email: true,
        displayName: true
      }
    });
    if (byId) {
      return { employee: byId, matchedBy: 'id' };
    }
  }

  if (employeeCode) {
    const byCode = await prisma.employee.findFirst({
      where: {
        employeeCode: {
          equals: employeeCode,
          mode: 'insensitive'
        },
        ...(tenantId ? { tenantId } : {})
      },
      select: {
        id: true,
        tenantId: true,
        employeeCode: true,
        email: true,
        displayName: true
      }
    });
    if (byCode) {
      return { employee: byCode, matchedBy: 'employee_code' };
    }
  }

  if (email) {
    const byEmail = await prisma.employee.findFirst({
      where: {
        email: {
          equals: email,
          mode: 'insensitive'
        },
        ...(tenantId ? { tenantId } : {})
      },
      select: {
        id: true,
        tenantId: true,
        employeeCode: true,
        email: true,
        displayName: true
      }
    });
    if (byEmail) {
      return { employee: byEmail, matchedBy: 'email' };
    }
  }

  return { employee: null, matchedBy: null };
};

const identitiesMismatch = (employee, row) => {
  const csvId = normalizeIdentifier(row[FIELD_TO_CSV.id]);
  const csvCode = normalizeIdentifier(row[FIELD_TO_CSV.employeeCode]);
  const csvEmail = normalizeEmail(row[FIELD_TO_CSV.email]);

  if (csvId && employee.id !== csvId) {
    return `CSV id ${csvId} does not match employee id ${employee.id}`;
  }

  if (
    csvCode &&
    employee.employeeCode &&
    employee.employeeCode.toLowerCase() !== csvCode.toLowerCase()
  ) {
    return `CSV employee_code ${csvCode} does not match database employee_code ${employee.employeeCode}`;
  }

  if (
    csvEmail &&
    employee.email &&
    employee.email.toLowerCase() !== csvEmail
  ) {
    return `CSV email ${csvEmail} does not match database email ${employee.email}`;
  }

  return null;
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));

  if (!args.filePath) {
    console.error('Missing --file argument value.');
    console.error(usage.trim());
    process.exit(1);
  }

  const prisma = new PrismaClient();

  try {
    const absoluteFilePath = path.resolve(args.filePath);
    const csv = await fs.readFile(absoluteFilePath, 'utf8');
    const rows = parseCsvContent(csv);

    const warnings = [];
    const errors = [];
    const summary = {
      mode: args.apply ? 'apply' : 'dry-run',
      filePath: absoluteFilePath,
      tenantId: args.tenantId,
      rowsScanned: rows.length,
      rowsWithoutTargetData: 0,
      rowsSkippedUnmatched: 0,
      rowsSkippedIdentityMismatch: 0,
      personalRowsPlanned: 0,
      personalRowsApplied: 0,
      healthRowsPlanned: 0,
      healthRowsApplied: 0,
      personalFieldsChanged: 0,
      healthFieldsChanged: 0
    };

    for (let index = 0; index < rows.length; index += 1) {
      const rowNumber = index + 2;
      const row = rows[index];
      const personalInput = pickNonBlankFields(row, PERSONAL_FIELDS, warnings, rowNumber);
      const healthInput = pickNonBlankFields(row, HEALTH_FIELDS, warnings, rowNumber);

      if (countKeys(personalInput) === 0 && countKeys(healthInput) === 0) {
        summary.rowsWithoutTargetData += 1;
        continue;
      }

      const { employee, matchedBy } = await findEmployee(prisma, row, args.tenantId);

      if (!employee) {
        summary.rowsSkippedUnmatched += 1;
        errors.push(
          `Row ${rowNumber}: could not match employee using id/employee_code/email.`
        );
        continue;
      }

      const mismatch = identitiesMismatch(employee, row);
      if (mismatch) {
        summary.rowsSkippedIdentityMismatch += 1;
        errors.push(`Row ${rowNumber}: ${mismatch}.`);
        continue;
      }

      const [existingPersonal, existingHealth] = await Promise.all([
        countKeys(personalInput) > 0
          ? prisma.employeePersonalDetails.findUnique({
              where: { employeeId: employee.id }
            })
          : null,
        countKeys(healthInput) > 0
          ? prisma.employeeHealthDetails.findUnique({
              where: { employeeId: employee.id }
            })
          : null
      ]);

      const personalChanges = diffFields(existingPersonal, personalInput);
      const healthChanges = diffFields(existingHealth, healthInput);

      if (countKeys(personalChanges) > 0) {
        summary.personalRowsPlanned += 1;
        summary.personalFieldsChanged += countKeys(personalChanges);
      }

      if (countKeys(healthChanges) > 0) {
        summary.healthRowsPlanned += 1;
        summary.healthFieldsChanged += countKeys(healthChanges);
      }

      console.log(
        JSON.stringify(
          {
            rowNumber,
            employeeId: employee.id,
            displayName: employee.displayName,
            matchedBy,
            personalChanges: Object.keys(personalChanges),
            healthChanges: Object.keys(healthChanges)
          },
          null,
          2
        )
      );

      if (!args.apply) {
        continue;
      }

      if (countKeys(personalChanges) > 0) {
        await prisma.employeePersonalDetails.upsert({
          where: { employeeId: employee.id },
          update: personalChanges,
          create: {
            tenantId: employee.tenantId,
            employeeId: employee.id,
            ...personalInput
          }
        });
        summary.personalRowsApplied += 1;
      }

      if (countKeys(healthChanges) > 0) {
        await prisma.employeeHealthDetails.upsert({
          where: { employeeId: employee.id },
          update: healthChanges,
          create: {
            tenantId: employee.tenantId,
            employeeId: employee.id,
            ...healthInput
          }
        });
        summary.healthRowsApplied += 1;
      }
    }

    console.log(
      JSON.stringify(
        {
          summary,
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
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
