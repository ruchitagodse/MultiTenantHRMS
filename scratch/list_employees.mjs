import { PrismaClient } from '@prisma/client';

const main = async () => {
  const prisma = new PrismaClient();
  try {
    const employees = await prisma.employee.findMany({
      where: {
        archivedAt: null,
        employeeStatus: {
          in: ['active', 'probation']
        }
      },
      select: {
        id: true,
        displayName: true,
        employeeStatus: true,
        designation: true,
        tenantId: true,
        tenant: {
          select: {
            name: true
          }
        },
        employeeBandId: true,
        employeeBandRecord: {
          select: {
            code: true,
            name: true
          }
        }
      },
      orderBy: [
        { tenantId: 'asc' },
        { displayName: 'asc' }
      ]
    });

    console.log(`Found ${employees.length} active/probation employees across all tenants:`);
    for (const emp of employees) {
      console.log(`- [Tenant: ${emp.tenant.name} (${emp.tenantId})] ${emp.displayName} (${emp.designation ?? 'None'}): Band ${emp.employeeBandRecord ? `${emp.employeeBandRecord.code} (${emp.employeeBandRecord.name})` : 'Not Assigned'}`);
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
