# Manual Testing Guide
## Status: Active

This guide covers the current manual-testing flow for the implemented foundation modules:
- auth-session
- tenant-resolution
- platform-admin
- tenant-settings
- tenant-onboarding

## 1. Start Local Infrastructure

From `D:\projects\saashrms` run:

```powershell
npm run infra:up
```

Services exposed locally:
- Postgres: `localhost:5432`
- Redis: `localhost:6379`
- Adminer: `http://localhost:8080`

## 2. Apply the Current Prisma Schema

```powershell
npm run db:push
```

This creates the current tables in the local Postgres database from `prisma/schema.prisma`.

## 3. Open Adminer

Open:

`http://localhost:8080`

Use these connection settings:
- System: `PostgreSQL`
- Server: `postgres`
- Username: `postgres`
- Password: `postgres`
- Database: `saashrms`

## 4. Start the App

```powershell
npm run dev
```

Default app URL:

`http://localhost:3000`

## 4A. Optional EmailJS Setup for Invite Testing

If you want tenant onboarding emails to be delivered instead of marked as failed, configure EmailJS first.

Use this setup guide:

`D:\projects\saashrms\docs\EMAILJS_ONBOARDING_TEMPLATE.md`

Required local env keys:
- `EMAILJS_SERVICE_ID`
- `EMAILJS_ONBOARDING_TEMPLATE_ID`
- `EMAILJS_PUBLIC_KEY`
- `EMAIL_FROM_ADDRESS`

## 5. Important Manual-Testing Reality

Current login routes require a real Firebase ID token.

To bootstrap the local app database from an existing Firebase user record, you can now use:

```powershell
npm run dev:bootstrap-user -- --email admin@karuyaki.com --platform-admin
```

For a tenant admin or employee membership:

```powershell
npm run dev:bootstrap-user -- --email tenant-admin@example.com --tenant-id TENANT_ID --tenant-role tenant_admin
```

Implemented routes:
- `POST /api/auth/platform/login`
- `POST /api/auth/tenant/login`
- `POST /api/auth/logout`
- `GET /api/auth/session`
- `GET/POST /api/platform/tenants`
- `PATCH /api/platform/tenants/[tenantId]/status`
- `POST /api/platform/tenants/[tenantId]/initial-admin`
- `GET /api/platform/tenants/[tenantId]/onboarding-status`
- `GET/PUT /api/tenant/settings`
- `GET /api/tenant/settings/branding`
- `POST /api/tenant/settings/onboarding-complete`
- `GET /api/tenant/leave-settings`
- `PUT /api/tenant/leave-settings/policy`
- `GET /api/tenant/leave-settings/types`
- `POST /api/tenant/leave-settings/types`
- `PATCH /api/tenant/leave-settings/types/[typeId]`

## 6. Platform Admin Test Flow

### Step 1: Get a valid Firebase ID token
Use your Firebase project and authenticate the intended platform-admin user through Firebase Auth.

### Step 2: Attempt platform login once

```powershell
curl -Method POST http://localhost:3000/api/auth/platform/login `
  -ContentType "application/json" `
  -Body '{"idToken":"REPLACE_WITH_FIREBASE_ID_TOKEN"}'
```

Expected first result:
- likely `403`, because the `platform_admins` record does not exist yet
- the `users` row should now exist because the auth flow upserts the user before checking platform-admin linkage

Alternative:
- use `npm run dev:bootstrap-user -- --email admin@karuyaki.com --platform-admin`
- this pulls the Firebase user directly and writes the local `users` and `platform_admins` records for you

### Step 3: Create the platform-admin record in Adminer

In Adminer:
1. Open table `users`
2. Find the row created for the Firebase user
3. Copy that `id`
4. Open table `platform_admins`
5. Insert a row with:
   - `user_id` = copied user id
   - `status` = `active`

### Step 4: Attempt platform login again

The same login request should now succeed and set the session cookie.

### Step 5: Test platform-admin APIs

List tenants:

```powershell
curl http://localhost:3000/api/platform/tenants `
  -WebSession $session
```

Create tenant with initial admin invite:

```powershell
curl -Method POST http://localhost:3000/api/platform/tenants `
  -WebSession $session `
  -ContentType "application/json" `
  -Body '{"name":"Acme HR","slug":"acme-hr","subdomain":"acme","initialAdminName":"Acme Admin","initialAdminEmail":"admin@acme.com"}'
