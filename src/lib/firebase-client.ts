'use client';

import { initializeApp, getApps, type FirebaseApp, type FirebaseError } from 'firebase/app';
import {
  type AuthCredential,
  fetchSignInMethodsForEmail,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  OAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload
} from 'firebase/messaging';

type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  vapidKey?: string;
};

let firebaseAppPromise: Promise<FirebaseApp> | undefined;
let firebaseConfigPromise: Promise<FirebaseClientConfig> | undefined;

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

const shouldUseRedirectAuth = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const isAppleMobile = /iPhone|iPad|iPod/i.test(window.navigator.userAgent);

  return isStandalone || isAppleMobile;
};

export class ProviderAccountCollisionError extends Error {
  readonly provider: TenantProvider;
  readonly email: string | null;
  readonly signInMethods: string[];
  readonly credential: AuthCredential | null;

  constructor(
    provider: TenantProvider,
    email: string | null,
    signInMethods: string[],
    credential: AuthCredential | null
  ) {
    super('An account already exists with the same email using a different sign-in method.');
    this.name = 'ProviderAccountCollisionError';
    this.provider = provider;
    this.email = email;
    this.signInMethods = signInMethods;
    this.credential = credential;
  }
}

const getFirebaseConfig = async (): Promise<FirebaseClientConfig> => {
  if (!firebaseConfigPromise) {
    firebaseConfigPromise = fetch('/api/public/firebase-config', {
      credentials: 'include'
    }).then(async (response) => {
      if (!response.ok) {
        throw new Error('Unable to load Firebase client configuration');
      }

      return (await response.json()) as FirebaseClientConfig;
    }).catch((error: unknown) => {
      firebaseConfigPromise = undefined;
      throw error;
    });
  }

  return firebaseConfigPromise;
};

export const getFirebaseApp = async () => {
  if (!firebaseAppPromise) {
    firebaseAppPromise = getFirebaseConfig().then((config) => {
      if (getApps().length > 0) {
        return getApps()[0];
      }

      return initializeApp(config);
    }).catch((error: unknown) => {
      firebaseAppPromise = undefined;
      throw error;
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

export const getFirebaseMessagingServiceWorkerRegistration = async () => {
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  // Migrate clients that previously installed Firebase at the root scope.
  const rootRegistration = await navigator.serviceWorker.getRegistration('/');
  const rootWorkerUrls = [
    rootRegistration?.active?.scriptURL,
    rootRegistration?.waiting?.scriptURL,
    rootRegistration?.installing?.scriptURL
  ];
  if (rootRegistration && rootWorkerUrls.some((url) => url?.endsWith('/firebase-messaging-sw.js'))) {
    await rootRegistration.unregister();
  }

  // Keep Firebase Messaging out of the root scope owned by next-pwa's /sw.js.
  // A second root-scoped registration can replace the application service worker.
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
    scope: '/firebase-messaging/'
  });
  if (registration.active) {
    return registration;
  }

  const installingWorker = registration.installing ?? registration.waiting;
  if (installingWorker) {
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        reject(new Error('Firebase messaging service worker activation timed out'));
      }, 10000);

      installingWorker.addEventListener('statechange', () => {
        if (installingWorker.state === 'activated') {
          window.clearTimeout(timeoutId);
          resolve();
        }
      });
    });
  }

  return registration;
};

export const getFirebaseMessagingToken = async () => {
  if (typeof window === 'undefined') {
    return null;
  }

  if (!(await isSupported())) {
    return null;
  }

  const config = await getFirebaseConfig();
  if (!config.vapidKey) {
    throw new Error('Firebase web push VAPID key is not configured');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return null;
  }

  const app = await getFirebaseApp();
  const serviceWorkerRegistration =
    await getFirebaseMessagingServiceWorkerRegistration();

  return getToken(getMessaging(app), {
    vapidKey: config.vapidKey,
    ...(serviceWorkerRegistration ? { serviceWorkerRegistration } : {})
  });
};

export const onFirebaseForegroundMessage = async (
  handler: (payload: MessagePayload) => void
) => {
  if (typeof window === 'undefined' || !(await isSupported())) {
    return () => undefined;
  }

  const app = await getFirebaseApp();
  return onMessage(getMessaging(app), handler);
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
  const provider = getProviderForTenant('google');

  if (shouldUseRedirectAuth()) {
    await signInWithRedirect(auth, provider);
    return null;
  }

  try {
    const credentials = await signInWithPopup(auth, provider);

    return await credentials.user.getIdToken();
  } catch (error) {
    if (getErrorCode(error) !== 'auth/account-exists-with-different-credential') {
      throw error;
    }

    const email = getErrorEmail(error);
    const credential = GoogleAuthProvider.credentialFromError(error as FirebaseError);
    const signInMethods = email
      ? await fetchSignInMethodsForEmail(auth, email).catch(() => [])
      : [];
    throw new ProviderAccountCollisionError('google', email, signInMethods, credential);
  }
};

export const signInWithMicrosoftProvider = async () => {
  const auth = await getFirebaseAuth();
  const provider = getProviderForTenant('microsoft');

  if (shouldUseRedirectAuth()) {
    await signInWithRedirect(auth, provider);
    return null;
  }

  try {
    const credentials = await signInWithPopup(auth, provider);

    return await credentials.user.getIdToken();
  } catch (error) {
    if (getErrorCode(error) !== 'auth/account-exists-with-different-credential') {
      throw error;
    }

    const email = getErrorEmail(error);
    const credential = OAuthProvider.credentialFromError(error as FirebaseError);
    const signInMethods = email
      ? await fetchSignInMethodsForEmail(auth, email).catch(() => [])
      : [];
    throw new ProviderAccountCollisionError('microsoft', email, signInMethods, credential);
  }
};

export const getFirebaseRedirectIdToken = async () => {
  const auth = await getFirebaseAuth();
  const result = await getRedirectResult(auth);

  return result ? result.user.getIdToken() : null;
};

export const linkTenantProviderForCurrentUser = async (
  provider: TenantProvider,
  credential?: AuthCredential | null
) => {
  const auth = await getFirebaseAuth();
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error('Sign in with email and password first, then link this provider.');
  }

  if (credential) {
    await linkWithCredential(currentUser, credential);
  } else {
    await linkWithPopup(currentUser, getProviderForTenant(provider));
  }

  return await currentUser.getIdToken(true);
};

export const linkTenantProviderCredentialForCurrentUser = async (
  provider: TenantProvider,
  credential: AuthCredential | null
) => {
  const auth = await getFirebaseAuth();
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error('Sign in with email and password first, then link this provider.');
  }

  if (!credential) {
    throw new Error(
      `Firebase did not return a ${provider === 'google' ? 'Google' : 'Microsoft'} credential to link. Refresh the page and start with ${provider === 'google' ? 'Google' : 'Microsoft'} sign-in again.`
    );
  }

  await linkWithCredential(currentUser, credential);
  return await currentUser.getIdToken(true);
};

export const signOutFirebaseClient = async () => {
  const auth = await getFirebaseAuth();

  await signOut(auth);
};
