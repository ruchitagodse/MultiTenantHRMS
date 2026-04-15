import Redis from 'ioredis';
import { getEnv } from '@/shared/config/env';

declare global {
  var __redis__: Redis | undefined;
}

const createRedisClient = () => {
  const env = getEnv();
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
    enableOfflineQueue: false,
    connectTimeout: 1000
  });

  client.on('error', () => {
    // Tenant resolution falls back to Postgres when Redis is unavailable.
  });

  return client;
};

export const getRedis = () => {
  if (!global.__redis__) {
    global.__redis__ = createRedisClient();
  }

  return global.__redis__;
};
