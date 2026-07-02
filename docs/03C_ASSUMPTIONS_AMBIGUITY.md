# Stage 3C - Assumptions and Ambiguity Log
## Status: Active

**Project:** UJustGrow  
**Date Started:** 2026-04-13  
**Last Reviewed:** 2026-04-13

## Assumptions Register

| ID | Category | Assumption | Impact If Wrong | Severity | Owner | Status |
|----|----------|------------|-----------------|----------|-------|--------|
| ASM-001 | Product | Platform admin creates tenants in v1; no public self-serve signup | onboarding flow and platform module need redesign | High | Product | Open |
| ASM-002 | Tenancy | Subdomain routing is acceptable for all target tenants in v1 | local dev and customer deployment model may need path-based fallback | Medium | Tech Lead | Open |
| ASM-003 | Identity | Firebase Auth remains acceptable for long-term identity in SaaS v1 | auth strategy and migration plan may change materially | Medium | Product + Tech Lead | Open |
| ASM-004 | Data | Postgres is the source of truth for all HR business data from first implementation | dual-write or phased migration complexity may rise if delayed | High | Tech Lead | Open |
| ASM-005 | Billing | billing is deferred, but schema placeholders are enough for v1 | later billing integration may require earlier product decisions | Medium | Product | Open |
| ASM-006 | Roles | `manager` role is not required for first delivery milestone | access model and approval workflows may need extension sooner | Medium | Product | Open |
| ASM-007 | Reporting | basic export-ready APIs are sufficient before advanced BI/report builder features | reporting expectations may exceed current milestone | Medium | Product | Open |

## Ambiguity Log

| ID | Section Ref | Ambiguity | Interpretation A | Interpretation B | Owner | Status |
|----|-------------|-----------|------------------|------------------|-------|--------|
| AMB-001 | PRD auth flows | admin email/password means platform admins only, or also tenant admins | platform-only password auth | tenant admins can also use password auth | Product | Resolved |
| AMB-002 | Attendance rules | employee login creates attendance session means app sign-in only, or explicit attendance action too | sign-in auto-opens session | separate attendance action required later | Product + Tech Lead | Resolved |
| AMB-003 | Holidays | holidays are tenant-wide only, or department-scoped within tenant | tenant-wide | department-specific support in v1 | Product | Resolved |
| AMB-004 | Notifications | notifications are in-app only in v1, or also email-backed for some flows | in-app only | hybrid in-app + email | Product | Resolved |

## Gap Log

| ID | Gap Description | Affected Modules | Severity | Owner | Status |
|----|-----------------|-----------------|----------|-------|--------|
| GAP-001 | No final decision yet on storage provider for HR Policies and attachment files | hr-documents, leave, shared storage | Medium | Tech Lead | Open |
| GAP-002 | No final tenant branding specification yet | tenant setup, public app, shells | Medium | Product + Design | Open |
| GAP-003 | No final import format specified for bulk employee onboarding | employees, onboarding | Medium | Product | Open |
| GAP-004 | No final timezone configuration model specified per tenant | attendance, leave, reports | High | Tech Lead + Product | Resolved |

## Operating Rule
- Any new implementation assumption must be added here.
- Critical ambiguities must be resolved before module SSOT approval.

## Resolutions

### AMB-001 RESOLVED - 2026-04-13
- Decision: `platform_admin` uses email/password only in v1.
- Decision: `tenant_admin` uses tenant-scoped sign-in providers in v1, starting with Google and Microsoft.
- Deferred: tenant-admin email/password may be added later if product demand requires it.
- Reason: keeps platform control access simple while avoiding unnecessary auth complexity in the tenant-scoped flows.

### AMB-002 RESOLVED - 2026-04-13
- Decision: employee app sign-in does not automatically mark attendance in v1.
- Decision: employees must explicitly perform attendance login and attendance logout actions.
- Reason: separates app authentication from attendance intent and gives cleaner operational control for attendance records.

### AMB-003 RESOLVED - 2026-04-13
- Decision: v1 supports both tenant-wide and department-specific holidays.
- Decision: tenant-wide holiday setup is the default/base setup.
- Decision: if a matching department-specific holiday exists for the employee, it takes precedence over tenant-wide holiday evaluation.
- Decision: fallback order is `department -> tenant -> none`.
- Reason: preserves simple setup for most tenants while supporting departments with distinct working calendars.

### AMB-004 RESOLVED - 2026-04-13
- Decision: v1 supports a hybrid notification model with both in-app notifications and email-capable notifications.
- Decision: exact event-to-channel routing is deferred to module-level SSOTs.
- Decision: the system must support three outcomes per event type: in-app only, email only if later needed, or in-app plus email.
- Reason: keeps the platform flexible while avoiding premature locking of channel behavior before detailed workflow design.

### GAP-004 RESOLVED - 2026-04-13
- Decision: v1 uses a tenant default timezone as the business timezone.
- Decision: attendance day boundaries, leave dates, holiday evaluation, and reporting dates are calculated in the tenant default timezone.
- Decision: timestamps are stored in UTC.
- Decision: user or device local timezone does not control business-day calculation in v1.
- Deferred: employee-local display timezone customization may be added later for UI display only.
- Reason: gives one consistent business clock per tenant and keeps core HR calculations predictable in v1.
