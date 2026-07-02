# SSOT - auth-session Module
## Status: Implemented

**Module:** `auth-session`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `03B_CROSS_CUTTING.md`, `04_PRD.md`

## 1. Purpose
This module verifies Firebase identities and turns them into secure tenant-aware application sessions.

It owns:
- Firebase token verification on the backend
- mapping verified identity to platform user and membership records
- issuing and verifying secure session cookies
- platform-admin auth behavior

It does not own:
- tenant lookup from subdomain
- tenant lifecycle management
- employee attendance login/logout

## 2. v1 Auth Decisions
- `platform_admin` authenticates with email/password via Firebase Auth.
- `tenant_admin` authenticates through tenant-scoped provider sign-in in v1, starting with Google and Microsoft, and may also use tenant-provisioned email/password access where explicitly enabled.
- `employee` authenticates through tenant-scoped provider sign-in in v1 and may also use tenant-provisioned email/password access where explicitly enabled.
- Firebase Auth is identity only; app authorization depends on Postgres-backed membership records.

## 3. Core Types

```ts
export type AppRole = 'platform_admin' | 'tenant_admin' | 'employee';

export type VerifiedIdentity = {
  firebaseUid: string;
  email: string;
  displayName: string;
  provider: 'google.com' | 'microsoft.com' | 'password' | 'unknown';
};

export type SessionUser = {
  userId: string;
  tenantId: string;
  membershipId: string;
  role: AppRole;
  email: string;
  displayName: string;
};
```

## 4. Required Behaviors

### 4.1 Platform Admin
- Firebase token verified
- user must resolve to a platform-admin record
- session may exist without tenant context only in explicit platform-admin workspace flows if implementation needs it
- tenant-scoped routes must still require tenant context

### 4.2 Tenant-Scoped User
- Firebase token verified
- active tenant membership required
- inactive tenant blocks session establishment
- missing membership blocks session establishment even if Firebase identity is valid

### 4.3 Session Cookie
- httpOnly
- secure in non-local environments
- signed/encrypted using `SESSION_SECRET`
- server-verified on every protected request

## 5. Interface Contracts

Required exported behaviors:
- `verifyFirebaseIdToken(idToken)`
- `createSessionFromIdentity(input)`
- `verifySessionCookie(cookieValue)`
- `clearSessionCookie()`
- `getCurrentSession()`

Rule:
- session payload must contain `userId`, `tenantId`, `membershipId`, and `role` for tenant-scoped users

## 6. Failure Cases
- invalid Firebase token -> unauthorized
- missing user record -> unauthorized
- missing membership -> forbidden or unauthorized based on route context
- inactive tenant -> forbidden
- session tampering -> session rejected and cookie cleared

## 7. Audit Requirements
Audit-worthy auth events:
- platform-admin login success/failure
- tenant-scoped login success/failure where implemented
- logout

Audit failures must not expose secrets.

## 8. Tests Required
- valid Firebase token with valid membership creates session
- valid Firebase token without membership is rejected
- inactive tenant is rejected
- platform-admin password-auth identity can create platform-admin session
- tampered session cookie is rejected

## 9. SSOT Rule
All auth/session code must implement this module behavior exactly unless this SSOT is updated.

## 10. Implementation Notes
- tenant login UI now supports Google, Microsoft, and tenant-provisioned email/password sign-in
- employee-driven access provisioning may create Firebase password users directly from tenant admin flows
- disabling tenant access is handled through membership status; tenant auth remains blocked without an active membership
- password change settings must only be exposed to password-capable users; provider-only users should receive safe unsupported-state messaging
- tenant-scoped post-login routing now defaults by workspace:
  - `tenant_admin` -> `/app`
  - `employee` -> `/ess`
- all tenant-side users still use the same tenant-host login page; routing divergence happens only after session resolution
