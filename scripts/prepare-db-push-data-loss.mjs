import { PrismaClient } from '@prisma/client';

const usage = `
Prepare local data before running prisma db push when the schema moved employee
personal/health fields out of employees.

What it does:
  - Creates employee_personal_details and employee_health_details if missing.
  - Copies legacy employees.* personal/health columns into those detail tables.
  - Updates legacy holidays with holiday_type = 'optional' to 'compulsory'.
  - Reports duplicate employee_asset_events idempotency keys that would block the
    new unique constraint.

Usage:
  node --env-file=.env scripts/prepare-db-push-data-loss.mjs [--apply]

Options:
  --apply   Persist changes. Without it, the script runs a dry-run report.
  --help    Show this help.
`;

const parseArgs = (argv) => {
  const parsed = { apply: false };

  for (const current of argv) {
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }

    if (current === '--apply') {
      parsed.apply = true;
    }
  }

  return parsed;
};

const prisma = new PrismaClient();

const personalColumns = [
  ['date_of_birth', 'date_of_birth'],
  ['gender', 'gender'],
  ['phone', 'phone'],
  ['current_address_street_name', 'current_address_street_name'],
  ['current_address_landmark', 'current_address_landmark'],
  ['current_address_city', 'current_address_city'],
  ['current_address_district', 'current_address_district'],
  ['current_address_state', 'current_address_state'],
  ['current_address_postal_code', 'current_address_postal_code'],
  ['current_address_country', 'current_address_country'],
  ['commute_address_street_name', 'commute_address_street_name'],
  ['commute_address_landmark', 'commute_address_landmark'],
  ['commute_address_city', 'commute_address_city'],
  ['commute_address_district', 'commute_address_district'],
  ['commute_address_state', 'commute_address_state'],
  ['commute_address_postal_code', 'commute_address_postal_code'],
  ['commute_address_country', 'commute_address_country'],
  ['commute_address_same_as_current', 'commute_address_same_as_current'],
  ['parent_guardian_name', 'parent_guardian_name'],
  ['parent_guardian_phone', 'parent_guardian_phone'],
  ['parent_guardian_date_of_birth', 'parent_guardian_date_of_birth'],
  ['second_parent_guardian_name', 'second_parent_guardian_name'],
  ['second_parent_guardian_phone', 'second_parent_guardian_phone'],
  ['second_parent_guardian_date_of_birth', 'second_parent_guardian_date_of_birth'],
  ['marital_status', 'marital_status'],
  ['spouse_name', 'spouse_name'],
  ['spouse_contact_number', 'spouse_contact_number'],
  ['spouse_date_of_birth', 'spouse_date_of_birth'],
  ['marriage_anniversary_date', 'marriage_anniversary_date'],
  ['professional_references', 'professional_references'],
  ['blood_group', 'blood_group']
];

const healthColumns = [
  ['medical_contact_person_name', 'medical_contact_person_name'],
  ['emergency_medical_contact_number', 'emergency_medical_contact_number'],
  ['medical_conditions', 'medical_conditions'],
  ['allergies', 'allergies'],
  ['current_medications_or_supplements', 'current_medications_or_supplements'],
  ['past_surgeries_or_procedures', 'past_surgeries_or_procedures'],
  ['mental_health_history', 'mental_health_history'],
  ['immunization_status', 'immunization_status'],
  ['tobacco_use', 'tobacco_use'],
  ['tobacco_frequency_type', 'tobacco_frequency_type'],
  ['alcohol_use', 'alcohol_use'],
  ['alcohol_frequency_quantity', 'alcohol_frequency_quantity'],
  ['exercise_frequency', 'exercise_frequency'],
  ['exercise_routine_details', 'exercise_routine_details'],
  ['wake_up_time', 'wake_up_time'],
  ['sleep_time', 'sleep_time'],
  ['medical_notes', 'medical_notes']
];

const quoteIdent = (value) => `"${value.replaceAll('"', '""')}"`;

const tableExists = async (tableName) => {
  const rows = await prisma.$queryRawUnsafe(
    `
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = $1
      LIMIT 1
    `,
    tableName
  );

  return rows.length > 0;
};

