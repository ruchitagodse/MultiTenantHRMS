import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getEnv } from '@/shared/config/env';

let cachedFirebaseAdminAuth: Auth | undefined;

export const getFirebaseAdminAuth = (): Auth => {
  if (cachedFirebaseAdminAuth) {
    return cachedFirebaseAdminAuth;
  }

  const env = getEnv();
  const firebaseAdminApp =
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey: env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')
      }),
      storageBucket: env.FIREBASE_STORAGE_BUCKET
    });

  cachedFirebaseAdminAuth = getAuth(firebaseAdminApp);

  return cachedFirebaseAdminAuth;
};
