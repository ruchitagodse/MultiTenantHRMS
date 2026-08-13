import { PrismaClient, Prisma } from '@prisma/client';

const getBandsData = () => {
  const baseBands = [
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
    },
    {
      code: 'B9',
      name: 'Director',
      description: 'Senior executive directing a division or major function',
      minExperienceYears: 18,
      maxExperienceYears: null,
      gradeCode: 'G9',
      gradeName: 'Director',
      minSalary: 5000000,
      maxSalary: 9000000,
      policyNotes: 'Strategic leadership of business divisions and functional alignments',
    },
    {
      code: 'B10',
      name: 'Vice President',
      description: 'Executive officer leading strategic organizational portfolios',
      minExperienceYears: 20,
      maxExperienceYears: null,
      gradeCode: 'G10',
      gradeName: 'Vice President',
      minSalary: 7500000,
      maxSalary: 12000000,
      policyNotes: 'Board-level reporting and key organizational stewardship',
    },
    {
      code: 'B11',
      name: 'Chief Executive Officer',
      description: 'Highest-ranking executive responsible for overall organizational success',
      minExperienceYears: 22,
      maxExperienceYears: null,
      gradeCode: 'G11',
      gradeName: 'Executive Board',
      minSalary: 12000000,
      maxSalary: 25000000,
      policyNotes: 'Ultimate organizational policy and strategic direction',
    }
  ];

  const bandNames = [
    'Senior Director',
    'Executive Director',
    'Managing Director',
    'Senior Managing Director',
    'Associate Vice President',
    'Assistant Vice President',
    'Regional Vice President',
    'Senior Vice President',
    'Executive Vice President',
    'Chief Marketing Officer',
    'Chief Financial Officer',
    'Chief Operating Officer',
    'Chief Technology Officer',
    'Chief Information Officer',
    'Chief Information Security Officer',
    'Chief Product Officer',
    'Chief Revenue Officer',
    'Chief People Officer',
    'President',
    'Executive President',
    'Senior President',
    'Board Advisor',
    'Advisory Consultant',
    'Chief Legal Officer',
    'General Counsel',
    'Deputy Director',
    'Associate Director',
    'Staff Director',
    'Principal Director',
    'Regional Head',
    'General Manager',
    'Senior General Manager',
    'Principal General Manager',
    'Chief of Staff',
    'Executive Chairman',
    'Vice Chairman',
    'Chairman',
    'Senior Chairman',
    'Board Member'
  ];

  for (let i = 12; i <= 50; i++) {
    const index = i - 12;
    const name = bandNames[index] || `Executive Band Level ${i}`;
    const minExp = 15 + Math.floor((i - 12) / 2);
    const minSal = 4000000 + (i - 12) * 500000;
    const maxSal = minSal + 3000000;
    
    baseBands.push({
      code: `B${i}`,
      name,
      description: `Executive management band for ${name} (Level ${i})`,
      minExperienceYears: minExp,
      maxExperienceYears: null,
      gradeCode: `G${i}`,
      gradeName: name,
      minSalary: minSal,
      maxSalary: maxSal,
      policyNotes: `Standard guidance and eligibility criteria for ${name} at Level ${i}`
    });
  }

  return baseBands;
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    // Fetch all tenants
    const tenants = await prisma.tenant.findMany();
    console.log(`Found ${tenants.length} tenants in the database.`);

    const bandsData = getBandsData();
    console.log(`Prepared ${bandsData.length} bands (B1 to B50) for seeding.`);

    for (const tenant of tenants) {
      console.log(`Seeding bands for tenant: ${tenant.name} (${tenant.id})`);
      
      for (const data of bandsData) {
        const metadataJson = data.policyNotes ? { policyNotes: data.policyNotes } : Prisma.DbNull;

        const existingBand = await prisma.employeeBand.findFirst({
          where: {
            tenantId: tenant.id,
            OR: [
              { code: data.code },
              { name: data.name }
            ]
          }
        });

        if (existingBand) {
          // Update
          await prisma.employeeBand.update({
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
        } else {
          // Create
          await prisma.employeeBand.create({
            data: {
              tenantId: tenant.id,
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
        }
      }
      const count = await prisma.employeeBand.count({ where: { tenantId: tenant.id } });
      console.log(`Seeded successfully! Total bands for ${tenant.name}: ${count}`);
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
