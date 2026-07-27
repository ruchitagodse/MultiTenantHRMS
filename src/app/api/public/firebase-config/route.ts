import { NextResponse } from 'next/server';
import { getEnv } from '@/shared/config/env';
import { toErrorResponse } from '@/shared/http/error-response';

export function GET() {
  try {
    const env = getEnv();

    return NextResponse.json({
      apiKey: env.FIREBASE_API_KEY,
      authDomain: env.FIREBASE_AUTH_DOMAIN,
      projectId: env.FIREBASE_PROJECT_ID,
      storageBucket: env.FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID,
      appId: env.FIREBASE_APP_ID,
      measurementId: env.FIREBASE_MEASUREMENT_ID,
      vapidKey: env.FIREBASE_VAPID_KEY
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
