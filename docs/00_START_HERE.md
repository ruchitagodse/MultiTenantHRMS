# UJustGrow Start Here

## One Rule
UJustGrow moves from idea to implementation only through approved documentation in this folder.

This folder is the single source of truth for:
- what we are building
- why we are building it
- how it must be built
- what assumptions are still open

## Project Definition
- Project: UJustGrow
- Workspace: `D:\projects\saashrms`
- Reference app: `D:\projects\hrms`
- Process framework: `D:\projects\dev-bundle`

## Working Model
- `D:\projects\saashrms` is the active implementation repo.
- `D:\projects\hrms` is reference-only and must not be treated as architecture truth.
- This docs set overrides the earlier freeform plan and formalizes the project in dev-bundle format.

## Mandatory Build Sequence
1. Lock project-level docs:
   - `03_TECH_STACK.md`
   - `03B_CROSS_CUTTING.md`
   - `03C_ASSUMPTIONS_AMBIGUITY.md`
   - `04_PRD.md`
   - `04B_MODULE_BREAKDOWN.md`
   - `04D_RTM.md`
2. Bootstrap repository foundation.
3. Build modules in the approved order from `04B_MODULE_BREAKDOWN.md`.
4. Keep `04D_RTM.md` updated as each module SSOT and test surface is created.

## Mandatory Gate Rules
- No implementation begins before stack and cross-cutting rules are written.
- No module begins without tracing to the PRD and module breakdown.
- No unresolved critical assumption may silently flow into implementation.
- No feature may be copied from `hrms` without being adapted to the tenant-first SaaS model.

## Current Approved Direction
- Fresh SaaS implementation in `D:\projects\saashrms`
- Next.js App Router + TypeScript
- Firebase Auth for identity
- Postgres for business data
- Redis for caching, idempotency, and future queues
- Vercel for hosting/runtime
- Docker Compose for local Postgres and Redis
- Multi-tenant by subdomain
- Platform-admin-led tenant onboarding in v1

## Reference Handling Rules
Use `D:\projects\hrms` for:
- feature inventory
- wording and workflow inspiration
- rough UI structure
- identifying legacy data behaviors to preserve or intentionally change

Do not use `D:\projects\hrms` as truth for:
- data model
- authorization model
- tenancy model
- trust boundaries
- storage architecture

## Next Documents To Read
1. `03_TECH_STACK.md`
2. `03B_CROSS_CUTTING.md`
3. `04_PRD.md`
4. `04B_MODULE_BREAKDOWN.md`