const existingColumns = async (tableName) => {
  const rows = await prisma.$queryRawUnsafe(
    `
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = $1
    `,
    tableName
  );

  return new Set(rows.map((row) => row.column_name));
};

const createDetailTables = async ({ apply }) => {
  const personalExists = await tableExists('employee_personal_details');
  const healthExists = await tableExists('employee_health_details');

  if (!personalExists) {
    console.log(`[${apply ? 'apply' : 'dry-run'}] create employee_personal_details`);
    if (apply) {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE "employee_personal_details" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "tenant_id" TEXT NOT NULL,
          "employee_id" TEXT NOT NULL UNIQUE,
          "date_of_birth" TIMESTAMP(3),
          "gender" "EmployeeGender",
          "phone" TEXT,
          "current_address_street_name" TEXT,
          "current_address_landmark" TEXT,
          "current_address_city" TEXT,
          "current_address_district" TEXT,
          "current_address_state" TEXT,
          "current_address_postal_code" TEXT,
          "current_address_country" TEXT,
          "commute_address_street_name" TEXT,
          "commute_address_landmark" TEXT,
          "commute_address_city" TEXT,
          "commute_address_district" TEXT,
          "commute_address_state" TEXT,
          "commute_address_postal_code" TEXT,
          "commute_address_country" TEXT,
          "commute_address_same_as_current" BOOLEAN NOT NULL DEFAULT true,
          "parent_guardian_name" TEXT,
          "parent_guardian_phone" TEXT,
          "parent_guardian_date_of_birth" TIMESTAMP(3),
          "second_parent_guardian_name" TEXT,
          "second_parent_guardian_phone" TEXT,
          "second_parent_guardian_date_of_birth" TIMESTAMP(3),
          "marital_status" TEXT,
          "spouse_name" TEXT,
          "spouse_contact_number" TEXT,
          "spouse_date_of_birth" TIMESTAMP(3),
          "marriage_anniversary_date" TIMESTAMP(3),
          "professional_references" JSONB,
          "blood_group" TEXT,
          "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await prisma.$executeRawUnsafe(
        `CREATE INDEX "employee_personal_details_tenant_id_idx" ON "employee_personal_details"("tenant_id")`
      );
    }
  }

  if (!healthExists) {
    console.log(`[${apply ? 'apply' : 'dry-run'}] create employee_health_details`);
    if (apply) {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE "employee_health_details" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "tenant_id" TEXT NOT NULL,
          "employee_id" TEXT NOT NULL UNIQUE,
          "medical_contact_person_name" TEXT,
          "emergency_medical_contact_number" TEXT,
          "medical_conditions" TEXT,
          "allergies" TEXT,
          "current_medications_or_supplements" TEXT,
          "past_surgeries_or_procedures" TEXT,
          "mental_health_history" TEXT,
          "immunization_status" TEXT,
          "tobacco_use" TEXT,
          "tobacco_frequency_type" TEXT,
          "alcohol_use" TEXT,
          "alcohol_frequency_quantity" TEXT,
          "exercise_frequency" TEXT,
          "exercise_routine_details" TEXT,
          "wake_up_time" TEXT,
          "sleep_time" TEXT,
          "medical_notes" TEXT,
          "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await prisma.$executeRawUnsafe(
        `CREATE INDEX "employee_health_details_tenant_id_idx" ON "employee_health_details"("tenant_id")`
      );
    }
  }
};

