import { PrismaClient } from '@prisma/client';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const prisma = new PrismaClient();

// Optional Firebase initialization
let firebaseAuth = null;
try {
  const hasFirebaseEnv =
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_ADMIN_CLIENT_EMAIL &&
    process.env.FIREBASE_ADMIN_PRIVATE_KEY;

  if (hasFirebaseEnv) {
    const firebaseAdminApp =
      getApps()[0] ??
      initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')
        }),
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET
      });
    firebaseAuth = getAuth(firebaseAdminApp);
    console.log('Firebase Admin SDK initialized successfully.');
  } else {
    console.warn('Firebase env variables are missing. Falling back to mock Firebase UIDs.');
  }
} catch (fbInitError) {
  console.warn('Failed to initialize Firebase Admin SDK. Falling back to mock Firebase UIDs:', fbInitError.message);
}

async function main() {
  const employees = await prisma.employee.findMany({
    where: {
      membershipId: null
    }
  });

  console.log(`Found ${employees.length} employees without a login access / membership record.`);

  if (employees.length === 0) {
    console.log('All employees are already provisioned with login access.');
    return;
  }

  let successCount = 0;
  let errorCount = 0;

  for (const employee of employees) {
    const email = employee.email.trim().toLowerCase();
    const displayName = employee.displayName || email.split('@')[0];
    let firebaseUid = `mock-uid-${employee.id}`;

    console.log(`Processing employee: ${employee.displayName} (${email})...`);

    // 1. Resolve or create Firebase Auth user if Firebase SDK is active
    if (firebaseAuth) {
      try {
        const fbUser = await firebaseAuth.createUser({
          email,
          displayName,
          password: 'TempPassword123!',
          emailVerified: true
        });
        firebaseUid = fbUser.uid;
        console.log(`  - Created new Firebase user: ${firebaseUid}`);
      } catch (createError) {
        if (createError && typeof createError === 'object' && 'code' in createError && createError.code === 'auth/email-already-exists') {
          try {
            const fbUser = await firebaseAuth.getUserByEmail(email);
            firebaseUid = fbUser.uid;
            console.log(`  - Found existing Firebase user: ${firebaseUid}`);
          } catch (getError) {
            console.error(`  - Failed to retrieve existing Firebase user for ${email}:`, getError.message);
            errorCount++;
            continue;
          }
        } else {
          console.warn(`  - Firebase create failed for ${email}: ${createError.message}. Falling back to mock UID.`);
        }
      }
    }

    try {
      // 2. Create or upsert the User record in database
      const user = await prisma.user.upsert({
        where: { email },
        update: { displayName },
        create: {
          firebaseUid,
          email,
          displayName
        }
      });

      // 3. Find or Create/Update the Membership record in database
      let membership = await prisma.membership.findFirst({
        where: {
          tenantId: employee.tenantId,
          userId: user.id
        }
      });

      if (!membership) {
        membership = await prisma.membership.create({
          data: {
            tenantId: employee.tenantId,
            userId: user.id,
            role: 'employee',
            status: 'active'
          }
        });
        console.log(`  - Created new Membership record: ${membership.id}`);
      } else {
        membership = await prisma.membership.update({
          where: { id: membership.id },
          data: {
            role: 'employee',
            status: 'active'
          }
        });
        console.log(`  - Updated existing Membership record: ${membership.id}`);
      }

      // 4. Update the Employee record to link the Membership
      await prisma.employee.update({
        where: { id: employee.id },
        data: {
          membershipId: membership.id,
          accessRole: 'employee',
          allowPasswordLogin: true,
          allowGoogleLogin: true,
          allowMicrosoftLogin: true
        }
      });

      console.log(`  - Successfully linked membership ${membership.id} to employee ${employee.id}`);
      successCount++;
    } catch (dbError) {
      console.error(`  - Database error for ${email}:`, dbError.message);
      errorCount++;
    }
  }

  console.log('\n--- Provisioning Summary ---');
  console.log(`Successfully provisioned: ${successCount}`);
  console.log(`Errors encountered: ${errorCount}`);
}

main()
  .catch((err) => {
    console.error('Fatal provisioning error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