```

## 7. Tenant Admin Test Flow

### Step 1: Get a valid Firebase ID token for the tenant admin user
Use a different Firebase user if you want a separate tenant-admin identity.

### Step 2: Attempt tenant login once against tenant host

For local tenant host testing, use a host like:

`acme.localhost:3000`

Example:

```powershell
curl -Method POST http://localhost:3000/api/auth/tenant/login `
  -Headers @{ Host = "acme.localhost:3000" } `
  -ContentType "application/json" `
  -Body '{"idToken":"REPLACE_WITH_TENANT_ADMIN_FIREBASE_ID_TOKEN"}'
```

Expected onboarding result for invited tenant admin on a draft tenant:
- login is allowed if the Firebase user email matches the onboarding invite email
- the system claims the invite and creates the `tenant_admin` membership automatically
- the tenant admin is routed into tenant onboarding on `/app`

Alternative:
- use `npm run dev:bootstrap-user -- --email tenant-admin@example.com --tenant-id TENANT_ID --tenant-role tenant_admin`
- this remains useful for non-invited tenant users or later employee setup

## 8. Tenant Onboarding Test Flow

After invited tenant-admin login succeeds on the tenant host, test:

Get settings:

```powershell
curl http://localhost:3000/api/tenant/settings `
  -Headers @{ Host = "acme.localhost:3000" } `
  -WebSession $tenantSession
```

Update required onboarding details:

```powershell
curl -Method PUT http://localhost:3000/api/tenant/settings `
  -Headers @{ Host = "acme.localhost:3000" } `
  -WebSession $tenantSession `
  -ContentType "application/json" `
  -Body '{"legalCompanyName":"Acme HR Private Limited","industryType":"IT Services","companySize":"1-50","registeredAddress":"Kolkata, India","adminMobileNumber":"9999999999","brandingName":"Acme HR","defaultTimezone":"Asia/Calcutta"}'
```

Get branding:

```powershell
curl http://localhost:3000/api/tenant/settings/branding `
  -Headers @{ Host = "acme.localhost:3000" }
```

Mark onboarding complete and activate tenant:

```powershell
curl -Method POST http://localhost:3000/api/tenant/settings/onboarding-complete `
  -Headers @{ Host = "acme.localhost:3000" } `
  -WebSession $tenantSession
```

## 9. Useful Checks in Adminer

Watch these tables during testing:
- `users`
- `platform_admins`
- `tenants`
- `memberships`
- `tenant_onboarding_invites`
- `tenant_settings`

## 9A. Access And ESS Regression Checks

After tenant users and employees exist, verify these cases:
- a tenant admin without an HR employee link appears in `/app/users` but cannot be switched to `employee` from the UI
- an employee created with login access can sign in and reach `/ess`
- employee quick create and employee detail both offer these login-method checkboxes:
  - Email and Password
  - Google
  - Microsoft
- enabling `Email and Password` requires a temporary password and creates login immediately
- enabling `Google` or `Microsoft` without password should still save successfully, and the employee should be able to claim access on the first matching provider sign-in
- Google or Microsoft sign-in for an email that is not approved in tenant employee records must still be rejected
- an employee membership without a linked HR employee record does not loop endlessly; the tenant login page shows a stable recovery error instead
- a normal employee cannot resolve another unrelated employee's schedule through `GET /api/tenant/work-schedules/resolve`
- a reporting manager can still access direct-report attendance views and direct-report schedule-dependent flows

## 9B. Leave Settings Checks

After tenant settings pages are available, verify these cases:
- `/app/settings/leave` opens inside the standard settings workspace and highlights the Leave nav entry
- leave policy loads effective defaults even before any custom policy is saved
- tenant admin can save accrual, probation, LOP, sandwich, and approval settings
- invalid approval combinations are rejected with a clear validation message
- tenant admin can create a leave type and later archive it
- duplicate leave type names or codes are rejected inside the same tenant
- seed suggestions appear when no leave types exist yet and disappear after the first leave type is created

## 10. Shut Down Infrastructure

```powershell
npm run infra:down
```

Volumes are preserved, so your data remains unless you remove Docker volumes manually.
