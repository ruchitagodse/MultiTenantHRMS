# Stage 4B - Module Breakdown
## SaaSHRMS Initial Module Map

**Status:** In Review  
**Project:** SaaSHRMS

## 1. Module Inventory

Settings is a tenant-admin workspace surface, not a standalone domain module. The settings navigation composes the modules below without taking over their ownership boundaries.

Document ownership split for v1:
- employee-specific documents are owned by `employees` with categories configured in Settings
- tenant-wide shared documents in work navigation are owned by `hr-documents` and labeled `HR Documents`
- `document-management` remains a shared metadata/storage backbone, not a standalone nav-owned business domain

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
6. `offices`
7. `departments`
8. `job-titles`
9. `work-schedules`
10. `memberships-users`
11. `employees`
12. `document-management`

### HR Operation Modules
13. `attendance`
14. `leave`
15. `holidays`
16. `notifications`
17. `announcements`
18. `notification-preferences`
19. `hr-documents`
20. `asset-category-master`
21. `vendor-master`
22. `inventory-management`
23. `asset-management`
24. `reports`
25. `scrum-task-management`
26. `helpdesk`

### Experience Workspaces
26. `ess-portal`

### Commercial and Account Modules
27. `subscription-billing`

## 2. Build Order
1. shared-platform
2. auth-session
3. tenant-resolution
4. platform-admin
5. tenant-settings
6. offices
7. departments
8. job-titles
9. work-schedules
10. memberships-users
11. employees
12. document-management
13. holidays
14. ess-portal
15. attendance
16. leave
17. notifications
18. announcements
19. notification-preferences
20. subscription-billing
21. hr-documents
22. asset-category-master
23. vendor-master
24. inventory-management
25. asset-management
26. reports
27. scrum-task-management
28. helpdesk

## 2A. Capability To Module Mapping

| Stakeholder Capability | Engineering Modules |
|------------------------|---------------------|
| Employee Master Data Management | `memberships-users`, `employees`, `job-titles` |
| Organization Structure Management | `offices`, `departments`, later reporting-line support |
| Document Management | `employees`, `hr-documents`, `asset-management`, `document-management` (shared metadata backbone), employee/leave document integrations |
| Attendance Management | `attendance`, `work-schedules`, `offices` |
| Leave Management | `leave`, `holidays`, `notifications` |
| Internal Communication | `announcements`, `notifications`, `notification-preferences`, `ess-portal` |
| Helpdesk and Employee Support | `helpdesk`, `notifications`, `email-templates`, `ess-portal` |
| Employee Self-Service / Manager Self-Service | `ess-portal`, `attendance`, `leave`, `employees` |
| Scrum Project Execution | `scrum-task-management`, `employees`, `memberships-users`, `work-schedules`, `holidays`, `leave`, `notifications`, `reports` |

## 3. Module Purpose Summary

| Module | Purpose | Depends On |
|--------|---------|------------|
| shared-platform | env, db, redis, errors, logging, shared types | none |
| auth-session | Firebase verification, app session issuance, session context | shared-platform |
| tenant-resolution | subdomain lookup, tenant guardrails, request context | shared-platform, auth-session |
| platform-admin | tenant creation, activation, tenant admin provisioning | shared-platform, auth-session |
| tenant-settings | branding and tenant configuration | shared-platform, tenant-resolution |
| offices | tenant office/location configuration | shared-platform, tenant-resolution, tenant-settings |
| departments | tenant department management | shared-platform, tenant-resolution |
| job-titles | reusable tenant job-title catalog | shared-platform, tenant-resolution, tenant-settings |
| work-schedules | reusable tenant work schedule templates | shared-platform, tenant-resolution, tenant-settings |
| memberships-users | users and memberships linkage | shared-platform, auth-session, tenant-resolution |
| employees | employee HR records, invite/create flow, employee document categories, and employee-profile document flows | shared-platform, memberships-users, departments |
| ess-portal | employee and reporting-manager self-service shell, routing, and workspace entry points | auth-session, employees, work-schedules, attendance, leave |
| document-management | shared tenant-scoped document metadata, file association, and storage/access primitives reused by employees and hr-documents | shared-platform, tenant-resolution, memberships-users, employees |
| attendance | explicit attendance login/logout, attendance day, sessions, breaks | shared-platform, employees, tenant-resolution |
| holidays | tenant-wide holidays and department-specific holidays | shared-platform, tenant-resolution, departments |
| leave | leave requests and reviews | shared-platform, employees, holidays, notifications, work-schedules |
| notifications | in-app notifications and email-capable notification orchestration | shared-platform, tenant-resolution |
| announcements | tenant-scoped announcement authoring, audience targeting, scheduling/publishing, ESS visibility, and read tracking with notification side effects | shared-platform, auth-session, tenant-resolution, memberships-users, employees, departments, job-titles, offices, notifications, notification-preferences |
| notification-preferences | tenant and user-facing notification preference controls exposed from settings | shared-platform, tenant-resolution, notifications |
| subscription-billing | tenant-visible plan, billing history, and upgrade/checkout surfaces | shared-platform, tenant-resolution |
| hr-documents | tenant-wide HR Documents management and ESS-facing shared HR document access | shared-platform, tenant-resolution, document-management |
| asset-category-master | tenant-scoped asset category governance and generated asset-tag rules for asset master | shared-platform, tenant-resolution, tenant-settings |
| inventory-management | tenant-scoped quantity-based stock management and movement history for inventory items | shared-platform, tenant-resolution, tenant-settings, vendor-master |
| asset-management | tenant asset master, employee asset allocation lifecycle, and ESS asset visibility | shared-platform, tenant-resolution, tenant-settings, asset-category-master, employees, ess-portal |
| reports | attendance and leave summaries | attendance, leave, holidays, employees |
| scrum-task-management | tenant-scoped Scrum projects, backlog, sprints, boards, tasks, time logs, capacity, and Scrum reports | shared-platform, auth-session, tenant-resolution, memberships-users, employees, work-schedules, holidays, leave, notifications, reports |
| helpdesk | tenant-scoped support ticketing with categories, priorities, activity timeline, and role-based ticket workflow for employee, manager, and tenant-admin surfaces | shared-platform, auth-session, tenant-resolution, memberships-users, employees, notifications |

