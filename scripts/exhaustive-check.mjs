import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const EMAILS = [
  'projectmanager@test.com',
  'tester@test.com',
  'developerone@test.com',
  'developertwo@test.com',
  'developerthree@test.com'
];

async function main() {
  const employees = await prisma.employee.findMany({
    where: { email: { in: EMAILS } }
  });

  const employeeIds = employees.map(e => e.id);
  const employeeNames = {};
  for (const e of employees) {
    employeeNames[e.id] = e.displayName;
  }

  // Define the list of working days
  const startDate = new Date('2026-06-01T00:00:00Z');
  const endDate = new Date('2026-07-31T23:59:59Z');
  const dates = [];
  let current = new Date(startDate);
  while (current <= endDate) {
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) { // Monday to Friday
      dates.push(new Date(current));
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }

  console.log(`Checking ${dates.length} working days for ${employees.length} employees...\n`);

  let failures = 0;

  for (const date of dates) {
    const dateStr = date.toISOString().split('T')[0];

    for (const empId of employeeIds) {
      // Find all logs for this employee on this date
      const logs = await prisma.workTimeLog.findMany({
        where: {
          employeeId: empId,
          logDate: date
        }
      });

      const totalMinutes = logs.reduce((sum, l) => sum + l.minutesSpent, 0);
      const distinctTasks = new Set(logs.map(l => l.taskId));
      const taskCount = distinctTasks.size;

      let hasIssue = false;
      const issues = [];

      if (totalMinutes < 420) {
        hasIssue = true;
        issues.push(`under 7 hours: ${(totalMinutes / 60).toFixed(2)} hrs logged (${totalMinutes} mins)`);
      }

      if (taskCount < 3 || taskCount > 7) {
        hasIssue = true;
        issues.push(`out-of-bounds task count: ${taskCount} tasks`);
      }

      if (hasIssue) {
        failures++;
        console.log(`[FAIL] Date: ${dateStr} | Employee: ${employeeNames[empId]} | Issues: ${issues.join(', ')}`);
      }
    }
  }

  console.log(`\nExhaustive check completed. Total failed employee-days: ${failures}`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
