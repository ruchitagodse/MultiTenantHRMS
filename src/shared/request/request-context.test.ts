import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import {
  CORRELATION_ID_HEADER,
  getCurrentRequestContext,
  getRequestContext,
  runWithRequestContext
} from '@/shared/request/request-context';

describe('request-context', () => {
  it('prefers the correlation id header and extracts request metadata', () => {
    const request = new NextRequest('http://localhost:3000/api/test', {
      headers: {
        [CORRELATION_ID_HEADER]: 'corr-123',
        'x-forwarded-for': '203.0.113.10, 10.0.0.1',
        'user-agent': 'Vitest'
      }
    });

    expect(getRequestContext(request)).toEqual({
      correlationId: 'corr-123',
      ipAddress: '203.0.113.10',
      userAgent: 'Vitest'
    });
  });

  it('includes request path and method when supplied by the route wrapper', () => {
    const request = new NextRequest('http://localhost:3000/api/test', {
      headers: {
        [CORRELATION_ID_HEADER]: 'corr-123'
      }
    });

    expect(
      getRequestContext(request, {
        requestMethod: 'POST',
        requestPath: '/api/test'
      })
    ).toEqual({
      correlationId: 'corr-123',
      requestMethod: 'POST',
      requestPath: '/api/test'
    });
  });

  it('falls back to x-request-id when the correlation id header is missing', () => {
    const request = new NextRequest('http://localhost:3000/api/test', {
      headers: {
        'x-request-id': 'legacy-456'
      }
    });

    expect(getRequestContext(request).correlationId).toBe('legacy-456');
  });

  it('stores and retrieves the active request context for downstream service calls', async () => {
    const context = {
      correlationId: 'corr-789',
      requestMethod: 'PATCH',
      requestPath: '/api/tenant/attendance/sessions/abc'
    };

    await runWithRequestContext(context, async () => {
      expect(getCurrentRequestContext()).toEqual(context);
    });
  });
});
