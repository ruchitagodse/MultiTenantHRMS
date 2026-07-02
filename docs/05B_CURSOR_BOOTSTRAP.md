# Stage 5B - Bootstrap Guidance for This Project

## Purpose
This file adapts the dev-bundle bootstrap idea to UJustGrow.

## Bootstrap Inputs
Before implementation begins, load:
1. `00_START_HERE.md`
2. `03_TECH_STACK.md`
3. `03B_CROSS_CUTTING.md`
4. `03C_ASSUMPTIONS_AMBIGUITY.md`
5. `04_PRD.md`
6. `04B_MODULE_BREAKDOWN.md`
7. `04D_RTM.md`
8. `06_DEV_STANDARDS.md`

## Bootstrap Goals
Create the project foundation for:
- Next.js App Router TypeScript app
- Docker Compose for Postgres and Redis
- validated environment config
- Prisma schema and migration baseline
- Redis connection layer
- shared errors, logging, and request context
- Firebase Auth integration for token verification
- tenant-aware session scaffolding

## Build Rule
Do not begin feature modules before the foundation is present and coherent.

## First Module SSOT Order
1. shared-platform
2. auth-session
3. tenant-resolution
4. platform-admin
5. tenant-settings
6. departments
7. memberships-users
8. employees
9. document-management
10. holidays
11. attendance
12. leave
13. notifications
14. hr-documents
15. asset-management
16. reports

SSOT location:
- `docs/module/ssot/`
