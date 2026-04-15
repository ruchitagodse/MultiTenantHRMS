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
