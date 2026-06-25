import { HolidayType, PrismaClient } from '@prisma/client';

const usage = `
Backfill holiday.type values to compulsory.

What it does:
  - Finds holidays whose holidayType is not compulsory.
  - Updates them to compulsory.
  - Restricts to one tenant when --tenant-id is provided.

Usage:
  node --env-file=.env scripts/backfill-holiday-types.mjs [--tenant-id TENANT_ID] [--apply]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it the script runs as a dry-run report.
  --help        Show this help
`;

const parseArgs = (argv) => {
  const parsed = { tenantId: null, apply: false };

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
    }
  }

  return parsed;
};

const main = async () => {
  const { tenantId, apply } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const holidays = await prisma.holiday.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        holidayType: {
          not: HolidayType.compulsory
        }
      },
      select: {
        id: true,
        tenantId: true,
        name: true,
        holidayDate: true,
        holidayType: true
      },
      orderBy: [{ tenantId: 'asc' }, { holidayDate: 'asc' }, { name: 'asc' }]
    });

    let updated = 0;

    for (const holiday of holidays) {
      updated += 1;
      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${holiday.name} (${holiday.id}) ` +
          `${holiday.holidayType} -> compulsory`
      );

      if (apply) {
        await prisma.holiday.update({
          where: { id: holiday.id },
          data: {
            holidayType: HolidayType.compulsory
          }
        });
      }
    }

    console.log('\nSummary');
    console.log(`  holidays scanned  : ${holidays.length}`);
    console.log(`  rows ${apply ? 'updated' : 'to update'} : ${updated}`);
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
