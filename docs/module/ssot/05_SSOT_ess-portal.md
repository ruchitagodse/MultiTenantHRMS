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
- the floating break timer window and the browser tab title break counter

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
- floating break timer window (Document Picture-in-Picture) opened from the "Take break" action; laptop and desktop Chrome and Edge only in v1
- "Show floating timer" action in the active-break banner
- browser tab title break counter ("On Break" with elapsed minutes; "Break Overdue" from 30 minutes)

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

Floating break timer (v1, laptop and desktop only):
- the floating window opens only inside the user's own click on "Take break" (or "Show floating timer"), because browsers refuse to open it otherwise; it opens only after the break has been started successfully
- it is shown only where the browser supports Document Picture-in-Picture (Chrome and Edge); where unsupported, the action is hidden and the break works as before with the banner and tab title counter
- the elapsed time is always calculated from the stored break start time, never from a counter kept on screen, so it stays correct after tab switches, sleep, and refreshes
- normal content: "On break" with an icon, the elapsed time as the largest item (`MM:SS`, or `H:MM:SS` after one hour), "Since <start time>", an "End break" button, and an always-visible line "Closing this window also ends your break"
- overdue content from 30 minutes: the title becomes "Break overdue" and the colour becomes a warning colour; the 30-minute limit is fixed for all employees and is the same as the tab title rule
- not shown: allowed break length, progress bar, employee name, date, work schedule, attendance totals
- ending the break from the "End break" button, from the app banner, or by closing the floating window all use the same end-break action and the break ends only once
- closing the floating window while the ESS page is still open ends the break automatically
- the window also closes when the ESS tab is closed or refreshed; that must not end the break, and the break stays active
- if ending the break fails, the user sees a message in the app and the break stays active with "End Break" available
- the employee can correct a wrongly ended break through an attendance correction request
- phones and tablets are out of scope for v1 and keep the banner and tab title counter; a later decision depends on a real-device test of a floating video counter

## 5. Failure Cases
- tenant-scoped employee user without a linked employee record -> redirected back to tenant login with a recoverable error message
- employee access to manager-only ESS route without direct reports -> forbidden
- tenant admin access to `/ess` -> redirected to `/app`
- unauthenticated ESS access -> redirected to `/`
- shared ESS shell status region is missing or stale while the employee is on break
- browser does not support the floating window, or refuses to open it -> the break still starts normally and the user sees a short message instead of an error
- ESS page refreshed or reopened mid-break -> the floating window does not reopen by itself; the banner offers "Show floating timer"
- ending the break from the floating window fails (for example no network) -> the break stays active and the user sees a message in the app

## 6. SSOT Rule
ESS portal code must preserve one tenant login page, one employee-side workspace, and derived manager capability unless this SSOT is updated first.
