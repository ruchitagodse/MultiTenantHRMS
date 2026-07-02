# Stage 6 - Development Standards
## Project Rules

**Project:** UJustGrow

This file is the local project-facing standard derived from `D:\projects\dev-bundle\06_DEV_STANDARDS.md`.

## Core Rules
- Keep files focused and reasonably small.
- Prefer explicit names over abbreviations.
- No commented-out dead code.
- No `console.log` in committed production code.
- No magic numbers when a named constant is clearer.
- All privileged async flows must handle errors deliberately.
- Use typed errors for expected business failures.
- Use schema validation for external inputs.
- Never trust tenant identifiers from the client.
- Never log PII, secrets, tokens, or credentials.

## Architecture Rules
- Client components must not own privileged business writes.
- Route handlers and server actions call services.
- Services call repositories and shared providers.
- Repositories stay tenant-scoped and data-access-only.

## Testing Rules
- New business logic requires tests.
- Unit tests focus on service behavior and validation.
- Integration tests cover route and repository seams.
- E2E tests cover critical tenant, admin, and employee flows.

## Security Rules
- Validate all inbound payloads.
- Use parameterized ORM/database operations only.
- Authorization happens at resource/data level, not just route level.
- Object/file access must remain tenant-scoped.

## Documentation Rule
- If implementation changes product behavior, data contracts, or cross-cutting rules, update the relevant doc in this folder in the same change.
