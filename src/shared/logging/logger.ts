import pino from 'pino';
import type { RequestContext } from '@/shared/request/request-context';

const resolveLogLevel = () => {
  const explicitLevel = process.env.LOG_LEVEL?.trim().toLowerCase();

  if (explicitLevel) {
    return explicitLevel;
  }

  if (process.env.NODE_ENV === 'test') {
    return 'silent';
  }

  return process.env.NODE_ENV === 'development' ? 'debug' : 'warn';
};

const redactPaths = [
  'password',
  'token',
  'authorization',
  'sessionSecret',
  'firebaseApiKey',
  'idToken',
  'accessToken',
  'refreshToken',
  'sessionCookie',
  'cookie',
  'cookies',
  'privateKey',
  'clientSecret',
  '*.password',
  '*.token',
  '*.authorization',
  '*.sessionSecret',
  '*.firebaseApiKey',
  '*.idToken',
  '*.accessToken',
  '*.refreshToken',
  '*.sessionCookie',
  '*.cookie',
  '*.cookies',
  '*.privateKey',
  '*.clientSecret'
];

export const logger = pino({
  level: resolveLogLevel(),
  base: undefined,
  redact: {
    paths: redactPaths,
    remove: true
  }
});

export const createServiceLogger = (
  service: string,
  bindings: Record<string, unknown> = {}
) => logger.child({ service, ...bindings });

export const createRequestLogger = (
  service: string,
  requestContext: RequestContext,
  bindings: Record<string, unknown> = {}
) =>
  logger.child({
    service,
    correlationId: requestContext.correlationId,
    ipAddress: requestContext.ipAddress,
    userAgent: requestContext.userAgent,
    ...bindings
  });

