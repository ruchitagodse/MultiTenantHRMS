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
- Redis-backed session access revalidation and revocation
- platform-admin auth behavior

It does not own:
- tenant lookup from subdomain
- tenant lifecycle management
- employee attendance login/logout

## 2. v1 Auth Decisions
- `platform_admin` authenticates with email/password via Firebase Auth.
- `tenant_admin` authenticates through tenant-scoped provider sign-in in v1, starting with Google and Microsoft, and may also use tenant-provisioned email/password access where explicitly enabled.
- `employee` authenticates through tenant-scoped provider sign-in in v1 and may also use tenant-provisioned email/password access where explicitly enabled.
- Unsupported Firebase sign-in providers must be rejected before session creation. Normalizing a provider to `unknown` is only an internal classification step and must never be treated as an allowed login method.
- Firebase Auth is identity only; app authorization depends on Postgres-backed membership records.
- Session architecture is hybrid: the app uses a signed stateless session cookie plus stateful server-side access revalidation.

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
- platform-admin session creation must only accept password-auth identities
- any non-password provider must be rejected before user lookup or session creation
- session may exist without tenant context only in explicit platform-admin workspace flows if implementation needs it
- tenant-scoped routes must still require tenant context

### 4.2 Tenant-Scoped User
- Firebase token verified
- only supported tenant providers may reach session creation
- supported v1 tenant providers are Google, Microsoft, and tenant-provisioned password access where explicitly enabled
- any unsupported or unknown provider must be rejected before membership lookup or session creation
- active tenant membership required
- inactive tenant blocks session establishment
- missing membership blocks session establishment even if Firebase identity is valid
- tenant login classifies the request by combining server-visible client hints/User-Agent data with raw screen and touch signals collected by the login page
- the server, not the browser, makes the final device classification decision
- computer-only memberships reject every classification except `computer`

### 4.3 Session Cookie
- httpOnly
- secure in non-local environments
- signed/encrypted using `SESSION_SECRET`
- server-verified on every protected request

### 4.4 Session Revalidation And Revocation
- Cookie verification alone is not sufficient for protected access.
- Every protected request must verify cookie integrity and expiry, then revalidate current access state on the server.
- Server-side revalidation must check current membership status for tenant-scoped users.
- Server-side revalidation must check the current membership device-access policy against the server-generated session device class.
- Server-side revalidation must check current tenant status for tenant-scoped users.
- Server-side revalidation must check current platform-admin status for platform-admin users.
- Redis is the primary low-latency access-state store for these checks.
- Postgres remains the source of truth and fallback when Redis is unavailable or missing a key.
- Disabling a membership, suspending a tenant, changing a tenant role, or disabling a platform admin must revoke effective access before cookie expiry.
- When a previously issued cookie fails revalidation, the session must be rejected and the cookie should be cleared through the logout flow.

## 5. Interface Contracts

Required exported behaviors:
- `verifyFirebaseIdToken(idToken)`
- `createSessionFromIdentity(input)`
- `verifySessionCookie(cookieValue)`
- `resolveSessionFromCookieValue(cookieValue)`
- `clearSessionCookie()`
- `getCurrentSession()`

Rule:
- session payload must contain `userId`, `tenantId`, `membershipId`, and `role` for tenant-scoped users
- Redis access-state records are server-private cache entries, not browser-visible session artifacts

## 6. Failure Cases
- invalid Firebase token -> unauthorized
- unsupported or unknown provider -> forbidden
- missing user record -> unauthorized
- missing membership -> forbidden or unauthorized based on route context
- inactive tenant -> forbidden
- session tampering -> session rejected and cookie cleared
- revoked membership -> session rejected and cookie cleared
- suspended tenant -> session rejected and cookie cleared
- disabled platform admin -> session rejected and cookie cleared
- stale role or stale tenant-state mismatch -> session rejected and cookie cleared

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
- unsupported platform provider is rejected before lookup
- unsupported tenant provider is rejected before membership lookup
- tampered session cookie is rejected
- revoked membership causes an already-issued cookie to be rejected
- suspended tenant causes an already-issued cookie to be rejected
- disabled platform admin causes an already-issued cookie to be rejected
- Redis miss falls back to Postgres without granting stale access

## 9. SSOT Rule
All auth/session code must implement this module behavior exactly unless this SSOT is updated.

## 10. Implementation Notes
- tenant login UI now supports Google, Microsoft, and tenant-provisioned email/password sign-in
- employee-driven access provisioning may create Firebase password users directly from tenant admin flows
- disabling tenant access is handled through membership status; tenant auth remains blocked without an active membership
- provider normalization to `unknown` exists only as an internal safety label; session creation must still fail fast for unsupported providers
- current terminology: this module uses a hybrid session architecture, or stateless authentication with stateful revocation
- password change settings must only be exposed to password-capable users; provider-only users should receive safe unsupported-state messaging
- tenant-scoped post-login routing now defaults by workspace:
  - `tenant_admin` -> `/app`
  - `employee` -> `/ess`
- all tenant-side users still use the same tenant-host login page; routing divergence happens only after session resolution
