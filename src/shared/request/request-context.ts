import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextRequest } from 'next/server';

export type AppRole = 'platform_admin' | 'tenant_admin' | 'employee';

export type RequestTenantContext = {
  tenantId: string;
  slug: string;
  subdomain: string;
  name: string;
  status: 'draft' | 'active' | 'suspended';
};

export type RequestContext = {
  correlationId: string;
  ipAddress?: string;
  userAgent?: string;
  requestMethod?: string;
  requestPath?: string;
};

export type SessionContext = {
  userId: string;
  tenantId: string;
  membershipId: string;
  role: AppRole;
};

export type PlatformSessionContext = {
  userId: string;
  role: 'platform_admin';
};

export type AuthenticatedRequestContext = RequestContext & {
  session: SessionContext;
};

export const CORRELATION_ID_HEADER = 'x-correlation-id';
export const REQUEST_ID_HEADER = 'x-request-id';

const normalizeHeaderValue = (value: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const requestContextStorage = new AsyncLocalStorage<RequestContext>();

export const createCorrelationId = () => crypto.randomUUID();

export const resolveCorrelationId = (headers: Pick<Headers, 'get'>) =>
  normalizeHeaderValue(headers.get(CORRELATION_ID_HEADER)) ??
  normalizeHeaderValue(headers.get(REQUEST_ID_HEADER)) ??
  createCorrelationId();

export const getRequestContext = (
  request: Pick<NextRequest, 'headers'>,
  options?: {
    requestMethod?: string;
    requestPath?: string;
  }
): RequestContext => {
  const context: RequestContext = {
    correlationId: resolveCorrelationId(request.headers),
  };

  const ipAddress =
    normalizeHeaderValue(request.headers.get('x-forwarded-for'))?.split(',')[0]?.trim() ??
    normalizeHeaderValue(request.headers.get('x-real-ip')) ??
    normalizeHeaderValue(request.headers.get('cf-connecting-ip'));

  if (ipAddress) {
    context.ipAddress = ipAddress;
  }

  const userAgent = normalizeHeaderValue(request.headers.get('user-agent'));

  if (userAgent) {
    context.userAgent = userAgent;
  }

  const requestMethod = options?.requestMethod?.trim();

  if (requestMethod) {
    context.requestMethod = requestMethod;
  }

  const requestPath = options?.requestPath?.trim();

  if (requestPath) {
    context.requestPath = requestPath;
  }

  return context;
};

export const runWithRequestContext = async <T>(
  context: RequestContext,
  handler: () => Promise<T> | T
) => requestContextStorage.run(context, handler);

export const getCurrentRequestContext = () => requestContextStorage.getStore();
