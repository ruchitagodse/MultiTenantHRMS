import pino from 'pino';

const resolveLogLevel = () => {
  const explicitLevel = process.env.LOG_LEVEL?.trim().toLowerCase();

  if (explicitLevel) {
    return explicitLevel;
  }

  return process.env.NODE_ENV === 'development' ? 'debug' : 'warn';
};

export const logger = pino({
  level: resolveLogLevel(),
  base: undefined,
  redact: {
    paths: [
      'password',
      'token',
      'authorization',
      'sessionSecret',
      'firebaseApiKey'
    ],
    remove: true
  }
});

