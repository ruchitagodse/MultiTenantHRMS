import { PrismaClient } from '@prisma/client';

const main = async () => {
  const prisma = new PrismaClient();
  try {
    const tenants = await prisma.tenant.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
      }
    });
    console.log('Tenants in DB:', tenants);

    const bands = await prisma.employeeBand.findMany({
      select: {
        id: true,
        tenantId: true,
        code: true,
        name: true,
      }
    });
    console.log('Employee Bands in DB:', bands);
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
