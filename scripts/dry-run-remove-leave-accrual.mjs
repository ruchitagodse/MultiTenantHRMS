import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const monthKey = process.argv[2] ?? '2026-08';
const tenantArg = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;

const toNumber = (value) => Number(value ?? 0);

const main = async () => {
  const runs = await prisma.leaveAccrualRun.findMany({
    where: {
      accrualMonthKey: monthKey,
      ...(tenantArg ? { tenantId: tenantArg } : {})
    },
    select: {
      id: true,
      tenantId: true,
      employeeId: true,
      bucketId: true,
      leaveYear: true,
      amount: true,
      status: true,
      processedAt: true,
      createdAt: true,
      tenant: { select: { name: true } },
      employee: { select: { displayName: true, employeeCode: true } },
      bucket: { select: { name: true, code: true, creditFrequency: true } }
    },
    orderBy: [{ tenantId: 'asc' }, { employeeId: 'asc' }, { bucketId: 'asc' }]
  });

  const groups = new Map();
  for (const run of runs) {
    const key = `${run.tenantId}:${run.employeeId}:${run.bucketId ?? 'none'}:${run.leaveYear}`;
    const ledger = await prisma.leaveBalanceLedger.findMany({
      where: {
        tenantId: run.tenantId,
        employeeId: run.employeeId,
        bucketId: run.bucketId,
        leaveYear: run.leaveYear,
        entryType: 'accrual',
        createdAt: {
          gte: new Date(run.createdAt.getTime() - 5000),
          lte: new Date(run.createdAt.getTime() + 5000)
        }
      },
      select: { id: true, amount: true, paidDays: true, reason: true, createdAt: true },
      orderBy: { createdAt: 'asc' }
    });
    const [snapshot, allLedger] = await Promise.all([prisma.leaveBalanceSnapshot.findUnique({
      where: {
        tenantId_employeeId_bucketId_leaveYear: {
          tenantId: run.tenantId,
          employeeId: run.employeeId,
          bucketId: run.bucketId,
          leaveYear: run.leaveYear
        }
      },
      select: {
        id: true,
        openingBalance: true,
        carryForward: true,
        accrued: true,
        reserved: true,
        consumed: true,
        released: true,
        correction: true,
        availablePaid: true,
        calculatedAt: true
      }
    }), prisma.leaveBalanceLedger.findMany({
      where: {
        tenantId: run.tenantId,
        employeeId: run.employeeId,
        bucketId: run.bucketId,
        leaveYear: run.leaveYear
      },
      select: { entryType: true, amount: true }
    })]);
    const exactCandidates = ledger.filter((entry) =>
      toNumber(entry.amount) === toNumber(run.amount) &&
      (entry.reason ?? '').includes(monthKey)
    );
    const ledgerTotals = allLedger.reduce((totals, entry) => {
      totals[entry.entryType] = (totals[entry.entryType] ?? 0) + toNumber(entry.amount);
      return totals;
    }, {});
    const expectedAvailable = Math.max(0,
      (ledgerTotals.opening_balance ?? 0) +
      (ledgerTotals.carry_forward ?? 0) +
      (ledgerTotals.accrual ?? 0) +
      (ledgerTotals.release ?? 0) +
      (ledgerTotals.correction ?? 0) -
      Math.abs(ledgerTotals.reserve ?? 0)
    );
    groups.set(key, {
      run: {
        ...run,
        amount: toNumber(run.amount),
        tenant: run.tenant.name,
        employee: run.employee.displayName,
        employeeCode: run.employee.employeeCode,
        bucket: run.bucket?.name ?? null,
        bucketCode: run.bucket?.code ?? null
      },
      ledgerCandidates: ledger.map((entry) => ({ ...entry, amount: toNumber(entry.amount), paidDays: toNumber(entry.paidDays) })),
      exactCandidateIds: exactCandidates.map((entry) => entry.id),
      ledgerTotals,
      expectedAvailable,
      snapshotMatchesLedger: snapshot ? toNumber(snapshot.availablePaid) === expectedAvailable : false,
      snapshot: snapshot && Object.fromEntries(Object.entries(snapshot).map(([k, v]) =>
        ['openingBalance', 'carryForward', 'accrued', 'reserved', 'consumed', 'released', 'correction', 'availablePaid'].includes(k)
          ? [k, toNumber(v)]
          : [k, v]
      ))
    });
  }

  const rows = [...groups.values()];
  const baselineCounts = await Promise.all([
    prisma.employee.count({ where: tenantArg ? { tenantId: tenantArg } : undefined }),
    prisma.leaveBalanceSnapshot.count({ where: tenantArg ? { tenantId: tenantArg } : undefined }),
    prisma.leaveBalanceLedger.count({ where: tenantArg ? { tenantId: tenantArg } : undefined }),
    prisma.leaveRequestAllocation.count({ where: tenantArg ? { tenantId: tenantArg } : undefined })
  ]);
  const matchedCreditTotal = rows.reduce(
    (sum, row) => sum + (row.exactCandidateIds.length === 1 ? row.run.amount : 0),
    0
  );
  const summary = {
    dryRun: true,
    monthKey,
    tenantFilter: tenantArg,
    runCount: rows.length,
    runStatusCounts: Object.fromEntries([...new Set(rows.map((row) => row.run.status))].map((status) => [status, rows.filter((row) => row.run.status === status).length])),
    totalRunAmount: rows.reduce((sum, row) => sum + row.run.amount, 0),
    exactLedgerMatchCount: rows.filter((row) => row.exactCandidateIds.length === 1).length,
    ambiguousLedgerMatchCount: rows.filter((row) => row.exactCandidateIds.length > 1).length,
    missingLedgerMatchCount: rows.filter((row) => row.run.amount > 0 && row.exactCandidateIds.length === 0).length,
    affectedEmployeeCount: new Set(rows.map((row) => `${row.run.tenantId}:${row.run.employeeId}`)).size,
    affectedTenantCount: new Set(rows.map((row) => row.run.tenantId)).size,
    currentSnapshotMismatchCount: rows.filter((row) => !row.snapshotMatchesLedger).length,
    baselineCounts: {
      employees: baselineCounts[0],
      snapshots: baselineCounts[1],
      ledgerEntries: baselineCounts[2],
      leaveAllocations: baselineCounts[3]
    },
    projectedRunCountAfterRemoval: 0,
    runsOnlyOption: {
      runRowsDeleted: rows.length,
      ledgerRowsDeleted: 0,
      snapshotRowsChanged: 0,
      totalAvailableBalanceDelta: 0,
      employeeCountDelta: 0,
      warning: 'Deleting run rows permits a future refresh to recreate August runs and duplicate the retained credits.'
    },
    fullRollbackOption: {
      runRowsDeleted: rows.length,
      ledgerRowsDeleted: rows.filter((row) => row.exactCandidateIds.length === 1).length,
      snapshotRowsRecalculated: rows.length,
      totalAvailableBalanceDelta: -matchedCreditTotal,
      employeeCountDelta: 0
    }
  };

  if (process.argv.includes('--apply')) {
    if (rows.length === 0) throw new Error(`No accrual runs found for ${monthKey}; nothing was changed.`);
    if (summary.affectedTenantCount !== 1) throw new Error('Apply requires exactly one affected tenant.');
    if (summary.ambiguousLedgerMatchCount !== 0 || summary.missingLedgerMatchCount !== 0) {
      throw new Error('Apply refused because ledger matching is not exact.');
    }

    const targetTenantId = rows[0].run.tenantId;
    const runIds = rows.map((row) => row.run.id);
    const ledgerIds = rows.flatMap((row) => row.exactCandidateIds);
    const affectedKeys = [...new Map(rows.map((row) => [
      `${row.run.employeeId}:${row.run.bucketId}:${row.run.leaveYear}`,
      { employeeId: row.run.employeeId, bucketId: row.run.bucketId, leaveYear: row.run.leaveYear }
    ])).values()];

    const applied = await prisma.$transaction(async (tx) => {
      const before = {
        employees: await tx.employee.count({ where: { tenantId: targetTenantId } }),
        allocations: await tx.leaveRequestAllocation.count({ where: { tenantId: targetTenantId } }),
        runs: await tx.leaveAccrualRun.count({ where: { id: { in: runIds }, tenantId: targetTenantId, accrualMonthKey: monthKey } }),
        ledgers: await tx.leaveBalanceLedger.count({ where: { id: { in: ledgerIds }, tenantId: targetTenantId } })
      };
      if (before.runs !== runIds.length || before.ledgers !== ledgerIds.length) {
        throw new Error('Apply refused because the database changed after the dry run.');
      }

      const deletedLedgers = await tx.leaveBalanceLedger.deleteMany({
        where: { id: { in: ledgerIds }, tenantId: targetTenantId }
      });
      const deletedRuns = await tx.leaveAccrualRun.deleteMany({
        where: { id: { in: runIds }, tenantId: targetTenantId, accrualMonthKey: monthKey }
      });

      const snapshots = [];
      for (const key of affectedKeys) {
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { tenantId: targetTenantId, ...key },
          select: { entryType: true, amount: true }
        });
        const total = (entryType, absolute = false) => ledger
          .filter((entry) => entry.entryType === entryType)
          .reduce((sum, entry) => sum + (absolute ? Math.abs(toNumber(entry.amount)) : toNumber(entry.amount)), 0);
        const openingBalance = total('opening_balance');
        const carryForward = total('carry_forward');
        const accrued = total('accrual');
        const reserved = total('reserve', true);
        const released = total('release');
        const correction = total('correction');
        const allocations = await tx.leaveRequestAllocation.findMany({
          where: { tenantId: targetTenantId, ...key, status: 'consumed' },
          select: { paidDays: true }
        });
        const consumed = allocations.reduce((sum, allocation) => sum + toNumber(allocation.paidDays), 0);
        const availablePaid = Math.max(0, openingBalance + carryForward + accrued + released + correction - reserved);
        const snapshot = await tx.leaveBalanceSnapshot.update({
          where: {
            tenantId_employeeId_bucketId_leaveYear: {
              tenantId: targetTenantId,
              employeeId: key.employeeId,
              bucketId: key.bucketId,
              leaveYear: key.leaveYear
            }
          },
          data: { openingBalance, carryForward, accrued, reserved, consumed, released, correction, availablePaid, calculatedAt: new Date() },
          select: { employeeId: true, bucketId: true, accrued: true, availablePaid: true }
        });
        snapshots.push({ ...snapshot, accrued: toNumber(snapshot.accrued), availablePaid: toNumber(snapshot.availablePaid) });
      }

      const after = {
        employees: await tx.employee.count({ where: { tenantId: targetTenantId } }),
        allocations: await tx.leaveRequestAllocation.count({ where: { tenantId: targetTenantId } }),
        augustRuns: await tx.leaveAccrualRun.count({ where: { tenantId: targetTenantId, accrualMonthKey: monthKey } }),
        matchedLedgersRemaining: await tx.leaveBalanceLedger.count({ where: { id: { in: ledgerIds }, tenantId: targetTenantId } })
      };
      if (after.employees !== before.employees || after.allocations !== before.allocations) {
        throw new Error('Count verification failed; transaction rolled back.');
      }
      if (after.augustRuns !== 0 || after.matchedLedgersRemaining !== 0) {
        throw new Error('Removal verification failed; transaction rolled back.');
      }
      return { targetTenantId, before, after, deletedRuns: deletedRuns.count, deletedLedgers: deletedLedgers.count, snapshots };
    }, { isolationLevel: 'Serializable' });

    console.log(JSON.stringify({ applied: true, monthKey, ...applied }, null, 2));
    return;
  }

  console.log(JSON.stringify(process.argv.includes('--summary') ? { summary } : { summary, rows }, null, 2));
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