## 4. Reuse vs Rewrite Guidance from `hrms`

| Area from `hrms` | Reuse Type | Notes |
|------------------|------------|-------|
| Login UX concepts | Adapt | Must be tenant-aware and session-driven |
| Admin/employee shells | Adapt | Roles and navigation remain useful references |
| Attendance UX | Adapt | Data model must be rewritten for Postgres |
| Leave request UX | Adapt | Approval flow survives, storage and permissions do not |
| Notifications/HR documents/reports concepts | Adapt | Must become tenant-scoped and server-owned |
| Firebase client-side business writes | Reject | Conflicts with SaaS trust model |

## 5. Build vs Buy Decisions

| Capability | Decision | Notes |
|-----------|----------|-------|
| Identity | Buy/use Firebase Auth | verified identity only |
| Business data | Build in app with Postgres | core SaaS domain |
| Cache/rate limit/idempotency | Build with Redis primitives | app-owned behavior |
| File storage | Use managed object storage | app owns metadata and access rules |
| Analytics | Defer | not part of foundation docs |

## 5A. Settings Workspace Mapping

| Settings Workspace Section | Owning Module |
|----------------------------|---------------|
| Company Info | `tenant-settings` |
| Offices | `offices` |
| Department | `departments` |
| Job Titles | `job-titles` |
| Work Schedule | `work-schedules` |
| Holidays | `holidays` |
| Helpdesk Categories | `helpdesk` |
| Asset Category Master | `asset-category-master` |
| Vendor Master | `vendor-master` |
| Inventory | `inventory-management` |
| Asset Master | `asset-management` |
| Notification Preferences | `notification-preferences` |
| Subscription | `subscription-billing` |
| Password | `auth-session` |
| Integration | placeholder until separately scoped |
| Permission | deferred placeholder until permission model is approved |

## 6. Current SSOT Sequence
Current module SSOT sequence:
1. `module/ssot/05_SSOT_shared-platform.md`
2. `module/ssot/05_SSOT_auth-session.md`
3. `module/ssot/05_SSOT_tenant-resolution.md`
4. `module/ssot/05_SSOT_platform-admin.md`
5. `module/ssot/05_SSOT_tenant-settings.md`
6. `module/ssot/05_SSOT_offices.md`
7. `module/ssot/05_SSOT_departments.md`
8. `module/ssot/05_SSOT_job-titles.md`
9. `module/ssot/05_SSOT_work-schedules.md`
10. `module/ssot/05_SSOT_memberships-users.md`
11. `module/ssot/05_SSOT_employees.md`
12. `module/ssot/05_SSOT_ess-portal.md`
13. `module/ssot/05_SSOT_document-management.md`
14. `module/ssot/05_SSOT_holidays.md`
15. `module/ssot/05_SSOT_attendance.md`
16. `module/ssot/05_SSOT_leave.md`
17. `module/ssot/05_SSOT_notifications.md`
18. `module/ssot/05_SSOT_announcements.md`
19. `module/ssot/05_SSOT_notification-preferences.md`
20. `module/ssot/05_SSOT_subscription-billing.md`
21. `module/ssot/05_SSOT_hr-documents.md`
22. `module/ssot/05_SSOT_asset-category-master.md`
23. `module/ssot/05_SSOT_vendor-master.md`
24. `module/ssot/05_SSOT_inventory-management.md`
25. `module/ssot/05_SSOT_asset-management.md`
26. `module/ssot/05_SSOT_reports.md`
27. `module/ssot/05_SSOT_scrum-task-management.md`
28. `module/ssot/05_SSOT_helpdesk.md`

## 7. Main Risks
- copying `hrms` behaviors too literally into tenant-first SaaS
- under-specifying platform admin vs tenant admin boundaries
- storage/provider decisions still pending for some document flows
- delayed decisions around attachments/storage
- letting Scrum project roles bypass tenant membership and employee-source-of-truth rules
