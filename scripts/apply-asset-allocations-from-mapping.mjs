import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const usage = `
Usage:
  node --env-file=.env scripts/apply-asset-allocations-from-mapping.mjs --tenant-id TENANT_ID --mapping PATH [--overrides PATH] [--dry-run]
  node --env-file=.env scripts/apply-asset-allocations-from-mapping.mjs --tenant-id TENANT_ID --mapping PATH [--overrides PATH] --apply

Options:
  --tenant-id            Target tenant id (required)
  --mapping              Mapping report path (required)
  --overrides            Override file path
  --actor-membership-id  Tenant admin membership id for audit actor (optional)
  --dry-run              Validate and preview only (default)
  --apply                Apply allocations
  --help                 Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    mode: 'dry-run',
    tenantId: '',
    mappingPath: '',
    overridesPath: '',
    actorMembershipId: ''
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }
    if (current === '--apply') {
      parsed.mode = 'apply';
      continue;
    }
    if (current === '--dry-run') {
      parsed.mode = 'dry-run';
      continue;
    }
    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--mapping') {
      parsed.mappingPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--overrides') {
      parsed.overridesPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--actor-membership-id') {
      parsed.actorMembershipId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
  }

  return parsed;
};

const normalizeNullable = (value) => {
  const normalized = String(value ?? '').trim();
  return normalized ? normalized : null;
};

const normalizeNameKey = (value) => (normalizeNullable(value) || '').toLowerCase();

const normalizeAssetStatus = (value) => {
  if (value === 'in_use') {
    return 'allocated';
  }
  if (
    value === 'in_storage' ||
    value === 'not_in_use' ||
    value === 'returned' ||
    value === 'inventory'
  ) {
    return 'available';
  }
  if (value === 'faulty') {
    return 'under_maintenance';
  }
  return value;
};

const canAllocateAssetStatus = (value) => {
  const normalized = normalizeAssetStatus(value);
  return normalized === 'available';
};

const loadOverrides = async (overridesPath) => {
  if (!overridesPath) {
    return new Map();
  }
  const absolutePath = path.resolve(overridesPath);
  const payload = JSON.parse(await fs.readFile(absolutePath, 'utf8'));
  const map = new Map();
  for (const entry of payload.entries ?? []) {
    const sourceName = normalizeNullable(entry.sourceName);
    const employeeId = normalizeNullable(entry.employeeId);
    if (!sourceName || !employeeId) {
      continue;
    }
    map.set(normalizeNameKey(sourceName), employeeId);
  }
  return map;
};

const resolveActorMembership = async (prisma, tenantId, actorMembershipId) => {
  if (actorMembershipId) {
    const direct = await prisma.membership.findFirst({
      where: {
        id: actorMembershipId,
        tenantId
      },
      select: {
        id: true
      }
    });
    if (!direct) {
      throw new Error(`actorMembershipId not found in tenant: ${actorMembershipId}`);
    }
    return direct.id;
  }

  const fallback = await prisma.membership.findFirst({
    where: {
      tenantId,
      role: 'tenant_admin',
      status: 'active'
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true }
  });

  if (!fallback) {
    throw new Error('No active tenant_admin membership found for actor context.');
  }
  return fallback.id;
};

const args = parseArgs(process.argv.slice(2));
if (!args.tenantId || !args.mappingPath) {
  console.error('Missing required arguments: --tenant-id and --mapping');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const mappingPath = path.resolve(args.mappingPath);
  const mapping = JSON.parse(await fs.readFile(mappingPath, 'utf8'));
  const overrides = await loadOverrides(args.overridesPath);

  const actorMembershipId = await resolveActorMembership(
    prisma,
    args.tenantId,
    args.actorMembershipId
  );

  const decisions = [];
  const counts = {
    totalRows: 0,
    matchedRows: 0,
    overrideRows: 0,
    unresolvedRows: 0,
    skippedEmptyOwner: 0,
    skippedInvalidStatus: 0,
    skippedAlreadyAllocated: 0,
    skippedEmployeeMissing: 0,
    appliedAllocations: 0
  };

  for (const row of mapping.rows ?? []) {
    counts.totalRows += 1;
    const sourceName = normalizeNullable(row?.currentUser?.sourceName);
    const currentStatus = row?.currentUser?.mappingStatus;

    if (!sourceName) {
      counts.skippedEmptyOwner += 1;
      decisions.push({
        assetId: row.asset.id,
        assetCode: row.asset.assetCode,
        sourceName: null,
        action: 'skip',
        reason: 'empty_current_owner'
      });
      continue;
    }

    let targetEmployeeId = null;
    let resolution = 'unresolved';
    if (currentStatus === 'matched' && (row.currentUser.candidates ?? []).length === 1) {
      targetEmployeeId = row.currentUser.candidates[0].employeeId;
      resolution = 'matched';
      counts.matchedRows += 1;
    } else {
      const overrideEmployeeId = overrides.get(normalizeNameKey(sourceName));
      if (overrideEmployeeId) {
        targetEmployeeId = overrideEmployeeId;
        resolution = 'override';
        counts.overrideRows += 1;
      } else {
        counts.unresolvedRows += 1;
        decisions.push({
          assetId: row.asset.id,
          assetCode: row.asset.assetCode,
          sourceName,
          action: 'skip',
          reason: `unresolved_${currentStatus ?? 'unknown'}`
        });
        continue;
      }
    }

    const asset = await prisma.asset.findFirst({
      where: {
        id: row.asset.id,
        tenantId: args.tenantId,
        archivedAt: null
      },
      select: {
        id: true,
        assetCode: true,
        status: true,
        currentUserDisplayName: true
      }
    });

    if (!asset) {
      counts.skippedEmployeeMissing += 1;
      decisions.push({
        assetId: row.asset.id,
        assetCode: row.asset.assetCode,
        sourceName,
        action: 'skip',
        reason: 'asset_not_found'
      });
      continue;
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: targetEmployeeId,
        tenantId: args.tenantId
      },
      select: {
        id: true,
        displayName: true
      }
    });

    if (!employee) {
      counts.skippedEmployeeMissing += 1;
      decisions.push({
        assetId: asset.id,
        assetCode: asset.assetCode,
        sourceName,
        action: 'skip',
        reason: 'employee_not_found'
      });
      continue;
    }

    if (!canAllocateAssetStatus(asset.status)) {
      counts.skippedInvalidStatus += 1;
      decisions.push({
        assetId: asset.id,
        assetCode: asset.assetCode,
        sourceName,
        action: 'skip',
        reason: `asset_status_not_allocatable:${asset.status}`
      });
      continue;
    }

    const existingActive = await prisma.employeeAssetAllocation.findFirst({
      where: {
        tenantId: args.tenantId,
        assetId: asset.id,
        status: 'active'
      },
      select: {
        id: true,
        employeeId: true
      }
    });

    if (existingActive) {
      counts.skippedAlreadyAllocated += 1;
      decisions.push({
        assetId: asset.id,
        assetCode: asset.assetCode,
        sourceName,
        action: 'skip',
        reason:
          existingActive.employeeId === employee.id
            ? 'already_allocated_to_same_employee'
            : 'already_allocated_to_another_employee'
      });
      continue;
    }

    if (args.mode === 'apply') {
      await prisma.$transaction(async (tx) => {
        const allocation = await tx.employeeAssetAllocation.create({
          data: {
            tenantId: args.tenantId,
            assetId: asset.id,
            employeeId: employee.id,
            allocatedByMembershipId: actorMembershipId,
            allocationDate: new Date(),
            expectedReturnDate: null,
            actualReturnDate: null,
            status: 'active',
            notes: `Imported from legacy owner mapping (${resolution})`
          }
        });

        await tx.asset.update({
          where: { id: asset.id },
          data: {
            status: 'allocated',
            currentUserDisplayName: employee.displayName
          }
        });

        await tx.employeeAssetEvent.create({
          data: {
            tenantId: args.tenantId,
            assetId: asset.id,
            employeeId: employee.id,
            allocationId: allocation.id,
            eventType: 'allocated',
            actorMembershipId,
            payloadJson: {
              source: 'legacy_owner_mapping_import',
              resolution,
              sourceName
            }
          }
        });
      });
      counts.appliedAllocations += 1;
    }

    decisions.push({
      assetId: asset.id,
      assetCode: asset.assetCode,
      sourceName,
      targetEmployeeId: employee.id,
      targetEmployeeName: employee.displayName,
      action: args.mode === 'apply' ? 'applied' : 'ready',
      resolution
    });
  }

  const report = {
    mode: args.mode,
    tenantId: args.tenantId,
    mappingPath,
    overridesPath: args.overridesPath ? path.resolve(args.overridesPath) : null,
    actorMembershipId,
    counts,
    decisions
  };

  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown apply-allocation error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
