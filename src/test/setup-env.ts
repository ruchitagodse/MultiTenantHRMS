Object.assign(process.env, {
  NODE_ENV: process.env.NODE_ENV ?? 'test',
  APP_BASE_DOMAIN:
    process.env.APP_BASE_DOMAIN ??
    (process.env.VERCEL_URL
      ? process.env.VERCEL_URL
      : 'localhost'),
  APP_URL: process.env.APP_URL ?? 'http://localhost:3000',
  SESSION_SECRET:
    process.env.SESSION_SECRET ?? 'test-session-secret-with-32-plus-characters',
  DATABASE_URL:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/saashrms?schema=public',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
  FIREBASE_API_KEY: process.env.FIREBASE_API_KEY ?? 'test-api-key',
  FIREBASE_AUTH_DOMAIN:
    process.env.FIREBASE_AUTH_DOMAIN ?? 'test.firebaseapp.com',
  FIREBASE_PROJECT_ID:
    process.env.FIREBASE_PROJECT_ID ?? 'test-project-id',
  FIREBASE_STORAGE_BUCKET:
    process.env.FIREBASE_STORAGE_BUCKET ?? 'test-project-id.appspot.com',
  FIREBASE_MESSAGING_SENDER_ID:
    process.env.FIREBASE_MESSAGING_SENDER_ID ?? '1234567890',
  FIREBASE_APP_ID: process.env.FIREBASE_APP_ID ?? '1:1234567890:web:test',
  FIREBASE_MEASUREMENT_ID:
    process.env.FIREBASE_MEASUREMENT_ID ?? 'G-TEST123',
  FIREBASE_ADMIN_CLIENT_EMAIL:
    process.env.FIREBASE_ADMIN_CLIENT_EMAIL ??
    'firebase-adminsdk@test.iam.gserviceaccount.com',
  FIREBASE_ADMIN_PRIVATE_KEY:
    process.env.FIREBASE_ADMIN_PRIVATE_KEY ??
    '-----BEGIN PRIVATE KEY-----\\nTEST_PRIVATE_KEY\\n-----END PRIVATE KEY-----\\n',
  EMAIL_PROVIDER_NAME: process.env.EMAIL_PROVIDER_NAME ?? 'emailjs',
  EMAIL_FROM_ADDRESS: process.env.EMAIL_FROM_ADDRESS ?? 'no-reply@example.com',
  EMAILJS_SERVICE_ID: process.env.EMAILJS_SERVICE_ID ?? 'test-service-id',
  EMAILJS_TEMPLATE_ID: process.env.EMAILJS_TEMPLATE_ID ?? 'test-template-id',
  EMAILJS_PUBLIC_KEY: process.env.EMAILJS_PUBLIC_KEY ?? 'test-public-key',
  EMAILJS_PRIVATE_KEY: process.env.EMAILJS_PRIVATE_KEY ?? 'test-private-key',
  EMAILJS_DEFAULT_FROM_NAME: process.env.EMAILJS_DEFAULT_FROM_NAME ?? 'SaaSHRMS',
  EMAILJS_DEFAULT_REPLY_TO: process.env.EMAILJS_DEFAULT_REPLY_TO ?? 'no-reply@example.com',
  EMAILJS_DEFAULT_BCC: process.env.EMAILJS_DEFAULT_BCC ?? 'audit@example.com'
});
