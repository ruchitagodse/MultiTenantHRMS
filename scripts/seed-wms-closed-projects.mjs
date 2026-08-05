import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PM_EMAIL = 'projectmanager@test.com';
const QA_EMAIL = 'tester@test.com';
const DEV1_EMAIL = 'developerone@test.com';
const DEV2_EMAIL = 'developertwo@test.com';
const DEV3_EMAIL = 'developerthree@test.com';

const EMAILS = [PM_EMAIL, QA_EMAIL, DEV1_EMAIL, DEV2_EMAIL, DEV3_EMAIL];

// Shuffled task templates
const PM_TASK_POOL = [
  "Review dashboard deliverables and roadmap",
  "Conduct daily standup meeting and log updates",
  "Client stakeholder requirement sync call",
  "Prepare weekly execution status reports",
  "Resolve project blockers and update sprint backlog",
  "Define user stories for next phase milestones",
  "Perform post-implementation review with team",
  "Conduct sprint retrospective and action points"
];

const QA_TASK_POOL = [
  "Draft functional test cases and checklist",
  "Perform manual sanity checks on staging build",
  "Log visual styling alignment defects",
  "Verify resolved tickets and close reviews",
  "Conduct exploratory UI layout testing",
  "Create API automation scripts in Cypress",
  "Run regression test cases on release candidate",
  "Measure page load and audit network requests"
];

const DEV_TASK_POOL = [
  "Setup database schema model tables and relations",
  "Code review pull requests on main branch",
  "Debug user session authentication refresh tokens",
  "Integrate payment gateway API endpoints",
  "Build stateful form controls and pickers",
  "Implement dashboard widgets and summary cards",
  "Configure CORS and global middleware checks",
  "Write controller unit tests using Jest",
  "Refactor page routing and loading skeletons",
  "Resolve git merge conflicts on branch merge",
  "Optimize Postgres SQL query performance",
  "Format UI styles and responsiveness rules"
];

function splitDuration(totalMinutes, taskCount) {
  const minMinutes = 30;
  let remaining = totalMinutes - (taskCount * minMinutes);
  if (remaining < 0) {
    throw new Error(`Total minutes ${totalMinutes} cannot accommodate task count ${taskCount} with minimum limit.`);
  }

  const splits = Array(taskCount).fill(minMinutes);
  const intervals = remaining / 15;
  for (let i = 0; i < intervals; i++) {
    const randIndex = Math.floor(Math.random() * taskCount);
    splits[randIndex] += 15;
  }

  return splits;
}

function getDailyTaskTitles(role, count) {
  let pool;
  if (role === 'pm') pool = [...PM_TASK_POOL];
  else if (role === 'qa') pool = [...QA_TASK_POOL];
  else pool = [...DEV_TASK_POOL];

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const result = [];
  for (let i = 0; i < count; i++) {
    result.push(pool[i % pool.length]);
  }
  return result;
}

