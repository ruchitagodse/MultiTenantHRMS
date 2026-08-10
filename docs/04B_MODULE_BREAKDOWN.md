# Stage 4B - Module Breakdown
## UJustGrow Initial Module Map

**Status:** In Review  
**Project:** UJustGrow

## 1. Module Inventory

Settings is a tenant-admin workspace surface, not a standalone domain module. The settings navigation composes the modules below without taking over their ownership boundaries.

Document ownership split for v1:
- employee-specific documents are owned by `employees` with categories configured in Settings
- tenant-wide shared documents in work navigation are owned by `hr-documents` and labeled `HR Policies`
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
9. `employee-bands`
10. `work-schedules`
11. `memberships-users`
12. `employees`
13. `document-management`

### Hire Lifecycle Family
14. `hire`
15. `hire-masters`
16. `hire-recruitment`
17. `hire-onboarding`
18. `hire-contracts`
19. `hire-finance`

### HR Operation Modules
20. `attendance`
21. `leave`
22. `holidays`
23. `payroll-management`
24. `notifications`
25. `announcements`
26. `notification-preferences`
27. `hr-documents`
28. `asset-category-master`
29. `vendor-master`
30. `inventory-management`
31. `asset-management`
32. `reports`
33. `scrum-task-management`
34. `helpdesk`
35. `exit`

### Experience Workspaces
36. `ess-portal`

### Work Delivery Family
37. `workspaces`
38. `work-management`
39. `work-dashboard`

### Grow / Performance Family
40. `performance`
41. `performance-contribution`
42. `performance-attributes`
43. `performance-dashboards`

### Commercial and Account Modules
44. `subscription-billing`

## 2. Build Order
1. shared-platform
2. auth-session
3. tenant-resolution
4. platform-admin
5. tenant-settings
6. offices
7. departments
8. job-titles
9. employee-bands
10. work-schedules
11. memberships-users
12. employees
13. document-management
14. hire
15. hire-masters
16. hire-recruitment
17. hire-onboarding
18. hire-contracts
19. hire-finance
20. holidays
21. ess-portal
22. attendance
23. leave
24. payroll-management
25. notifications
26. announcements
27. notification-preferences
28. subscription-billing
29. hr-documents
30. asset-category-master
31. vendor-master
32. inventory-management
33. asset-management
34. reports
35. scrum-task-management
36. helpdesk
37. exit
38. workspaces
39. work-management
40. work-dashboard
41. performance
42. performance-contribution
43. performance-attributes
44. performance-dashboards
45. subscription-billing

## 2A. Capability To Module Mapping

