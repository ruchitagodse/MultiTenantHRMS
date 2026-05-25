import { logger } from '@/shared/logging/logger';

const shouldLogPerformance =
  process.env.PERF_LOGS === '1';

const roundDuration = (value: number) => Math.round(value * 100) / 100;

export const logPerformanceMetric = (
  metric: string,
  durationMs: number,
  context?: Record<string, unknown>
) => {
  if (!shouldLogPerformance) {
    return;
  }

  logger.info({
    service: 'performance',
    metric,
    durationMs: roundDuration(durationMs),
    ...(context ?? {})
  });
};

export const measureAsync = async <T>(
  metric: string,
  work: () => Promise<T>,
  context?: Record<string, unknown>
) => {
  const startedAt = performance.now();

  try {
    return await work();
  } finally {
    logPerformanceMetric(metric, performance.now() - startedAt, context);
  }
};
