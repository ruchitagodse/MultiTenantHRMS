# SSOT - ess-portal Module
## Status: Implemented and Extended

**Module:** `ess-portal`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_work-schedules.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `04_PRD.md`

## 1. Purpose
This module manages the employee-side self-service workspace at `/ess` for employees and reporting managers.

It owns:
- ESS workspace routing
- employee and reporting-manager shell behavior
- role and capability-based ESS navigation
- post-login destination rules for tenant-scoped employee users
- ESS dashboard home
- shared ESS shell status surfaces such as the current attendance/break banner

It does not own:
- tenant admin workspace behavior
- attendance session storage
- leave request storage
- Scrum project, sprint, story, or task storage
- separate manager identity or role assignment

## 2. Live Scope
The first pass supports:
- `/ess` as the employee and reporting-manager workspace root
- one shared ESS shell for both employee and manager capability
- manager capability derived from direct reports, not from a separate membership role
- dashboard home at `/ess`
- live employee and manager surfaces for:
  - `/ess/attendance`
  - `/ess/leave`
  - `/ess/profile`
  - `/ess/team-attendance`
  - `/ess/approvals`
- `/ess/announcements` and announcement detail/read flows
- `/ess/notifications`
- `/ess/holidays`
- `/ess/celebrations`
- `/ess/hr-policies`
- `/ess/documents`
- `/ess/payslips` and payslip detail
- `/ess/performance` and employee/manager performance review flows
- `/ess/helpdesk` and manager helpdesk views
- `/ess/workspaces` and workspace project views
- `/ess/work-management` and manager team task views

Future module-provided ESS surfaces:
- `/ess/projects` is owned by `scrum-task-management`
- `/ess/projects/[projectId]` is the canonical Scrum project workspace surface, with tab/task views rendered in-component by Scrum module logic
- legacy child routes under `/ess/projects/[projectId]/...` may be retained only as compatibility redirects to the canonical project workspace route
- ESS shell/navigation exposes the Projects entry only when the current employee can access Scrum projects
- workspace and work-management navigation is exposed only when the corresponding access capability is resolved for the session

## 3. Interface Contracts

Required behaviors:
- `getEssPortalContext(session)`
- `getEssDashboardData(session)`
- role-aware post-login routing for tenant-scoped users

Live UI surfaces:
- `/ess`
- `/ess/attendance`
- `/ess/leave`
- `/ess/profile`
- `/ess/team-attendance`
- `/ess/approvals`
- shared sticky status/banner region that is visible across authenticated ESS pages

Implemented cross-surface behavior:
- tenant admins are redirected to `/app` and unauthenticated users are redirected to `/`
- employee access requires a linked, non-terminated employee record
- manager capability is derived from non-terminated direct reports through the employee relationship
- manager-only pages verify direct-report capability before rendering
- the shared shell carries the attendance state and active-break banner across ESS pages
- navigation entries for projects, workspaces, work management, performance, approvals, team attendance, and team helpdesk are capability-aware

Cross-module ESS surfaces:
- `/ess/profile` renders employee-owned read views for profile, documents, payslips, and assets
- `/ess/profile` profile section is read-only and must display the same structured address data as the tenant employee detail page, including district
- asset listing/history behavior inside `/ess/profile` is owned by `asset-management`
- ESS asset filters and image preview actions must follow `module/ssot/05_SSOT_asset-management.md`

## 4. Business Rules
- all tenant-side users continue to authenticate from the tenant host login page
- `tenant_admin` defaults to `/app`
- `employee` defaults to `/ess`
- reporting manager capability is derived when the employee has direct reports through the real employee-manager relationship
- manager users keep all employee ESS navigation and gain manager-specific navigation items
- there is no separate manager portal path in v1
- ESS authorization must not rely on `lineManagerName` text
- manager-only ESS routes must reject employee users without direct reports
- Scrum project roles do not create manager capability inside ESS
- Scrum project-member navigation must be derived from `scrum-task-management` project membership, not from HR reporting-manager status
- the ESS shell may render attendance-derived banners or badges, but the attendance module remains the source of truth for current break/session state

## 5. Failure Cases
- tenant-scoped employee user without a linked employee record -> redirected back to tenant login with a recoverable error message
- employee access to manager-only ESS route without direct reports -> forbidden
- tenant admin access to `/ess` -> redirected to `/app`
- unauthenticated ESS access -> redirected to `/`
- shared ESS shell status region is missing or stale while the employee is on break

## 6. SSOT Rule
ESS portal code must preserve one tenant login page, one employee-side workspace, and derived manager capability unless this SSOT is updated first.
