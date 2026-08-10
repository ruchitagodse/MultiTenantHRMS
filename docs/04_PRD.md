# Stage 4 - Product Requirements Document
## UJustGrow v1

**Status:** In Review  
**Project:** UJustGrow  
**Reference Application:** `D:\projects\hrms`

## 1. Product Summary
UJustGrow is a multi-tenant HR SaaS platform for organizations that need tenant-isolated employee management, attendance, leave, holidays, notifications, HR Policies, and operational reporting.

The first production-ready milestone covers:
- platform-admin-led tenant onboarding
- tenant admin setup
- employee and tenant admin access
- hire lifecycle management across recruitment, onboarding, contract lifecycle, and placement finance
- workspaces and work-management for employee operational delivery tasks
- performance review and appraisal flows through the performance family
- attendance sessions and breaks
- leave requests and approvals
- holidays
- notifications and announcements
- HR Policies management and access
- basic reporting

## 2. Product Goals
- Build a tenant-first HR core, not a retrofitted single-tenant app.
- Keep identity simple via Firebase Auth while moving business data to Postgres.
- Reuse the best feature ideas from `hrms` without inheriting its architecture limits.
- Ship a usable v1 that is production-oriented rather than demo-oriented.

## 2A. Stakeholder Capability Areas
The current stakeholder-focused capability areas for v1 alignment are:
- Employee Master Data Management
- Organization Structure Management
- Document Management
- Hire Lifecycle Management
- Work Management
- Performance Management
- Attendance Management
- Leave Management

These capability areas are represented in engineering through one or more technical modules and SSOTs.

## 3. Non-Goals for v1
- public self-serve tenant signup
- payroll
- advanced BI/report builder
- fully implemented billing and payments
- complex manager hierarchy workflows
- mobile apps

## 4. User Types
- Platform Admin
- Tenant Admin
- Employee
- Reporting Manager as a derived employee capability in v1

## 5. Core User Flows

### Platform Admin
- sign in
- create tenant
- activate/suspend tenant
- provision initial tenant admin
- view onboarding status

### Tenant Admin
- sign in through tenant context
- complete tenant setup
- configure branding
- create departments
- configure leave types
- configure holidays
- invite or create employees
- manage HR Policies, announcements, leave reviews, and reports

### Employee
- sign in through tenant context
- open ESS workspace
- explicitly mark attendance login
- explicitly mark attendance logout
- start/end breaks
- submit leave request
- receive notifications
- access tenant HR Policies
- access employee-specific personal documents
- review attendance history

### Reporting Manager
- sign in through the same tenant context login page as other tenant users
- open the ESS workspace with manager-enhanced navigation and dashboard modules
- review team attendance snapshot
- review approval inbox
- retain normal employee self-service access

## 6. Functional Requirements

### FR-001 Platform Authentication and Session
- System shall verify Firebase-authenticated users on the backend.
- System shall create a tenant-aware secure server session.
- System shall deny access to inactive tenants.
- System shall deny access when user has no valid membership for the tenant.
- Platform admins shall authenticate through email/password in v1.
- Tenant admins shall authenticate through tenant-scoped provider sign-in in v1, starting with Google and Microsoft.

### FR-002 Tenant Resolution
- System shall resolve tenant from subdomain.
- System shall reject unknown tenants before protected app access.
- System shall support platform-admin flows outside tenant-scoped workspace where needed.

### FR-003 Tenant Provisioning
- Platform admin shall create tenant records.
- Platform admin shall assign initial tenant admin.
- System shall track tenant onboarding status.

