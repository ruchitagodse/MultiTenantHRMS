import { PrismaClient } from '@prisma/client';

const usage = `
Backfill employee.status values from the legacy exit-tab status field.

What it does:
  - Uses employmentStatus whenever it is not active.
  - Keeps employeeStatus only when employmentStatus is active and employeeStatus is active or probation.
  - Falls back to active for legacy rows that no longer match the merged rule.
  - Leaves employmentStatus untouched so legacy consumers keep working.

Usage:
  node --env-file=.env scripts/backfill-employee-status.mjs [--tenant-id TENANT_ID] [--apply]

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

const resolveTargetEmployeeStatus = (employee) => {
  if (employee.employmentStatus !== 'active') {
    return employee.employmentStatus;
  }

  if (employee.employeeStatus === 'active' || employee.employeeStatus === 'probation') {
    return employee.employeeStatus;
  }

  return 'active';
};

const main = async () => {
  const { tenantId, apply } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const employees = await prisma.employee.findMany({
      where: {
        ...(tenantId ? { tenantId } : {})
      },
      select: {
        id: true,
        tenantId: true,
        displayName: true,
        employeeStatus: true,
        employmentStatus: true
      },
      orderBy: [{ tenantId: 'asc' }, { displayName: 'asc' }]
    });

    let changed = 0;
    let unchanged = 0;

    for (const employee of employees) {
      const nextEmployeeStatus = resolveTargetEmployeeStatus(employee);
      const shouldUpdate = nextEmployeeStatus !== employee.employeeStatus;

      if (!shouldUpdate) {
        unchanged += 1;
        continue;
      }

      changed += 1;
      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${employee.displayName} (${employee.id}) ` +
          `${employee.employeeStatus} -> ${nextEmployeeStatus}`
      );

      if (apply) {
        await prisma.employee.update({
          where: { id: employee.id },
          data: {
            employeeStatus: nextEmployeeStatus
          }
        });
      }
    }

    console.log('\nSummary');
    console.log(`  employees scanned : ${employees.length}`);
    console.log(`  rows ${apply ? 'updated' : 'to update'} : ${changed}`);
    console.log(`  rows unchanged    : ${unchanged}`);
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
