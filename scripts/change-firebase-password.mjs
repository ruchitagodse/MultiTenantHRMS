import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const requiredEnvKeys = [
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
  npm run dev:change-password -- --email hr.karuyaki@gmail.com --password NEW_PASSWORD
`;

const parseArgs = (argv) => {
  const parsed = {
    email: '',
    password: ''
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];

    if (current === '--email') {
      parsed.email = argv[index + 1] ?? '';
      index += 1;
      continue;
    }

    if (current === '--password') {
      parsed.password = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
  }

  return parsed;
};

const args = parseArgs(process.argv.slice(2));

if (!args.email || !args.password) {
  console.error('Both --email and --password arguments are required.\n');
  console.error(usage.trim());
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

const firebaseAuth = getAuth(firebaseAdminApp);

try {
  const firebaseUser = await firebaseAuth.getUserByEmail(args.email.trim().toLowerCase());
  await firebaseAuth.updateUser(firebaseUser.uid, {
    password: args.password
  });
  console.log(`Successfully updated password in Firebase for user: ${args.email}`);
} catch (error) {
  console.error(
    error instanceof Error ? error.message : 'Unknown change password error'
  );
  process.exitCode = 1;
}
