import { PrismaClient } from '@prisma/client';

const DEFAULT_TIMEZONE = 'Asia/Calcutta';
const DEFAULT_LOGIN_TIME = '09:00';
const DEFAULT_LOGOUT_TIME = '18:00';

function parseArgs(argv) {
  const args = { month: null, tenantId: null, through: null, login: DEFAULT_LOGIN_TIME, logout: DEFAULT_LOGOUT_TIME };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === '--month') args.month = argv[++i];
    else if (value === '--tenant') args.tenantId = argv[++i];
    else if (value === '--through') args.through = argv[++i];
    else if (value === '--login') args.login = argv[++i];
    else if (value === '--logout') args.logout = argv[++i];
    else if (value === '--help' || value === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${value}`);
  }
  return args;
}

function usage() {
  console.log(`Usage: node scripts/mark-attendance.mjs --month YYYY-MM [--tenant TENANT_ID] [--through YYYY-MM-DD] [--login HH:mm] [--logout HH:mm]

Creates a completed attendance session for every active employee on every weekday in the month.
Existing attendance days and sessions are never overwritten, so the command is safe to rerun.`);
}

function validateMonth(value) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '')) throw new Error('--month is required and must use YYYY-MM (for example, 2026-10).');
  return value;
}

function validateTime(value, name) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? '')) throw new Error(`${name} must use 24-hour HH:mm format.`);
  return value;
}

function monthDates(month, through) {
  const [year, monthNumber] = month.split('-').map(Number);
  const result = [];
  const cursor = new Date(Date.UTC(year, monthNumber - 1, 1));
  while (cursor.getUTCMonth() === monthNumber - 1) {
    const dateKey = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(cursor.getUTCDate()).padStart(2, '0')}`;
    if ((!through || dateKey <= through) && cursor.getUTCDay() !== 0 && cursor.getUTCDay() !== 6) {
      result.push(dateKey);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

// Convert a wall-clock time in an IANA timezone to a UTC Date without adding a dependency.
function localDateTimeToUtc(dateKey, time, timezone) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const nominal = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(nominal);
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
  const representedAsUtc = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second);
  return new Date(nominal.getTime() - (representedAsUtc - nominal.getTime()));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return usage();
  const month = validateMonth(args.month);
  if (args.through && !/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(args.through)) throw new Error('--through must use YYYY-MM-DD format.');
  const login = validateTime(args.login, '--login');
  const logout = validateTime(args.logout, '--logout');
  const dates = monthDates(month, args.through);
  const prisma = new PrismaClient();
  try {
    const tenants = await prisma.tenant.findMany({ where: args.tenantId ? { id: args.tenantId } : { status: 'active' }, select: { id: true, name: true, settings: { select: { defaultTimezone: true } } } });
    if (tenants.length === 0) throw new Error('No matching tenant found.');
    let totalCreated = 0;
    let totalSkipped = 0;
    for (const tenant of tenants) {
      const timezone = tenant.settings?.defaultTimezone || DEFAULT_TIMEZONE;
      const employees = await prisma.employee.findMany({ where: { tenantId: tenant.id, employeeStatus: 'active', employmentStatus: 'active', archivedAt: null }, select: { id: true, displayName: true, workMode: true } });
      console.log(`${tenant.name}: ${employees.length} active employees, ${dates.length} weekdays (${month}).`);
      for (const dateKey of dates) {
        for (const employee of employees) {
          const result = await prisma.$transaction(async (tx) => {
            const day = await tx.attendanceDay.upsert({
              where: { tenantId_employeeId_businessDateKey: { tenantId: tenant.id, employeeId: employee.id, businessDateKey: dateKey } },
              update: {},
              create: { tenantId: tenant.id, employeeId: employee.id, businessDate: new Date(`${dateKey}T00:00:00.000Z`), businessDateKey: dateKey, timezone, isHoliday: false, workMode: employee.workMode === 'wfh' ? 'wfh' : 'wfo' }
            });
            if (day.isHoliday) return 'skipped';
            const existingSession = await tx.attendanceSession.findFirst({ where: { attendanceDayId: day.id }, select: { id: true } });
            if (existingSession) return 'skipped';
            await tx.attendanceSession.create({ data: { attendanceDayId: day.id, loginAt: localDateTimeToUtc(dateKey, login, timezone), logoutAt: localDateTimeToUtc(dateKey, logout, timezone) } });
            return 'created';
          });
          if (result === 'created') totalCreated += 1;
          else totalSkipped += 1;
        }
      }
    }
    console.log(`Done. Created ${totalCreated} attendance sessions; skipped ${totalSkipped} existing sessions.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(`Attendance marking failed: ${error.message}`); process.exitCode = 1; });
