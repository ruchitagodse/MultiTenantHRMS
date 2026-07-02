# Stage 3 - Technology Stack
## Status: LOCKED

**Project:** UJustGrow  
**Workspace:** `D:\projects\saashrms`  
**Date Locked:** 2026-04-13

## 1. Project Overview

| Field | Value |
|------|-------|
| Application type | Web SaaS |
| Deployment target | Cloud |
| Cloud provider | Vercel-hosted app with managed backing services |
| Expected users at launch | Low hundreds across multiple tenants |
| Expected users at scale | Tens of thousands across many tenants |
| Data sensitivity | PII and HR operational data |
| Compliance direction | Privacy-aware multi-tenant SaaS baseline |

## 2. Core Stack

### Language and Runtime

| Layer | Choice | Version | Reason |
|------|--------|---------|--------|
| Primary language | TypeScript | 5.x | Shared typing across app, services, repos, and validation |
| Runtime | Node.js | 20 LTS | Stable modern runtime supported by Next.js and tooling |
| Package manager | npm | 10.x | Consistent with current team usage and simple setup |

### Application Framework

| Item | Choice | Version | Notes |
|------|--------|---------|-------|
| Framework | Next.js App Router | 14.x or current stable during bootstrap | Supports server actions, route handlers, and web app delivery from one repo |
| Architecture pattern | Modular monolith | initial phase | Clear boundaries now, service extraction later if needed |
| API style | REST via route handlers | v1 | Straightforward for admin, tenant, and employee surfaces |

### Frontend

| Item | Choice | Version | Notes |
|------|--------|---------|-------|
| Framework | React via Next.js | 18.x | Native to chosen app stack |
| Styling | Tailwind CSS | 3.x | Fast implementation with design tokens |
| Forms | React Hook Form + Zod | current stable | Shared validation patterns |
| Client state | Minimal local state + server-first patterns | n/a | Avoid heavy client stores unless justified |
| Data fetching | Server components + route handlers + targeted client fetches | n/a | Prefer server-owned reads for privileged flows |

### Data and Infra

| Item | Choice | Version | Notes |
|------|--------|---------|-------|
| Primary database | PostgreSQL | 16.x | Source of truth for HR business data |
| ORM | Prisma | current stable | Migrations, schema clarity, TypeScript support |
| Migrations | Prisma Migrate | current stable | Standard migration workflow |
| Cache and idempotency store | Redis | 7.x | Tenant settings cache, rate limits, idempotency, future jobs |
| File storage | Vercel Blob or S3-compatible storage | v1 decision at bootstrap | HR Policies and attachments use object storage, metadata in Postgres |
| Local infra | Docker Compose | current stable | Postgres and Redis locally |

### Authentication and Authorization

| Item | Choice | Notes |
|------|--------|-------|
| Identity provider | Firebase Auth | Platform admin uses email/password in v1; tenant-scoped users use Google and Microsoft in v1 |
| Session model | Secure server-issued session cookie | Firebase token is verified, then mapped into app session |
| Authorization model | Membership and role based | Platform admin, tenant admin, employee; manager reserved |
| Token storage | httpOnly secure cookie | Never localStorage for app session |

### Validation, Errors, and Logging

| Item | Choice | Notes |
|------|--------|-------|
| Validation | Zod | Shared client/server schemas where useful |
| Error pattern | Typed app errors | Standardized error codes and API responses |
| Logging | Structured JSON logging | No PII or secrets in logs |
| Error tracking | Sentry | Added during foundation or soon after |

### Testing

| Item | Choice | Notes |
|------|--------|-------|
| Unit/integration runner | Vitest | Fast TS-native testing |
| E2E | Playwright | Critical tenant and role flows |
| Coverage baseline | 80% business logic | Enforced for service-layer logic |

## 3. Required Architecture Pattern

All backend logic must follow:

```text
app -> route handlers/server actions -> services -> repositories -> Postgres/Redis/external providers
```

Rules:
- UI components do not write privileged business data directly to external services.
- Repositories are tenant-scoped and data-access-only.
- Services contain business rules and authorization enforcement.
- Firebase Auth is used for identity assertions only, not as source of truth for HR business entities.

## 4. Initial Folder Direction

```text
src/
  app/
  modules/
    auth/
    platform/
    tenants/
    employees/
    attendance/
    leave/
    holidays/
    notifications/
    hr-documents/
    asset-management/
    reports/
  shared/
    auth/
    errors/
    logging/
    db/
    redis/
    validation/
```

If the project remains in Next.js root conventions instead of `src/`, the same module separation still applies.

## 5. API Conventions
- All APIs versioned from day one: `/api/v1/...`
- Response envelopes standardized for success and failure
- Cross-tenant resource access returns `404`
- Server-generated correlation IDs for tracing

## 6. Environment Configuration
Environment values must be validated at startup.

Expected env groups:
- app: `NODE_ENV`, `APP_BASE_DOMAIN`, `SESSION_SECRET`
- postgres: `DATABASE_URL`
- redis: `REDIS_URL`
- firebase server/client credentials
- storage provider config
- Sentry config

## 7. Key ADR Decisions
- ADR-001: Active implementation repo is `D:\projects\saashrms`; `D:\projects\hrms` is reference-only.
- ADR-002: Multi-tenancy model is subdomain resolution with row-level tenant scoping in Postgres.
- ADR-003: Firebase Auth remains identity provider, but Postgres is the source of truth for SaaS business data.
- ADR-004: Modular monolith first, not microservices.
