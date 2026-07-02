import { z } from 'zod';

const emptyStringToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_BASE_DOMAIN: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().url(),
  APP_URL: z.string().url().optional().default('http://localhost:3000'),
  FIREBASE_API_KEY: z.string().min(1),
  FIREBASE_AUTH_DOMAIN: z.string().min(1),
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_STORAGE_BUCKET: z.string().min(1),
  FIREBASE_MESSAGING_SENDER_ID: z.string().min(1),
  FIREBASE_APP_ID: z.string().min(1),
  FIREBASE_MEASUREMENT_ID: emptyStringToUndefined(z.string().min(1).optional()).default(''),
  FIREBASE_VAPID_KEY: emptyStringToUndefined(z.string().min(1).optional()).default(''),
  FIREBASE_ADMIN_CLIENT_EMAIL: z.string().email(),
  FIREBASE_ADMIN_PRIVATE_KEY: z.string().min(1),
  EMAIL_PROVIDER_NAME: emptyStringToUndefined(z.string().min(1).optional()).default('emailjs'),
  EMAIL_FROM_ADDRESS: emptyStringToUndefined(z.string().email().optional()).default('no-reply@example.com'),
  EMAILJS_SERVICE_ID: emptyStringToUndefined(z.string().min(1).optional()),
  EMAILJS_TEMPLATE_ID: emptyStringToUndefined(z.string().min(1).optional()),
  EMAILJS_ONBOARDING_TEMPLATE_ID: emptyStringToUndefined(z.string().min(1).optional()),
  EMAILJS_PUBLIC_KEY: emptyStringToUndefined(z.string().min(1).optional()),
  EMAILJS_PRIVATE_KEY: emptyStringToUndefined(z.string().min(1).optional()),
  EMAILJS_DEFAULT_FROM_NAME: emptyStringToUndefined(z.string().min(1).optional()).default('UJustGrow'),
  EMAILJS_DEFAULT_REPLY_TO: emptyStringToUndefined(z.string().email().optional()).default('no-reply@example.com'),
  EMAILJS_DEFAULT_BCC: emptyStringToUndefined(z.string().email().optional())
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | undefined;

export const getEnv = (): AppEnv => {
  cachedEnv ??= envSchema.parse(process.env);

  return cachedEnv;
};
