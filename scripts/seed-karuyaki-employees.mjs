import { PrismaClient } from '@prisma/client';

const tenantId = 'cmp27ofpx0005uugg6acdg6ux'; // karuyaki

// 50 premium names for realistic employees
const firstNames = [
  "Aarav", "Aditi", "Amit", "Ananya", "Arjun", "Dia", "Ishaan", "Kabir", "Meera", "Neha",
  "Pranav", "Rohan", "Sanya", "Siddharth", "Tanya", "Varun", "Vihaan", "Zara", "Anya", "Dev",
  "Karan", "Kavya", "Rahul", "Riya", "Samar", "Shreya", "Vikram", "Alisha", "Gaurav", "Nisha",
  "Pooja", "Raj", "Sanjay", "Sneha", "Tarun", "Vijay", "Yash", "Abhishek", "Deepika", "Manish",
  "Nikhil", "Priya", "Ravi", "Sandeep", "Shruti", "Suresh", "Vikrant", "Aakash", "Harsh", "Divya"
];

const lastNames = [
  "Sharma", "Verma", "Gupta", "Mehta", "Joshi", "Patel", "Shah", "Rao", "Nair", "Iyer",
  "Sen", "Roy", "Das", "Singh", "Kumar", "Mishra", "Pandey", "Dubey", "Trivedi", "Bhatt",
  "Saxena", "Sinha", "Chawla", "Bhasin", "Gill", "Malhotra", "Kapoor", "Khanna", "Chopra", "Johar",
  "Nanda", "Jindal", "Goel", "Bansal", "Agarwal", "Garg", "Gupta", "Joshi", "Patil", "Deshmukh",
  "Kulkarni", "Joshi", "Prasad", "Reddy", "Choudhury", "Mukherjee", "Chatterjee", "Banerjee", "Bose", "Dutta"
];

const designations = [
  "Software Developer",
  "Senior Software Developer",
  "L2-Software Developer",
  "QA Engineer",
  "QA Lead",
  "Business Analyst",
  "Product Manager",
  "Project Manager",
  "DevOps Engineer",
  "UI/UX Designer",
  "Operations Executive",
  "Intern - IT"
];

// Helper to determine band code based on designation
const getBandCode = (designation) => {
  const clean = designation.toUpperCase();
  if (clean.includes("INTERN")) return "B1";
  if (clean.includes("OPERATIONS") || clean === "QA ENGINEER") return "B2";
  if (clean.includes("PROJECT MANAGER") || clean.includes("PRODUCT MANAGER")) return "B5";
  return "B3"; // Standard default (Developer, QA Lead, Designer, Analyst, etc.)
};

