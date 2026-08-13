# Stage 4D - Requirements Traceability Matrix
## UJustGrow

**Status:** Active

| Requirement ID | Requirement Summary | Module Ownering It | Planned SSOT | Test Surface |
|----------------|---------------------|--------------------|--------------|--------------|
| FR-001 | Firebase verification and tenant-aware session | auth-session | `module/ssot/05_SSOT_auth-session.md` | unit, integration |
| FR-002 | tenant resolution by subdomain | tenant-resolution | `module/ssot/05_SSOT_tenant-resolution.md` | unit, integration, e2e |
| FR-003 | platform-admin tenant provisioning | platform-admin | `module/ssot/05_SSOT_platform-admin.md` | unit, integration, e2e |
| FR-004 | tenant settings and onboarding setup | tenant-settings, departments, holidays | `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_holidays.md` | unit, integration, e2e |
| FR-005 | employee management and invites | memberships-users, employees | `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md` | unit, integration, e2e |
| FR-005A | employee master data management | employees, memberships-users | `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md` | unit, integration, e2e |
| FR-005B | organization structure management | departments | `module/ssot/05_SSOT_departments.md` | unit, integration |
| FR-005C | employee documents + tenant HR Policies metadata | employees, hr-documents, document-management | `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_document-management.md` | unit, integration |
| FR-006 | attendance sessions and breaks | attendance | `module/ssot/05_SSOT_attendance.md` | unit, integration, e2e |
| FR-007 | leave submission and review | leave | `module/ssot/05_SSOT_leave.md` | unit, integration, e2e |
| FR-008 | tenant-scoped notifications | notifications | `module/ssot/05_SSOT_notifications.md` | unit, integration |
| FR-009 | tenant HR Policies management and ESS visibility | hr-documents | `module/ssot/05_SSOT_hr-documents.md` | unit, integration |
| FR-010 | reporting summaries | reports | `module/ssot/05_SSOT_reports.md` | unit, integration, e2e |
| FR-011 | auditability | shared-platform + each privileged module | cross-cutting + module SSOTs | integration |
| FR-015 | Hire lifecycle management across recruitment, onboarding, contract lifecycle, and placement finance | hire, hire-masters, hire-recruitment, hire-onboarding, hire-contracts, hire-finance | `module/ssot/05_SSOT_hire.md`, `module/ssot/05_SSOT_hire-masters.md`, `module/ssot/05_SSOT_hire-recruitment.md`, `module/ssot/05_SSOT_hire-onboarding.md`, `module/ssot/05_SSOT_hire-contracts.md`, `module/ssot/05_SSOT_hire-finance.md` | unit, integration, e2e |
| FR-016 | Exit lifecycle management through dashboard, cases, clearance/recovery, settlement/payroll coordination, and documents | exit, employees, asset-management, payroll-management, document-management, hr-documents, notifications | `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-dashboard.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_exit-documents.md` | unit, integration, e2e |
| FR-017 | Workspaces and work-management for employee operational delivery tasks | workspaces, work-management, work-dashboard | `module/ssot/05_SSOT_workspaces.md`, `module/ssot/05_SSOT_work-management.md`, `module/ssot/05_SSOT_work-dashboard.md` | unit, integration, e2e |
| FR-018 | Performance management definitions, reviews, workflow, contribution boundaries, and dashboards | performance, performance-contribution, performance-attributes, performance-dashboards | `module/ssot/05_SSOT_performance.md`, `module/ssot/05_SSOT_performance-contribution.md`, `module/ssot/05_SSOT_performance-attributes.md`, `module/ssot/05_SSOT_performance-dashboards.md` | unit, integration, e2e |
| FR-012 | Scrum project execution, backlog, sprints, boards, task tracking, capacity, and Scrum reports | scrum-task-management | `module/ssot/05_SSOT_scrum-task-management.md` | unit, integration, e2e |
| FR-013 | tenant asset category governance, vendor master, asset master, employee allocation lifecycle, and ESS asset visibility | asset-category-master, vendor-master, asset-management, employees, ess-portal | `module/ssot/05_SSOT_asset-category-master.md`, `module/ssot/05_SSOT_vendor-master.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_ess-portal.md` | unit, integration, e2e |
| FR-014 | tenant helpdesk ticketing with categories, priorities, attachments, timeline, role-based routing, and in-app/email notifications | helpdesk, notifications, email-templates | `module/ssot/05_SSOT_helpdesk.md`, `module/ssot/05_SSOT_notifications.md` | unit, integration, e2e |
| FR-016 | Exit lifecycle management through cases, clearance/recovery, settlement, and documents | exit, employees, asset-management, document-management, tenant-settings | `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_exit-documents.md` | unit, integration, e2e |

## RTM Rules
- Every new FR must map to at least one module and one planned test surface.
- No module SSOT should be approved if it introduces untracked requirements.
- This table must be updated when module names, ownership, or scope changes.
