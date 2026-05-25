import { cache } from 'react';
import { getRedis } from '@/shared/redis/redis';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { getEnv } from '@/shared/config/env';
import type { RequestTenantContext } from '@/shared/request/request-context';

const TENANT_CACHE_TTL_SECONDS = 60;

const getTenantCacheKey = (subdomain: string) => `tenant:subdomain:${subdomain}`;

const normalizeHostname = (hostname: string) =>
  hostname.trim().toLowerCase().replace(/:\d+$/, '');

export const extractSubdomain = (hostname: string): string | null => {
  const normalizedHost = normalizeHostname(hostname);

  if (!normalizedHost) {
    throw new ValidationError('Hostname is required');
  }

  if (normalizedHost === 'localhost') {
    return null;
  }

  if (normalizedHost.endsWith('.localhost')) {
    const labels = normalizedHost.split('.');
    return labels.length === 2 ? labels[0] : null;
  }

  const baseDomain = normalizeHostname(getEnv().APP_BASE_DOMAIN);

  if (normalizedHost === baseDomain) {
    return null;
  }

  const suffix = `.${baseDomain}`;

  if (!normalizedHost.endsWith(suffix)) {
    throw new ValidationError('Hostname does not match configured base domain');
  }

  const candidate = normalizedHost.slice(0, -suffix.length);
  const labels = candidate.split('.').filter(Boolean);

  if (labels.length !== 1) {
    throw new ValidationError('Hostname must contain exactly one tenant subdomain');
  }

  return labels[0] === 'www' ? null : labels[0];
};

const parseCachedTenant = (cachedTenant: string): RequestTenantContext | null => {
  const parsed = JSON.parse(cachedTenant) as RequestTenantContext;

  return parsed;
};

const normalizeTenantStatus = (
  status: string
): RequestTenantContext['status'] => {
  if (status === 'draft' || status === 'active' || status === 'suspended') {
    return status;
  }

  throw new ValidationError('Unsupported tenant status');
};

export const resolveTenantByHost = cache(async (
  hostname: string
): Promise<RequestTenantContext | null> => {
  const subdomain = extractSubdomain(hostname);

  if (!subdomain) {
    return null;
  }

  const cacheKey = getTenantCacheKey(subdomain);

  try {
    const redis = getRedis();
    const cachedTenant = await redis.get(cacheKey);

    if (cachedTenant) {
      return parseCachedTenant(cachedTenant);
    }
  } catch {
    // Cache failures must not become the source of truth or block the fallback.
  }

  const tenant = await prisma.tenant.findUnique({
    where: {
      subdomain
    },
    select: {
      id: true,
      slug: true,
      subdomain: true,
      name: true,
      status: true
    }
  });

  if (!tenant) {
    return null;
  }

  const resolvedTenant: RequestTenantContext = {
    tenantId: tenant.id,
    slug: tenant.slug,
    subdomain: tenant.subdomain,
    name: tenant.name,
    status: normalizeTenantStatus(tenant.status)
  };

  try {
    const redis = getRedis();
    await redis.set(
      cacheKey,
      JSON.stringify(resolvedTenant),
      'EX',
      TENANT_CACHE_TTL_SECONDS
    );
  } catch {
    // Cache write failures should not block request handling.
  }

  return resolvedTenant;
});

export const getTenantById = cache(async (tenantId: string) => {
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    select: {
      id: true,
      slug: true,
      subdomain: true,
      name: true,
      status: true
    }
  });

  if (!tenant) {
    return null;
  }

  return {
    tenantId: tenant.id,
    slug: tenant.slug,
    subdomain: tenant.subdomain,
    name: tenant.name,
    status: normalizeTenantStatus(tenant.status)
  } satisfies RequestTenantContext;
});

export const assertTenantAccess = (
  resolvedTenant: RequestTenantContext | null
): RequestTenantContext => {
  if (!resolvedTenant) {
    throw new NotFoundError('Tenant');
  }

  if (resolvedTenant.status !== 'active') {
    throw new ForbiddenError('Tenant is not active');
  }

  return resolvedTenant;
};
