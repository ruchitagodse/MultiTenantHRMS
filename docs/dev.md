# Developer Setup Guide
## Status: Active

This guide is for developers working on `D:\projects\saashrms` on their own machine.

It covers:
- first-time setup
- Docker infrastructure
- environment variables
- Prisma workflow
- Firebase bootstrapping for local auth testing
- day-to-day development commands
- common troubleshooting during active development

## 1. Prerequisites

Install these before starting:
- `Node.js` 20+ with `npm`
- `Docker Desktop`
- `Git`
- a code editor such as VS Code

Recommended on Windows:
- run Docker Desktop before starting infra
- use PowerShell from the project root:

```powershell
cd D:\projects\saashrms
```

## 2. Project Structure You Should Know

Important paths:
- app code: `D:\projects\saashrms\src`
- Prisma schema: `D:\projects\saashrms\prisma\schema.prisma`
- local infra: `D:\projects\saashrms\docker-compose.yml`
- scripts: `D:\projects\saashrms\scripts`
- SSOT docs: `D:\projects\saashrms\docs\module\ssot`
- follow-up notes: `D:\projects\saashrms\docs\improvements.md`

## 3. Install Dependencies

From the project root:

```powershell
npm install
```

## 4. Create Local Environment File

Create `.env` from `.env.example`.

```powershell
Copy-Item .env.example .env
```

Base keys expected by the app:

```env
NODE_ENV=development
APP_BASE_DOMAIN=localhost
SESSION_SECRET=replace-with-a-long-random-secret
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/saashrms?schema=public
REDIS_URL=redis://localhost:6379
APP_URL=http://localhost:3000
CRON_SECRET=replace-with-a-long-random-secret
INTERNAL_SCHEDULER_SECRET=replace-with-a-long-random-secret
```

Firebase keys are required for real login flows:
- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_STORAGE_BUCKET`
- `FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_APP_ID`
- `FIREBASE_MEASUREMENT_ID`
- `FIREBASE_ADMIN_CLIENT_EMAIL`
- `FIREBASE_ADMIN_PRIVATE_KEY`

Optional EmailJS keys for invite delivery:
- `EMAIL_PROVIDER_NAME`
- `EMAIL_FROM_ADDRESS`
- `EMAILJS_SERVICE_ID`
- `EMAILJS_ONBOARDING_TEMPLATE_ID`
- `EMAILJS_PUBLIC_KEY`

Scheduler jobs use:
- `CRON_SECRET`
- `INTERNAL_SCHEDULER_SECRET`

Reference:
- `D:\projects\saashrms\.env.example`
- `D:\projects\saashrms\docs\EMAILJS_ONBOARDING_TEMPLATE.md`

## 5. Start Local Infrastructure

This project uses Docker for local infrastructure.

Start infra:

```powershell
npm run infra:up
```

This brings up:
- Postgres on `localhost:5432`
- Redis on `localhost:6379`
- Adminer on [http://localhost:8080](http://localhost:8080)

Stop infra:

```powershell
npm run infra:down
```

## 6. Apply Prisma Schema

After infra is running:

```powershell
npm run db:push
```

This syncs `prisma/schema.prisma` into the local Postgres database.

If you changed Prisma schema and need a fresh client:

```powershell
npx prisma generate
```

## 7. Start the App

Run the local Next.js app:

```powershell
npm run dev
```

Primary URL:
- [http://localhost:3000](http://localhost:3000)

Tenant-host local testing works with subdomain localhost patterns such as:
- [http://ujustbe.localhost:3000](http://ujustbe.localhost:3000)
- [http://acme.localhost:3000](http://acme.localhost:3000)

## 8. Open Adminer When Needed

Open:
- [http://localhost:8080](http://localhost:8080)

Use:
- system: `PostgreSQL`
- server: `postgres`
- username: `postgres`
- password: `postgres`
- database: `saashrms`

Adminer is helpful for:
- checking tenants
- checking memberships
- checking employees
- checking settings records
- inspecting new module tables during development

## 9. Firebase and Local Auth Reality

This app does not use fake local auth by default.

Platform and tenant login flows require:
- a real Firebase user
- a valid Firebase ID token at runtime
- matching local records in Postgres where required

Because of that, local development often needs a bootstrap step.

## 10. Bootstrap Users Into Local Database

There is a helper script:
- `D:\projects\saashrms\scripts\bootstrap-firebase-user.mjs`

### Platform admin bootstrap

```powershell
npm run dev:bootstrap-user -- --email admin@yourcompany.com --platform-admin
```

### Tenant admin bootstrap

```powershell
npm run dev:bootstrap-user -- --email tenant-admin@example.com --tenant-id TENANT_ID --tenant-role tenant_admin
```

### Employee bootstrap

```powershell
npm run dev:bootstrap-user -- --email employee@example.com --tenant-id TENANT_ID --tenant-role employee
```

This script:
- reads the Firebase user by email
- upserts the local `users` row
- optionally creates or activates:
  - `platform_admins`
  - `memberships`

## 11. Recommended First-Time Local Flow

Use this sequence on a fresh machine:

1. install dependencies
2. create `.env`
3. start Docker Desktop
4. run `npm run infra:up`
5. run `npm run db:push`
6. run `npx prisma generate`
7. run `npm run dev`
8. bootstrap a platform admin if needed
9. log in on `http://localhost:3000`
10. create a tenant
11. test tenant flows on `subdomain.localhost:3000`

