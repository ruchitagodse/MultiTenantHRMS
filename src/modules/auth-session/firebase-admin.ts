import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { getEnv } from '@/shared/config/env';

let cachedFirebaseAdminAuth: Auth | undefined;
let cachedFirebaseAdminFirestore: Firestore | undefined;
let cachedFirebaseAdminMessaging: Messaging | undefined;
let cachedFirebaseAdminStorage: Storage | undefined;

const normalizeFirebasePrivateKey = (privateKey: string) => {
  const trimmedPrivateKey = privateKey.trim();
  const unwrappedPrivateKey =
    (trimmedPrivateKey.startsWith('"') && trimmedPrivateKey.endsWith('"')) ||
    (trimmedPrivateKey.startsWith("'") && trimmedPrivateKey.endsWith("'"))
      ? trimmedPrivateKey.slice(1, -1)
      : trimmedPrivateKey;

  return unwrappedPrivateKey.replace(/\r\n/g, '\n').replace(/\\n/g, '\n');
};

const getFirebaseAdminApp = (): App => {
  const env = getEnv();

  return (
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey: normalizeFirebasePrivateKey(env.FIREBASE_ADMIN_PRIVATE_KEY)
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

export const getFirebaseAdminMessaging = (): Messaging => {
  if (cachedFirebaseAdminMessaging) {
    return cachedFirebaseAdminMessaging;
  }

  cachedFirebaseAdminMessaging = getMessaging(getFirebaseAdminApp());

  return cachedFirebaseAdminMessaging;
};

export const getFirebaseAdminStorage = (): Storage => {
  if (cachedFirebaseAdminStorage) {
    return cachedFirebaseAdminStorage;
  }

  cachedFirebaseAdminStorage = getStorage(getFirebaseAdminApp());

  return cachedFirebaseAdminStorage;
};
