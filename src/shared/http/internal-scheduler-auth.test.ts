import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { assertInternalSchedulerRequest } from '@/shared/http/internal-scheduler-auth';

describe('assertInternalSchedulerRequest', () => {
  it('accepts a matching bearer scheduler secret', () => {
    vi.stubEnv('PERFORMANCE_LIFECYCLE_SECRET', 'test-secret');

    expect(() => {
      assertInternalSchedulerRequest(
        new NextRequest('http://localhost:3000/api/internal/performance/lifecycle', {
          method: 'POST',
          headers: {
            authorization: 'Bearer test-secret'
          }
        })
      );
    }).not.toThrow();

    vi.unstubAllEnvs();
  });

  it('rejects a missing scheduler secret', () => {
    vi.stubEnv('PERFORMANCE_LIFECYCLE_SECRET', 'test-secret');

    expect(() => {
      assertInternalSchedulerRequest(
        new NextRequest('http://localhost:3000/api/internal/performance/lifecycle', {
          method: 'POST'
        })
      );
    }).toThrow();

    vi.unstubAllEnvs();
  });
});
