import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_FILE_PATH = 'C:\\Users\\Admin\\Downloads\\LeaveRequests (1).xlsx';
const DEFAULT_SHEET_NAME = 'LeaveRequests';
const DEFAULT_TENANT_IDS = [
  'cmp27nk7j0002uuggtprw8t5w',
  'cmp27ofpx0005uugg6acdg6ux'
];

const usage = `
Usage:
  node --env-file=.env scripts/import-leave-requests.mjs [--file PATH] [--sheet NAME] [--dry-run]
  node --env-file=.env scripts/import-leave-requests.mjs [--file PATH] [--sheet NAME] --apply

Options:
  --file           Source xlsx file path. Default: ${DEFAULT_FILE_PATH}
  --sheet          Worksheet name. Default: ${DEFAULT_SHEET_NAME}
  --dry-run        Parse + validate + print migration report (default)
  --apply          Apply migration to leave_requests table
  --python         Python executable path override
  --tenant-ids     Comma-separated tenant ids for employee matching
  --help           Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    mode: 'dry-run',
    filePath: DEFAULT_FILE_PATH,
    sheetName: DEFAULT_SHEET_NAME,
    pythonPath: process.env.PYTHON_EXECUTABLE || 'python',
    tenantIds: [...DEFAULT_TENANT_IDS]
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

    if (current === '--file') {
      parsed.filePath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--sheet') {
      parsed.sheetName = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--python') {
      parsed.pythonPath = argv[index + 1] ?? 'python';
      index += 1;
      continue;
    }

    if (current === '--tenant-ids') {
      const raw = argv[index + 1] ?? '';
      parsed.tenantIds = raw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      index += 1;
      continue;
    }
  }

  return parsed;
};

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeNullableString = (value) => {
  const normalized = normalizeWhitespace(value);
  return normalized ? normalized : null;
};

const normalizeKey = (value) => normalizeWhitespace(value).toLowerCase();

const parseDateString = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  let match = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    return new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  }

  match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  }

  const fallback = new Date(normalized);
  if (!Number.isNaN(fallback.getTime())) {
    return new Date(Date.UTC(
      fallback.getUTCFullYear(),
      fallback.getUTCMonth(),
      fallback.getUTCDate(),
      0,
      0,
      0
    ));
  }

  return null;
};

const normalizeLeaveType = (value) => {
  const cleaned = normalizeNullableString(value)
    ?.replaceAll('_x000d_', '')
    .replaceAll('\r', ' ')
    .replaceAll('\n', ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return null;
  }

  if (normalizeKey(cleaned) === 'forgot to mark attendace') {
    return 'Forgot to Mark Attendance';
  }

  if (normalizeKey(cleaned) === 'family emergency') {
    return 'Family Emergency';
  }

  return cleaned;
};

const mapRequestStatus = (rawStatus) => {
  const normalized = normalizeKey(rawStatus);
  if (normalized === 'approved') {
    return 'approved';
  }
  if (normalized === 'declined' || normalized === 'rejected') {
    return 'declined';
  }
  if (normalized === 'cancelled' || normalized === 'canceled') {
    return 'cancelled';
  }
  if (normalized === 'pending') {
    return 'pending';
  }

  return null;
};

const deriveApprovalStages = (status) => {
  if (status === 'approved') {
    return {
      managerApprovalStatus: 'approved',
      hrApprovalStatus: 'approved'
    };
  }

  if (status === 'declined') {
    return {
      managerApprovalStatus: 'declined',
      hrApprovalStatus: 'not_required'
    };
  }

  if (status === 'cancelled') {
    return {
      managerApprovalStatus: 'not_required',
      hrApprovalStatus: 'not_required'
    };
  }

  return {
    managerApprovalStatus: 'pending',
    hrApprovalStatus: 'waiting'
  };
};

const loadRowsFromXlsx = ({ pythonPath, filePath, sheetName }) => {
  const pythonCode = `
import pandas as pd, json, sys

