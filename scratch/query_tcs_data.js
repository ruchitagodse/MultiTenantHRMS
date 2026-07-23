import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const tcs = await prisma.hireClient.findFirst({
    where: { name: { contains: 'Tata' } }
  });
  console.log('TCS Client:', tcs ? { id: tcs.id, name: tcs.name } : 'Not found');

  const delhi = await prisma.hireCity.findFirst({
    where: { city: { contains: 'Delhi' } }
  });
  console.log('Delhi City:', delhi ? { id: delhi.id, city: delhi.city, state: delhi.state } : 'Not found');

  const roundTypes = await prisma.hireRoundType.findMany({
    select: { id: true, name: true }
  });
  console.log('Round Types:', roundTypes);

  const interviewModes = await prisma.hireInterviewMode.findMany({
    select: { id: true, name: true }
  });
  console.log('Interview Modes:', interviewModes);
}

main().catch(console.error).finally(() => prisma.$disconnect());
