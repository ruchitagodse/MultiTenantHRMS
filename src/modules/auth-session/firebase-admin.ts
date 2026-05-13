import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getEnv } from '@/shared/config/env';

let cachedFirebaseAdminAuth: Auth | undefined;
let cachedFirebaseAdminFirestore: Firestore | undefined;

const getFirebaseAdminApp = (): App => {
  const env = getEnv();

  return (
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey: env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')
      }),
      storageBucket: env.FIREBASE_STORAGE_BUCKET
    })
  );
};

export const getFirebaseAdminAuth = (): Auth => {
  if (cachedFirebaseAdminAuth) {
    return cachedFirebaseAdminAuth;
  }

  cachedFirebaseAdminAuth = getAuth(getFirebaseAdminApp());

  return cachedFirebaseAdminAuth;
};

export const getFirebaseAdminFirestore = (): Firestore => {
  if (cachedFirebaseAdminFirestore) {
    return cachedFirebaseAdminFirestore;
  }

  cachedFirebaseAdminFirestore = getFirestore(getFirebaseAdminApp());

  return cachedFirebaseAdminFirestore;
};
