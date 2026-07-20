import { PrismaClient } from '@prisma/client';

const usage = `
Copy legacy employee personal and health columns into employee_personal_details
and employee_health_details.

The script is idempotent: it creates a related record only when that record
does not already exist. It never changes the legacy employees columns.

Usage:
  node --env-file=.env scripts/backfill-employee-personal-health-details.mjs [--tenant-id TENANT_ID] [--apply]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it, the script is a dry run.
  --help        Show this help.
`;

const parseArgs = (argv) => {
  const parsed = { tenantId: null, apply: false };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];

    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }

    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--apply') {
      parsed.apply = true;
    }
  }

  return parsed;
};

const hasValue = (value) => value !== null && value !== undefined && value !== '';
const hasAnyValue = (values) => values.some(hasValue);

const toPersonalDetails = (employee) => ({
  tenantId: employee.tenantId,
  employeeId: employee.id,
  dateOfBirth: employee.dateOfBirth,
  gender: employee.gender,
  phone: employee.phone,
  currentAddressStreetName: employee.currentAddressStreetName,
  currentAddressLandmark: employee.currentAddressLandmark,
  currentAddressCity: employee.currentAddressCity,
  currentAddressDistrict: employee.currentAddressDistrict,
  currentAddressState: employee.currentAddressState,
  currentAddressPostalCode: employee.currentAddressPostalCode,
  currentAddressCountry: employee.currentAddressCountry,
  commuteAddressStreetName: employee.commuteAddressStreetName,
  commuteAddressLandmark: employee.commuteAddressLandmark,
  commuteAddressCity: employee.commuteAddressCity,
  commuteAddressDistrict: employee.commuteAddressDistrict,
  commuteAddressState: employee.commuteAddressState,
  commuteAddressPostalCode: employee.commuteAddressPostalCode,
  commuteAddressCountry: employee.commuteAddressCountry,
  commuteAddressSameAsCurrent: employee.commuteAddressSameAsCurrent,
  professionalReferences: employee.professionalReferences ?? undefined,
  parentGuardianName: employee.parentGuardianName,
  parentGuardianPhone: employee.parentGuardianPhone,
  parentGuardianDateOfBirth: employee.parentGuardianDateOfBirth,
  secondParentGuardianName: employee.secondParentGuardianName,
  secondParentGuardianPhone: employee.secondParentGuardianPhone,
  secondParentGuardianDateOfBirth: employee.secondParentGuardianDateOfBirth,
  maritalStatus: employee.maritalStatus,
  spouseName: employee.spouseName,
  spouseContactNumber: employee.spouseContactNumber,
  spouseDateOfBirth: employee.spouseDateOfBirth,
  marriageAnniversaryDate: employee.marriageAnniversaryDate,
  bloodGroup: employee.bloodGroup
});

const toHealthDetails = (employee) => ({
  tenantId: employee.tenantId,
  employeeId: employee.id,
  medicalContactPersonName: employee.medicalContactPersonName,
  emergencyMedicalContactNumber: employee.emergencyMedicalContactNumber,
  medicalConditions: employee.medicalConditions,
  allergies: employee.allergies,
  currentMedicationsOrSupplements: employee.currentMedicationsOrSupplements,
  pastSurgeriesOrProcedures: employee.pastSurgeriesOrProcedures,
  mentalHealthHistory: employee.mentalHealthHistory,
  immunizationStatus: employee.immunizationStatus,
  tobaccoUse: employee.tobaccoUse,
  tobaccoFrequencyType: employee.tobaccoFrequencyType,
  alcoholUse: employee.alcoholUse,
  alcoholFrequencyQuantity: employee.alcoholFrequencyQuantity,
  exerciseFrequency: employee.exerciseFrequency,
  exerciseRoutineDetails: employee.exerciseRoutineDetails,
  wakeUpTime: employee.wakeUpTime,
  sleepTime: employee.sleepTime,
  medicalNotes: employee.medicalNotes
});

