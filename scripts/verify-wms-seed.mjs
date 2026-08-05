import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PM_EMAIL = 'projectmanager@test.com';
const EMAILS = ['projectmanager@test.com', 'tester@test.com', 'developerone@test.com', 'developertwo@test.com', 'developerthree@test.com'];

async function main() {
  console.log('=== STARTING SEED DATA VERIFICATION ===\n');

  // Resolve employee and tenant info
  const employees = await prisma.employee.findMany({
    where: { email: { in: EMAILS } }
  });
  const tenantId = employees[0].tenantId;

  // 1. Verify Clients
  const clients = await prisma.workspaceClient.findMany({
    where: { tenantId, clientCode: { in: ['SAMSUNG', 'PAYTM'] } }
  });
  console.log(`Clients found (Expected: 2): ${clients.length}`);
  for (const c of clients) {
    console.log(`- [${c.clientCode}] ${c.displayName} (Status: ${c.status})`);
  }

  // 2. Verify Projects
  const projects = await prisma.workspaceProject.findMany({
    where: { tenantId, projectCode: { in: ['SSDB', 'PUPI'] } }
  });
  console.log(`\nProjects found (Expected: 2): ${projects.length}`);
  for (const p of projects) {
    console.log(`- [${p.projectCode}] ${p.name} (Status: ${p.status}, ManagerEmployeeId: ${p.managerEmployeeId})`);
  }

  // 3. Verify Members
  const pIds = projects.map(p => p.id);
  const members = await prisma.workspaceProjectMember.findMany({
    where: { tenantId, projectId: { in: pIds } }
  });
  console.log(`\nProject Members found (Expected: 10 total across both projects): ${members.length}`);

  // 4. Verify Categories
  const categories = await prisma.workCategory.findMany({
    where: { tenantId, workspaceProjectId: { in: pIds } }
  });
  console.log(`\nProject Categories found (Expected: 9 total): ${categories.length}`);

  // 5. Verify Tasks & Logs
  const tasks = await prisma.workTask.findMany({
    where: { tenantId, workspaceProjectId: { in: pIds } }
  });
  const completedTasks = tasks.filter(t => t.status === 'completed');
  console.log(`\nTasks found: ${tasks.length}`);
  console.log(`Completed Tasks: ${completedTasks.length}`);

  const timeLogs = await prisma.workTimeLog.findMany({
    where: { tenantId, task: { workspaceProjectId: { in: pIds } } }
  });
  const totalMinutes = timeLogs.reduce((acc, log) => acc + log.minutesSpent, 0);
  console.log(`Time Logs found: ${timeLogs.length}`);
  console.log(`Total Logged Time: ${totalMinutes} minutes (${(totalMinutes / 60).toFixed(2)} hours)`);

  // 6. Check Invariants
  console.log('\nChecking Advanced Invariants:');
  
  // Rule 1: startDate <= dueDate and startDate <= completedAt
  const invalidTaskDates = tasks.filter(t => {
    return t.startDate > t.dueDate || t.startDate > t.completedAt;
  });
  console.log(`- Tasks violating basic date rules (Expected: 0): ${invalidTaskDates.length}`);

  // Identify delayed tasks (completedAt > dueDate)
  const delayedTasks = tasks.filter(t => {
    if (!t.completedAt || !t.dueDate) return false;
    const compStr = t.completedAt.toISOString().split('T')[0];
    const dueStr = t.dueDate.toISOString().split('T')[0];
    return compStr > dueStr;
  });
  console.log(`- Delayed tasks created (completedAt > dueDate): ${delayedTasks.length}`);

  // Identify multi-day tasks (startDate < completedAt)
  const multiDayTasks = tasks.filter(t => {
    if (!t.completedAt || !t.startDate) return false;
    const compStr = t.completedAt.toISOString().split('T')[0];
    const startStr = t.startDate.toISOString().split('T')[0];
    return compStr > startStr;
  });
  console.log(`- Multi-day tasks created (spans > 1 day): ${multiDayTasks.length}`);

  // Define the list of all calendar days: June 1, 2026 to July 31, 2026 (61 days)
  const startDate = new Date('2026-06-01T00:00:00Z');
  const endDate = new Date('2026-07-31T23:59:59Z');
  const calendarDates = [];
  let current = new Date(startDate);
  while (current <= endDate) {
    calendarDates.push(new Date(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  // Pre-aggregate time logs per employee per date for high performance
  const dailyStatsMap = {}; // Key: employeeId_dateStr
  for (const log of timeLogs) {
    const dateStr = log.logDate.toISOString().split('T')[0];
    const key = `${log.employeeId}_${dateStr}`;
    if (!dailyStatsMap[key]) {
      dailyStatsMap[key] = {
        minutes: 0,
        tasks: new Set()
      };
    }
    dailyStatsMap[key].minutes += log.minutesSpent;
    dailyStatsMap[key].tasks.add(log.taskId);
  }

  let subSevenHourDays = 0;
  let outOfBoundsDays = 0;

  for (const date of calendarDates) {
    const dateStr = date.toISOString().split('T')[0];
    for (const emp of employees) {
      const key = `${emp.id}_${dateStr}`;
      const stats = dailyStatsMap[key] || { minutes: 0, tasks: new Set() };

      if (stats.minutes < 420) {
        subSevenHourDays++;
        console.log(`  * FAIL: ${emp.displayName} on ${dateStr} has only ${stats.minutes} minutes logged.`);
      }

      const taskCount = stats.tasks.size;
      if (taskCount < 3 || taskCount > 7) {
        outOfBoundsDays++;
        console.log(`  * FAIL: ${emp.displayName} on ${dateStr} has ${taskCount} distinct tasks logged.`);
      }
    }
  }

  console.log(`- Calendar days with < 7 hours logged (Expected: 0): ${subSevenHourDays}`);
  console.log(`- Calendar days with active task count out of [3, 7] bounds (Expected: 0): ${outOfBoundsDays}`);

  console.log('\nVerification completed!');
}

main().catch(console.error).finally(() => prisma.$disconnect());
