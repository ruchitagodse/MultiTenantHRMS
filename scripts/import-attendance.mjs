import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_FILE_PATH = 'C:\\Users\\Admin\\Downloads\\employee_attendance.xlsx';
const DEFAULT_SHEET_NAME = 'Employee Attendance';
const DEFAULT_TIMEZONE = 'Asia/Calcutta';
const IST_OFFSET_MINUTES = 330;
const DEFAULT_TENANT_IDS = [
  'cmp27nk7j0002uuggtprw8t5w',
  'cmp27ofpx0005uugg6acdg6ux'
];

const usage = `
Usage:
  node --env-file=.env scripts/import-attendance.mjs [--file PATH] [--sheet NAME] [--dry-run]
  node --env-file=.env scripts/import-attendance.mjs [--file PATH] [--sheet NAME] --apply

Options:
  --file           Source xlsx file path. Default: ${DEFAULT_FILE_PATH}
  --sheet          Worksheet name. Default: ${DEFAULT_SHEET_NAME}
  --dry-run        Parse + validate + print migration report (default)
  --apply          Apply migration to AttendanceDay/AttendanceSession tables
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

const parseDateKey = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  let match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  match = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const day = String(Number(match[1])).padStart(2, '0');
    const month = String(Number(match[2])).padStart(2, '0');
    return `${match[3]}-${month}-${day}`;
  }

  const fallback = new Date(normalized);
  if (!Number.isNaN(fallback.getTime())) {
    const year = fallback.getUTCFullYear();
    const month = String(fallback.getUTCMonth() + 1).padStart(2, '0');
    const day = String(fallback.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  return null;
};

const localDateToUtc = (year, month, day, hour, minute, second) =>
  new Date(
    Date.UTC(year, month - 1, day, hour, minute, second) - IST_OFFSET_MINUTES * 60 * 1000
  );

const parseLocalTimestamp = (value) => {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  let match = normalized.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))?$/
  );
  if (match) {
    return localDateToUtc(
      Number(match[3]),
      Number(match[2]),
      Number(match[1]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6] ?? '0')
    );
  }

  match = normalized.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/
  );
  if (match) {
    return localDateToUtc(
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6] ?? '0')
    );
  }

  const fallback = new Date(normalized);
  if (!Number.isNaN(fallback.getTime())) {
    return fallback;
  }

  return null;
};

const loadAttendanceRowsFromXlsx = ({ pythonPath, filePath, sheetName }) => {
  const pythonCode = `
import pandas as pd, json, sys

file_path = sys.argv[1]
sheet_name = sys.argv[2]

df = pd.read_excel(file_path, sheet_name=sheet_name)
df = df.where(pd.notna(df), '')
records = df.to_dict(orient='records')
print(json.dumps(records, ensure_ascii=False))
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
    throw new Error(result.stderr || result.stdout || 'Failed to load attendance workbook');
  }

  return JSON.parse(result.stdout);
};

const toBusinessDate = (businessDateKey) => new Date(`${businessDateKey}T00:00:00.000Z`);

const buildStatus = (rawStatus, warnings, rowNumber) => {
  const normalized = normalizeKey(rawStatus);
  if (normalized === 'present') {
    return 'present';
  }

  if (normalized === 'on leave') {
    return 'on_leave';
  }

  warnings.push(`Row ${rowNumber}: unsupported status "${normalizeWhitespace(rawStatus)}"; skipped.`);
  return 'unsupported';
};