### FR-004 Tenant Setup
- System shall expose a tenant-admin Settings workspace that acts as the UI entry point for tenant configuration.
- The Settings workspace shall compose multiple domain modules and shall not replace module ownership boundaries.
- Tenant admin shall configure branding and basic tenant settings.
- Tenant admin shall manage company info, including company profile and tenant contact basics.
- Tenant admin shall manage offices/locations with timezone-aware records.
- Tenant admin shall manage departments.
- Tenant admin shall manage reusable job titles/designations.
- Tenant admin shall manage reusable work schedules.
- Tenant admin shall configure leave types.
- Tenant admin shall configure tenant-wide holidays and optional department-specific holidays.
- Tenant admin shall configure a tenant default timezone used for business-date calculations.
- Tenant admin shall manage notification preferences for tenant and user-facing operational communication where applicable.
- Tenant admin shall access subscription visibility and billing history surfaces in the tenant workspace.

### FR-005 Employee Management
- Tenant admin shall invite or create employees within the tenant.
- System shall separate app identity, membership, and employee HR record.
- Employee records shall be tenant-scoped.

### FR-005A Employee Master Data Management
- System shall act as the tenant-scoped source of truth for employee HR profile data.
- System shall support employee master record creation, updates, status changes, and historical integrity needed by downstream modules.

### FR-005B Organization Structure Management
- System shall support tenant-scoped organization structure management beginning with departments in v1.
- Organization structure records shall support employee assignment and downstream business rules.

### FR-005C Document Management
- System shall support tenant-scoped document metadata and file association for employee and HR operations in v1.
- System shall support employee document categories configured in Settings and employee-profile document uploads.
- System shall support tenant-wide HR Policies in work navigation for files HR shares with employees.
- Document handling shall support secure storage references, access control, and future expansion for workflow attachments.

### FR-006 Attendance Core
- System shall support attendance day and session tracking.
- System shall support multiple sessions per day.
- System shall support multiple breaks per session.
- Employee attendance shall require explicit attendance login and attendance logout actions in v1.
- Attendance business-day evaluation shall use the timezone from the resolved work schedule.
- Employee shall view attendance history and current-day state.
 - Employee attendance actions and history shall be exposed from the ESS workspace.

### FR-007 Leave Core
- Employee shall submit leave requests.
- Tenant admin shall approve or decline leave requests.
- Leave status workflow shall support `pending`, `approved`, `declined`.
- Leave and holiday interactions shall be reflected in reporting logic, with holiday evaluation precedence `department -> tenant -> none`.
- Leave date logic shall use tenant default timezone.

### FR-008 Notifications and Announcements
- Tenant admins shall publish tenant-scoped announcements/notifications.
- Employees shall receive tenant-scoped notifications only.
- v1 notification delivery shall support in-app notifications and email-capable delivery.
- Exact notification channel routing by event type shall be defined in module-level SSOTs.
- Notification preferences shall be configurable from the Settings workspace but remain distinct from notification inbox and delivery logic.

### FR-008A Tenant Account Settings
- System shall support password change only for users authenticated through password-capable flows.
- Provider-only users shall receive non-destructive messaging when password management is unavailable.

### FR-008B Tenant Subscription Visibility
- Tenant admins shall access read-oriented subscription and billing history surfaces from the Settings workspace.
- Upgrade and checkout surfaces may be UI-contract-first in v1 while billing engine decisions remain deferred.

### FR-009 HR Policies
- Tenant admins shall upload, list, update, and remove tenant HR Policies.
- Employees shall list and view HR Policies within their tenant when visible to employees.

### FR-010 Reporting
- Tenant admins shall access attendance summaries.
- Reports shall classify present, leave, holiday, and not-marked states.
- Reports shall not leak data across tenants.

### FR-011 Auditability
- Privileged and sensitive actions shall generate audit events.

### FR-015 Hire Lifecycle Management
- System shall support the Hire pillar across the unified hiring pipeline, onboarding, contract lifecycle, and placement finance according to the approved hire SSOT family.
- System shall support both internal hiring and client-facing external hiring within one tenant-scoped hire program model.
- System shall support ESS-primary hire operations through functional-role-gated `/ess/hire` surfaces and governance/configuration through `/app/hire`.
- System shall support hire masters, client and requisition setup, candidate pipeline, interview progression, selection, offers, onboarding, joining handoff into `employees`, contract management, conversion handling, fee events, invoicing, and payments according to the hire family SSOTs.
- Hire operations shall remain tenant-scoped, audited, role-gated, and aligned to shared notification, document, employee, and asset contracts.

