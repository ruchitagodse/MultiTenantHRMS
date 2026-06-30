import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_REPORT_PATH = 'data/employee-office-backfill.report.json';

const usage = `
Backfill employee.officeId from legacy employee.office text values.

What it does:
  - Scans employees with office text and a missing officeId.
  - Matches by tenantId + normalized office name using case-insensitive exact comparison.
  - Updates officeId only when exactly one office matches.
  - Skips unmatched and ambiguous rows and writes them into a report.
  - Leaves employee.office text untouched for backward compatibility.

Usage:
  node --env-file=.env scripts/backfill-employee-office-id.mjs [--tenant-id TENANT_ID] [--apply] [--report PATH]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it the script runs as a dry-run report.
  --report      Write a JSON report file (default: ${DEFAULT_REPORT_PATH})
  --help        Show this help
`;

const parseArgs = (argv) => {
  const parsed = {
    tenantId: null,
    apply: false,
    reportPath: DEFAULT_REPORT_PATH
  };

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
      continue;
    }

    if (current === '--report') {
      parsed.reportPath = argv[index + 1] ?? DEFAULT_REPORT_PATH;
      index += 1;
    }
  }

  return parsed;
};

const normalizeOfficeName = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const main = async () => {
  const { tenantId, apply, reportPath } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const tenants = tenantId
      ? await prisma.tenant.findMany({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true }
        })
      : await prisma.tenant.findMany({
          select: { id: true, name: true, slug: true },
          orderBy: { name: 'asc' }
        });

    if (tenantId && tenants.length === 0) {
      throw new Error(`Tenant not found: ${tenantId}`);
    }

    const report = {
      mode: apply ? 'apply' : 'dry-run',
      generatedAt: new Date().toISOString(),
      tenants: []
    };

    let totalEmployeesScanned = 0;
    let totalUpdated = 0;
    let totalUnmatched = 0;
    let totalAmbiguous = 0;
    let totalAlreadyLinked = 0;
    let totalBlankOffice = 0;

    for (const tenant of tenants) {
      const [employees, offices] = await Promise.all([
        prisma.employee.findMany({
          where: {
            tenantId: tenant.id
          },
          select: {
            id: true,
            tenantId: true,
            displayName: true,
            employeeCode: true,
            office: true,
            officeId: true
          },
          orderBy: [{ displayName: 'asc' }, { id: 'asc' }]
        }),
        prisma.office.findMany({
          where: {
            tenantId: tenant.id
          },
          select: {
            id: true,
            name: true,
            status: true
          },
          orderBy: [{ name: 'asc' }, { id: 'asc' }]
        })
      ]);

      const officesByNormalizedName = new Map();
      for (const office of offices) {
        const key = normalizeOfficeName(office.name);
        if (!key) {
          continue;
        }

        const list = officesByNormalizedName.get(key) ?? [];
        list.push(office);
        officesByNormalizedName.set(key, list);
      }

      const tenantReport = {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        employeesScanned: employees.length,
        updated: 0,
        unmatched: [],
        ambiguous: [],
        alreadyLinked: 0,
        blankOffice: 0
      };

      for (const employee of employees) {
        totalEmployeesScanned += 1;

        if (employee.officeId) {
          tenantReport.alreadyLinked += 1;
          totalAlreadyLinked += 1;
          continue;
        }

        const normalizedOffice = normalizeOfficeName(employee.office);
        if (!normalizedOffice) {
          tenantReport.blankOffice += 1;
          totalBlankOffice += 1;
          continue;
        }

        const matches = officesByNormalizedName.get(normalizedOffice) ?? [];

        if (matches.length === 1) {
          const [matchedOffice] = matches;
          tenantReport.updated += 1;
          totalUpdated += 1;

          console.log(
            `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} :: ${employee.displayName} (${employee.id}) ` +
              `"${employee.office}" -> ${matchedOffice.name} (${matchedOffice.id})`
          );

          if (apply) {
            await prisma.employee.update({
              where: { id: employee.id },
              data: {
                officeId: matchedOffice.id
              }
            });
          }

          continue;
        }

        if (matches.length === 0) {
          const item = {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            displayName: employee.displayName,
            officeText: employee.office
          };
          tenantReport.unmatched.push(item);
          totalUnmatched += 1;
          console.log(
            `[skip] ${tenant.name} :: ${employee.displayName} (${employee.id}) ` +
              `office "${employee.office}" did not match any office`
          );
          continue;
        }

        const item = {
          employeeId: employee.id,
          employeeCode: employee.employeeCode,
          displayName: employee.displayName,
          officeText: employee.office,
          matches: matches.map((office) => ({
            officeId: office.id,
            officeName: office.name,
            status: office.status
          }))
        };
        tenantReport.ambiguous.push(item);
        totalAmbiguous += 1;
        console.log(
          `[skip] ${tenant.name} :: ${employee.displayName} (${employee.id}) ` +
            `office "${employee.office}" matched multiple offices`
        );
      }

      report.tenants.push(tenantReport);

      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} (${tenant.id}) ` +
          `scanned=${tenantReport.employeesScanned} ` +
          `updated=${tenantReport.updated} ` +
          `unmatched=${tenantReport.unmatched.length} ` +
          `ambiguous=${tenantReport.ambiguous.length} ` +
          `alreadyLinked=${tenantReport.alreadyLinked} ` +
          `blankOffice=${tenantReport.blankOffice}`
      );
    }

    report.summary = {
      employeesScanned: totalEmployeesScanned,
      updated: totalUpdated,
      unmatched: totalUnmatched,
      ambiguous: totalAmbiguous,
      alreadyLinked: totalAlreadyLinked,
      blankOffice: totalBlankOffice
    };

    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

    console.log('\nSummary');
    console.log(`  employees scanned : ${totalEmployeesScanned}`);
    console.log(`  rows ${apply ? 'updated' : 'to update'} : ${totalUpdated}`);
    console.log(`  rows unmatched    : ${totalUnmatched}`);
    console.log(`  rows ambiguous    : ${totalAmbiguous}`);
    console.log(`  rows linked       : ${totalAlreadyLinked}`);
    console.log(`  rows blank office : ${totalBlankOffice}`);
    console.log(`\nReport written to ${reportPath}`);

    if (!apply) {
      console.log('Dry-run only. Re-run with --apply to persist changes.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