const buildModel = ({ rows, employeesByName }) => {
  const warnings = [];
  const errors = [];
  const rejects = [];
  const dayMap = new Map();

  let presentRows = 0;
  let onLeaveRows = 0;

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const row = Object.fromEntries(
      Object.entries(rawRow).map(([key, value]) => [normalizeWhitespace(key), value])
    );

    const name = normalizeNullableString(row.Name);
    const dateKey = parseDateKey(row.Date);
    const status = buildStatus(row.Status, warnings, rowNumber);

    if (!name) {
      rejects.push({ rowNumber, reason: 'Missing Name' });
      return;
    }

    if (!dateKey) {
      rejects.push({ rowNumber, name, reason: 'Invalid Date' });
      return;
    }

    if (status === 'unsupported') {
      rejects.push({ rowNumber, name, dateKey, reason: 'Unsupported Status' });
      return;
    }

    const nameKey = normalizeKey(name);
    const employeeMatches = employeesByName.get(nameKey) ?? [];

    if (employeeMatches.length === 0) {
      rejects.push({ rowNumber, name, dateKey, reason: 'No employee match' });
      return;
    }

    if (employeeMatches.length > 1) {
      rejects.push({ rowNumber, name, dateKey, reason: 'Ambiguous employee match' });
      return;
    }

    const employee = employeeMatches[0];
    const mapKey = `${employee.tenantId}::${employee.id}::${dateKey}`;
    const existing =
      dayMap.get(mapKey) ??
      (() => {
        const seed = {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          employeeDisplayName: employee.displayName,
          businessDateKey: dateKey,
          timezone: employee.timezone ?? DEFAULT_TIMEZONE,
          sourceRows: [],
          sessions: [],
          hasOnLeave: false
        };
        dayMap.set(mapKey, seed);
        return seed;
      })();

    existing.sourceRows.push(rowNumber);

    if (status === 'on_leave') {
      onLeaveRows += 1;
      existing.hasOnLeave = true;
      return;
    }

    presentRows += 1;
    const loginAt = parseLocalTimestamp(row.LoginTime);
    const logoutAtRaw = parseLocalTimestamp(row.LogoutTime);

    if (!loginAt) {
      rejects.push({
        rowNumber,
        name,
        dateKey,
        reason: 'Present row missing/invalid LoginTime'
      });
      return;
    }

    let logoutAt = logoutAtRaw;
    if (!logoutAt) {
      logoutAt = loginAt;
      warnings.push(
        `Row ${rowNumber}: missing LogoutTime for Present row; logoutAt set equal to loginAt.`
      );
    }

    if (logoutAt < loginAt) {
      warnings.push(
        `Row ${rowNumber}: LogoutTime earlier than LoginTime; logoutAt set equal to loginAt.`
      );
      logoutAt = loginAt;
    }

    existing.sessions.push({
      rowNumber,
      loginAt,
      logoutAt
    });
  });

  const dayGroups = [...dayMap.values()].map((group) => ({
    ...group,
    sessions: [...group.sessions].sort((a, b) => a.loginAt.getTime() - b.loginAt.getTime())
  }));

  const rowRejectedNumbers = new Set(rejects.map((reject) => reject.rowNumber));
  const unresolvedPresentRows = dayGroups.reduce((count, group) => {
    const invalidInGroup = group.sourceRows.filter((rowNumber) => rowRejectedNumbers.has(rowNumber))
      .length;
    return count + invalidInGroup;
  }, 0);

  if (unresolvedPresentRows > 0) {
    errors.push(
      `Found ${unresolvedPresentRows} unresolved present rows due to validation failures.`
    );
  }

  return {
    dayGroups,
    warnings,
    errors,
    rejects,
    counters: {
      totalRows: rows.length,
      presentRows,
      onLeaveRows,
      dayGroups: dayGroups.length
    }
  };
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

  return tenants;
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
      displayName: true,
      timezone: true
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

const applyMigration = async (prisma, dayGroups) => {
  let attendanceDaysUpserted = 0;
  let sessionsInserted = 0;
  let sessionsDeleted = 0;

  for (const group of dayGroups) {
    const day = await prisma.attendanceDay.upsert({
      where: {
        tenantId_employeeId_businessDateKey: {
          tenantId: group.tenantId,
          employeeId: group.employeeId,
          businessDateKey: group.businessDateKey
        }
      },
      update: {
        timezone: group.timezone || DEFAULT_TIMEZONE,
        isHoliday: false,
        holidayId: null,
        holidayName: null
      },
      create: {
        tenantId: group.tenantId,
        employeeId: group.employeeId,
        businessDate: toBusinessDate(group.businessDateKey),
        businessDateKey: group.businessDateKey,
        timezone: group.timezone || DEFAULT_TIMEZONE,
        isHoliday: false,
        holidayId: null,
        holidayName: null
      },
      select: {
        id: true
      }
    });

    const deleted = await prisma.attendanceSession.deleteMany({
      where: {
        attendanceDayId: day.id
      }
    });
    sessionsDeleted += deleted.count;
    attendanceDaysUpserted += 1;

    if (group.sessions.length > 0) {
      await prisma.attendanceSession.createMany({
        data: group.sessions.map((session) => ({
          attendanceDayId: day.id,
          loginAt: session.loginAt,
          logoutAt: session.logoutAt
        }))
      });
      sessionsInserted += group.sessions.length;
    }
  }

  return {
    attendanceDaysUpserted,
    sessionsInserted,
    sessionsDeleted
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
  const rawRows = loadAttendanceRowsFromXlsx({
    pythonPath: args.pythonPath,
    filePath: absoluteFilePath,
    sheetName: args.sheetName
  });

  const model = buildModel({
    rows: rawRows,
    employeesByName
  });

  const matchCounts = {
    knownEmployeeNames: [...employeesByName.keys()].length,
    sourceDistinctNames: [...new Set(rawRows.map((row) => normalizeKey(row.Name ?? '')))].filter(Boolean)
      .length,
    totalEmployeesScoped: employees.length
  };

  let applyResult = {
    attendanceDaysUpserted: 0,
    sessionsInserted: 0,
    sessionsDeleted: 0
  };

  if (args.mode === 'apply' && model.errors.length === 0) {
    applyResult = await applyMigration(prisma, model.dayGroups);
  }

  const report = {
    mode: args.mode,
    filePath: absoluteFilePath,
    sheetName: args.sheetName,
    tenantIds: args.tenantIds,
    counters: model.counters,
    matchCounts,
    applyResult,
    warningsCount: model.warnings.length,
    errorsCount: model.errors.length,
    rejectsCount: model.rejects.length,
    warnings: model.warnings.slice(0, 200),
    errors: model.errors,
    rejects: model.rejects.slice(0, 400)
  };

  console.log(JSON.stringify(report, null, 2));

  if (model.errors.length > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown attendance import error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
