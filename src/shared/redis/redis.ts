import Redis, { type RedisOptions } from 'ioredis';
import { getEnv } from '@/shared/config/env';

declare global {
  var __redis__: Redis | undefined;
}

const getRedisConnectionOptions = (redisUrl: string): RedisOptions => {
  const parsed = new URL(redisUrl);
  const usesTls = parsed.protocol === 'rediss:';
  const dbSegment = parsed.pathname.replace(/^\//, '');
  const parsedDb = dbSegment ? Number.parseInt(dbSegment, 10) : undefined;

  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : usesTls ? 6380 : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    db: parsedDb !== undefined && Number.isNaN(parsedDb) ? undefined : parsedDb,
    ...(usesTls ? { tls: {} } : {})
  };
};

const createRedisClient = () => {
  const env = getEnv();
  const client = new Redis({
    ...getRedisConnectionOptions(env.REDIS_URL),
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
