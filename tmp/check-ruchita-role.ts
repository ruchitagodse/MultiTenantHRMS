import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const membership = await prisma.membership.findFirst({
    where: {
      user: {
        email: 'ruchita.godse@ujustbe.com'
      }
    },
    include: {
      user: true
    }
  });

  console.log('=== RUCHITA MEMBERSHIP ===');
  console.log(membership);
}

main().catch(console.error);
