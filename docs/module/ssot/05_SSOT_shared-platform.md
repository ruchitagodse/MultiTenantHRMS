# SSOT - shared-platform Module
## Status: Implemented

**Module:** `shared-platform`  
**Project:** UJustGrow  
**Depends On:** `03_TECH_STACK.md`, `03B_CROSS_CUTTING.md`, `04_PRD.md`

## 1. Purpose
This module provides project-wide technical foundations used by all other modules.

It owns:
- validated environment configuration
- database client setup
- Redis client setup
- shared error classes
- structured logging primitives
- request correlation and shared request context types
- shared date-input and date-display UI primitives used by tenant-facing forms

It does not own:
- business rules for tenants, employees, attendance, leave, or reports
- Firebase token verification logic
- tenant resolution rules beyond shared types used by other modules

## 2. Module Boundaries

| Responsibility | This module | Handled by |
|---------------|:-----------:|-----------|
| Env validation | yes | - |
| Prisma client wiring | yes | - |
| Redis wiring | yes | - |
| Shared error hierarchy | yes | - |
| Request context types | yes | - |
| Tenant lookup | no | `tenant-resolution` |
| Session issuance | no | `auth-session` |

## 3. Required Files

```text
src/shared/
  config/
    env.ts
  components/shared/
    formatted-date-input.tsx
  db/
    prisma.ts
  redis/
    redis.ts
  errors/
    app-error.ts
    index.ts
  logging/
    logger.ts
  request/
    request-context.ts
```

## 4. Published Contracts

### 4.1 Environment Contract

Validated env must include at minimum:
- `NODE_ENV`
- `APP_BASE_DOMAIN`
- `SESSION_SECRET`
- `DATABASE_URL`
- `REDIS_URL`
- Firebase server/client configuration required by auth

Rule:
- app startup fails fast if required env is invalid or missing

### 4.2 Request Context Contract

```ts
export type RequestContext = {
  correlationId: string;
  ipAddress?: string;
  userAgent?: string;
};

export type SessionContext = {
  userId: string;
  tenantId: string;
  membershipId: string;
  role: 'platform_admin' | 'tenant_admin' | 'employee';
};

export type AuthenticatedRequestContext = RequestContext & {
  session: SessionContext;
};
```

### 4.3 Error Contract

Shared base errors:
- `AppError`
- `ValidationError`
- `NotFoundError`
- `ForbiddenError`
- `ConflictError`
- `ExternalServiceError`
- `InternalError`
- `UnauthorizedError`

### 4.4 Logging Contract

Every structured log entry must support:
- `service`
- `correlationId`
- `message`
- `level`

No PII, secrets, tokens, or raw request bodies in logs.

### 4.5 Formatted Date Input Contract

`FormattedDateInput` is the shared date field for tenant-facing forms.

Required behavior:
- display the tenant-configured date format rather than the browser/OS native format
- support the tenant-supported formats `DD-MM-YYYY` and `MM-DD-YYYY`
- validate calendar dates before emitting a value
- emit and submit date-only values as ISO `YYYY-MM-DD`
- preserve calendar selection through the internal native date picker without exposing its display format
- show the active format guidance below the field

No feature module may create a separate date-formatting input implementation.

## 5. Business Rules
- Shared platform code must be framework-safe and business-domain-agnostic.
- No module may redefine env validation independently.
- No module may create its own Prisma singleton pattern outside this module.
- No module may create ad hoc Redis clients outside this module.

## 6. Testing Requirements
- env validation fails on missing required values
- prisma and redis clients expose reusable singletons/factories safely
- shared errors preserve status and error codes
- request context types support tenant-aware authenticated flows

## 7. Dependency Summary
Modules expected to depend on this SSOT first:
- `auth-session`
- `tenant-resolution`
- `platform-admin`
- all later domain modules

## 8. SSOT Rule
Implementation under `src/shared` must match this document.
If shared contracts change, update this SSOT before or with the code change.