## 12. Day-to-Day Development Commands

Start app:

```powershell
npm run dev
```

Start infra:

```powershell
npm run infra:up
```

Stop infra:

```powershell
npm run infra:down
```

Apply schema changes:

```powershell
npm run db:push
```

Regenerate Prisma client:

```powershell
npx prisma generate
```

Run typecheck:

```powershell
npm run typecheck
```

Run tests:

```powershell
npm test
```

Run build:

```powershell
npm run build
```

Watch tests:

```powershell
npm run test:watch
```

## 13. Recommended Verification Before Sharing Changes

Before handing off work or asking someone else to test, run:

```powershell
npm run typecheck
npm test
npm run build
```

If Prisma schema changed, also run:

```powershell
npm run db:push
```

## 14. Working with SSOT

This repo follows an SSOT-first approach for module work.

Expected workflow:
1. review the module SSOT in `docs/module/ssot`
2. update or lock SSOT if scope changed
3. implement code
4. update `docs/improvements.md` if there are deferred items

Examples:
- `D:\projects\saashrms\docs\module\ssot\05_SSOT_tenant-settings.md`
- `D:\projects\saashrms\docs\module\ssot\05_SSOT_employees.md`
- `D:\projects\saashrms\docs\improvements.md`

## 15. Settings and Work Module Direction

Important current project rule:
- `Settings` is a workspace UI
- domain modules still own their data and behavior

Examples:
- Company Info -> `tenant-settings`
- Offices -> `offices`
- Department -> `departments`
- Job Titles -> `job-titles`
- Work Schedules -> `work-schedules`
- Holidays -> `holidays`

When continuing development, prefer following the locked dependency sequence already reflected in docs.

## 16. Common Troubleshooting

### Prisma `EPERM` / DLL rename error on Windows

Typical symptom:
- `npx prisma generate` fails with `EPERM: operation not permitted, rename ... query_engine-windows.dll.node`

Most common cause:
- the running Next dev server is still holding the Prisma engine file

Fix:
1. stop `npm run dev`
2. rerun:

```powershell
npx prisma generate
```

3. start dev server again:

```powershell
npm run dev
```

### App builds but an API returns stale behavior

Most common cause:
- old dev runtime still running with stale Prisma client or stale server code

Fix:
1. stop dev server
2. if schema changed, run:

```powershell
npm run db:push
npx prisma generate
```

3. restart:

```powershell
npm run dev
```

### Login fails locally

Check:
- Firebase env values are correct
- the Firebase user actually exists
- the user is bootstrapped locally where needed
- tenant host is correct, for example `ujustbe.localhost:3000`

### Invite email shows failed

This is expected if EmailJS is not configured.

Configure:
- `EMAILJS_SERVICE_ID`
- `EMAILJS_ONBOARDING_TEMPLATE_ID`
- `EMAILJS_PUBLIC_KEY`
- `EMAIL_FROM_ADDRESS`

Reference:
- `D:\projects\saashrms\docs\EMAILJS_ONBOARDING_TEMPLATE.md`

## 17. Helpful Manual Testing References

Use these docs while testing:
- `D:\projects\saashrms\docs\MANUAL_TESTING.md`
- `D:\projects\saashrms\docs\EMAILJS_ONBOARDING_TEMPLATE.md`

## 18. Internal Scheduler Endpoints

Protected internal jobs accept either:
- `Authorization: Bearer <INTERNAL_SCHEDULER_SECRET>`
- `x-scheduler-secret: <INTERNAL_SCHEDULER_SECRET>`

Vercel cron compatibility:
- set `CRON_SECRET` in the Vercel project
- this app accepts `CRON_SECRET` as a valid scheduler secret too
- `vercel.json` schedules Hire finance notifications daily at `03:35 UTC` (`09:05 IST`)

Hire finance notifications can be triggered through:
- `POST /api/internal/hire/finance/notifications`

This route runs both:
- invoice due-today alerts
- overdue 30-day escalation alerts

## 19. Suggested Team Working Pattern

For stable progress on this project:
- keep Docker infra running during active development
- use `db:push` after schema updates
- restart the dev server after Prisma client regeneration
- use SSOT before opening a new module slice
- update `docs/improvements.md` for deferred follow-ups instead of losing context

## 20. Quick Command Cheat Sheet

```powershell
cd D:\projects\saashrms
npm install
Copy-Item .env.example .env
npm run infra:up
npm run db:push
npx prisma generate
npm run dev
```

Verification:

```powershell
npm run typecheck
npm test
npm run build
```