| Stakeholder Capability | Engineering Modules |
|------------------------|---------------------|
| Employee Master Data Management | `memberships-users`, `employees`, `job-titles` |
| Employee Leveling And Compensation Reference | `employee-bands`, `employees`, `payroll-management` |
| Organization Structure Management | `offices`, `departments`, later reporting-line support |
| Document Management | `employees`, `hr-documents`, `asset-management`, `document-management` (shared metadata backbone), employee/leave document integrations |
| Attendance Management | `attendance`, `work-schedules`, `offices` |
| Leave Management | `leave`, `holidays`, `notifications` |
| Hire Lifecycle Management | `hire`, `hire-masters`, `hire-recruitment`, `hire-onboarding`, `hire-contracts`, `hire-finance`, `employees`, `document-management`, `asset-management`, `notifications` |
| Work Management | `workspaces`, `work-management`, `work-dashboard`, `employees` |
| Internal Communication | `announcements`, `notifications`, `notification-preferences`, `ess-portal` |
| Helpdesk and Employee Support | `helpdesk`, `notifications`, `email-templates`, `ess-portal` |
| Employee Self-Service / Manager Self-Service | `ess-portal`, `attendance`, `leave`, `employees` |
| Exit Lifecycle Management | `exit`, `employees`, `asset-management`, `payroll-management`, `document-management`, `notifications` |
| Performance Management | `performance`, `performance-contribution`, `performance-attributes`, `performance-dashboards`, `employees`, `scrum-task-management` |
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
| employee-bands | reusable tenant employee band catalog and assignment lineage | shared-platform, tenant-resolution, tenant-settings, employees |
| work-schedules | reusable tenant work schedule templates | shared-platform, tenant-resolution, tenant-settings |
| memberships-users | users and memberships linkage | shared-platform, auth-session, tenant-resolution |
| employees | employee HR records, invite/create flow, employee document categories, and employee-profile document flows | shared-platform, memberships-users, departments |
| hire | tenant-scoped Hire pillar spine covering unified hiring, onboarding, contract lifecycle, and placement finance orchestration | shared-platform, auth-session, tenant-resolution, tenant-settings, memberships-users, employees |
| hire-masters | hire-specific masters, client entity, round config, document matrix, and commercial reference data | hire, departments, job-titles, offices |
| hire-recruitment | requisitions, candidate pipeline, screening, interviews, selection, and offers | hire, hire-masters, notifications |
| hire-onboarding | pre-joining, documentation, joining, induction, system/asset allocation, and onboarding completion | hire, hire-masters, hire-recruitment, employees, hr-documents, document-management, asset-management |
| hire-contracts | placements, contracts, conversions, and hire-owned offboarding for deployments | hire, hire-masters, hire-recruitment, hire-onboarding, hire-finance, employees, asset-management |
| hire-finance | fee events, billing configuration, invoicing, payments, GST/TDS handling, and receivables reporting for hire placements | hire, hire-masters, hire-recruitment, hire-contracts, notifications |
| ess-portal | employee and reporting-manager self-service shell, routing, and workspace entry points | auth-session, employees, work-schedules, attendance, leave |
| document-management | shared tenant-scoped document metadata, file association, and storage/access primitives reused by employees and hr-documents | shared-platform, tenant-resolution, memberships-users, employees |
| attendance | explicit attendance login/logout, attendance day, sessions, breaks | shared-platform, employees, tenant-resolution |
| holidays | tenant-wide holidays and department-specific holidays | shared-platform, tenant-resolution, departments |
| leave | leave requests and reviews | shared-platform, employees, holidays, notifications, work-schedules |
| payroll-management | tenant-scoped payroll setup, employee salary assignment, payroll periods, payroll runs, and payslips | shared-platform, tenant-resolution, tenant-settings, employees, attendance, leave, holidays, offices, job-titles, ess-portal |
| notifications | in-app notifications and email-capable notification orchestration | shared-platform, tenant-resolution |
| announcements | tenant-scoped announcement authoring, audience targeting, scheduling/publishing, ESS visibility, and read tracking with notification side effects | shared-platform, auth-session, tenant-resolution, memberships-users, employees, departments, job-titles, offices, notifications, notification-preferences |
| notification-preferences | tenant and user-facing notification preference controls exposed from settings | shared-platform, tenant-resolution, notifications |
| subscription-billing | tenant-visible plan, billing history, and upgrade/checkout surfaces | shared-platform, tenant-resolution |
| hr-documents | tenant-wide HR Policies management and ESS-facing shared HR Policies access | shared-platform, tenant-resolution, document-management |
| asset-category-master | tenant-scoped asset category governance and generated asset-tag rules for asset master | shared-platform, tenant-resolution, tenant-settings |
| inventory-management | tenant-scoped quantity-based stock management and movement history for inventory items | shared-platform, tenant-resolution, tenant-settings, vendor-master |
| asset-management | tenant asset master, employee asset allocation lifecycle, and ESS asset visibility | shared-platform, tenant-resolution, tenant-settings, asset-category-master, employees, ess-portal |
| reports | attendance and leave summaries | attendance, leave, holidays, employees |
| scrum-task-management | tenant-scoped Scrum projects, backlog, sprints, boards, tasks, time logs, capacity, and Scrum reports | shared-platform, auth-session, tenant-resolution, memberships-users, employees, work-schedules, holidays, leave, notifications, reports |
| helpdesk | tenant-scoped support ticketing with categories, priorities, activity timeline, and role-based ticket workflow for employee, manager, and tenant-admin surfaces | shared-platform, auth-session, tenant-resolution, memberships-users, employees, notifications |
| exit | tenant-scoped exit orchestration family covering dashboard, cases, clearance/recovery, settlement/payroll coordination, and documents | shared-platform, tenant-resolution, tenant-settings, memberships-users, employees, document-management, hr-documents, asset-management, notifications, payroll-management |
| workspaces | tenant-scoped delivery clients, projects, project membership, and project activity/category context for operational work | shared-platform, auth-session, tenant-resolution, memberships-users, employees |
| work-management | tenant-scoped employee operational task assignment, bucket flow, planned task dates, effort tracking, and time logs | shared-platform, tenant-resolution, employees, workspaces |
| work-dashboard | tenant-admin work dashboard aggregating cross-module operational visibility and action routing | employees, attendance, leave, payroll-management, hr-documents, helpdesk, announcements, memberships-users, departments |
| performance | tenant-scoped performance review core covering definitions, templates, assignments, workflow, typed persistence, and lifecycle | shared-platform, auth-session, tenant-resolution, memberships-users, employees |
| performance-contribution | contribution/evidence boundary for performance reviews and related scoring input contracts | performance, scrum-task-management, employees |
| performance-attributes | configurable attribute definitions, columns, validation, computed columns, and attachment values for performance reviews | performance |
| performance-dashboards | tenant, team, ESS, and review-state performance reporting/dashboard surfaces | performance, performance-attributes, performance-contribution, employees |

