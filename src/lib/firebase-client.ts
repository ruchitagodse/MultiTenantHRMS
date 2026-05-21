'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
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

const getFirebaseConfig = async (): Promise<FirebaseClientConfig> => {
  const response = await fetch('/api/public/firebase-config', {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error('Unable to load Firebase client configuration');
  }

  return response.json();
};

export const getFirebaseApp = async () => {
  if (!firebaseAppPromise) {
    firebaseAppPromise = getFirebaseConfig().then((config) => {
      if (getApps().length > 0) {
        return getApps()[0]!;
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
  const credentials = await signInWithPopup(auth, new GoogleAuthProvider());

  return credentials.user.getIdToken();
};

export const signInWithMicrosoftProvider = async () => {
  const auth = await getFirebaseAuth();
  const credentials = await signInWithPopup(auth, new OAuthProvider('microsoft.com'));

  return credentials.user.getIdToken();
};

export const signOutFirebaseClient = async () => {
  const auth = await getFirebaseAuth();

  await signOut(auth);
};
