import { PrismaClient } from '@prisma/client';

const usage = `
Ensure every employee has employee_personal_details and employee_health_details rows.

This script is idempotent: it only creates missing related records and never
modifies existing detail rows.

Usage:
  node --env-file=.env scripts/backfill-employee-personal-health-details.mjs [--tenant-id TENANT_ID] [--apply]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it, the script is a dry run.
  --help        Show this help.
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
    const employees = await prisma.employee.findMany({
      where: tenantId ? { tenantId } : undefined,
      select: {
        id: true,
        tenantId: true,
        displayName: true,
        personalDetails: { select: { id: true } },
        healthDetails: { select: { id: true } }
      },
      orderBy: [{ tenantId: 'asc' }, { displayName: 'asc' }, { id: 'asc' }]
    });

    const summary = {
      employeesScanned: employees.length,
      personalCreated: 0,
      healthCreated: 0,
      existingPersonalSkipped: 0,
      existingHealthSkipped: 0
    };

    for (const employee of employees) {
      if (employee.personalDetails) {
        summary.existingPersonalSkipped += 1;
      } else {
        summary.personalCreated += 1;
        console.log(
          `[${apply ? 'apply' : 'dry-run'}] personal :: ${employee.displayName} (${employee.id})`
        );
        if (apply) {
          await prisma.employeePersonalDetails.create({
            data: {
              tenantId: employee.tenantId,
              employeeId: employee.id
            }
          });
        }
      }

      if (employee.healthDetails) {
        summary.existingHealthSkipped += 1;
      } else {
        summary.healthCreated += 1;
        console.log(
          `[${apply ? 'apply' : 'dry-run'}] health   :: ${employee.displayName} (${employee.id})`
        );
        if (apply) {
          await prisma.employeeHealthDetails.create({
            data: {
              tenantId: employee.tenantId,
              employeeId: employee.id
            }
          });
        }
      }
    }

    console.log('\nSummary');
    for (const [label, value] of Object.entries(summary)) {
      console.log(`  ${label}: ${value}`);
    }

    if (!apply) {
      console.log('\nDry run only. Re-run with --apply after reviewing the output.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
