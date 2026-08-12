import { PrismaClient, Prisma } from '@prisma/client';

const tenantId = 'cmp27ofpx0005uugg6acdg6ux'; // karuyaki

const generateAdditionalBands = () => {
  const bands = [];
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
    
    // Programmatic progression for experience and salary
    const minExp = 15 + Math.floor((i - 12) / 2);
    const minSal = 4000000 + (i - 12) * 500000; // starts at 40 LPA and increases by 5 LPA per level
    const maxSal = minSal + 3000000; // max salary is min + 30 LPA
    
    bands.push({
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
  return bands;
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId }
    });
    if (!tenant) {
      throw new Error(`Tenant with ID ${tenantId} not found.`);
    }
    console.log(`Found Tenant: ${tenant.name} (${tenant.id})`);

    const additionalBands = generateAdditionalBands();
    console.log(`Generating and seeding ${additionalBands.length} additional bands (B12 to B50)...`);

    for (const data of additionalBands) {
      const metadataJson = data.policyNotes ? { policyNotes: data.policyNotes } : Prisma.DbNull;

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
        console.log(`Band "${data.code}" / "${data.name}" already exists. Updating...`);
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
        await prisma.employeeBand.create({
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
      }
    }

    const totalCount = await prisma.employeeBand.count({ where: { tenantId } });
    console.log(`Seeding completed successfully! Total bands under tenant: ${totalCount}`);
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
