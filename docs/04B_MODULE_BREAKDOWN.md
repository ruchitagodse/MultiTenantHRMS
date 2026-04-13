# Stage 4B - Module Breakdown
## SaaSHRMS Initial Module Map

**Status:** In Review  
**Project:** SaaSHRMS

## 1. Module Inventory

### Stakeholder Capability Layer
1. `employee-master-data-management`
2. `organization-structure-management`
3. `document-management`
4. `attendance-management`
5. `leave-management`

### Foundation Modules
1. `shared-platform`
2. `auth-session`
3. `tenant-resolution`
4. `platform-admin`

### Tenant Core Modules
5. `tenant-settings`
6. `departments`
7. `memberships-users`
8. `employees`
9. `document-management`

### HR Operation Modules
10. `attendance`
11. `leave`
12. `holidays`
13. `notifications`
14. `policies`
15. `reports`

## 2. Build Order
1. shared-platform
2. auth-session
3. tenant-resolution
4. platform-admin
5. tenant-settings
6. departments
7. memberships-users
8. employees
9. document-management
10. attendance
11. holidays
12. leave
13. notifications
14. policies
15. reports

## 2A. Capability To Module Mapping

| Stakeholder Capability | Engineering Modules |
|------------------------|---------------------|
| Employee Master Data Management | `memberships-users`, `employees` |
| Organization Structure Management | `departments` |
| Document Management | `document-management`, `policies`, employee/leave document integrations |
| Attendance Management | `attendance` |
| Leave Management | `leave`, `holidays`, `notifications` |

## 3. Module Purpose Summary

| Module | Purpose | Depends On |
|--------|---------|------------|
| shared-platform | env, db, redis, errors, logging, shared types | none |
| auth-session | Firebase verification, app session issuance, session context | shared-platform |
| tenant-resolution | subdomain lookup, tenant guardrails, request context | shared-platform, auth-session |
| platform-admin | tenant creation, activation, tenant admin provisioning | shared-platform, auth-session |
| tenant-settings | branding and tenant configuration | shared-platform, tenant-resolution |
| departments | tenant department management | shared-platform, tenant-resolution |
| memberships-users | users and memberships linkage | shared-platform, auth-session, tenant-resolution |
| employees | employee HR records and invite/create flow | shared-platform, memberships-users, departments |
| document-management | tenant-scoped document metadata, file association, and access rules | shared-platform, tenant-resolution, memberships-users, employees |
| attendance | explicit attendance login/logout, attendance day, sessions, breaks | shared-platform, employees, tenant-resolution |
| holidays | tenant-wide holidays and department-specific holidays | shared-platform, tenant-resolution, departments |
| leave | leave requests and reviews | shared-platform, employees, holidays, notifications |
| notifications | in-app notifications, announcements, and email-capable notification orchestration | shared-platform, tenant-resolution |
| policies | policy metadata and file links | shared-platform, tenant-resolution, document-management |
| reports | attendance and leave summaries | attendance, leave, holidays, employees |

## 4. Reuse vs Rewrite Guidance from `hrms`

| Area from `hrms` | Reuse Type | Notes |
|------------------|------------|-------|
| Login UX concepts | Adapt | Must be tenant-aware and session-driven |
| Admin/employee shells | Adapt | Roles and navigation remain useful references |
| Attendance UX | Adapt | Data model must be rewritten for Postgres |
| Leave request UX | Adapt | Approval flow survives, storage and permissions do not |
| Notifications/policies/reports concepts | Adapt | Must become tenant-scoped and server-owned |
| Firebase client-side business writes | Reject | Conflicts with SaaS trust model |

## 5. Build vs Buy Decisions

| Capability | Decision | Notes |
|-----------|----------|-------|
| Identity | Buy/use Firebase Auth | verified identity only |
| Business data | Build in app with Postgres | core SaaS domain |
| Cache/rate limit/idempotency | Build with Redis primitives | app-owned behavior |
| File storage | Use managed object storage | app owns metadata and access rules |
| Analytics | Defer | not part of foundation docs |

## 6. Current SSOT Sequence
Current module SSOT sequence:
1. `module/ssot/05_SSOT_shared-platform.md`
2. `module/ssot/05_SSOT_auth-session.md`
3. `module/ssot/05_SSOT_tenant-resolution.md`
4. `module/ssot/05_SSOT_platform-admin.md`
5. `module/ssot/05_SSOT_tenant-settings.md`
6. `module/ssot/05_SSOT_departments.md`
7. `module/ssot/05_SSOT_memberships-users.md`
8. `module/ssot/05_SSOT_employees.md`
9. `module/ssot/05_SSOT_document-management.md`
10. `module/ssot/05_SSOT_holidays.md`
11. `module/ssot/05_SSOT_attendance.md`
12. `module/ssot/05_SSOT_leave.md`
13. `module/ssot/05_SSOT_notifications.md`
14. `module/ssot/05_SSOT_policies.md`
15. `module/ssot/05_SSOT_reports.md`

## 7. Main Risks
- copying `hrms` behaviors too literally into tenant-first SaaS
- under-specifying platform admin vs tenant admin boundaries
- storage/provider decisions still pending for some document flows
- delayed decisions around attachments/storage
