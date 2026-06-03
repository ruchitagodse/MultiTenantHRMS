'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  fetchSignInMethodsForEmail,
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  OAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
};

let firebaseAppPromise: Promise<FirebaseApp> | undefined;

export type TenantProvider = 'google' | 'microsoft';

const getProviderForTenant = (provider: TenantProvider) =>
  provider === 'google'
    ? new GoogleAuthProvider()
    : new OAuthProvider('microsoft.com');

const getErrorCode = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error
    ? ((error as { code?: string }).code ?? '')
    : '';

const getErrorEmail = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'customData' in error &&
  typeof (error as { customData?: { email?: unknown } }).customData?.email ===
    'string'
    ? (error as { customData: { email: string } }).customData.email
    : null;

export class ProviderAccountCollisionError extends Error {
  readonly provider: TenantProvider;
  readonly email: string | null;
  readonly signInMethods: string[];

  constructor(provider: TenantProvider, email: string | null, signInMethods: string[]) {
    super('An account already exists with the same email using a different sign-in method.');
    this.name = 'ProviderAccountCollisionError';
    this.provider = provider;
    this.email = email;
    this.signInMethods = signInMethods;
  }
}

const getFirebaseConfig = async (): Promise<FirebaseClientConfig> => {
  const response = await fetch('/api/public/firebase-config', {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error('Unable to load Firebase client configuration');
  }

  return (await response.json()) as FirebaseClientConfig;
};

export const getFirebaseApp = async () => {
  if (!firebaseAppPromise) {
    firebaseAppPromise = getFirebaseConfig().then((config) => {
      if (getApps().length > 0) {
        return getApps()[0];
      }

      return initializeApp(config);
    });
  }

  return firebaseAppPromise;
};

export const getFirebaseAuth = async () => {
  const app = await getFirebaseApp();

  return getAuth(app);
};

export const getFirebaseFirestore = async () => {
  const app = await getFirebaseApp();

  return getFirestore(app);
};

export const signInWithPlatformPassword = async (
  email: string,
  password: string
) => {
  const auth = await getFirebaseAuth();
  const credentials = await signInWithEmailAndPassword(auth, email, password);

  return credentials.user.getIdToken();
};

export const signInWithTenantPassword = async (
  email: string,
  password: string
) => {
  const auth = await getFirebaseAuth();
  const credentials = await signInWithEmailAndPassword(auth, email, password);

  return credentials.user.getIdToken();
};

export const signInWithGoogleProvider = async () => {
  const auth = await getFirebaseAuth();
  try {
    const credentials = await signInWithPopup(auth, getProviderForTenant('google'));

    return await credentials.user.getIdToken();
  } catch (error) {
    if (getErrorCode(error) !== 'auth/account-exists-with-different-credential') {
      throw error;
    }

    const email = getErrorEmail(error);
    const signInMethods = email
      ? await fetchSignInMethodsForEmail(auth, email).catch(() => [])
      : [];
    throw new ProviderAccountCollisionError('google', email, signInMethods);
  }
};

export const signInWithMicrosoftProvider = async () => {
  const auth = await getFirebaseAuth();
  try {
    const credentials = await signInWithPopup(auth, getProviderForTenant('microsoft'));

    return await credentials.user.getIdToken();
  } catch (error) {
    if (getErrorCode(error) !== 'auth/account-exists-with-different-credential') {
      throw error;
    }

    const email = getErrorEmail(error);
    const signInMethods = email
      ? await fetchSignInMethodsForEmail(auth, email).catch(() => [])
      : [];
    throw new ProviderAccountCollisionError('microsoft', email, signInMethods);
  }
};

export const linkTenantProviderForCurrentUser = async (
  provider: TenantProvider
) => {
  const auth = await getFirebaseAuth();
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error('Sign in with email and password first, then link this provider.');
  }

  await linkWithPopup(currentUser, getProviderForTenant(provider));
  return await currentUser.getIdToken(true);
};

export const signOutFirebaseClient = async () => {
  const auth = await getFirebaseAuth();

  await signOut(auth);
};