file_path = sys.argv[1]
sheet_name = sys.argv[2]
df = pd.read_excel(file_path, sheet_name=sheet_name)
df = df.where(pd.notna(df), '')
print(json.dumps(df.to_dict(orient='records'), ensure_ascii=False))
`;

  const result = spawnSync(
    pythonPath,
    ['-c', pythonCode, filePath, sheetName],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 * 30 }
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'Failed to load leave requests workbook');
  }

  return JSON.parse(result.stdout);
};

const ensureTenantsExist = async (prisma, tenantIds) => {
  const tenants = await prisma.tenant.findMany({
    where: {
      id: {
        in: tenantIds
      }
    },
    select: {
      id: true,
      name: true
    }
  });

  const found = new Set(tenants.map((tenant) => tenant.id));
  const missing = tenantIds.filter((tenantId) => !found.has(tenantId));
  if (missing.length > 0) {
    throw new Error(`Missing tenant IDs: ${missing.join(', ')}`);
  }
};

const buildEmployeesByName = async (prisma, tenantIds) => {
  const employees = await prisma.employee.findMany({
    where: {
      tenantId: {
        in: tenantIds
      }
    },
    select: {
      id: true,
      tenantId: true,
      displayName: true
    }
  });

  const employeesByName = new Map();
  for (const employee of employees) {
    const key = normalizeKey(employee.displayName);
    const list = employeesByName.get(key) ?? [];
    list.push(employee);
    employeesByName.set(key, list);
  }

  return {
    employees,
    employeesByName
  };
};

const buildLeaveTypesByValue = async (prisma, tenantIds) => {
  const leaveTypes = await prisma.leaveType.findMany({
    where: {
      tenantId: {
        in: tenantIds
      }
    },
    select: {
      id: true,
      tenantId: true,
      name: true,
      code: true,
      status: true
    }
  });

  const leaveTypesByTenantAndValue = new Map();
  for (const leaveType of leaveTypes) {
    for (const rawValue of [leaveType.name, leaveType.code]) {
      const key = `${leaveType.tenantId}::${normalizeKey(rawValue)}`;
      const list = leaveTypesByTenantAndValue.get(key) ?? [];

      if (!list.some((entry) => entry.id === leaveType.id)) {
        list.push(leaveType);
      }

      leaveTypesByTenantAndValue.set(key, list);
    }
  }

  return {
    leaveTypes,
    leaveTypesByTenantAndValue
  };
};

const buildModel = ({ rows, employeesByName, leaveTypesByTenantAndValue }) => {
  const warnings = [];
  const errors = [];
  const rejects = [];
  const requests = [];
  const statusCounts = {};
  const leaveTypeCounts = {};
  const duplicateSourceKeyCounts = new Map();

  rows.forEach((raw, index) => {
    const rowNumber = index + 2;
    const row = Object.fromEntries(
      Object.entries(raw).map(([key, value]) => [normalizeWhitespace(key), value])
    );

    const name = normalizeNullableString(row.Name);
    const leaveType = normalizeLeaveType(row['Leave Type']);
    const startDate = parseDateString(row['Start Date']);
    const endDate = parseDateString(row['End Date']);
    const status = mapRequestStatus(row.Status);

    if (!name) {
      rejects.push({ rowNumber, reason: 'Missing Name' });
      return;
    }

    if (!leaveType) {
      rejects.push({ rowNumber, name, reason: 'Missing/invalid Leave Type' });
      return;
    }

    if (!startDate || !endDate) {
      rejects.push({ rowNumber, name, leaveType, reason: 'Invalid Start/End Date' });
      return;
    }

    if (endDate < startDate) {
      rejects.push({ rowNumber, name, leaveType, reason: 'End Date earlier than Start Date' });
      return;
    }

    if (!status) {
      rejects.push({ rowNumber, name, leaveType, reason: 'Unsupported Status' });
      return;
    }

    const matches = employeesByName.get(normalizeKey(name)) ?? [];
    if (matches.length === 0) {
      rejects.push({ rowNumber, name, leaveType, reason: 'No employee match' });
      return;
    }

    if (matches.length > 1) {
      rejects.push({ rowNumber, name, leaveType, reason: 'Ambiguous employee match' });
      return;
    }

    const employee = matches[0];
    const leaveTypeMatches =
      leaveTypesByTenantAndValue.get(`${employee.tenantId}::${normalizeKey(leaveType)}`) ?? [];

    if (leaveTypeMatches.length === 0) {
      rejects.push({
        rowNumber,
        name,
        leaveType,
        reason: 'Leave Type was not found in tenant leave settings'
      });
      return;
    }

    if (leaveTypeMatches.length > 1) {
      rejects.push({
        rowNumber,
        name,
        leaveType,
        reason: 'Leave Type matched multiple tenant leave settings rows'
      });
      return;
    }

    const [matchedLeaveType] = leaveTypeMatches;
    const approvals = deriveApprovalStages(status);
    const sourceKey = [
      employee.tenantId,
      employee.id,
      matchedLeaveType.id,
      startDate.toISOString(),
      endDate.toISOString(),
      status
    ].join('::');
    duplicateSourceKeyCounts.set(
      sourceKey,
      (duplicateSourceKeyCounts.get(sourceKey) ?? 0) + 1
    );

    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    leaveTypeCounts[leaveType] = (leaveTypeCounts[leaveType] ?? 0) + 1;

    requests.push({
      rowNumber,
      tenantId: employee.tenantId,
      employeeId: employee.id,
      employeeName: employee.displayName,
      leaveTypeId: matchedLeaveType.id,
      leaveType: matchedLeaveType.name,
      startDate,
      endDate,
      status,
      managerApprovalStatus: approvals.managerApprovalStatus,
      hrApprovalStatus: approvals.hrApprovalStatus
    });
  });

  const duplicateSources = [...duplicateSourceKeyCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([key, count]) => ({ key, count }));

  if (duplicateSources.length > 0) {
    warnings.push(
      `Found ${duplicateSources.length} duplicate source request fingerprints; reruns stay idempotent by natural-key skip.`
    );
  }

  return {
    warnings,
    errors,
    rejects,
    requests,
    statusCounts,
    leaveTypeCounts
  };
};

const applyMigration = async (prisma, requests) => {
  let inserted = 0;
  let skippedExisting = 0;

  for (const request of requests) {
    const existing = await prisma.leaveRequest.findFirst({
      where: {
        tenantId: request.tenantId,
        employeeId: request.employeeId,
        OR: [
          {
            leaveTypeId: request.leaveTypeId
          },
          {
            leaveType: request.leaveType
          }
        ],
        startDate: request.startDate,
        endDate: request.endDate,
        status: request.status
      },
      select: {
        id: true
      }
    });

    if (existing) {
      skippedExisting += 1;
      continue;
    }

    await prisma.leaveRequest.create({
      data: {
        tenantId: request.tenantId,
        employeeId: request.employeeId,
        leaveTypeId: request.leaveTypeId,
        leaveType: request.leaveType,
        startDate: request.startDate,
        endDate: request.endDate,
        status: request.status,
        managerApprovalStatus: request.managerApprovalStatus,
        hrApprovalStatus: request.hrApprovalStatus
      }
    });
    inserted += 1;
  }

  return {
    inserted,
    skippedExisting
  };
};

const args = parseArgs(process.argv.slice(2));
if (!args.filePath || !args.sheetName) {
  console.error('Both --file and --sheet must be provided.');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const absoluteFilePath = path.resolve(args.filePath);
  await ensureTenantsExist(prisma, args.tenantIds);
  const { employees, employeesByName } = await buildEmployeesByName(prisma, args.tenantIds);
  const { leaveTypes, leaveTypesByTenantAndValue } = await buildLeaveTypesByValue(
    prisma,
    args.tenantIds
  );
  const rows = loadRowsFromXlsx({
    pythonPath: args.pythonPath,
    filePath: absoluteFilePath,
    sheetName: args.sheetName
  });

  const model = buildModel({ rows, employeesByName, leaveTypesByTenantAndValue });
  const applyResult = args.mode === 'apply' && model.errors.length === 0
    ? await applyMigration(prisma, model.requests)
    : { inserted: 0, skippedExisting: 0 };

  const report = {
    mode: args.mode,
    filePath: absoluteFilePath,
    sheetName: args.sheetName,
    tenantIds: args.tenantIds,
    counters: {
      totalRows: rows.length,
      validRows: model.requests.length,
      rejects: model.rejects.length
    },
    matchCounts: {
      totalEmployeesScoped: employees.length,
      totalLeaveTypesScoped: leaveTypes.length,
      knownEmployeeNames: [...employeesByName.keys()].length,
      sourceDistinctNames: [...new Set(rows.map((row) => normalizeKey(row.Name ?? '')))].filter(Boolean)
        .length
    },
    statusCounts: model.statusCounts,
    leaveTypeCounts: model.leaveTypeCounts,
    applyResult,
    warningsCount: model.warnings.length,
    errorsCount: model.errors.length,
    warnings: model.warnings.slice(0, 120),
    errors: model.errors,
    rejects: model.rejects.slice(0, 400)
  };

  console.log(JSON.stringify(report, null, 2));
  if (model.errors.length > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown leave migration error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