const getOrCreateJobTitle = async (prisma, title) => {
  const existing = await prisma.jobTitle.findFirst({
    where: {
      tenantId,
      title: {
        equals: title,
        mode: 'insensitive'
      }
    }
  });
  if (existing) {
    return existing.id;
  }
  const created = await prisma.jobTitle.create({
    data: {
      tenantId,
      title
    }
  });
  return created.id;
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    // 1. Verify tenant exists
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId }
    });
    if (!tenant) {
      throw new Error(`Tenant with ID ${tenantId} not found.`);
    }
    console.log(`Found tenant: ${tenant.name}`);

    // 2. Fetch employee bands
    const bands = await prisma.employeeBand.findMany({
      where: { tenantId }
    });
    const bandMap = new Map(bands.map(b => [b.code.toUpperCase(), b.id]));
    console.log(`Loaded ${bands.length} bands from DB.`);

    // 3. Create/Retrieve Office
    const officeName = "Karuyaki Pune Hub";
    let office = await prisma.office.findFirst({
      where: {
        tenantId,
        name: officeName
      }
    });

    if (!office) {
      office = await prisma.office.create({
        data: {
          tenantId,
          name: officeName,
          country: "India",
          timezone: "Asia/Kolkata",
          contactNumber: "+91 20 6789 0123",
          contactEmail: "pune@karuyaki.com",
          isHq: false,
          status: "active"
        }
      });
      console.log(`Created new Office: ${office.name} (${office.id})`);
    } else {
      console.log(`Office already exists: ${office.name} (${office.id})`);
    }

    // 4. Create/Retrieve Department
    const deptName = "Product & Engineering";
    let department = await prisma.department.findFirst({
      where: {
        tenantId,
        name: deptName
      }
    });

    if (!department) {
      department = await prisma.department.create({
        data: {
          tenantId,
          name: deptName,
          code: "PROD-ENG",
          timezone: "Asia/Kolkata",
          status: "active"
        }
      });
      console.log(`Created new Department: ${department.name} (${department.id})`);
    } else {
      console.log(`Department already exists: ${department.name} (${department.id})`);
    }

    // 5. Create/Update 50 Employees (Pass 1 - Basic details and relationships)
    console.log("PASS 1: Generating and seeding/updating 50 employees...");
    let createdCount = 0;
    let updatedCount = 0;

    for (let i = 0; i < 50; i++) {
      const firstName = firstNames[i];
      const lastName = lastNames[i];
      const displayName = `${firstName} ${lastName}`;
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@karuyaki.com`;
      
      // Zero-padded code sequence
      const numStr = String(1001 + i);
      const employeeCode = `KRY-PE-${numStr}`;

      // Assign designation systematically
      const designation = designations[i % designations.length];
      const jobTitleId = await getOrCreateJobTitle(prisma, designation);

      // Determine Band ID
      const bandCode = getBandCode(designation);
      const employeeBandId = bandMap.get(bandCode) || null;

      // Distribute join dates across different years and months
      const joinYear = 2022 + (i % 4);
      const joinMonth = (i % 12); // 0 to 11
      const joinDay = ((i * 7) % 28) + 1; // 1 to 28
      const joinDate = new Date(Date.UTC(joinYear, joinMonth, joinDay));

      // Distribute birthdays throughout the year
      const birthYear = 1980 + (i % 20);
      const birthMonth = ((i * 5) % 12);
      const birthDay = ((i * 9) % 28) + 1;
      const dateOfBirth = new Date(Date.UTC(birthYear, birthMonth, birthDay));
      const gender = i % 2 === 0 ? 'male' : 'female';

      // Check if employee already exists by email or employeeCode
      const existingEmployee = await prisma.employee.findFirst({
        where: {
          tenantId,
          OR: [
            { email: { equals: email, mode: 'insensitive' } },
            { employeeCode: { equals: employeeCode, mode: 'insensitive' } }
          ]
        }
      });

      const baseEmployeeData = {
        firstName,
        lastName,
        displayName,
        email,
        employeeCode,
        joiningCompanyName: "karuyaki solutions pvt. ltd.",
        designation,
        office: office.name,
        employeeStatus: "active",
        employmentStatus: "active",
        employmentType: "full_time",
        workMode: "wfo",
        timezone: "Asia/Kolkata",
        joinDate
      };

      if (existingEmployee) {
        await prisma.$transaction(async (tx) => {
          const updateData = {
            ...baseEmployeeData,
            jobTitleRecord: jobTitleId ? { connect: { id: jobTitleId } } : undefined,
            employeeBandRecord: employeeBandId ? { connect: { id: employeeBandId } } : undefined,
            department: department.id ? { connect: { id: department.id } } : undefined,
            officeRecord: office.id ? { connect: { id: office.id } } : undefined,
            personalDetails: {
              upsert: {
                create: {
                  tenantId,
                  dateOfBirth,
                  gender
                },
                update: {
                  dateOfBirth,
                  gender
                }
              }
            }
          };

          await tx.employee.update({
            where: { id: existingEmployee.id },
            data: updateData
          });

          // Check and update band assignment history
          const activeBandAssignment = await tx.employeeBandAssignment.findFirst({
            where: {
              tenantId,
              employeeId: existingEmployee.id,
              effectiveTo: null
            }
          });

          if (employeeBandId && (!activeBandAssignment || activeBandAssignment.employeeBandId !== employeeBandId)) {
            // Close active one
            if (activeBandAssignment) {
              await tx.employeeBandAssignment.update({
                where: { id: activeBandAssignment.id },
                data: { effectiveTo: new Date() }
              });
            }
            // Create new
            await tx.employeeBandAssignment.create({
              data: {
                tenantId,
                employeeId: existingEmployee.id,
                employeeBandId,
                effectiveFrom: joinDate,
                reason: "Role mapping seed update"
              }
            });
          }
        });
        updatedCount++;
      } else {
        await prisma.$transaction(async (tx) => {
          const createData = {
            ...baseEmployeeData,
            tenantId,
            jobTitleId,
            employeeBandId,
            departmentId: department.id,
            officeId: office.id,
            personalDetails: {
              create: {
                tenantId,
                dateOfBirth,
                gender
              }
            }
          };

          const newEmp = await tx.employee.create({
            data: createData
          });

          if (employeeBandId) {
            await tx.employeeBandAssignment.create({
              data: {
                tenantId,
                employeeId: newEmp.id,
                employeeBandId,
                effectiveFrom: joinDate,
                reason: "Initial assignment upon hire"
              }
            });
          }
        });
        createdCount++;
      }
    }

    console.log(`Seeded ${createdCount} new, updated ${updatedCount} existing employees.`);

    // 6. Connect Reporting Managers (Pass 2)
    console.log("PASS 2: Connecting reporting managers...");
    
    // Retrieve CEO (Rajeev Ubhe)
    const ceo = await prisma.employee.findFirst({
      where: {
        tenantId,
        email: 'rajeev.ubhe@karuyaki.com'
      }
    });

    if (!ceo) {
      console.warn("CEO Rajeev Ubhe not found in database! Reporting manager assignments may be skipped or default to self.");
    } else {
      console.log(`CEO found: ${ceo.displayName} (${ceo.id})`);
    }

    // Fetch all seeded employees to map their codes to IDs/Names
    const seededEmployees = await prisma.employee.findMany({
      where: {
        tenantId,
        employeeCode: {
          startsWith: 'KRY-PE-'
        }
      },
      select: {
        id: true,
        displayName: true,
        employeeCode: true,
        designation: true
      }
    });

    const employeeMapByCode = new Map(seededEmployees.map(e => [e.employeeCode.toUpperCase(), e]));
    console.log(`Loaded ${seededEmployees.length} seeded employees from database for hierarchy connection.`);

    let managerLinksCreated = 0;

    for (let i = 0; i < 50; i++) {
      const code = `KRY-PE-${1001 + i}`;
      const emp = employeeMapByCode.get(code.toUpperCase());

      if (!emp) {
        console.warn(`Seeded employee with code ${code} not found in map! Skipping connection.`);
        continue;
      }

      const designation = emp.designation ?? '';
      const isManager = designation.includes("Product Manager") || designation.includes("Project Manager");

      let managerId = null;
      let managerName = null;

      if (isManager) {
        // Managers report to CEO
        if (ceo) {
          managerId = ceo.id;
          managerName = ceo.displayName;
        }
      } else {
        // Non-managers report to the Project Manager in their group
        let managerCodeSuffix = "";
        if (i < 12) {
          managerCodeSuffix = "1008"; // Kabir Rao (i = 7, Project Manager)
        } else if (i < 24) {
          managerCodeSuffix = "1020"; // Dev Bhatt (i = 19, Project Manager)
        } else if (i < 36) {
          managerCodeSuffix = "1032"; // Raj Joshi (i = 31, Project Manager)
        } else {
          managerCodeSuffix = "1044"; // Manish Reddy (i = 43, Project Manager)
        }

        const managerCode = `KRY-PE-${managerCodeSuffix}`;
        const managerEmp = employeeMapByCode.get(managerCode.toUpperCase());

        if (managerEmp) {
          managerId = managerEmp.id;
          managerName = managerEmp.displayName;
        } else {
          // Fallback to CEO
          if (ceo) {
            managerId = ceo.id;
            managerName = ceo.displayName;
          }
        }
      }

      // Update employee with manager connection
      await prisma.employee.update({
        where: { id: emp.id },
        data: {
          manager: managerId ? { connect: { id: managerId } } : undefined,
          lineManagerName: managerName
        }
      });

      managerLinksCreated++;
    }

    console.log(`Successfully connected ${managerLinksCreated} employees to their managers!`);
    console.log('Database seeding & connection completed successfully!');

  } catch (error) {
    console.error("Seeding error:", error);
  } finally {
    await prisma.$disconnect();
  }
};

main();
