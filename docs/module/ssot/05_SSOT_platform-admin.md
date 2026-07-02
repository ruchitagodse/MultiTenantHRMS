# SSOT - platform-admin Module
## Status: Implemented

**Module:** `platform-admin`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages platform-level onboarding and control of tenants in v1.

It owns:
- platform-admin-only tenant provisioning flows
- tenant activation, suspension, and status updates
- initial tenant-admin provisioning
- onboarding status tracking

It does not own:
- tenant admin day-to-day configuration after onboarding
- employee HR records beyond initial provisioning flow
- billing execution

## 2. Core v1 Responsibilities
- platform admin signs in via email/password
- create tenant
- create initial tenant admin linkage
- activate/suspend tenant
- track onboarding status

## 3. Initial Data Ownership

Primary tables this module will interact with:
- `tenants`
- `users`
- `memberships`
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
- `updateTenantStatus(input, ctx)`
- `assignInitialTenantAdmin(input, ctx)`
- `getTenantOnboardingStatus(tenantId, ctx)`
- `listTenants(ctx, filters?)`

All functions require platform-admin authorization.

## 5. Business Rules
- only `platform_admin` can create tenants in v1
- tenant subdomain/slug must be unique
- initial tenant admin must map to a valid user identity record or provisioning flow
- suspended tenants cannot be used for tenant-scoped sign-in
- tenant creation and status changes must be audit logged

## 6. Error Cases
- non-platform-admin access -> forbidden
- duplicate tenant slug/subdomain -> conflict
- assigning tenant admin to invalid or mismatched identity -> validation/conflict
- status change to unsupported state -> validation error

## 7. Audit Requirements
Mandatory audit events:
- tenant created
- tenant activated
- tenant suspended
- initial tenant admin assigned

## 8. Tests Required
- platform admin can create tenant
- non-platform admin cannot create tenant
- duplicate subdomain is rejected
- initial tenant admin assignment succeeds with valid input
- suspending tenant blocks downstream tenant access behavior

## 9. SSOT Rule
Platform-admin onboarding and tenant control code must match this module contract. Any change to onboarding semantics must update this SSOT first or in the same change.
