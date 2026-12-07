<div align="center">

![MultiTenant HRMS: people, payroll, and tenant-scoped access](docs/media/project-banner.svg)

**A full-stack HR platform that brings people, attendance, payroll, and daily operations into one tenant-aware application.**

[Explore the code](src) · [Architecture](docs/03_TECH_STACK.md) · [Product scope](docs/04_PRD.md) · [Developer guide](docs/dev.md)

![Next.js](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white) ![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)

</div>

## Overview

MultiTenant HRMS, developed under the UJustGrow project name, supports organizations managing the employee lifecycle across separate tenant workspaces. Platform administration, tenant administration, and employee self-service have distinct entry points and responsibilities.

The application combines a Next.js interface with business services, PostgreSQL persistence through Prisma, Firebase identity, and Redis infrastructure. The codebase includes module-level specifications, unit tests, and Playwright test infrastructure.

## What it does

- **People management:** employee records, departments, job titles, offices, onboarding documents, and employee self-service.
- **Attendance and leave:** work schedules, attendance records, late-login reasons, holidays, leave requests, balances, and reporting.
- **Payroll and exits:** salary and payroll workflows, settlement adjustments, exit cases, clearance, and exit documents.
- **Hiring:** recruitment, candidates, interviews, onboarding, contracts, and hiring finance workflows.
- **Daily operations:** assets, inventory, vendors, announcements, helpdesk, tasks, workspaces, and performance review services.
- **Tenant administration:** tenant resolution, membership management, settings, and platform-led onboarding.

See the [module documentation](docs/INDEX.md) for implemented behavior, proposals, and remaining work.

## Engineering highlights

- **Tenant-aware request handling.** Subdomain resolution and verified memberships provide context for organization-specific operations.
- **Feature-oriented services.** Business behavior lives in `src/modules`, with shared database, validation, error, logging, and request utilities in `src/shared`.
- **Relational business data.** Prisma models and migrations describe the HR domain in PostgreSQL, while Firebase handles identity.
- **Explicit validation boundaries.** Zod schemas validate configuration and inputs; shared error handling keeps API responses consistent.
- **Testable business rules.** Vitest suites exercise service and rule behavior; Playwright provides browser-test infrastructure.

```mermaid
flowchart LR
    UI[Next.js App Router] --> API[Authenticated API routes]
    API --> Tenant[Tenant and membership checks]
    Tenant --> Services[Domain services]
    Services --> DB[(PostgreSQL / Prisma)]
    Services --> Redis[(Redis)]
    API --> Identity[Firebase Authentication]
```

## Run locally

Use Node.js 22+, npm, Docker Desktop, and a Firebase project configured for local development.

```bash
git clone https://github.com/ruchitagodse/MultiTenantHRMS.git
cd MultiTenantHRMS
npm ci
```

Copy `.env.example` to `.env` and replace its placeholders. Configure the Firebase web app, matching Admin SDK service account, and a random `SESSION_SECRET` of at least 32 characters. Keep credentials in your local environment.

The checked-in Docker Compose file maps PostgreSQL to **5435** and Redis to **6382** on the host. Set:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@localhost:5435/saashrms?schema=public
REDIS_URL=redis://localhost:6382
APP_BASE_DOMAIN=localhost
APP_URL=http://localhost:3000
```

Start only the database and cache services, then initialize a fresh development database:

```bash
docker compose up -d postgres redis
npm run db:push
npm run dev
```

Open [localhost:3000](http://localhost:3000). For tenant testing, use a hostname such as `acme.localhost:3000` after creating the corresponding tenant and membership. Use a fresh local database for `db:push`; production schema changes need a reviewed migration workflow.

For initial access, create a test identity in Firebase Authentication, then import it into the local application:

```bash
npm run dev:bootstrap-user -- --email you@example.com --platform-admin
```

Platform administration is available under `/platform`. Tenant onboarding and membership configuration are required before tenant workspaces become available. Email delivery and push notifications require their own provider configuration.

## Development checks

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

Browser tests require the application and its configured dependencies. These commands describe the available checks; they are not a claim that every environment has passed them.

## Repository guide

```text
src/app/          Pages, layouts, and API routes
src/modules/      HR and operational domain services
src/shared/       Configuration, persistence, access utilities, and infrastructure
prisma/           Data model and database migrations
scripts/          Development and administrative utilities
tests/e2e/        Playwright browser tests
docs/             Product specifications and engineering documentation
```

## Project notes

This is an evolving application. Individual module documents distinguish current implementation from proposed work. A public demo or shared administrator credentials are not provided here; local evaluation requires your own development services and test data.

Maintained by [Ruchita Godse](https://github.com/ruchitagodse).
