# Deprecated Note
This file is a legacy plan snapshot and not the project SSOT.

Terminology note for this legacy file:
- historical `policies` references map to the current `HR Documents` domain.

Use these files as the authoritative source instead:
- `docs/INDEX.md`
- `docs/00_START_HERE.md`
- `docs/03_TECH_STACK.md`
- `docs/03B_CROSS_CUTTING.md`
- `docs/03C_ASSUMPTIONS_AMBIGUITY.md`
- `docs/04_PRD.md`
- `docs/04B_MODULE_BREAKDOWN.md`
- `docs/04D_RTM.md`

# Fresh-Start Multi-Tenant HR SaaS Plan

## Summary
Build a brand-new multi-tenant HR SaaS in a new repo, using the current Next.js app and the backup project only as feature/design references. The new system will be designed tenant-first from day one, hosted on Vercel, using Firebase Auth for identity, Postgres for business data, Redis for cache/queue/rate limiting, and Docker for local infrastructure. The first complete milestone is a production-ready tenant onboarding and HR core covering employees, attendance, breaks, leave, holidays, notifications, and policies.

Chosen defaults:
- New repo, not inside the current repo
- Tenant routing by subdomain
- Tenant creation by platform admin only in v1
- Auth providers in v1: Google, Microsoft, and admin email/password
- Billing deferred from implementation, but planned in schema

## Implementation Changes
### 1. Foundation and repo setup
- Create a new Next.js App Router TypeScript repo with Docker-based local infrastructure.
- Add `docker-compose` for local Postgres and Redis.
- Add environment layering for local, preview, and production.
- Keep Vercel as hosting/runtime for the web app.
- Keep Firebase Auth as the identity provider, but do not use Firebase as the source of truth for HR business data.

### 2. Core architecture
- Use a strict layered structure: `app -> services -> repos -> Postgres/Redis`.
- Introduce tenant resolution middleware from subdomain.
- Make all privileged actions server-owned.
- Separate identity, tenancy, and employment:
  - `users` for auth-linked identities
  - `tenants` for organizations
  - `memberships` for role assignment within a tenant
  - `employees` for HR records inside a tenant
- Use Redis for rate limiting, cache of tenant settings, and future job/queue coordination.

### 3. Data model and public interfaces
- Postgres becomes the source of truth for:
  - tenants
  - tenant settings
  - users
  - memberships
  - departments
  - employees
  - attendance days
  - attendance sessions
  - attendance breaks
  - leave requests
  - holidays
  - policies metadata
  - notifications
  - audit logs
- Firebase Auth remains the source of identity assertions only.
- Policies/files can remain in object storage initially; only metadata belongs in Postgres.
- Breaks must be normalized as rows, not JSON arrays, in the new system.

Important interfaces/types to lock:
- `SessionContext`
  - `userId`
  - `tenantId`
  - `membershipId`
  - `role`
- `TenantRole`
  - `platform_admin`
  - `tenant_admin`
  - `employee`
  - future-ready for `manager`
- `TenantResolver`
  - resolves tenant by subdomain
  - rejects inactive/unknown tenants
- `AttendanceSession`
  - linked to `attendance_day`
  - multiple sessions per day supported
- `AttendanceBreak`
  - linked to one session
  - supports multiple breaks per session
- `LeaveRequest`
  - tenant-scoped
  - employee-scoped
  - workflow status: pending/approved/declined

### 4. Authentication and onboarding
- Firebase project strategy:
  - use one Firebase project per environment: local/dev, staging, production
  - the app must be able to swap Firebase credentials without code changes
- Auth flow:
  - user signs in with Firebase
  - backend verifies Firebase token
  - backend looks up `users + memberships + tenant`
  - backend creates a tenant-aware secure session
- Tenant onboarding flow in v1:
  - platform admin creates tenant
  - platform admin provisions tenant admin
  - tenant admin logs in and completes setup
  - tenant admin configures branding, departments, leave types, holidays, and invites employees
- No public self-serve tenant creation in v1.

### 5. Module-by-module delivery order
Implement in this order so each milestone is usable and testable:
1. Foundation
- new repo
- Docker
- Postgres
- Redis
- Vercel env strategy
- Firebase Auth integration
- tenant-aware session model
- subdomain tenant resolution

2. Platform admin and onboarding
- platform admin login
- tenant create/edit/activate/suspend
- assign tenant admin
- onboarding status tracking

3. Tenant setup
- tenant settings
- branding
- departments
- leave types
- holidays
- employee invite/create flow

4. Employee and tenant admin access
- tenant admin shell
- employee shell
- membership-based authorization
- audit logging for privileged actions

5. Attendance core
- attendance day/session model
- login creates/open session
- logout closes session
- multiple same-day sessions supported
- break start/end
- break history and totals
- employee attendance history

6. Leave core
- employee leave request
- tenant admin approval/decline
- holiday-aware leave interactions
- employee notification on decision

7. Notifications and policies
- tenant-scoped announcements/notifications
- policy metadata and file links
- employee policy access

8. Reporting core
- tenant-only attendance summaries
- present/leave/holiday/not-marked reporting
- initial export-ready data APIs
- defer complex BI/report builder features

### 6. UI/product structure
- Public app:
  - marketing/landing
  - login
  - forgot password/admin access if needed
- Platform admin app:
  - tenants
  - tenant status
  - onboarding control
  - plan placeholders
- Tenant admin app:
  - overview
  - employees
  - attendance
  - leave
  - holidays
  - notifications
  - policies
  - reports
  - tenant settings
- Employee app:
  - dashboard
  - attendance
  - breaks
  - leave
  - notifications
  - policies

### 7. Billing treatment
- Billing is deferred from implementation in v1.
- Still add schema placeholders:
  - `plans`
  - `subscriptions`
  - `tenant_subscription_status`
- Platform admin UI may show non-functional placeholders for future billing readiness, but no payment flow or Stripe work is included in v1.

## Test Plan
### Foundation
- app starts locally with Docker-backed Postgres and Redis
- tenant subdomain resolution works locally and in Vercel preview/prod
- missing env vars fail clearly

### Auth and tenancy
- Google employee login works
- Microsoft employee login works
- admin email/password login works
- Firebase token verification creates tenant-aware sessions
- same user cannot access another tenant’s data
- inactive tenant blocks access
- user without membership is denied even if Firebase auth succeeds

### Platform onboarding
- platform admin can create tenant
- platform admin can create/assign tenant admin
- tenant admin can complete first-time setup
- tenant settings are isolated per tenant

### Attendance
- employee first login creates attendance day/session
- same-day logout then re-login creates a new active session
- break start/end creates multiple break records correctly
- break totals and break count match the stored rows
- attendance history is tenant-scoped and employee-scoped

### Leave and holidays
- employee can submit leave
- tenant admin can approve/decline
- holiday configuration is tenant-scoped
- leave and holiday classification works in reports
- notifications are sent only within the tenant

### Reporting
- present/leave/holiday/not-marked summaries are correct
- no cross-tenant reporting leakage
- report APIs remain performant for expected tenant size

## Assumptions and defaults
- The current repo remains a reference application only; implementation happens in a new repo.
- Firebase Auth stays for long term identity unless you explicitly change direction later.
- Postgres is the long-term source of truth for all HR business data.
- Redis is included from the beginning for architecture stability, even if some uses are phased in.
- Vercel remains the primary hosting/runtime target.
- Tenant URL model is subdomain-first, not path-based.
- Billing is intentionally deferred, but schema readiness is included.
- The first delivery milestone is not “full HR suite”; it is the tenant-ready HR core with attendance and leave.
