import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_REPORT_PATH = 'data/leave-request-leave-type-backfill.report.json';

const usage = `
Backfill leaveRequest.leaveTypeId from legacy leaveRequest.leaveType text values.

What it does:
  - Scans leave requests with leaveType text and a missing leaveTypeId.
  - Matches by tenantId + normalized leave type code or name using case-insensitive exact comparison.
  - Updates leaveTypeId only when exactly one leave type matches.
  - Skips unmatched and ambiguous rows and writes them into a report.
  - Leaves leaveRequest.leaveType text untouched for backward compatibility.

Usage:
  node --env-file=.env scripts/backfill-leave-request-leave-type-id.mjs [--tenant-id TENANT_ID] [--apply] [--report PATH]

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

const normalizeValue = (value) =>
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

    let totalRequestsScanned = 0;
    let totalUpdated = 0;
    let totalUnmatched = 0;
    let totalAmbiguous = 0;
    let totalAlreadyLinked = 0;
    let totalBlankLeaveType = 0;

    for (const tenant of tenants) {
      const [requests, leaveTypes] = await Promise.all([
        prisma.leaveRequest.findMany({
          where: {
            tenantId: tenant.id
          },
          select: {
            id: true,
            employeeId: true,
            leaveTypeId: true,
            leaveType: true,
            startDate: true,
            endDate: true,
            status: true
          },
          orderBy: [{ startDate: 'asc' }, { id: 'asc' }]
        }),
        prisma.leaveType.findMany({
          where: {
            tenantId: tenant.id
          },
          select: {
            id: true,
            name: true,
            code: true,
            status: true
          },
          orderBy: [{ name: 'asc' }, { id: 'asc' }]
        })
      ]);

      const leaveTypesByNormalizedValue = new Map();
      for (const leaveType of leaveTypes) {
        for (const key of [normalizeValue(leaveType.code), normalizeValue(leaveType.name)]) {
          if (!key) {
            continue;
          }

          const current = leaveTypesByNormalizedValue.get(key) ?? new Map();
          current.set(leaveType.id, leaveType);
          leaveTypesByNormalizedValue.set(key, current);
        }
      }

      const tenantReport = {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        requestsScanned: requests.length,
        updated: 0,
        unmatched: [],
        ambiguous: [],
        alreadyLinked: 0,
        blankLeaveType: 0
      };

      for (const request of requests) {
        totalRequestsScanned += 1;

        if (request.leaveTypeId) {
          tenantReport.alreadyLinked += 1;
          totalAlreadyLinked += 1;
          continue;
        }

        const normalizedLeaveType = normalizeValue(request.leaveType);
        if (!normalizedLeaveType) {
          tenantReport.blankLeaveType += 1;
          totalBlankLeaveType += 1;
          continue;
        }

        const matches = [...(leaveTypesByNormalizedValue.get(normalizedLeaveType)?.values() ?? [])];

        if (matches.length === 1) {
          const [matchedLeaveType] = matches;
          tenantReport.updated += 1;
          totalUpdated += 1;

          console.log(
            `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} :: ${request.id} ` +
              `"${request.leaveType}" -> ${matchedLeaveType.name} (${matchedLeaveType.id})`
          );

          if (apply) {
            await prisma.leaveRequest.update({
              where: { id: request.id },
              data: {
                leaveTypeId: matchedLeaveType.id
              }
            });
          }

          continue;
        }

        if (matches.length === 0) {
          const item = {
            requestId: request.id,
            employeeId: request.employeeId,
            leaveTypeText: request.leaveType,
            startDate: request.startDate.toISOString(),
            endDate: request.endDate.toISOString(),
            status: request.status
          };
          tenantReport.unmatched.push(item);
          totalUnmatched += 1;
          console.log(
            `[skip] ${tenant.name} :: ${request.id} ` +
              `leave type "${request.leaveType}" did not match any leave type`
          );
          continue;
        }

        const item = {
          requestId: request.id,
          employeeId: request.employeeId,
          leaveTypeText: request.leaveType,
          startDate: request.startDate.toISOString(),
          endDate: request.endDate.toISOString(),
          status: request.status,
          matches: matches.map((leaveType) => ({
            leaveTypeId: leaveType.id,
            name: leaveType.name,
            code: leaveType.code,
            status: leaveType.status
          }))
        };
        tenantReport.ambiguous.push(item);
        totalAmbiguous += 1;
        console.log(
          `[skip] ${tenant.name} :: ${request.id} ` +
            `leave type "${request.leaveType}" matched multiple leave types`
        );
      }

      report.tenants.push(tenantReport);

      console.log(
        `[${apply ? 'apply' : 'dry-run'}] ${tenant.name} (${tenant.id}) ` +
          `scanned=${tenantReport.requestsScanned} ` +
          `updated=${tenantReport.updated} ` +
          `unmatched=${tenantReport.unmatched.length} ` +
          `ambiguous=${tenantReport.ambiguous.length} ` +
          `alreadyLinked=${tenantReport.alreadyLinked} ` +
          `blankLeaveType=${tenantReport.blankLeaveType}`
      );
    }

    report.summary = {
      requestsScanned: totalRequestsScanned,
      updated: totalUpdated,
      unmatched: totalUnmatched,
      ambiguous: totalAmbiguous,
      alreadyLinked: totalAlreadyLinked,
      blankLeaveType: totalBlankLeaveType
    };

    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

    console.log('\nSummary');
    console.log(`  requests scanned     : ${totalRequestsScanned}`);
    console.log(`  rows ${apply ? 'updated' : 'to update'}    : ${totalUpdated}`);
    console.log(`  rows unmatched       : ${totalUnmatched}`);
    console.log(`  rows ambiguous       : ${totalAmbiguous}`);
    console.log(`  rows linked          : ${totalAlreadyLinked}`);
    console.log(`  rows blank type      : ${totalBlankLeaveType}`);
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
