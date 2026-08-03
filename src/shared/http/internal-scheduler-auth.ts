import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { InternalError, UnauthorizedError } from '@/shared/errors';

const SCHEDULER_SECRET_ENV_KEYS = [
  'CRON_SECRET',
  'PERFORMANCE_LIFECYCLE_SECRET',
  'INTERNAL_SCHEDULER_SECRET'
] as const;

const resolveSchedulerSecret = () => {
  for (const key of SCHEDULER_SECRET_ENV_KEYS) {
    const value = process.env[key]?.trim();

    if (value) {
      return value;
    }
  }

  throw new InternalError(
    'Scheduler secret is not configured'
  );
};

export const assertInternalSchedulerRequest = (request: NextRequest) => {
  const expectedSecret = resolveSchedulerSecret();
  const authorizationHeader = request.headers.get('authorization')?.trim();
  const xSchedulerSecret = request.headers.get('x-scheduler-secret')?.trim();
  const bearerSecret = authorizationHeader?.startsWith('Bearer ')
    ? authorizationHeader.slice('Bearer '.length).trim()
    : null;
  const providedSecret = bearerSecret || xSchedulerSecret;

  if (!providedSecret) {
    throw new UnauthorizedError('Valid scheduler secret required');
  }

  const expectedBuffer = Buffer.from(expectedSecret);
  const providedBuffer = Buffer.from(providedSecret);

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    throw new UnauthorizedError('Valid scheduler secret required');
  }
};
