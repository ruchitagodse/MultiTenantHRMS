# Stage 3B - Cross-Cutting Requirements
## Status: LOCKED

**Project:** UJustGrow  
**Date Locked:** 2026-04-13

## 1. Multi-Tenancy

**Chosen model:** Row-level multi-tenancy with subdomain tenant resolution

Mandatory rules:
- Every tenant-owned table includes `tenant_id`.
- `tenant_id` comes from verified server-side tenant resolution and session context, never from request payload.
- Every repository query is tenant-scoped by default.
- Cross-tenant access returns `404`, not `403`.
- Platform-admin-only flows may bypass tenant filters explicitly and only in dedicated platform modules.

Tenant resolution rules:
- Primary tenant routing model is subdomain-first.
- Unknown or inactive tenant requests are rejected before business logic runs.
- Tenant resolution middleware must produce a normalized `SessionContext`.

Required session context:
- `userId`
- `tenantId`
- `membershipId`
- `role`

## 2. Authorization

Roles in v1:
- `platform_admin`
- `tenant_admin`
- `employee`

Rules:
- Authentication is not authorization.
- Every service method must enforce resource-level authorization.
- Membership controls tenant access.
- A valid Firebase identity without a valid membership does not grant tenant access.

## 3. Audit Logging

Audit logging is mandatory for:
- tenant creation, activation, suspension
- membership and role changes
- employee create/update/status changes
- attendance corrections by admins
- leave approval/decline
- holiday and policy changes
- notification broadcasts by admins
- sensitive exports
- login/logout events where appropriate

Audit log rules:
- immutable records stored in the same Postgres database as the application
- audit rows live in the append-only `audit_events` table and are queried tenant-scoped
- the audit insert should be written with the business mutation in the same transaction where practical, so the change and its audit trail stay consistent
- operational logger output is separate from audit history and still belongs for debugging, jobs, and technical failures
- never store secrets, tokens, raw auth material, or unnecessary free-text in audit entries
- redact high-sensitivity values where needed
- module SSOTs should explicitly define whether a flow is auditable, best-effort, or read-only

Attendance-specific audit scope:
- tenant-side attendance check-in and check-out
- tenant-side break start and break end
- attendance session timing corrections
- attendance break timing corrections
- correction request submit, approve, and reject

## 4. Idempotency

Idempotency is required for:
- POST create endpoints
- onboarding/provisioning endpoints
- attachment and policy upload metadata writes
- inbound webhook handling if introduced later

Implementation direction:
- Redis-backed idempotency records
- `Idempotency-Key` header for non-idempotent POST endpoints
- database uniqueness constraints as safety backstop

## 5. Rate Limiting

Redis-backed rate limiting required for:
- auth endpoints
- public login-related endpoints
- report/export endpoints
- file upload endpoints
- any tenant-admin bulk actions

Baseline scopes:
- auth by IP
- standard API by tenant
- admin actions by user or tenant

## 6. PII Handling

PII categories in this system include:
- names
- email addresses
- phone numbers
- employee profile information
- leave reasons and attachments
- policy acknowledgements where tied to identity

Rules:
- never log PII
- never leak cross-tenant data
- never expose sensitive internal errors to clients
- bulk exports require authorization, audit logging, and stricter rate limits
- file/object storage keys must not expose sensitive semantics beyond what is necessary

## 7. Time and Date Handling

Rules:
- system timestamps stored in UTC
- tenant default timezone is the v1 business timezone
- attendance day boundaries, leave dates, holiday evaluation, and reporting dates are calculated in tenant default timezone
- tenant-facing displays may use tenant-configured timezone later
- attendance and leave calculations must be explicit about date boundaries
- no mixing of legacy date formats in persisted business data
- ISO date and timestamp formats are the storage standard
- all tenant-facing date fields use the shared React formatted-date input component
- the visible date format follows the tenant `date_format` setting (`DD-MM-YYYY` or `MM-DD-YYYY`)
- date inputs submit and persist date-only values as ISO `YYYY-MM-DD`, regardless of display format
- the native date control may be used internally only for calendar selection; it must not determine the visible date format

## 8. File and Attachment Rules

Rules:
- object storage for policy files and leave attachments
- Postgres stores metadata only
- upload validation required for type and size
- malware scanning may be added later, but validation hooks must allow for it
- access to stored files must remain tenant-scoped

## 9. Domain Events

Initial event usage is internal-only and modest:
- tenant created
- tenant suspended
- employee invited
- leave request created
- leave request reviewed
- announcement published

Rule:
- events may not become a hidden source of truth
- source of truth remains Postgres

## 10. Performance and Reliability Baseline

Targets:
- normal reads: sub-200ms p95 where practical
- writes: sub-500ms p95 for common actions
- tenant resolution should be cached safely
- missing env or broken infra should fail fast at startup

## 11. Legacy Reference Constraint

When adapting from `D:\projects\hrms`:
- preserve product intent where useful
- do not preserve unsafe patterns such as client-owned privileged writes or single-tenant global collections