### FR-016 Exit Lifecycle Management
- System shall support the Exit pillar through case-led exit operations spanning dashboard, cases, clearance and recovery, settlement and payroll coordination, and documents according to the approved exit SSOT family.
- Exit shall operate as an orchestration workspace over employee exit facts, asset recovery, payroll settlement readiness, and exit document completion without replacing source-of-truth ownership in underlying modules.
- Exit completion shall be gated by mandatory obligations and shall not be closable through cosmetic status changes alone.
- Exit workspace surfaces shall remain tenant-scoped, auditable, and consistent with employee-level exit facts.

### FR-017 Work Management And Workspaces
- System shall support tenant-scoped workspace clients, projects, project membership, work categories, and employee operational task handling according to the approved `workspaces` and `work-management` SSOTs.
- System shall support ESS operational work surfaces and tenant-admin governance work surfaces with server-enforced role and membership rules.
- System shall support planned task dates, estimated effort, time logs, bucket-task behavior, workspace-linked task organization, and task activity history according to the approved work SSOTs.
- Work operations shall remain tenant-scoped, auditable where required, and integrated with canonical employee and project context without replacing Scrum ownership.

### FR-018 Performance Management
- System shall support tenant-scoped performance definitions, templates, assignments, employee reviews, manager reviews, HR review actions, score bands, period settings, and dashboard/reporting surfaces according to the approved performance SSOT family.
- System shall support ESS employee review access, manager direct-report review access, and tenant-admin HR-owned review governance according to server-resolved workflow roles.
- Performance calculations, completion states, final scores, score bands, and lifecycle processing shall be recalculated server-side and remain tenant-scoped.
- Performance attachments, review states, and reporting surfaces shall follow the code-backed performance SSOT contracts and avoid documenting unimplemented backlog behavior as live scope.

### FR-014 Helpdesk Ticketing
- Employees shall create tenant-scoped helpdesk tickets with category, priority, subject, message, and optional attachments.
- Ticket workflow shall support `new`, `open`, `in_progress`, `resolved`, and `closed`.
- Employees shall view only their own tickets.
- Reporting managers shall view tickets raised by direct reports only.
- Tenant admins shall view and manage all tenant helpdesk tickets, including status and priority updates.
- Helpdesk categories shall be tenant-configurable from Settings and support active/inactive state.
- Ticket timeline shall track create, reply, status change, priority change, attachment upload, and close events.
- Ticket events shall trigger in-app notifications and email-capable delivery according to template and preference rules.

## 7. Non-Functional Requirements
- Tenant data isolation is mandatory.
- Cross-tenant access must fail safely.
- Missing critical env configuration must fail fast.
- Core business writes must be server-owned.
- PII must not appear in logs.
- Common API operations must remain responsive under normal tenant load.

## 8. Product Constraints
- `D:\projects\hrms` is reference-only.
- Firebase Auth remains identity provider in v1.
- Postgres is the business system of record.
- Redis is included from the beginning.
- Vercel remains hosting target.
- Settings is a workspace-level navigation surface; domain contracts still live in module SSOTs.
- ESS/MSS is a shared employee-side workspace surface; reporting manager capability is layered into it and does not create a separate manager portal in v1.

## 9. Success Criteria for Initial Milestone
- Tenant can be provisioned by platform admin.
- Tenant admin can complete setup and create employees.
- Hire teams can operate the approved hire lifecycle surfaces without breaking tenant, employee, document, asset, notification, or finance integration contracts.
- Work teams can operate workspace and work-management surfaces according to the approved operational task contracts.
- Performance reviews can be assigned, progressed, and reported within the approved performance-family boundaries.
- Employee can sign in and use attendance and leave flows.
- Tenant admin can review leave and view reports.
- No cross-tenant data leakage in core flows.
