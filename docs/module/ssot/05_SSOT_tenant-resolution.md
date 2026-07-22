# SSOT - tenant-resolution Module
## Status: Implemented

**Module:** `tenant-resolution`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `03B_CROSS_CUTTING.md`, `04_PRD.md`

## 1. Purpose
This module resolves tenant context from the incoming request and enforces tenant availability rules before protected tenant-scoped flows run.

It owns:
- subdomain parsing
- tenant lookup by subdomain
- unknown, suspended, and non-onboarding draft tenant rejection
- request-scoped tenant context creation

It does not own:
- session issuance
- tenant creation or editing
- platform-admin business operations

## 2. Resolution Rules
- Primary routing model is subdomain-first.
- Tenant is resolved from the request host.
- Unknown tenant -> request rejected before tenant-scoped business logic.
- Suspended tenant -> request rejected before tenant-scoped business logic.
- Draft tenants are supported for onboarding flows only.
- Draft access is limited to the tenant's onboarding administrator; regular tenant-scoped access still requires an active tenant.
- Platform-admin routes may bypass tenant resolution only on explicitly defined platform surfaces.
- Local development supports `<subdomain>.localhost`; production hosts must contain exactly one subdomain under `APP_BASE_DOMAIN`.

## 3. Published Types

```ts
export type TenantStatus = 'draft' | 'active' | 'suspended';

export type ResolvedTenant = {
  tenantId: string;
  slug: string;
  subdomain: string;
  name: string;
  status: TenantStatus;
};
```

## 4. Interface Contracts

Required exported behaviors:
- `extractSubdomain(hostname)`
- `resolveTenantByHost(hostname)`
- `getTenantById(tenantId)`
- `assertTenantAccess(resolvedTenant)`
- `getTenantContextFromRequest(request)`

Rules:
- no client payload may override resolved tenant
- repository lookups must use resolved tenant IDs, not UI-provided identifiers

## 5. Route Behavior

### Tenant-scoped routes
- require valid resolved tenant
- require active tenant unless the route explicitly opts into draft onboarding behavior
- suspended tenants remain forbidden in all tenant-scoped flows

### Public routes
- may render without tenant-scoped session
- may still use tenant context for branded login pages if appropriate

### Platform-admin routes
- bypass tenant resolution only by explicit route group or middleware rule
- never accidentally inherit tenant context from host if route is platform-admin scoped

## 6. Caching Rules
- tenant lookup may be cached in Redis
- cache key is based on normalized tenant subdomain
- cached entries use a short 60-second TTL so status changes are eventually respected
- cached entries must be treated as untrusted input and validated before use
- cache must never become a second source of truth

## 7. Failure Cases
- malformed host -> reject safely
- unknown tenant -> not found
- suspended tenant -> forbidden
- draft tenant outside an approved onboarding flow -> forbidden
- cache miss -> fall back to Postgres lookup

## 8. Tests Required
- valid tenant host resolves correct tenant
- unknown host is rejected
- suspended tenant is rejected
- draft tenant is available only to its onboarding flow
- platform-admin routes bypass tenant requirement correctly
- resolved tenant cannot be overridden by request body or query
- Redis cache hit, cache miss, cache failure, and Postgres fallback behave safely

## 9. SSOT Rule
Tenant resolution middleware and helpers must follow this precedence and contract exactly.
