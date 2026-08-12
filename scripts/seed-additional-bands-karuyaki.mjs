import { PrismaClient, Prisma } from '@prisma/client';

const tenantId = 'cmp27ofpx0005uugg6acdg6ux'; // karuyaki

const additionalBandsData = [
  {
    code: 'B9',
    name: 'Director',
    description: 'Senior executive directing a division or major function',
    minExperienceYears: 18,
    maxExperienceYears: null,
    gradeCode: 'G9',
    gradeName: 'Director',
    minSalary: 5000000, // 50 LPA
    maxSalary: 9000000, // 90 LPA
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
    minSalary: 7500000, // 75 LPA
    maxSalary: 12000000, // 120 LPA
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
    minSalary: 12000000, // 120 LPA
    maxSalary: 25000000, // 250 LPA
    policyNotes: 'Ultimate organizational policy and strategic direction',
  }
];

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
    console.log(`Seeding ${additionalBandsData.length} additional employee bands...`);

    for (const data of additionalBandsData) {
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

    console.log('Additional seeding completed successfully!');
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
