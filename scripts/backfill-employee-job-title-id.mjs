import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_REPORT_PATH = 'data/employee-job-title-backfill.report.json';

const usage = `
Backfill employee.jobTitleId from legacy employee.designation text values.

What it does:
  - Scans employees with designation text and a missing jobTitleId.
  - Matches by tenantId + normalized title using case-insensitive exact comparison.
  - Updates jobTitleId only when exactly one job title matches.
  - Skips unmatched and ambiguous rows and writes them into a report.
  - Leaves employee.designation text untouched for backward compatibility.

Usage:
  node --env-file=.env scripts/backfill-employee-job-title-id.mjs [--tenant-id TENANT_ID] [--apply] [--report PATH]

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

const normalizeTitle = (value) =>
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
    let totalBlankDesignation = 0;

    for (const tenant of tenants) {
      const [employees, jobTitles] = await Promise.all([
        prisma.employee.findMany({
          where: {
            tenantId: tenant.id
          },
          select: {
            id: true,
            tenantId: true,
            displayName: true,
            employeeCode: true,
            designation: true,
            jobTitleId: true
          },
          orderBy: [{ displayName: 'asc' }, { id: 'asc' }]
        }),
        prisma.jobTitle.findMany({
          where: {
            tenantId: tenant.id
          },
          select: {
            id: true,
            title: true,
            status: true
          },
          orderBy: [{ title: 'asc' }, { id: 'asc' }]
        })
      ]);

      const jobTitlesByNormalizedTitle = new Map();
      for (const jobTitle of jobTitles) {
        const key = normalizeTitle(jobTitle.title);
        if (!key) {
          continue;
        }

        const list = jobTitlesByNormalizedTitle.get(key) ?? [];
        list.push(jobTitle);
        jobTitlesByNormalizedTitle.set(key, list);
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
        blankDesignation: 0
      };

      for (const employee of employees) {
        totalEmployeesScanned += 1;

        if (employee.jobTitleId) {
          tenantReport.alreadyLinked += 1;
          totalAlreadyLinked += 1;
          continue;
        }

        const normalizedDesignation = normalizeTitle(employee.designation);
        if (!normalizedDesignation) {
          tenantReport.blankDesignation += 1;
          totalBlankDesignation += 1;
          continue;
        }

        const matches = jobTitlesByNormalizedTitle.get(normalizedDesignation) ?? [];

        if (matches.length === 1) {
          const [matchedJobTitle] = matches;
          tenantReport.updated += 1;
          totalUpdated += 1;

          console.log(
            `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} :: ${employee.displayName} (${employee.id}) ` +
              `"${employee.designation}" -> ${matchedJobTitle.title} (${matchedJobTitle.id})`
          );

          if (apply) {
            await prisma.employee.update({
              where: { id: employee.id },
              data: {
                jobTitleId: matchedJobTitle.id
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
            designationText: employee.designation
          };
          tenantReport.unmatched.push(item);
          totalUnmatched += 1;
          console.log(
            `[skip] ${tenant.name} :: ${employee.displayName} (${employee.id}) ` +
              `designation "${employee.designation}" did not match any job title`
          );
          continue;
        }

        const item = {
          employeeId: employee.id,
          employeeCode: employee.employeeCode,
          displayName: employee.displayName,
          designationText: employee.designation,
          matches: matches.map((jobTitle) => ({
            jobTitleId: jobTitle.id,
            title: jobTitle.title,
            status: jobTitle.status
          }))
        };
        tenantReport.ambiguous.push(item);
        totalAmbiguous += 1;
        console.log(
          `[skip] ${tenant.name} :: ${employee.displayName} (${employee.id}) ` +
            `designation "${employee.designation}" matched multiple job titles`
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
          `blankDesignation=${tenantReport.blankDesignation}`
      );
    }

    report.summary = {
      employeesScanned: totalEmployeesScanned,
      updated: totalUpdated,
      unmatched: totalUnmatched,
      ambiguous: totalAmbiguous,
      alreadyLinked: totalAlreadyLinked,
      blankDesignation: totalBlankDesignation
    };

    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

    console.log('\nSummary');
    console.log(`  employees scanned    : ${totalEmployeesScanned}`);
    console.log(`  rows ${apply ? 'updated' : 'to update'}    : ${totalUpdated}`);
    console.log(`  rows unmatched       : ${totalUnmatched}`);
    console.log(`  rows ambiguous       : ${totalAmbiguous}`);
    console.log(`  rows linked          : ${totalAlreadyLinked}`);
    console.log(`  rows blank title     : ${totalBlankDesignation}`);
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
