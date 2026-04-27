import { PrismaClient } from '@prisma/client';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const requiredEnvKeys = [
  'DATABASE_URL',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_STORAGE_BUCKET',
  'FIREBASE_ADMIN_CLIENT_EMAIL',
  'FIREBASE_ADMIN_PRIVATE_KEY'
];

const missingEnvKeys = requiredEnvKeys.filter((key) => !process.env[key]);

if (missingEnvKeys.length > 0) {
  console.error(
    `Missing required environment values: ${missingEnvKeys.join(', ')}`
  );
  process.exit(1);
}

const usage = `
Usage:
  npm run dev:bootstrap-user -- --email user@example.com [--platform-admin]
  npm run dev:bootstrap-user -- --email user@example.com --tenant-id TENANT_ID [--tenant-role tenant_admin|employee]

Options:
  --email           Firebase user email to import into the local database.
  --platform-admin  Also create or activate the platform_admins record.
  --tenant-id       Also create or update a tenant membership for this tenant.
  --tenant-role     Membership role when --tenant-id is supplied. Defaults to tenant_admin.
`;

const parseArgs = (argv) => {
  const parsed = {
    email: '',
    platformAdmin: false,
    tenantId: '',
    tenantRole: 'tenant_admin'
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];

    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }

    if (current === '--platform-admin') {
      parsed.platformAdmin = true;
      continue;
    }

    if (current === '--email') {
      parsed.email = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--tenant-role') {
      parsed.tenantRole = argv[index + 1] ?? 'tenant_admin';
      index += 1;
      continue;
    }
  }

  return parsed;
};

const args = parseArgs(process.argv.slice(2));

if (!args.email) {
  console.error('The --email argument is required.\n');
  console.error(usage.trim());
  process.exit(1);
}

if (args.tenantId && !['tenant_admin', 'employee'].includes(args.tenantRole)) {
  console.error('The --tenant-role value must be tenant_admin or employee.');
  process.exit(1);
}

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

const prisma = new PrismaClient();
const firebaseAuth = getAuth(firebaseAdminApp);

try {
  const firebaseUser = await firebaseAuth.getUserByEmail(args.email.trim().toLowerCase());

  const user = await prisma.user.upsert({
    where: {
      firebaseUid: firebaseUser.uid
    },
    update: {
      email: firebaseUser.email ?? args.email.trim().toLowerCase(),
      displayName:
        firebaseUser.displayName ??
        firebaseUser.email?.split('@')[0] ??
        args.email.trim().toLowerCase()
    },
    create: {
      firebaseUid: firebaseUser.uid,
      email: firebaseUser.email ?? args.email.trim().toLowerCase(),
      displayName:
        firebaseUser.displayName ??
        firebaseUser.email?.split('@')[0] ??
        args.email.trim().toLowerCase()
    }
  });

  let platformAdmin = null;
  if (args.platformAdmin) {
    platformAdmin = await prisma.platformAdmin.upsert({
      where: {
        userId: user.id
      },
      update: {
        status: 'active'
      },
      create: {
        userId: user.id,
        status: 'active'
      }
    });
  }

  let membership = null;
  if (args.tenantId) {
    const tenant = await prisma.tenant.findUnique({
      where: {
        id: args.tenantId
      }
    });

    if (!tenant) {
      console.error(`Tenant not found for id: ${args.tenantId}`);
      process.exit(1);
    }

    membership = await prisma.membership.upsert({
      where: {
        tenantId_userId: {
          tenantId: tenant.id,
          userId: user.id
        }
      },
      update: {
        role: args.tenantRole,
        status: 'active'
      },
      create: {
        tenantId: tenant.id,
        userId: user.id,
        role: args.tenantRole,
        status: 'active'
      }
    });
  }

  console.log(
    JSON.stringify(
      {
        user: {
          id: user.id,
          firebaseUid: user.firebaseUid,
          email: user.email,
          displayName: user.displayName
        },
        platformAdmin,
        membership
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : 'Unknown bootstrap error'
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