const countLegacyRows = async (columns) => {
  const employeeColumns = await existingColumns('employees');
  const available = columns.filter(([source]) => employeeColumns.has(source));

  if (available.length === 0) {
    return { available, rowsWithData: 0 };
  }

  const predicates = available.map(([source]) => `${quoteIdent(source)} IS NOT NULL`).join(' OR ');
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS count FROM "employees" WHERE ${predicates}`
  );

  return { available, rowsWithData: rows[0]?.count ?? 0 };
};

const copyLegacyColumns = async ({ apply, targetTable, idPrefix, columns }) => {
  const { available, rowsWithData } = await countLegacyRows(columns);
  console.log(`  ${targetTable}: ${rowsWithData} employees have legacy values to copy`);

  if (!apply || available.length === 0 || rowsWithData === 0) {
    return rowsWithData;
  }

  const sourceColumns = ['tenant_id', 'id', ...available.map(([source]) => source)];
  const targetColumns = ['id', 'tenant_id', 'employee_id', ...available.map(([, target]) => target)];
  const updateColumns = available.map(([, target]) => target);
  const sourceSelect = [
    `'${idPrefix}_' || e."id"`,
    ...sourceColumns.map((column) => `e.${quoteIdent(column)}`)
  ];
  const setClause = updateColumns
    .map((column) => `${quoteIdent(column)} = COALESCE(${quoteIdent(targetTable)}.${quoteIdent(column)}, EXCLUDED.${quoteIdent(column)})`)
    .concat('"updated_at" = CURRENT_TIMESTAMP')
    .join(', ');

  const result = await prisma.$executeRawUnsafe(
    `
      INSERT INTO ${quoteIdent(targetTable)} (${targetColumns.map(quoteIdent).join(', ')})
      SELECT ${sourceSelect.join(', ')}
      FROM "employees" e
      WHERE ${available.map(([source]) => `e.${quoteIdent(source)} IS NOT NULL`).join(' OR ')}
      ON CONFLICT ("employee_id")
      DO UPDATE SET ${setClause}
    `
  );

  return result;
};

const normalizeHolidayTypes = async ({ apply }) => {
  const holidayColumns = await existingColumns('holidays');
  if (!holidayColumns.has('holiday_type')) {
    console.log('  holidays.holiday_type not found; skipping HolidayType cleanup');
    return;
  }

  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS count FROM "holidays" WHERE "holiday_type"::text = 'optional'`
  );
  const count = rows[0]?.count ?? 0;
  console.log(`  holidays optional -> compulsory: ${count}`);

  if (apply && count > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE "holidays" SET "holiday_type" = 'compulsory' WHERE "holiday_type"::text = 'optional'`
    );
  }
};

const reportDuplicateAssetEventKeys = async () => {
  const table = 'employee_asset_events';
  if (!(await tableExists(table))) {
    console.log('  employee_asset_events not found; skipping idempotency duplicate check');
    return;
  }

  const columns = await existingColumns(table);
  if (!columns.has('idempotency_key')) {
    console.log('  employee_asset_events.idempotency_key not found; skipping duplicate check');
    return;
  }

  const duplicates = await prisma.$queryRawUnsafe(`
    SELECT "tenant_id", "idempotency_key", COUNT(*)::int AS count
    FROM "employee_asset_events"
    WHERE "idempotency_key" IS NOT NULL
    GROUP BY "tenant_id", "idempotency_key"
    HAVING COUNT(*) > 1
    ORDER BY count DESC, "tenant_id", "idempotency_key"
  `);

  console.log(`  duplicate employee_asset_events idempotency keys: ${duplicates.length}`);
  for (const duplicate of duplicates.slice(0, 20)) {
    console.log(
      `    tenant=${duplicate.tenant_id} key=${duplicate.idempotency_key} count=${duplicate.count}`
    );
  }
};

const main = async () => {
  const { apply } = parseArgs(process.argv.slice(2));
  console.log(`Mode: ${apply ? 'apply' : 'dry-run'}\n`);

  await createDetailTables({ apply });

  console.log('\nLegacy employee data');
  const personalCopied = await copyLegacyColumns({
    apply,
    targetTable: 'employee_personal_details',
    idPrefix: 'epd',
    columns: personalColumns
  });
  const healthCopied = await copyLegacyColumns({
    apply,
    targetTable: 'employee_health_details',
    idPrefix: 'ehd',
    columns: healthColumns
  });

  console.log('\nHoliday enum cleanup');
  await normalizeHolidayTypes({ apply });

  console.log('\nAsset idempotency check');
  await reportDuplicateAssetEventKeys();

  console.log('\nSummary');
  console.log(`  personal rows ${apply ? 'upserted' : 'to upsert'}: ${personalCopied}`);
  console.log(`  health rows ${apply ? 'upserted' : 'to upsert'}: ${healthCopied}`);

  if (!apply) {
    console.log('\nDry-run only. Re-run with --apply after reviewing the output.');
  }
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
