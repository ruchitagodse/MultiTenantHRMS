import { PrismaClient } from '@prisma/client';

const tenantId = 'cmp27ofpx0005uugg6acdg6ux'; // karuyaki
const DEFAULT_TIMEZONE = 'Asia/Calcutta';
const IST_OFFSET_MINUTES = 330; // UTC + 5:30

// Helper to parse arguments
const parseArgs = (argv) => {
  const parsed = {
    date: null,
    days: 1
  };
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--date') {
      parsed.date = argv[index + 1] ?? null;
      index += 1;
    }
    if (current === '--days') {
      parsed.days = parseInt(argv[index + 1] ?? '1', 10);
      index += 1;
    }
  }
  return parsed;
};

// Helper to get past N business days (excluding Sat/Sun)
const getPastBusinessDays = (count) => {
  const days = [];
  let current = new Date();
  while (days.length < count) {
    const dayOfWeek = current.getDay(); // 0 is Sunday, 6 is Saturday
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      const year = current.getFullYear();
      const month = String(current.getMonth() + 1).padStart(2, '0');
      const day = String(current.getDate()).padStart(2, '0');
      days.push(`${year}-${month}-${day}`);
    }
    current.setDate(current.getDate() - 1);
  }
  return days.reverse(); // oldest to newest
};

// Helper to create UTC date object corresponding to IST time
const createIstDate = (dateKey, hour, minute) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, hour, minute));
  // Subtract 330 minutes to offset to UTC from IST
  utcDate.setUTCMinutes(utcDate.getUTCMinutes() - IST_OFFSET_MINUTES);
  return utcDate;
};

const main = async () => {
  const prisma = new PrismaClient();
  const args = parseArgs(process.argv.slice(2));

  let datesToProcess = [];
  if (args.date) {
    datesToProcess = [args.date];
  } else {
    datesToProcess = getPastBusinessDays(args.days);
  }

  console.log(`Processing dates: ${datesToProcess.join(', ')}`);

  try {
    // 1. Verify tenant exists
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId }
    });
    if (!tenant) {
      throw new Error(`Tenant with ID ${tenantId} not found.`);
    }

    // 2. Load the 50 seeded employees
    const employees = await prisma.employee.findMany({
      where: {
        tenantId,
        employeeCode: {
          startsWith: 'KRY-PE-'
        }
      },
      select: {
        id: true,
        displayName: true,
        employeeCode: true
      }
    });

    if (employees.length === 0) {
      console.warn("No seeded employees found starting with KRY-PE-! Check seeding.");
      return;
    }
    console.log(`Loaded ${employees.length} employees to mark attendance.`);

    for (const dateKey of datesToProcess) {
      console.log(`\n--- Seeding Attendance for Date: ${dateKey} ---`);

      // Determine late comers for this date (random count, at least 2)
      const numLate = 2 + Math.floor(Math.random() * 3); // 2 to 4 late comers
      const shuffled = [...employees].sort(() => 0.5 - Math.random());
      const lateEmployees = new Set(shuffled.slice(0, numLate).map(e => e.id));

      console.log(`Selected ${numLate} employees who came late (after 9:30 AM):`);
      shuffled.slice(0, numLate).forEach(e => console.log(`  - ${e.displayName} (${e.employeeCode})`));

      for (const employee of employees) {
        const isLate = lateEmployees.has(employee.id);

        // 1. Clock-in Time
        let loginAt;
        if (isLate) {
          // Late comers: 9:31 AM to 10:00 AM
          const loginMinutesFrom930 = Math.floor(Math.random() * 30) + 1;
          loginAt = createIstDate(dateKey, 9, 30 + loginMinutesFrom930);
        } else {
          // Normal comers: 8:55 AM to 9:30 AM
          const loginMinutesFrom855 = Math.floor(Math.random() * 36);
          loginAt = createIstDate(dateKey, 8, 55 + loginMinutesFrom855);
        }

        // 2. Break Time (Fluctuating, e.g., 1:00 PM to 2:00 PM start, 30-60 mins duration)
        const breakStartMinutes = Math.floor(Math.random() * 60);
        const breakStartAt = createIstDate(dateKey, 13, breakStartMinutes);
        const breakDuration = 30 + Math.floor(Math.random() * 31); // 30 to 60 minutes
        const breakEndAt = new Date(breakStartAt);
        breakEndAt.setUTCMinutes(breakEndAt.getUTCMinutes() + breakDuration);

        // 3. Logout Time (Proper 9 hours of work, meaning 9 hours + break duration)
        const logoutAt = new Date(loginAt);
        logoutAt.setUTCMinutes(logoutAt.getUTCMinutes() + 540 + breakDuration); // 540 minutes = 9 hours

        await prisma.$transaction(async (tx) => {
          // Upsert AttendanceDay
          const day = await tx.attendanceDay.upsert({
            where: {
              tenantId_employeeId_businessDateKey: {
                tenantId,
                employeeId: employee.id,
                businessDateKey: dateKey
              }
            },
            update: {
              timezone: DEFAULT_TIMEZONE,
              isHoliday: false,
              holidayId: null,
              holidayName: null,
              workMode: 'wfo'
            },
            create: {
              tenantId,
              employeeId: employee.id,
              businessDate: new Date(`${dateKey}T00:00:00.000Z`),
              businessDateKey: dateKey,
              timezone: DEFAULT_TIMEZONE,
              isHoliday: false,
              holidayId: null,
              holidayName: null,
              workMode: 'wfo'
            }
          });

          // Delete existing sessions to avoid duplicates
          await tx.attendanceSession.deleteMany({
            where: { attendanceDayId: day.id }
          });

          // Create AttendanceSession
          const session = await tx.attendanceSession.create({
            data: {
              attendanceDayId: day.id,
              loginAt,
              logoutAt
            }
          });

          // Create AttendanceBreak
          await tx.attendanceBreak.create({
            data: {
              attendanceSessionId: session.id,
              breakStartAt,
              breakEndAt,
              source: 'manual'
            }
          });
        });
      }

      console.log(`Successfully completed attendance seeding for date ${dateKey}.`);
    }

    console.log('\nAll attendance seeding completed successfully!');
  } catch (error) {
    console.error("Seeding error:", error);
  } finally {
    await prisma.$disconnect();
  }
};

main();
