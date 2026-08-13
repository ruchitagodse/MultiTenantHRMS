import { PrismaClient, Prisma } from '@prisma/client';

const tenantId = 'cmp27ofpx0005uugg6acdg6ux'; // karuyaki

const bandsData = [
  {
    code: 'B1',
    name: 'Trainee / Intern',
    description: 'Entry-level employees undergoing training and skill development',
    minExperienceYears: 0,
    maxExperienceYears: 1,
    gradeCode: 'G1',
    gradeName: 'Entry',
    minSalary: 180000,
    maxSalary: 300000,
    policyNotes: 'Suitable for freshers, interns and trainees',
  },
  {
    code: 'B2',
    name: 'Junior / Associate',
    description: 'Employees handling defined tasks with limited supervision',
    minExperienceYears: 1,
    maxExperienceYears: 3,
    gradeCode: 'G2',
    gradeName: 'Associate',
    minSalary: 300000,
    maxSalary: 500000,
    policyNotes: 'Requires basic technical or functional proficiency',
  },
  {
    code: 'B3',
    name: 'Professional / Senior',
    description: 'Experienced employees independently handling responsibilities',
    minExperienceYears: 3,
    maxExperienceYears: 6,
    gradeCode: 'G3',
    gradeName: 'Professional',
    minSalary: 500000,
    maxSalary: 900000,
    policyNotes: 'Expected to work independently and handle complex tasks',
  },
  {
    code: 'B4',
    name: 'Lead',
    description: 'Experienced professionals responsible for technical or functional leadership',
    minExperienceYears: 5,
    maxExperienceYears: 8,
    gradeCode: 'G4',
    gradeName: 'Lead',
    minSalary: 800000,
    maxSalary: 1400000,
    policyNotes: 'May lead a team, project or functional area',
  },
  {
    code: 'B5',
    name: 'Manager',
    description: 'Responsible for team performance, delivery and people management',
    minExperienceYears: 7,
    maxExperienceYears: 12,
    gradeCode: 'G5',
    gradeName: 'Manager',
    minSalary: 1200000,
    maxSalary: 2000000,
    policyNotes: 'Responsible for team goals, performance and delivery',
  },
  {
    code: 'B6',
    name: 'Senior Manager',
    description: 'Manages multiple teams/functions and strategic responsibilities',
    minExperienceYears: 10,
    maxExperienceYears: 15,
    gradeCode: 'G6',
    gradeName: 'Senior Manager',
    minSalary: 1800000,
    maxSalary: 3000000,
    policyNotes: 'Handles larger teams, budgets and cross-functional initiatives',
  },
  {
    code: 'B7',
    name: 'Head',
    description: 'Leads a major business or functional department',
    minExperienceYears: 12,
    maxExperienceYears: null,
    gradeCode: 'G7',
    gradeName: 'Department Head',
    minSalary: 2500000,
    maxSalary: 4500000,
    policyNotes: 'Responsible for department strategy and business outcomes',
  },
  {
    code: 'B8',
    name: 'Leadership',
    description: 'Executive-level organizational leadership',
    minExperienceYears: 15,
    maxExperienceYears: null,
    gradeCode: 'G8',
    gradeName: 'Leadership',
    minSalary: 3500000,
    maxSalary: 7500000,
    policyNotes: 'Organization-wide strategic responsibility',
  }
];

const main = async () => {
  const prisma = new PrismaClient();
  try {
    // Verify tenant exists
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId }
    });
    if (!tenant) {
      throw new Error(`Tenant with ID ${tenantId} not found in the database.`);
    }
    console.log(`Found Tenant: ${tenant.name} (${tenant.id})`);

    console.log(`Seeding ${bandsData.length} employee bands...`);

    for (const data of bandsData) {
      const metadataJson = data.policyNotes ? { policyNotes: data.policyNotes } : Prisma.DbNull;

      // Check if band code already exists
      const existingBand = await prisma.employeeBand.findFirst({
        where: {
          tenantId,
          OR: [
            { code: data.code },
            { name: data.name }
          ]
        }
      });

      if (existingBand) {
        console.log(`Band with code "${data.code}" or name "${data.name}" already exists. Updating...`);
        const updated = await prisma.employeeBand.update({
          where: { id: existingBand.id },
          data: {
            code: data.code,
            name: data.name,
            description: data.description,
            minExperienceYears: data.minExperienceYears !== null ? new Prisma.Decimal(data.minExperienceYears) : null,
            maxExperienceYears: data.maxExperienceYears !== null ? new Prisma.Decimal(data.maxExperienceYears) : null,
            gradeCode: data.gradeCode,
            gradeName: data.gradeName,
            minSalary: data.minSalary !== null ? new Prisma.Decimal(data.minSalary) : null,
            maxSalary: data.maxSalary !== null ? new Prisma.Decimal(data.maxSalary) : null,
            metadataJson
          }
        });
        console.log(`Updated Employee Band: ${updated.code} - ${updated.name}`);
      } else {
        const created = await prisma.employeeBand.create({
          data: {
            tenantId,
            code: data.code,
            name: data.name,
            description: data.description,
            minExperienceYears: data.minExperienceYears !== null ? new Prisma.Decimal(data.minExperienceYears) : null,
            maxExperienceYears: data.maxExperienceYears !== null ? new Prisma.Decimal(data.maxExperienceYears) : null,
            gradeCode: data.gradeCode,
            gradeName: data.gradeName,
            minSalary: data.minSalary !== null ? new Prisma.Decimal(data.minSalary) : null,
            maxSalary: data.maxSalary !== null ? new Prisma.Decimal(data.maxSalary) : null,
            metadataJson,
            status: 'active'
          }
        });
        console.log(`Created Employee Band: ${created.code} - ${created.name}`);
      }
    }

    console.log('Seeding completed successfully!');
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