## 4. Reuse vs Rewrite Guidance from `hrms`

| Area from `hrms` | Reuse Type | Notes |
|------------------|------------|-------|
| Login UX concepts | Adapt | Must be tenant-aware and session-driven |
| Admin/employee shells | Adapt | Roles and navigation remain useful references |
| Attendance UX | Adapt | Data model must be rewritten for Postgres |
| Leave request UX | Adapt | Approval flow survives, storage and permissions do not |
| Notifications/HR Policies/reports concepts | Adapt | Must become tenant-scoped and server-owned |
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
| Employee Bands | `employee-bands` |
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
9. `module/ssot/05_SSOT_employee-bands.md`
10. `module/ssot/05_SSOT_work-schedules.md`
11. `module/ssot/05_SSOT_memberships-users.md`
12. `module/ssot/05_SSOT_employees.md`
13. `module/ssot/05_SSOT_hire.md`
14. `module/ssot/05_SSOT_hire-masters.md`
15. `module/ssot/05_SSOT_hire-recruitment.md`
16. `module/ssot/05_SSOT_hire-onboarding.md`
17. `module/ssot/05_SSOT_hire-contracts.md`
18. `module/ssot/05_SSOT_hire-finance.md`
19. `module/ssot/05_SSOT_ess-portal.md`
20. `module/ssot/05_SSOT_document-management.md`
21. `module/ssot/05_SSOT_holidays.md`
22. `module/ssot/05_SSOT_attendance.md`
23. `module/ssot/05_SSOT_leave.md`
24. `module/ssot/05_SSOT_payroll-management-mvp.md`
25. `module/ssot/05_SSOT_payroll-management-continuation.md`
26. `module/ssot/05_SSOT_notifications.md`
27. `module/ssot/05_SSOT_announcements.md`
28. `module/ssot/05_SSOT_notification-preferences.md`
29. `module/ssot/05_SSOT_subscription-billing.md`
30. `module/ssot/05_SSOT_hr-documents.md`
31. `module/ssot/05_SSOT_asset-category-master.md`
32. `module/ssot/05_SSOT_vendor-master.md`
33. `module/ssot/05_SSOT_inventory-management.md`
34. `module/ssot/05_SSOT_asset-management.md`
35. `module/ssot/05_SSOT_exit.md`
36. `module/ssot/05_SSOT_exit-dashboard.md`
37. `module/ssot/05_SSOT_exit-cases.md`
38. `module/ssot/05_SSOT_exit-clearance-recovery.md`
39. `module/ssot/05_SSOT_exit-settlement-payroll.md`
40. `module/ssot/05_SSOT_exit-documents.md`
41. `module/ssot/05_SSOT_reports.md`
42. `module/ssot/05_SSOT_scrum-task-management.md`
43. `module/ssot/05_SSOT_workspaces.md`
44. `module/ssot/05_SSOT_work-management.md`
45. `module/ssot/05_SSOT_work-dashboard.md`
46. `module/ssot/05_SSOT_helpdesk.md`
47. `module/ssot/05_SSOT_performance.md`
48. `module/ssot/05_SSOT_performance-contribution.md`
49. `module/ssot/05_SSOT_performance-attributes.md`
50. `module/ssot/05_SSOT_performance-dashboards.md`

## 7. Main Risks
- copying `hrms` behaviors too literally into tenant-first SaaS
- under-specifying platform admin vs tenant admin boundaries
- letting hire-family scope drift out of sync across PRD, index, RTM, and implementation status notes
- leaving work/workspaces/performance in code-backed SSOTs while under-linking them in the project control docs
- storage/provider decisions still pending for some document flows
- delayed decisions around attachments/storage
- exit-family status and ownership drifting between documentation and active implementation
- letting Scrum project roles bypass tenant membership and employee-source-of-truth rules
