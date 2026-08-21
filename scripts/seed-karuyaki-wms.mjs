import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const clientCodes = ['GOOGLE', 'META', 'MICROSOFT'];

async function main() {
  console.log('=== STARTING SEEDING FOR KARUYAKI WMS TEST DATA ===\n');

  // 1. Resolve Tenant
  const tenant = await prisma.tenant.findUnique({
    where: { subdomain: 'karuyaki' }
  });
  if (!tenant) {
    throw new Error('Tenant karuyaki not found');
  }
  const tenantId = tenant.id;
  console.log(`Resolved Tenant: ${tenant.name} (${tenantId})`);

  // 2. Resolve Employees
  const employees = await prisma.employee.findMany({
    where: { tenantId },
    include: { membership: true }
  });
  console.log(`Resolved ${employees.length} employees for the tenant.`);

  const getEmp = (email) => {
    const emp = employees.find(e => e.email.toLowerCase() === email.toLowerCase());
    if (!emp) {
      console.warn(`Warning: Employee with email ${email} not found. Falling back to first employee.`);
      return employees[0];
    }
    return emp;
  };

  // Mapped roles
  const pmFaisal = getEmp('faisal.shaikh@karuyaki.com');
  const pmPrasad = getEmp('prasad.mhaismale@karuyaki.com');
  const pmRahul = getEmp('rahul.manchanda@karuyaki.com');
  const empRajeev = getEmp('rajeev.ubhe@karuyaki.com');
  const empBhagesh = getEmp('bhagesh.khavshe@karuyaki.com');
  const empDnyanesh = getEmp('dnyanesh.chavan@karuyaki.com');
  const empKhizar = getEmp('khizar.shaikh@karuyaki.com');
  const empGanesh = getEmp('ganesh.pitre@karuyaki.com');
  const empKrishna = getEmp('krishna.iyengar@karuyaki.com');
  const empRuchita = getEmp('ruchita.godse@ujustbe.com');
  const empAvanti = getEmp('avanti.patil@ujustbe.com');

  if (!pmFaisal.membershipId) {
    throw new Error("Default PM (Faisal Shaikh) is missing a membership ID");
  }

  // 3. Clean up old data for client codes GOOGLE, META, MICROSOFT
  console.log('\nCleaning up old GOOGLE, META, and MICROSOFT client/project/task data...');
  const clientsToDelete = await prisma.workspaceClient.findMany({
    where: { tenantId, clientCode: { in: clientCodes } }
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
  console.log('✅ Clean up completed.');

  // 4. Create Clients
  console.log('\nSeeding new workspace clients...');
  
  const clientGoogle = await prisma.workspaceClient.create({
    data: {
      tenantId,
      clientCode: 'GOOGLE',
      displayName: 'Google LLC',
      legalName: 'Google LLC',
      industry: 'Technology & Cloud',
      website: 'https://google.com',
      primaryEmail: 'partner-relations@google.com',
      primaryPhone: '+1-650-253-0000',
      status: 'active',
      createdByMembershipId: pmFaisal.membershipId,
      contacts: {
        create: [
          {
            tenantId,
            name: 'Sundar Pichai',
            designation: 'CEO',
            email: 'sundar@google.com',
            isPrimary: false,
            createdByMembershipId: pmFaisal.membershipId
          },
          {
            tenantId,
            name: 'Partnerships Team',
            designation: 'Partner Lead',
            email: 'partners@google.com',
            isPrimary: true,
            createdByMembershipId: pmFaisal.membershipId
          }
        ]
      }
    }
  });

  const clientMeta = await prisma.workspaceClient.create({
    data: {
      tenantId,
      clientCode: 'META',
      displayName: 'Meta Platforms',
      legalName: 'Meta Platforms, Inc.',
      industry: 'Social Media & AR/VR',
      website: 'https://meta.com',
      primaryEmail: 'contact@meta.com',
      primaryPhone: '+1-650-543-4800',
      status: 'active',
      createdByMembershipId: pmFaisal.membershipId,
      contacts: {
        create: [
          {
            tenantId,
            name: 'Mark Zuckerberg',
            designation: 'CEO',
            email: 'zuck@meta.com',
            isPrimary: false,
            createdByMembershipId: pmFaisal.membershipId
          },
          {
            tenantId,
            name: 'Developer Relations',
            designation: 'Dev Rel Lead',
            email: 'dev-support@meta.com',
            isPrimary: true,
            createdByMembershipId: pmFaisal.membershipId
          }
        ]
      }
    }
  });

  const clientMicrosoft = await prisma.workspaceClient.create({
    data: {
      tenantId,
      clientCode: 'MICROSOFT',
      displayName: 'Microsoft Corp',
      legalName: 'Microsoft Corporation',
      industry: 'Enterprise Software & Cloud',
      website: 'https://microsoft.com',
      primaryEmail: 'info@microsoft.com',
      primaryPhone: '+1-425-882-8080',
      status: 'active',
      createdByMembershipId: pmFaisal.membershipId,
      contacts: {
        create: [
          {
            tenantId,
            name: 'Satya Nadella',
            designation: 'CEO',
            email: 'satya@microsoft.com',
            isPrimary: false,
            createdByMembershipId: pmFaisal.membershipId
          },
          {
            tenantId,
            name: 'Enterprise Sales',
            designation: 'Sales Lead',
            email: 'enterprise@microsoft.com',
            isPrimary: true,
            createdByMembershipId: pmFaisal.membershipId
          }
        ]
      }
    }
  });

  console.log('✅ Clients seeded successfully.');

  // 5. Create Projects
  console.log('\nSeeding workspace projects...');

  // Google Project
  const projGoogle = await prisma.workspaceProject.create({
    data: {
      tenantId,
      clientId: clientGoogle.id,
      projectCode: 'G-SEARCH',
      name: 'Google Search Optimization',
      description: 'Refactoring search indices, core algorithms optimization, and performance optimization.',
      projectType: 'Web Development',
      deliveryModel: 'Time & Materials',
      status: 'active',
      priority: 'high',
      startDate: new Date('2026-08-01T00:00:00Z'),
      targetDate: new Date('2026-12-31T23:59:59Z'),
      managerEmployeeId: pmFaisal.id,
      createdByMembershipId: pmFaisal.membershipId
    }
  });

  // Meta Project
  const projMeta = await prisma.workspaceProject.create({
    data: {
      tenantId,
      clientId: clientMeta.id,
      projectCode: 'M-VERSE',
      name: 'Metaverse Avatars Integration',
      description: 'Designing and integrating high-fidelity avatars into internal web conferencing platform.',
      projectType: 'VR Development',
      deliveryModel: 'Fixed Price',
      status: 'planned',
      priority: 'medium',
      startDate: new Date('2026-09-01T00:00:00Z'),
      targetDate: new Date('2027-03-31T23:59:59Z'),
      managerEmployeeId: pmPrasad.id,
      createdByMembershipId: pmPrasad.membershipId || pmFaisal.membershipId
    }
  });

  // Microsoft Project
  const projMicrosoft = await prisma.workspaceProject.create({
    data: {
      tenantId,
      clientId: clientMicrosoft.id,
      projectCode: 'MS-AZURE',
      name: 'Azure Cloud Migration',
      description: 'Migrating legacy client workloads from on-premise servers to Azure Virtual Machines.',
      projectType: 'Cloud Consulting',
      deliveryModel: 'Time & Materials',
      status: 'active',
      priority: 'critical',
      startDate: new Date('2026-07-15T00:00:00Z'),
      targetDate: new Date('2026-10-31T23:59:59Z'),
      managerEmployeeId: pmRahul.id,
      createdByMembershipId: pmRahul.membershipId || pmFaisal.membershipId
    }
  });

  console.log('✅ Projects seeded successfully.');

  // 6. Setup Project Members
  console.log('\nSetting up project members...');

  // G-SEARCH members: Faisal (PM), Bhagesh, Dnyanesh, Khizar
  const gSearchTeam = [
    { emp: pmFaisal, note: 'Project Manager', canManage: true },
    { emp: empBhagesh, note: 'Frontend Engineer', canManage: false },
    { emp: empDnyanesh, note: 'Backend Engineer', canManage: false },
    { emp: empKhizar, note: 'QA Engineer', canManage: false }
  ];

  for (const teamMember of gSearchTeam) {
    await prisma.workspaceProjectMember.create({
      data: {
        tenantId,
        projectId: projGoogle.id,
        employeeId: teamMember.emp.id,
        canManageCategories: teamMember.canManage,
        note: teamMember.note,
        addedByMembershipId: pmFaisal.membershipId
      }
    });
  }

  // M-VERSE members: Prasad (PM), Ganesh, Avanti, Ruchita
  const mVerseTeam = [
    { emp: pmPrasad, note: 'Project Manager', canManage: true },
    { emp: empGanesh, note: 'Unity Developer', canManage: false },
    { emp: empAvanti, note: 'UI Designer', canManage: false },
    { emp: empRuchita, note: 'Scrum Master', canManage: true }
  ];

  for (const teamMember of mVerseTeam) {
    await prisma.workspaceProjectMember.create({
      data: {
        tenantId,
        projectId: projMeta.id,
        employeeId: teamMember.emp.id,
        canManageCategories: teamMember.canManage,
        note: teamMember.note,
        addedByMembershipId: pmPrasad.membershipId || pmFaisal.membershipId
      }
    });
  }

  // MS-AZURE members: Rahul (PM), Krishna, Ganesh, Faisal
  const msAzureTeam = [
    { emp: pmRahul, note: 'Project Manager', canManage: true },
    { emp: empKrishna, note: 'Cloud Solutions Architect', canManage: false },
    { emp: empGanesh, note: 'DevOps Engineer', canManage: false },
    { emp: pmFaisal, note: 'Senior Advisor', canManage: false }
  ];

  for (const teamMember of msAzureTeam) {
    await prisma.workspaceProjectMember.create({
      data: {
        tenantId,
        projectId: projMicrosoft.id,
        employeeId: teamMember.emp.id,
        canManageCategories: teamMember.canManage,
        note: teamMember.note,
        addedByMembershipId: pmRahul.membershipId || pmFaisal.membershipId
      }
    });
  }

  console.log('✅ Project members seeded successfully.');

  // 7. Seed Project Categories
  console.log('\nSeeding project categories...');

  const projCategories = [
    { name: 'Frontend Development', desc: 'Design systems, UI layout implementation, client-side views.' },
    { name: 'Backend Services', desc: 'Database connections, API integrations, microservices configuration.' },
    { name: 'Testing / Quality Assurance', desc: 'Unit testing, regression automation, security assessment.' },
    { name: 'Deployment & Infrastructure', desc: 'Terraform templates, Cloud console orchestration, pipelines.' },
    { name: 'Migration Audit', desc: 'Server topology audits, legacy inventory discovery.' },
    { name: 'Terraform & IaC', desc: 'Infrastructure as Code template definitions.' },
    { name: 'Data Migration', desc: 'Extract, Transform, Load processes for database schema migration.' },
    { name: 'Research & Dev', desc: 'Technological prototyping and feasibility studies.' }
  ];

  const catMap = {}; // Will hold key project_id:category_name -> category_id

  const seedCategory = async (projId, creatorEmp, name, desc) => {
    const cat = await prisma.workCategory.create({
      data: {
        tenantId,
        workspaceProjectId: projId,
        name,
        description: desc,
        createdByEmployeeId: creatorEmp.id,
        createdByMembershipId: creatorEmp.membershipId || pmFaisal.membershipId
      }
    });
    catMap[`${projId}:${name}`] = cat.id;
  };

  // Google categories
  await seedCategory(projGoogle.id, pmFaisal, 'Frontend Development', projCategories[0].desc);
  await seedCategory(projGoogle.id, pmFaisal, 'Backend Services', projCategories[1].desc);
  await seedCategory(projGoogle.id, pmFaisal, 'Testing / Quality Assurance', projCategories[2].desc);

  // Microsoft categories
  await seedCategory(projMicrosoft.id, pmRahul, 'Migration Audit', projCategories[4].desc);
  await seedCategory(projMicrosoft.id, pmRahul, 'Terraform & IaC', projCategories[5].desc);
  await seedCategory(projMicrosoft.id, pmRahul, 'Data Migration', projCategories[6].desc);

  // Meta categories
  await seedCategory(projMeta.id, pmPrasad, 'Research & Dev', projCategories[7].desc);

  console.log('✅ Project categories seeded successfully.');

  // 8. Seed Tasks and Time Logs
  console.log('\nSeeding tasks and time logs...');

  let tasksCount = 0;
  let logsCount = 0;

  // Google Tasks
  // Task 1: Wireframe UI - Completed
  const taskG1 = await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projGoogle.id,
      categoryId: catMap[`${projGoogle.id}:Frontend Development`],
      title: 'Design Search UI Wireframes',
      description: 'Sketch mobile & desktop views of search component using Figma.',
      assigneeEmployeeId: empBhagesh.id,
      assigneeMembershipId: empBhagesh.membershipId,
      assignedByMembershipId: pmFaisal.membershipId,
      createdByEmployeeId: pmFaisal.id,
      createdByMembershipId: pmFaisal.membershipId,
      priority: 'high',
      status: 'completed',
      startDate: new Date('2026-08-01T09:00:00Z'),
      completedAt: new Date('2026-08-05T18:00:00Z'),
      dueDate: new Date('2026-08-06T18:00:00Z'),
      estimatedMinutes: 480
    }
  });
  tasksCount++;

  // Logs for G1
  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskG1.id,
      employeeId: empBhagesh.id,
      membershipId: empBhagesh.membershipId,
      logDate: new Date('2026-08-03T17:00:00Z'),
      minutesSpent: 240,
      notes: 'Initial layouts and components drafted in Figma.'
    }
  });
  logsCount++;

  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskG1.id,
      employeeId: empBhagesh.id,
      membershipId: empBhagesh.membershipId,
      logDate: new Date('2026-08-05T16:30:00Z'),
      minutesSpent: 240,
      notes: 'Figma layout finalized, design review completed.'
    }
  });
  logsCount++;

  // Task 2: Autocomplete integration - In Progress
  const taskG2 = await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projGoogle.id,
      categoryId: catMap[`${projGoogle.id}:Backend Services`],
      title: 'Integrate Search Autocomplete API',
      description: 'Implement debounce on frontend input and connect with autocomplete API.',
      assigneeEmployeeId: empDnyanesh.id,
      assigneeMembershipId: empDnyanesh.membershipId,
      assignedByMembershipId: pmFaisal.membershipId,
      createdByEmployeeId: pmFaisal.id,
      createdByMembershipId: pmFaisal.membershipId,
      priority: 'medium',
      status: 'in_progress',
      startDate: new Date('2026-08-06T10:00:00Z'),
      dueDate: new Date('2026-08-20T18:00:00Z'),
      estimatedMinutes: 600
    }
  });
  tasksCount++;

  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskG2.id,
      employeeId: empDnyanesh.id,
      membershipId: empDnyanesh.membershipId,
      logDate: new Date('2026-08-07T15:00:00Z'),
      minutesSpent: 180,
      notes: 'Configured router handlers and API path callbacks.'
    }
  });
  logsCount++;

  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskG2.id,
      employeeId: empDnyanesh.id,
      membershipId: empDnyanesh.membershipId,
      logDate: new Date('2026-08-10T17:00:00Z'),
      minutesSpent: 240,
      notes: 'Implemented input debounce client logic.'
    }
  });
  logsCount++;

  // Task 3: Performance Optimization - Pending
  await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projGoogle.id,
      categoryId: catMap[`${projGoogle.id}:Frontend Development`],
      title: 'Performance Optimization of Results Page',
      description: 'Optimize page load times, images, and layout shifts.',
      assigneeEmployeeId: empKhizar.id,
      assigneeMembershipId: empKhizar.membershipId,
      assignedByMembershipId: pmFaisal.membershipId,
      createdByEmployeeId: pmFaisal.id,
      createdByMembershipId: pmFaisal.membershipId,
      priority: 'high',
      status: 'pending',
      startDate: new Date('2026-08-15T09:00:00Z'),
      dueDate: new Date('2026-08-25T18:00:00Z'),
      estimatedMinutes: 300
    }
  });
  tasksCount++;

  // Microsoft Tasks
  // Task 1: Audit Servers - Completed
  const taskM1 = await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projMicrosoft.id,
      categoryId: catMap[`${projMicrosoft.id}:Migration Audit`],
      title: 'Audit Existing Server Architecture',
      description: 'Identify service boundaries, database endpoints, and dependency mappings.',
      assigneeEmployeeId: empKrishna.id,
      assigneeMembershipId: empKrishna.membershipId,
      assignedByMembershipId: pmRahul.membershipId || pmFaisal.membershipId,
      createdByEmployeeId: pmRahul.id,
      createdByMembershipId: pmRahul.membershipId || pmFaisal.membershipId,
      priority: 'urgent',
      status: 'completed',
      startDate: new Date('2026-07-16T09:00:00Z'),
      completedAt: new Date('2026-07-20T18:00:00Z'),
      dueDate: new Date('2026-07-22T18:00:00Z'),
      estimatedMinutes: 960
    }
  });
  tasksCount++;

  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskM1.id,
      employeeId: empKrishna.id,
      membershipId: empKrishna.membershipId,
      logDate: new Date('2026-07-17T17:30:00Z'),
      minutesSpent: 480,
      notes: 'Traced database tables, dependencies, and network connections.'
    }
  });
  logsCount++;

  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskM1.id,
      employeeId: empKrishna.id,
      membershipId: empKrishna.membershipId,
      logDate: new Date('2026-07-20T17:00:00Z'),
      minutesSpent: 480,
      notes: 'Finalized architectural map, presented formal report to project manager.'
    }
  });
  logsCount++;

  // Task 2: Configure Terraform Templates - In Progress
  const taskM2 = await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projMicrosoft.id,
      categoryId: catMap[`${projMicrosoft.id}:Terraform & IaC`],
      title: 'Configure Terraform Templates',
      description: 'Define VPC configurations, subnet setups, and security groups using Terraform.',
      assigneeEmployeeId: empGanesh.id,
      assigneeMembershipId: empGanesh.membershipId,
      assignedByMembershipId: pmRahul.membershipId || pmFaisal.membershipId,
      createdByEmployeeId: pmRahul.id,
      createdByMembershipId: pmRahul.membershipId || pmFaisal.membershipId,
      priority: 'high',
      status: 'in_progress',
      startDate: new Date('2026-07-22T09:00:00Z'),
      dueDate: new Date('2026-08-30T18:00:00Z'),
      estimatedMinutes: 720
    }
  });
  tasksCount++;

  await prisma.workTimeLog.create({
    data: {
      tenantId,
      taskId: taskM2.id,
      employeeId: empGanesh.id,
      membershipId: empGanesh.membershipId,
      logDate: new Date('2026-07-25T16:00:00Z'),
      minutesSpent: 360,
      notes: 'Created initial draft config files for cloud network topologies.'
    }
  });
  logsCount++;

  // Task 3: Migrate DB - Pending
  await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projMicrosoft.id,
      categoryId: catMap[`${projMicrosoft.id}:Data Migration`],
      title: 'Migrate Database Schema to Azure Postgres',
      description: 'Write conversion SQL scripts and execute test migrations.',
      assigneeEmployeeId: pmFaisal.id,
      assigneeMembershipId: pmFaisal.membershipId,
      assignedByMembershipId: pmRahul.membershipId || pmFaisal.membershipId,
      createdByEmployeeId: pmRahul.id,
      createdByMembershipId: pmRahul.membershipId || pmFaisal.membershipId,
      priority: 'high',
      status: 'pending',
      startDate: new Date('2026-08-01T09:00:00Z'),
      dueDate: new Date('2026-09-10T18:00:00Z'),
      estimatedMinutes: 480
    }
  });
  tasksCount++;

  // Meta Tasks
  // Task 1: Research Meta SDK - Pending
  await prisma.workTask.create({
    data: {
      tenantId,
      workspaceProjectId: projMeta.id,
      categoryId: catMap[`${projMeta.id}:Research & Dev`],
      title: 'Research Meta Avatar SDK Version 2',
      description: 'Investigate backward-compatibility issues and client-side setup constraints.',
      assigneeEmployeeId: empGanesh.id,
      assigneeMembershipId: empGanesh.membershipId,
      assignedByMembershipId: pmPrasad.membershipId || pmFaisal.membershipId,
      createdByEmployeeId: pmPrasad.id,
      createdByMembershipId: pmPrasad.membershipId || pmFaisal.membershipId,
      priority: 'medium',
      status: 'pending',
      startDate: new Date('2026-09-01T09:00:00Z'),
      dueDate: new Date('2026-09-15T18:00:00Z'),
      estimatedMinutes: 480
    }
  });
  tasksCount++;

  console.log('✅ Tasks and time logs seeded successfully.');

  console.log('\n=== SEEDING SUMMARY ===');
  console.log(`- Clients Created: 3`);
  console.log(`- Projects Created: 3`);
  console.log(`- Project Members Mapped: 12`);
  console.log(`- Project Categories Created: 7`);
  console.log(`- Tasks Created: ${tasksCount}`);
  console.log(`- Time Logs Created: ${logsCount}`);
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