const main = async () => {
  const { tenantId, apply } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const employees = await prisma.employee.findMany({
      where: tenantId ? { tenantId } : undefined,
      select: {
        id: true,
        tenantId: true,
        displayName: true,
        dateOfBirth: true,
        gender: true,
        phone: true,
        currentAddressStreetName: true,
        currentAddressLandmark: true,
        currentAddressCity: true,
        currentAddressDistrict: true,
        currentAddressState: true,
        currentAddressPostalCode: true,
        currentAddressCountry: true,
        commuteAddressStreetName: true,
        commuteAddressLandmark: true,
        commuteAddressCity: true,
        commuteAddressDistrict: true,
        commuteAddressState: true,
        commuteAddressPostalCode: true,
        commuteAddressCountry: true,
        commuteAddressSameAsCurrent: true,
        professionalReferences: true,
        parentGuardianName: true,
        parentGuardianPhone: true,
        parentGuardianDateOfBirth: true,
        secondParentGuardianName: true,
        secondParentGuardianPhone: true,
        secondParentGuardianDateOfBirth: true,
        maritalStatus: true,
        spouseName: true,
        spouseContactNumber: true,
        spouseDateOfBirth: true,
        marriageAnniversaryDate: true,
        bloodGroup: true,
        medicalContactPersonName: true,
        emergencyMedicalContactNumber: true,
        medicalConditions: true,
        allergies: true,
        currentMedicationsOrSupplements: true,
        pastSurgeriesOrProcedures: true,
        mentalHealthHistory: true,
        immunizationStatus: true,
        tobaccoUse: true,
        tobaccoFrequencyType: true,
        alcoholUse: true,
        alcoholFrequencyQuantity: true,
        exerciseFrequency: true,
        exerciseRoutineDetails: true,
        wakeUpTime: true,
        sleepTime: true,
        medicalNotes: true,
        personalDetails: { select: { id: true } },
        healthDetails: { select: { id: true } }
      },
      orderBy: [{ tenantId: 'asc' }, { displayName: 'asc' }, { id: 'asc' }]
    });

    const summary = {
      employeesScanned: employees.length,
      personalCreated: 0,
      healthCreated: 0,
      existingPersonalSkipped: 0,
      existingHealthSkipped: 0,
      blankPersonalSkipped: 0,
      blankHealthSkipped: 0
    };

    for (const employee of employees) {
      const personal = toPersonalDetails(employee);
      const health = toHealthDetails(employee);
      const personalHasData =
        hasAnyValue([
          employee.dateOfBirth,
          employee.gender,
          employee.phone,
          employee.currentAddressStreetName,
          employee.currentAddressLandmark,
          employee.currentAddressCity,
          employee.currentAddressDistrict,
          employee.currentAddressState,
          employee.currentAddressPostalCode,
          employee.currentAddressCountry,
          employee.commuteAddressStreetName,
          employee.commuteAddressLandmark,
          employee.commuteAddressCity,
          employee.commuteAddressDistrict,
          employee.commuteAddressState,
          employee.commuteAddressPostalCode,
          employee.commuteAddressCountry,
          employee.professionalReferences,
          employee.parentGuardianName,
          employee.parentGuardianPhone,
          employee.parentGuardianDateOfBirth,
          employee.secondParentGuardianName,
          employee.secondParentGuardianPhone,
          employee.secondParentGuardianDateOfBirth,
          employee.maritalStatus,
          employee.spouseName,
          employee.spouseContactNumber,
          employee.spouseDateOfBirth,
          employee.marriageAnniversaryDate,
          employee.bloodGroup
        ]) || employee.commuteAddressSameAsCurrent === false;
      const healthHasData = hasAnyValue([
        employee.medicalContactPersonName,
        employee.emergencyMedicalContactNumber,
        employee.medicalConditions,
        employee.allergies,
        employee.currentMedicationsOrSupplements,
        employee.pastSurgeriesOrProcedures,
        employee.mentalHealthHistory,
        employee.immunizationStatus,
        employee.tobaccoUse,
        employee.tobaccoFrequencyType,
        employee.alcoholUse,
        employee.alcoholFrequencyQuantity,
        employee.exerciseFrequency,
        employee.exerciseRoutineDetails,
        employee.wakeUpTime,
        employee.sleepTime,
        employee.medicalNotes
      ]);

      if (employee.personalDetails) {
        summary.existingPersonalSkipped += 1;
      } else if (!personalHasData) {
        summary.blankPersonalSkipped += 1;
      } else {
        summary.personalCreated += 1;
        console.log(`[${apply ? 'apply' : 'dry-run'}] personal :: ${employee.displayName} (${employee.id})`);
        if (apply) {
          await prisma.employeePersonalDetails.create({ data: personal });
        }
      }

      if (employee.healthDetails) {
        summary.existingHealthSkipped += 1;
      } else if (!healthHasData) {
        summary.blankHealthSkipped += 1;
      } else {
        summary.healthCreated += 1;
        console.log(`[${apply ? 'apply' : 'dry-run'}] health   :: ${employee.displayName} (${employee.id})`);
        if (apply) {
          await prisma.employeeHealthDetails.create({ data: health });
        }
      }
    }

    console.log('\nSummary');
    for (const [label, value] of Object.entries(summary)) {
      console.log(`  ${label}: ${value}`);
    }
    if (!apply) {
      console.log('\nDry run only. Re-run with --apply after reviewing the output.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
