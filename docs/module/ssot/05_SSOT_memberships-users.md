# SSOT - memberships-users Module
## Status: Implemented; durable audit integration pending

**Module:** `memberships-users`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module separates identity, tenancy membership, and role assignment for application users.

It owns:
- application user records linked to Firebase identities
- tenant membership records
- role assignment within a tenant

It does not own:
- employee HR profile details
- attendance and leave records
- platform tenant creation itself

## 2. Core Model

### User
Represents a cross-tenant identity record linked to Firebase.

### Membership
Represents a user’s role within a specific tenant.

Rules:
- one user may belong to multiple tenants over time if product later allows it
- memberships are tenant-scoped
- authorization for tenant features depends on membership, not only user identity
- employee-role access must be linked to a real HR employee record in the same tenant

## 3. Data Ownership

Primary tables:
- `users`
- `memberships`

Minimum `users` fields:
- `id`
- `firebase_uid`
- `email`
- `display_name`
- `created_at`
- `updated_at`

Minimum `memberships` fields:
- `id`
- `tenant_id`
- `user_id`
- `role`
- `status`
- `device_access_policy` (`any_device` or `computer_only`)
- `created_at`
- `updated_at`

Supported roles in v1:
- `platform_admin` (platform-level membership/context only)
- `tenant_admin` (tenant membership)
- `employee` (tenant membership linked to an HR employee)

Tenant membership create and role-update flows support only `tenant_admin` and `employee`; platform-admin access is managed through the platform-admin context and must not be created through tenant membership APIs.

Membership status minimums:
- `active`
- `invited`
- `disabled`
- current v1 create and reactivation flows provision memberships directly as `active`; no invitation workflow is implemented

## 4. Interface Contracts

Required behaviors:
- `findOrCreateUserFromIdentity(identity)`
- `getUserByFirebaseUid(firebaseUid)`
- `getMembershipForUserInTenant(userId, tenantId)`
- `listMemberships(tenantId, ctx)`
- `createMembership(input, ctx)`
- `updateMembershipRole(input, ctx)`
- `disableMembership(membershipId, tenantId, ctx)`
- `provisionTenantAccess(input, ctx)`

HTTP surfaces implemented:
- `GET /api/tenant/memberships`
- `POST /api/tenant/memberships`
- `PATCH /api/tenant/memberships/[membershipId]`
- `PATCH /api/tenant/memberships/[membershipId]/device-access`
- `DELETE /api/tenant/memberships/[membershipId]`
- these membership APIs require a tenant session; platform-admin handling is service-level and has no separate platform membership API in v1

Tenant admin UI surfaces implemented:
- `/app/users`
- tenant admin navigation entry under `Organization -> Users and access`

## 5. Business Rules
- email and Firebase identity mapping must be handled consistently and safely
- tenant access requires an active membership
- disabled memberships cannot authenticate into tenant-scoped workspaces
- `computer_only` memberships may establish and retain sessions only when the server device classifier returns `computer`
- phone, tablet, conflicting, unknown, and unclassified sessions are rejected for `computer_only` memberships
- existing memberships default to `any_device`
- role changes must be audit logged
- platform admin membership handling may be special-cased, but must still be explicit in implementation
- `employee` role creation or role conversion requires a matching HR employee record before access is granted
- `/app/users` may manage tenant admins directly, but employee access must stay linked to the HR employee record
- employee access provisioning from the employee workflow must support these explicit admin-selected methods:
  - `Email and Password`
  - `Google`
  - `Microsoft`
  - or any combination of them
- `Email and Password` creates or updates the Firebase user immediately
- `Google` and `Microsoft` act as pre-approved provider methods that are claimed on first sign-in with the matching email
- provider sign-in must not create tenant access unless the email is already approved in the tenant employee records
- employee access provisioning may create or reactivate the Firebase identity and tenant membership, then link the membership to the employee record

## 6. Failure Cases
- duplicate active membership conflict where uniqueness rules apply
- missing membership for tenant -> unauthorized/forbidden per entrypoint
- invalid role transition -> validation/conflict
- cross-tenant membership access -> not found

## 7. Audit Requirements
Audit events required for:
- membership created
- membership role changed
- membership disabled

The current implementation emits membership events through application logging. These events must be routed through the durable shared audit writer before this requirement is considered complete.

## 8. Tests Required
- user record can be resolved from Firebase identity
- active membership grants tenant access
- disabled membership blocks tenant access
- role update is permission-checked
- cross-tenant membership lookup is rejected

## 9. SSOT Rule
Identity and membership code must preserve the separation of `users`, `memberships`, and employee records exactly as defined here.

## 10. Implementation Notes
- v1 implementation resolves user identity from Firebase Admin using the provided email before creating tenant access
- new memberships are created or reactivated as `active`
- `provisionTenantAccess` is the employee-workflow access path and reactivates a previously disabled membership when access is enabled again
- self-disable is blocked for tenant admins to avoid accidental tenant lockout
- `Users and access` acts as the secondary control surface; the primary v1 provisioning flow should originate from employee creation or employee edit
- membership records should be visibly linkable back to employee records where present
- UI actions that would convert a user into `employee` without an HR employee link should be hidden or disabled
- `/app/users` remains the `existing_firebase` access path
- employee create/edit now acts as the primary path for approving employee login methods
- `/app/users` should explain that it grants access only to identities that already exist in Firebase Authentication
