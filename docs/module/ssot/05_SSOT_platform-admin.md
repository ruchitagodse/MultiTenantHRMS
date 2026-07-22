# SSOT - platform-admin Module
## Status: Implemented

**Module:** `platform-admin`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages platform-level onboarding and control of tenants in v1.

It owns:
- platform-admin-only tenant provisioning flows
- tenant metadata editing
- tenant activation, suspension, and status updates
- initial tenant-admin provisioning
- onboarding invite delivery and resend flows
- onboarding status tracking

It does not own:
- tenant admin day-to-day configuration after onboarding
- employee HR records beyond initial provisioning flow
- billing execution

## 2. Core v1 Responsibilities
- platform admin signs in via email/password
- create tenant
- create initial tenant-admin invitation or verified-user linkage
- update tenant name, slug, subdomain, and onboarding-admin details
- activate/suspend tenant
- track onboarding status
- list tenants with status and text filters

## 3. Initial Data Ownership

Primary tables this module will interact with:
- `tenants`
- `users`
- `memberships`
- `tenant_onboarding_invites`
- tenant settings used to determine onboarding completion
- onboarding status fields or a dedicated onboarding status table

Minimum tenant fields required:
- `id`
- `name`
- `slug`
- `subdomain`
- `status`
- `created_at`
- `updated_at`

Minimum status values:
- `draft`
- `active`
- `suspended`

## 4. Interface Contracts

Required behaviors:
- `createTenant(input, ctx)`
- `updateTenant(input, ctx)`
- `updateTenantStatus(input, ctx)`
- `assignInitialTenantAdmin(input, ctx)`
- `getTenantOnboardingStatus(tenantId)`
- `listTenants(ctx, filters?)`
- `getTenantById(tenantId)`
- `resendTenantOnboardingInvite(tenantId, ctx)`

All platform-admin endpoints require platform-admin authorization. Mutating service functions receive the authorized platform-admin context; read-only lookups are called only after the endpoint guard succeeds.

## 5. Business Rules
- only `platform_admin` can create tenants in v1
- tenant subdomain/slug must be unique
- initial tenant admin must map to a valid user identity record or provisioning flow
- suspended tenants cannot be used for tenant-scoped sign-in
- newly created tenants begin in `draft` status
- tenant activation is blocked until required onboarding is complete
- initial-admin email must be unique across tenant onboarding invites
- invite delivery status and delivery failures must be retained for onboarding visibility
- tenant creation and status changes must be audit logged

## 6. Error Cases
- non-platform-admin access -> forbidden
- duplicate tenant slug/subdomain -> conflict
- assigning tenant admin to invalid or mismatched identity -> validation/conflict
- status change to unsupported state -> validation error
- activating before required onboarding is complete -> validation error
- resending without an onboarding invite -> validation error

## 7. Audit Requirements
Mandatory audit events:
- tenant created
- tenant updated
- tenant activated
- tenant suspended
- initial tenant admin assigned
- tenant onboarding invite resent

## 8. Tests Required
- platform admin can create tenant
- non-platform admin cannot create tenant
- duplicate subdomain is rejected
- initial tenant admin assignment succeeds with valid input
- suspending tenant blocks downstream tenant access behavior
- activation before onboarding completion is rejected
- tenant update normalizes and validates slug/subdomain values
- onboarding invite resend updates delivery state
- tenant listing supports status and search filters

## 9. SSOT Rule
Platform-admin onboarding and tenant control code must match this module contract. Any change to onboarding semantics must update this SSOT first or in the same change.
