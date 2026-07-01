import { PrismaClient } from '@prisma/client';

const usage = `
Add leaveRequest.leaveTypeId schema support directly in the database.

What it does:
  - Adds the leave_requests.leave_type_id column when missing.
  - Adds the leave_requests_leave_type_id_fkey foreign key when missing.
  - Adds the leave_requests_leave_type_id_idx index when missing.
  - Skips steps that already exist so the script is safe to rerun.

Usage:
  node --env-file=.env scripts/add-leave-request-leave-type-id.mjs [--apply]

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
      AND table_name = 'leave_requests'
      AND column_name = 'leave_type_id'
    LIMIT 1
  `;

  if (rows.length > 0) {
    console.log('[skip] Column public.leave_requests.leave_type_id already exists');
    return false;
  }

  console.log(`[${apply ? 'apply' : 'dry-run'}] Add column public.leave_requests.leave_type_id`);
  if (apply) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "leave_requests"
      ADD COLUMN "leave_type_id" TEXT
    `);
  }

  return true;
};

const ensureForeignKey = async (prisma, apply) => {
  const rows = await prisma.$queryRaw`
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'leave_requests'
      AND constraint_name = 'leave_requests_leave_type_id_fkey'
      AND constraint_type = 'FOREIGN KEY'
    LIMIT 1
  `;

  if (rows.length > 0) {
    console.log('[skip] Foreign key leave_requests_leave_type_id_fkey already exists');
    return false;
  }

  console.log(`[${apply ? 'apply' : 'dry-run'}] Add foreign key leave_requests_leave_type_id_fkey`);
  if (apply) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "leave_requests"
      ADD CONSTRAINT "leave_requests_leave_type_id_fkey"
      FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id")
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
      AND tablename = 'leave_requests'
      AND indexname = 'leave_requests_leave_type_id_idx'
    LIMIT 1
  `;

  if (rows.length > 0) {
    console.log('[skip] Index leave_requests_leave_type_id_idx already exists');
    return false;
  }

  console.log(`[${apply ? 'apply' : 'dry-run'}] Add index leave_requests_leave_type_id_idx`);
  if (apply) {
    await prisma.$executeRawUnsafe(`
      CREATE INDEX "leave_requests_leave_type_id_idx" ON "leave_requests"("leave_type_id")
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
