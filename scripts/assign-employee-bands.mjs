import { PrismaClient } from '@prisma/client';

const mapDesignationToBandCode = (designation) => {
  if (!designation) {
    return 'B2'; // Default for null/empty designations
  }

  const clean = designation.trim().toUpperCase();

  if (clean === 'CEO') {
    return 'B11';
  }
  if (clean.includes('CTO') || clean.includes('COO') || clean.includes('CCO') || clean.includes('CHIEF')) {
    return 'B8';
  }
  if (clean.includes('DIRECTOR')) {
    return 'B9';
  }
  if (clean.includes('VICE PRESIDENT') || clean.includes('VP')) {
    return 'B10';
  }
  if (clean.includes('SENIOR MANAGER') || clean.includes('SR. MANAGER')) {
    return 'B6';
  }
  if (clean.includes('DEPARTMENT HEAD') || clean.includes('HEAD OF') || clean.includes('HOD')) {
    return 'B7';
  }
  if (clean.includes('MANAGER') || clean.includes('HEAD')) {
    return 'B5';
  }
  if (clean.includes('LEAD')) {
    return 'B4';
  }
  if (
    clean.includes('SENIOR') ||
    clean.includes('SR.') ||
    clean.includes('L2') ||
    clean.includes('FACILITATOR') ||
    clean.includes('ANALYST') ||
    clean.includes('DEVELOPER')
  ) {
    return 'B3';
  }
  if (clean.includes('INTERN') || clean.includes('TRAINEE')) {
    return 'B1';
  }

  return 'B2'; // Standard default
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    // 1. Fetch all tenants
    const tenants = await prisma.tenant.findMany();
    console.log(`Found ${tenants.length} tenants in DB.`);

    const effectiveFrom = new Date();

    for (const tenant of tenants) {
      console.log(`\n--- Processing Tenant: ${tenant.name} (${tenant.id}) ---`);

      // Fetch bands for this specific tenant
      const bands = await prisma.employeeBand.findMany({
        where: { tenantId: tenant.id }
      });

      if (bands.length === 0) {
        console.log(`No employee bands found for tenant ${tenant.name}. Skipping...`);
        continue;
      }

      const bandCodeToIdMap = new Map(bands.map(b => [b.code.toUpperCase(), b.id]));
      console.log(`Loaded ${bands.length} bands from DB for tenant ${tenant.name}.`);

      // Fetch active and probation employees for this tenant
      const employees = await prisma.employee.findMany({
        where: {
          tenantId: tenant.id,
          archivedAt: null,
          employeeStatus: {
            in: ['active', 'probation']
          }
        },
        select: {
          id: true,
          displayName: true,
          designation: true,
          employeeStatus: true,
          employeeBandId: true
        }
      });

      console.log(`Processing ${employees.length} employees...`);

      for (const employee of employees) {
        const targetBandCode = mapDesignationToBandCode(employee.designation);
        const targetBandId = bandCodeToIdMap.get(targetBandCode);

        if (!targetBandId) {
          console.warn(`[WARNING] Could not find band ID for code ${targetBandCode}. Skipping ${employee.displayName}.`);
          continue;
        }

        if (employee.employeeBandId === targetBandId) {
          console.log(`[SKIP] ${employee.displayName} (${employee.designation ?? 'No designation'}) already assigned to band ${targetBandCode}.`);
          continue;
        }

        // Query current active assignment
        const currentAssignment = await prisma.employeeBandAssignment.findFirst({
          where: {
            tenantId: tenant.id,
            employeeId: employee.id,
            effectiveTo: null
          }
        });

        console.log(`[ASSIGN] ${employee.displayName} (${employee.designation ?? 'No designation'}) -> Band ${targetBandCode}`);

        await prisma.$transaction(async (tx) => {
          // Close current active assignment if it exists
          if (currentAssignment) {
            await tx.employeeBandAssignment.update({
              where: { id: currentAssignment.id },
              data: { effectiveTo: effectiveFrom }
            });
          }

          // Create new assignment
          await tx.employeeBandAssignment.create({
            data: {
              tenantId: tenant.id,
              employeeId: employee.id,
              employeeBandId: targetBandId,
              effectiveFrom,
              reason: 'Auto-assigned during bulk seeding based on designation',
              changedByMembershipId: null
            }
          });

          // Update employee table cache
          await tx.employee.update({
            where: { id: employee.id },
            data: { employeeBandId: targetBandId }
          });
        });
      }
    }

    console.log('\nEmployee band assignment seeding completed successfully across all tenants!');
  } finally {
    await prisma.$disconnect();
  }
};

main().catch(console.error);
