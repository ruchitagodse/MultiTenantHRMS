import { PrismaClient } from '@prisma/client';

const usage = `
Add employee.jobTitleId schema support directly in the database.

What it does:
  - Adds the employees.job_title_id column when missing.
  - Adds the employees_job_title_id_fkey foreign key when missing.
  - Adds the employees_job_title_id_idx index when missing.
  - Skips steps that already exist so the script is safe to rerun.

Usage:
  node --env-file=.env scripts/add-employee-job-title-id.mjs [--apply]

Options:
  --apply       Persist changes. Without it the script runs as a dry-run report.
  --help        Show this help
`;

const parseArgs = (argv) => {
  const parsed = {
    apply: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];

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

const ensureColumn = async (prisma, apply) => {
  const rows = await prisma.$queryRaw`
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'employees'
      AND column_name = 'job_title_id'
    LIMIT 1
  `;

  if (rows.length > 0) {
    console.log('[skip] Column public.employees.job_title_id already exists');
    return false;
  }

  console.log(`[${apply ? 'apply' : 'dry-run'}] Add column public.employees.job_title_id`);
  if (apply) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "employees"
      ADD COLUMN "job_title_id" TEXT
    `);
  }

  return true;
};

const ensureForeignKey = async (prisma, apply) => {
  const rows = await prisma.$queryRaw`
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'employees'
      AND constraint_name = 'employees_job_title_id_fkey'
      AND constraint_type = 'FOREIGN KEY'
    LIMIT 1
  `;

  if (rows.length > 0) {
    console.log('[skip] Foreign key employees_job_title_id_fkey already exists');
    return false;
  }

  console.log(`[${apply ? 'apply' : 'dry-run'}] Add foreign key employees_job_title_id_fkey`);
  if (apply) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "employees"
      ADD CONSTRAINT "employees_job_title_id_fkey"
      FOREIGN KEY ("job_title_id") REFERENCES "job_titles"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE
    `);
  }

  return true;
};

const ensureIndex = async (prisma, apply) => {
  const rows = await prisma.$queryRaw`
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'employees'
      AND indexname = 'employees_job_title_id_idx'
    LIMIT 1
  `;

  if (rows.length > 0) {
    console.log('[skip] Index employees_job_title_id_idx already exists');
    return false;
  }

  console.log(`[${apply ? 'apply' : 'dry-run'}] Add index employees_job_title_id_idx`);
  if (apply) {
    await prisma.$executeRawUnsafe(`
      CREATE INDEX "employees_job_title_id_idx" ON "employees"("job_title_id")
    `);
  }

  return true;
};

const main = async () => {
  const { apply } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const columnChanged = await ensureColumn(prisma, apply);
    const foreignKeyChanged = await ensureForeignKey(prisma, apply);
    const indexChanged = await ensureIndex(prisma, apply);

    console.log('\nSummary');
    console.log(`  column ${apply ? 'added' : 'to add'}      : ${columnChanged ? 'yes' : 'no'}`);
    console.log(`  foreign key ${apply ? 'added' : 'to add'} : ${foreignKeyChanged ? 'yes' : 'no'}`);
    console.log(`  index ${apply ? 'added' : 'to add'}       : ${indexChanged ? 'yes' : 'no'}`);

    if (!apply) {
      console.log('\nDry-run only. Re-run with --apply to persist changes.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
