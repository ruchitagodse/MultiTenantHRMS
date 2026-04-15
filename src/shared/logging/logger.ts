import pino from 'pino';

export const logger = pino({
  level: process.env.NODE_ENV === 'development' ? 'debug' : 'info',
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