async function main() {
  console.log('=== STARTING SEEDING FOR CLOSED PROJECTS WITH ALL 61 CALENDAR DAYS ===\n');

  // 1. Resolve Employees
  const employees = await prisma.employee.findMany({
    where: { email: { in: EMAILS } },
    include: { membership: true }
  });

  if (employees.length !== 5) {
    const foundEmails = employees.map(e => e.email.toLowerCase());
    const missing = EMAILS.filter(email => !foundEmails.includes(email));
    throw new Error(`Could not find all 5 employees. Missing: ${missing.join(', ')}`);
  }

  const tenantId = employees[0].tenantId;
  const pmEmployee = employees.find(e => e.email.toLowerCase() === PM_EMAIL);
  const qaEmployee = employees.find(e => e.email.toLowerCase() === QA_EMAIL);
  const dev1Employee = employees.find(e => e.email.toLowerCase() === DEV1_EMAIL);
  const dev2Employee = employees.find(e => e.email.toLowerCase() === DEV2_EMAIL);
  const dev3Employee = employees.find(e => e.email.toLowerCase() === DEV3_EMAIL);

  if (!pmEmployee.membershipId) throw new Error("PM is missing membership ID");

  console.log(`Resolved Tenant: ${tenantId}`);
  console.log('Mapped Roles successfully:');
  console.log(`- PM: ${pmEmployee.displayName}`);
  console.log(`- QA: ${qaEmployee.displayName}`);
  console.log(`- Dev 1: ${dev1Employee.displayName}`);
  console.log(`- Dev 2: ${dev2Employee.displayName}`);
  console.log(`- Dev 3: ${dev3Employee.displayName}\n`);

  // 2. Clear old data for codes SAMSUNG and PAYTM
  console.log('Cleaning up old SAMSUNG and PAYTM client/project/task data...');
  const clientsToDelete = await prisma.workspaceClient.findMany({
    where: { tenantId, clientCode: { in: ['SAMSUNG', 'PAYTM'] } }
  });
  const clientIds = clientsToDelete.map(c => c.id);

  if (clientIds.length > 0) {
    const projectsToDelete = await prisma.workspaceProject.findMany({
      where: { tenantId, clientId: { in: clientIds } }
    });
    const projectIds = projectsToDelete.map(p => p.id);

    if (projectIds.length > 0) {
      await prisma.workTimeLog.deleteMany({
        where: { tenantId, task: { workspaceProjectId: { in: projectIds } } }
      });
      await prisma.workTaskReviewComment.deleteMany({
        where: { tenantId, review: { task: { workspaceProjectId: { in: projectIds } } } }
      });
      await prisma.workTaskReview.deleteMany({
        where: { tenantId, task: { workspaceProjectId: { in: projectIds } } }
      });
      await prisma.workActivityEvent.deleteMany({
        where: { tenantId, workspaceProjectId: { in: projectIds } }
      });
      await prisma.workTask.deleteMany({
        where: { tenantId, workspaceProjectId: { in: projectIds } }
      });
      await prisma.workCategory.deleteMany({
        where: { tenantId, workspaceProjectId: { in: projectIds } }
      });
      await prisma.workspaceProjectMember.deleteMany({
        where: { tenantId, projectId: { in: projectIds } }
      });
      await prisma.workspaceProject.deleteMany({
        where: { tenantId, id: { in: projectIds } }
      });
    }
    await prisma.workspaceClientContact.deleteMany({
      where: { tenantId, clientId: { in: clientIds } }
    });
    await prisma.workspaceClient.deleteMany({
      where: { tenantId, id: { in: clientIds } }
    });
  }
  console.log('✅ Clean up completed.\n');

  // 3. Create Clients
  console.log('Seeding workspace clients...');
  const clientSamsung = await prisma.workspaceClient.create({
    data: {
      tenantId,
      clientCode: 'SAMSUNG',
      displayName: 'Samsung Electronics',
      legalName: 'Samsung Electronics Co., Ltd.',
      industry: 'Consumer Electronics & Semiconductor',
      website: 'https://samsung.com',
      status: 'active',
      createdByMembershipId: pmEmployee.membershipId
    }
  });

  const clientPaytm = await prisma.workspaceClient.create({
    data: {
      tenantId,
      clientCode: 'PAYTM',
      displayName: 'One97 Communications / PayTM',
      legalName: 'One97 Communications Limited',
      industry: 'Fintech & Payments',
      website: 'https://paytm.com',
      status: 'active',
      createdByMembershipId: pmEmployee.membershipId
    }
  });

  // 4. Create Projects
  console.log('Seeding workspace projects...');
  const projSamsung = await prisma.workspaceProject.create({
    data: {
      tenantId,
      clientId: clientSamsung.id,
      projectCode: 'SSDB',
      name: 'Samsung Sales DashBoard',
      description: 'Analytics, data pipelines, and reporting panel for regional sales metrics.',
      projectType: 'Data Analytics',
      deliveryModel: 'Time & Materials',
      status: 'completed',
      priority: 'high',
      startDate: new Date('2026-06-01T00:00:00Z'),
      targetDate: new Date('2026-07-31T23:59:59Z'),
      actualEndDate: new Date('2026-08-01T18:00:00Z'),
      managerEmployeeId: pmEmployee.id,
      createdByMembershipId: pmEmployee.membershipId
    }
  });

  const projPaytm = await prisma.workspaceProject.create({
    data: {
      tenantId,
      clientId: clientPaytm.id,
      projectCode: 'PUPI',
      name: 'PayTM UPI Wallet',
      description: 'UPI transaction flow integrations, merchant callbacks, and wallet UI refactoring.',
      projectType: 'Fintech Mobile',
      deliveryModel: 'Fixed Price',
      status: 'completed',
      priority: 'critical',
      startDate: new Date('2026-06-01T00:00:00Z'),
      targetDate: new Date('2026-07-31T23:59:59Z'),
      actualEndDate: new Date('2026-08-01T18:00:00Z'),
      managerEmployeeId: pmEmployee.id,
      createdByMembershipId: pmEmployee.membershipId
    }
  });

  // 5. Add Members
  console.log('Setting up project members...');
  const allEmployees = [pmEmployee, qaEmployee, dev1Employee, dev2Employee, dev3Employee];
  for (const emp of allEmployees) {
    await prisma.workspaceProjectMember.create({
      data: {
        tenantId,
        projectId: projSamsung.id,
        employeeId: emp.id,
        canManageCategories: emp.id === pmEmployee.id || emp.id === dev1Employee.id,
        note: emp.id === pmEmployee.id ? 'Project Manager' : 'Project Delivery Team',
        addedByMembershipId: pmEmployee.membershipId
      }
    });

    await prisma.workspaceProjectMember.create({
      data: {
        tenantId,
        projectId: projPaytm.id,
        employeeId: emp.id,
        canManageCategories: emp.id === pmEmployee.id || emp.id === dev1Employee.id,
        note: emp.id === pmEmployee.id ? 'Project Manager' : 'Project Delivery Team',
        addedByMembershipId: pmEmployee.membershipId
      }
    });
  }

  // 6. Create Categories
  console.log('Seeding project categories...');
  const samsungCategories = ['Analytics & Charts', 'Sales API Integration', 'QA Testing', 'Project Management'];
  const paytmCategories = ['UPI Gateway Integration', 'Security & Auth', 'Wallet UI/UX', 'Quality Assurance', 'Project Management'];

  const samsungCatRows = [];
  for (const catName of samsungCategories) {
    const row = await prisma.workCategory.create({
      data: {
        tenantId,
        name: catName,
        description: `${catName} deliverables for Samsung Sales DashBoard.`,
        createdByMembershipId: pmEmployee.membershipId,
        createdByEmployeeId: pmEmployee.id,
        workspaceProjectId: projSamsung.id
      }
    });
    samsungCatRows.push(row);
  }

  const paytmCatRows = [];
  for (const catName of paytmCategories) {
    const row = await prisma.workCategory.create({
      data: {
        tenantId,
        name: catName,
        description: `${catName} deliverables for PayTM UPI Wallet.`,
        createdByMembershipId: pmEmployee.membershipId,
        createdByEmployeeId: pmEmployee.id,
        workspaceProjectId: projPaytm.id
      }
    });
    paytmCatRows.push(row);
  }

  const projectData = {
    samsung: { id: projSamsung.id, categories: samsungCatRows },
    paytm: { id: projPaytm.id, categories: paytmCatRows }
  };

  // Helper to map category/project based on role
  function resolveCategoryAndProject(role, projectChoice) {
    const proj = projectChoice === 'samsung' ? projectData.samsung : projectData.paytm;
    let catName;
    if (role === 'pm') {
      catName = 'Project Management';
    } else if (role === 'qa') {
      catName = projectChoice === 'samsung' ? 'QA Testing' : 'Quality Assurance';
    } else {
      const devCats = projectChoice === 'samsung'
        ? ['Analytics & Charts', 'Sales API Integration']
        : ['UPI Gateway Integration', 'Security & Auth', 'Wallet UI/UX'];
      catName = devCats[Math.floor(Math.random() * devCats.length)];
    }
    const cat = proj.categories.find(c => c.name === catName);
    return { projectId: proj.id, categoryId: cat.id };
  }

  // 7. Loop over ALL Dates: June 1, 2026 to July 31, 2026 (No skipping weekends!)
  console.log('Generating daily scheduled tasks and timesheets for all 61 calendar days...');
  const startDate = new Date('2026-06-01T00:00:00Z');
  const endDate = new Date('2026-07-31T23:59:59Z');
  const dates = [];
  let current = new Date(startDate);
  while (current <= endDate) {
    dates.push(new Date(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  // Active Multi-day task states per employee
  const activeTasksState = {
    pm: [],
    qa: [],
    dev1: [],
    dev2: [],
    dev3: []
  };

  const teamConfig = [
    { key: 'pm', emp: pmEmployee },
    { key: 'qa', emp: qaEmployee },
    { key: 'dev1', emp: dev1Employee },
    { key: 'dev2', emp: dev2Employee },
    { key: 'dev3', emp: dev3Employee }
  ];

  let taskCounter = 0;
  let logCounter = 0;

  for (let dayIdx = 0; dayIdx < dates.length; dayIdx++) {
    const currentDate = dates[dayIdx];
    const dateStr = currentDate.toISOString().split('T')[0];

    for (const member of teamConfig) {
      const role = member.key;
      const emp = member.emp;
      const activeList = activeTasksState[role];

      // Filter carried over tasks
      const carryOverTasks = activeList.filter(t => t.completedDayIndex >= dayIdx);

      // Randomly select target task count for today: 3 to 5 tasks
      let targetTaskCount = Math.floor(Math.random() * 3) + 3; // 3, 4, or 5
      
      const carryOverCount = carryOverTasks.length;
      const newTasksToStart = Math.max(0, targetTaskCount - carryOverCount);
      const totalTasksTodayCount = carryOverCount + newTasksToStart;

      // Determine Daily total duration (420-480)
      const possibleDurations = [420, 435, 450, 465, 480];
      const dailyMinutes = possibleDurations[Math.floor(Math.random() * possibleDurations.length)];

      const splits = splitDuration(dailyMinutes, totalTasksTodayCount);
      
      // Build task queue for today
      const tasksToday = [];
      
      // 1. Add carry-over tasks
      for (let i = 0; i < carryOverCount; i++) {
        tasksToday.push({
          taskMeta: carryOverTasks[i],
          isNew: false
        });
      }

      // 2. Generate new tasks
      const newTitles = getDailyTaskTitles(role, newTasksToStart);
      for (let i = 0; i < newTasksToStart; i++) {
        const projectChoice = Math.random() > 0.5 ? 'samsung' : 'paytm';
        const { projectId, categoryId } = resolveCategoryAndProject(role, projectChoice);
        const titlePrefix = projectChoice === 'samsung' ? '[Samsung] ' : '[PayTM] ';
        const title = titlePrefix + newTitles[i];

        const isMultiDay = Math.random() > 0.7; // 30% chance for multi-day task
        let completedDayIndex = dayIdx;
        let dueDateDayIndex = dayIdx;
        let isDelayed = false;

        if (isMultiDay && dayIdx < dates.length - 1) {
          const span = Math.floor(Math.random() * 3) + 2; // 2, 3, or 4 days
          completedDayIndex = Math.min(dates.length - 1, dayIdx + span - 1);
          
          isDelayed = Math.random() > 0.7;
          if (isDelayed && completedDayIndex > dayIdx) {
            dueDateDayIndex = Math.max(dayIdx, completedDayIndex - 1);
          } else {
            dueDateDayIndex = completedDayIndex;
          }
        }

        tasksToday.push({
          taskMeta: {
            title,
            projectId,
            categoryId,
            completedDayIndex,
            dueDateDayIndex,
            isDelayed,
            createdDate: currentDate,
            dueDate: dates[dueDateDayIndex],
            dbTaskId: null
          },
          isNew: true
        });
      }

      activeTasksState[role] = carryOverTasks.filter(t => t.completedDayIndex > dayIdx);

      // Process today's tasks & create logs
      for (let i = 0; i < totalTasksTodayCount; i++) {
        const item = tasksToday[i];
        const minutes = splits[i];

        let dbTaskId;

        if (item.isNew) {
          const finishesToday = item.taskMeta.completedDayIndex === dayIdx;
          const status = finishesToday ? 'completed' : 'in_progress';
          const completedAt = finishesToday ? currentDate : null;

          const task = await prisma.workTask.create({
            data: {
              tenantId,
              categoryId: item.taskMeta.categoryId,
              workspaceProjectId: item.taskMeta.projectId,
              title: item.taskMeta.title,
              description: `Daily operational deliverable: ${item.taskMeta.title}.`,
              assigneeEmployeeId: emp.id,
              assigneeMembershipId: emp.membershipId,
              assignedByMembershipId: pmEmployee.membershipId,
              createdByEmployeeId: pmEmployee.id,
              createdByMembershipId: pmEmployee.membershipId,
              startDate: currentDate,
              dueDate: item.taskMeta.dueDate,
              completedAt,
              status,
              priority: Math.random() > 0.7 ? 'high' : 'medium',
              taskType: 'normal',
              estimatedMinutes: minutes
            }
          });
          taskCounter++;
          dbTaskId = task.id;
          item.taskMeta.dbTaskId = dbTaskId;

          if (!finishesToday) {
            activeTasksState[role].push(item.taskMeta);
          }
        } else {
          dbTaskId = item.taskMeta.dbTaskId;
          const finishesToday = item.taskMeta.completedDayIndex === dayIdx;

          if (finishesToday) {
            await prisma.workTask.update({
              where: { id: dbTaskId },
              data: {
                status: 'completed',
                completedAt: currentDate
              }
            });
          }
        }

        // Create Time Log
        await prisma.workTimeLog.create({
          data: {
            tenantId,
            taskId: dbTaskId,
            employeeId: emp.id,
            membershipId: emp.membershipId,
            logDate: currentDate,
            minutesSpent: minutes,
            notes: `Logged time for daily task execution: ${item.taskMeta.title}.`
          }
        });
        logCounter++;
      }
    }
  }

  // 8. Add Project Signoff tasks (August 1, 2026)
  console.log('Seeding project completion reviews for August 1, 2026...');
  const signoffDate = new Date('2026-08-01T12:00:00Z');

  // PM Samsung Signoff
  const tPmSamsung = await prisma.workTask.create({
    data: {
      tenantId,
      categoryId: projectData.samsung.categories.find(c => c.name === 'Project Management').id,
      workspaceProjectId: projSamsung.id,
      title: '[Samsung] Final Deliverables Review & Client Signoff',
      description: 'Perform final review of sales dashboard, verify metrics, and complete client hand-off.',
      assigneeEmployeeId: pmEmployee.id,
      assigneeMembershipId: pmEmployee.membershipId,
      assignedByMembershipId: pmEmployee.membershipId,
      createdByEmployeeId: pmEmployee.id,
      createdByMembershipId: pmEmployee.membershipId,
      startDate: signoffDate,
      dueDate: signoffDate,
      completedAt: signoffDate,
      status: 'completed',
      priority: 'high',
      taskType: 'normal',
      estimatedMinutes: 240
    }
  });
  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: tPmSamsung.id,
      employeeId: pmEmployee.id,
      membershipId: pmEmployee.membershipId,
      logDate: signoffDate,
      minutesSpent: 240,
      notes: 'Final stakeholder alignment and deployment checklist sign-off.'
    }
  });
  taskCounter++;
  logCounter++;

  // QA Samsung Signoff
  const tQaSamsung = await prisma.workTask.create({
    data: {
      tenantId,
      categoryId: projectData.samsung.categories.find(c => c.name === 'QA Testing').id,
      workspaceProjectId: projSamsung.id,
      title: '[Samsung] Final Regression Run & Security Verification',
      description: 'Run final automation checks on Samsung DashBoard staging environment.',
      assigneeEmployeeId: qaEmployee.id,
      assigneeMembershipId: qaEmployee.membershipId,
      assignedByMembershipId: pmEmployee.membershipId,
      createdByEmployeeId: pmEmployee.id,
      createdByMembershipId: pmEmployee.membershipId,
      startDate: signoffDate,
      dueDate: signoffDate,
      completedAt: signoffDate,
      status: 'completed',
      priority: 'high',
      taskType: 'normal',
      estimatedMinutes: 240
    }
  });
  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: tQaSamsung.id,
      employeeId: qaEmployee.id,
      membershipId: qaEmployee.membershipId,
      logDate: signoffDate,
      minutesSpent: 240,
      notes: 'Certified the final build of the Samsung Sales dashboard.'
    }
  });
  taskCounter++;
  logCounter++;

  // PM PayTM Signoff
  const tPmPaytm = await prisma.workTask.create({
    data: {
      tenantId,
      categoryId: projectData.paytm.categories.find(c => c.name === 'Project Management').id,
      workspaceProjectId: projPaytm.id,
      title: '[PayTM] Final Wallet Integrations Review & Signoff',
      description: 'Conduct final alignment review for UPI wallet payment gateways.',
      assigneeEmployeeId: pmEmployee.id,
      assigneeMembershipId: pmEmployee.membershipId,
      assignedByMembershipId: pmEmployee.membershipId,
      createdByEmployeeId: pmEmployee.id,
      createdByMembershipId: pmEmployee.membershipId,
      startDate: signoffDate,
      dueDate: signoffDate,
      completedAt: signoffDate,
      status: 'completed',
      priority: 'high',
      taskType: 'normal',
      estimatedMinutes: 240
    }
  });
  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: tPmPaytm.id,
      employeeId: pmEmployee.id,
      membershipId: pmEmployee.membershipId,
      logDate: signoffDate,
      minutesSpent: 240,
      notes: 'Signed off on UPI integrations and PayTM merchant checkout pages.'
    }
  });
  taskCounter++;
  logCounter++;

  // QA PayTM Signoff
  const tQaPaytm = await prisma.workTask.create({
    data: {
      tenantId,
      categoryId: projectData.paytm.categories.find(c => c.name === 'Quality Assurance').id,
      workspaceProjectId: projPaytm.id,
      title: '[PayTM] Final Payment flow regression audit',
      description: 'Confirm security and payment callback testing checklists are complete.',
      assigneeEmployeeId: qaEmployee.id,
      assigneeMembershipId: qaEmployee.membershipId,
      assignedByMembershipId: pmEmployee.membershipId,
      createdByEmployeeId: pmEmployee.id,
      createdByMembershipId: pmEmployee.membershipId,
      startDate: signoffDate,
      dueDate: signoffDate,
      completedAt: signoffDate,
      status: 'completed',
      priority: 'high',
      taskType: 'normal',
      estimatedMinutes: 240
    }
  });
  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: tQaPaytm.id,
      employeeId: qaEmployee.id,
      membershipId: qaEmployee.membershipId,
      logDate: signoffDate,
      minutesSpent: 240,
      notes: 'UPI merchant API load testing and payment callbacks verified.'
    }
  });
  taskCounter++;
  logCounter++;

  console.log('=== SEEDING SUMMARY ===');
  console.log(`- Workspace Clients seeded: 2`);
  console.log(`- Workspace Projects seeded: 2 (SSDB & PUPI, both COMPLETED)`);
  console.log(`- Calendar Days seeded: ${dates.length} days (Includes weekends)`);
  console.log(`- Total Tasks created: ${taskCounter} tasks`);
  console.log(`- Total Time Logs created: ${logCounter} logs`);
  console.log('\nDatabase Seeding successfully completed!');
}

main()
  .catch(async (e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
