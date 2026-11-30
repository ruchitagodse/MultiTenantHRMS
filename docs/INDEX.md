# UJustGrow SSOT Index

## Purpose
This `docs` folder is the single source of truth for the UJustGrow project.

These documents define:
- product scope
- architecture and stack decisions
- cross-cutting engineering rules
- module boundaries and delivery order
- requirements traceability
- open assumptions and ambiguities
- dependency-ordered settings and work-module ownership

Reference inputs:
- `D:\projects\hrms` is a feature and UI reference only
- `D:\projects\dev-bundle` is the process and documentation framework

Implementation rule:
- Code in `D:\projects\saashrms` must follow these project docs.
- If code and docs disagree, update the docs first or in the same change.
- No feature work should be treated as approved unless it traces back to these files.

## Document Map
1. `00_START_HERE.md`
2. `03_TECH_STACK.md`
3. `03B_CROSS_CUTTING.md`
4. `03C_ASSUMPTIONS_AMBIGUITY.md`
5. `04_PRD.md`
6. `04B_MODULE_BREAKDOWN.md`
7. `04D_RTM.md`
8. `05B_CURSOR_BOOTSTRAP.md`
9. `06_DEV_STANDARDS.md`
10. `07_DESIGN_SYSTEM.md`
11. `module/ssot/05_SSOT_shared-platform.md`
12. `module/ssot/05_SSOT_auth-session.md`
13. `module/ssot/05_SSOT_tenant-resolution.md`
14. `module/ssot/05_SSOT_platform-admin.md`
15. `module/ssot/05_SSOT_tenant-settings.md`
16. `module/ssot/05_SSOT_offices.md`
17. `module/ssot/05_SSOT_departments.md`
18. `module/ssot/05_SSOT_job-titles.md`
19. `module/ssot/05_SSOT_work-schedules.md`
20. `module/ssot/05_SSOT_employee-bands.md`
21. `module/ssot/05_SSOT_memberships-users.md`
22. `module/ssot/05_SSOT_employees.md`
23. `module/ssot/05_SSOT_employees-rejoin-improvement.md` (Proposed - long-term rejoin / rehire continuation)
24. `module/ssot/05_SSOT_hire.md`
25. `module/ssot/05_SSOT_hire-masters.md`
26. `module/ssot/05_SSOT_hire-recruitment.md`
27. `module/ssot/05_SSOT_hire-onboarding.md`
28. `module/ssot/05_SSOT_hire-contracts.md`
29. `module/ssot/05_SSOT_hire-finance.md`
30. `module/ssot/05_SSOT_ess-portal.md`
31. `module/ssot/05_SSOT_document-management.md`
32. `module/ssot/05_SSOT_holidays.md`
33. `module/ssot/05_SSOT_attendance.md`
34. `module/ssot/05_SSOT_leave.md`
35. `module/ssot/05_SSOT_notifications.md`
36. `module/ssot/05_SSOT_announcements.md`
37. `module/ssot/05_SSOT_notification-preferences.md`
38. `module/ssot/05_SSOT_subscription-billing.md`
39. `module/ssot/05_SSOT_hr-documents.md`
40. `module/ssot/05_SSOT_asset-category-master.md`
41. `module/ssot/05_SSOT_vendor-master.md`
42. `module/ssot/05_SSOT_inventory-management.md`
43. `module/ssot/05_SSOT_asset-management.md`
44. `module/ssot/05_SSOT_asset-management-imporvement.md` (Proposed / working draft; source filename retained)
45. `module/ssot/05_SSOT_payroll-management-mvp.md`
46. `module/ssot/05_SSOT_payroll-management-continuation.md` (Proposed)
47. `module/ssot/05_SSOT_exit.md` (In progress - Exit family spine)
48. `module/ssot/05_SSOT_exit-dashboard.md` (In progress - Exit dashboard workspace)
49. `module/ssot/05_SSOT_exit-cases.md` (In progress - Exit case-management workspace)
50. `module/ssot/05_SSOT_exit-clearance-recovery.md` (In progress - Exit clearance and recovery workspace)
51. `module/ssot/05_SSOT_exit-settlement-payroll.md` (In progress - Exit settlement and payroll workspace)
52. `module/ssot/05_SSOT_exit-documents.md` (In progress - Exit document workspace)
53. `module/ssot/05_SSOT_reports.md`
54. `module/ssot/05_SSOT_reports-attendance.md`
55. `module/ssot/05_SSOT_reports-employee-bands.md`
56. `module/ssot/05_SSOT_reports-payroll.md`
57. `module/ssot/05_SSOT_scrum-task-management.md`
58. `module/ssot/05_SSOT_workspaces.md`
59. `module/ssot/05_SSOT_work-management.md`
60. `module/ssot/05_SSOT_work-dashboard.md` (Proposed - tenant-admin Work dashboard)
61. `module/ssot/05_SSOT_helpdesk.md`
62. `module/ssot/05_SSOT_performance.md` (Code-backed - Performance/CREATE appraisal, family spine)
63. `module/ssot/05_SSOT_performance-contribution.md` (Code-backed - Contribution attribute boundary)
64. `module/ssot/05_SSOT_performance-attributes.md` (Code-backed - Alignment, Teamwork, Enhancement, Empowerment)
65. `module/ssot/05_SSOT_performance-dashboards.md` (Code-backed - role dashboards and portal surfaces)
66. `module/ssot/05_SSOT_lop-report.md` (Current delivery implemented; scheduling settings, run record and send snapshots proposed)
67. `PLAN.md`

## Reading Order
- For project setup: `00_START_HERE.md`, `03_TECH_STACK.md`, `03B_CROSS_CUTTING.md`
- For product scope: `04_PRD.md`
- For build sequencing: `04B_MODULE_BREAKDOWN.md`
- For delivery control: `04D_RTM.md`
- For unresolved items: `03C_ASSUMPTIONS_AMBIGUITY.md`
- For implementation guardrails: `06_DEV_STANDARDS.md`
- For workspace UI rules: `07_DESIGN_SYSTEM.md`
- For foundation implementation contracts: `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_platform-admin.md`
- For tenant and employee foundation contracts: `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_job-titles.md`, `module/ssot/05_SSOT_work-schedules.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_employees-rejoin-improvement.md`, `module/ssot/05_SSOT_ess-portal.md`
- For hire lifecycle contracts: `module/ssot/05_SSOT_hire.md`, `module/ssot/05_SSOT_hire-masters.md`, `module/ssot/05_SSOT_hire-recruitment.md`, `module/ssot/05_SSOT_hire-onboarding.md`, `module/ssot/05_SSOT_hire-contracts.md`, `module/ssot/05_SSOT_hire-finance.md`
- For document contracts (employee docs + HR Policies backbone): `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_hr-documents.md`
- For HR operations contracts: `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_lop-report.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_announcements.md`, `module/ssot/05_SSOT_notification-preferences.md`, `module/ssot/05_SSOT_subscription-billing.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_asset-category-master.md`, `module/ssot/05_SSOT_vendor-master.md`, `module/ssot/05_SSOT_inventory-management.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-dashboard.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_exit-documents.md`, `module/ssot/05_SSOT_reports.md`
- For Exit (separation) contracts: `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_exit-documents.md`, `module/ssot/05_SSOT_exit-dashboard.md`
- For employee rejoin / rehire improvement contracts: `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_employees-rejoin-improvement.md`, `module/ssot/05_SSOT_exit.md`
- For Scrum project execution contracts: `scrum-task-management-prd.md`, `module/ssot/05_SSOT_scrum-task-management.md`
- For employee operational task contracts: `module/ssot/05_SSOT_workspaces.md`, `module/ssot/05_SSOT_work-management.md`, `module/ssot/05_SSOT_work-dashboard.md`
- For Helpdesk ticketing contracts: `module/ssot/05_SSOT_helpdesk.md`
- For Performance (Grow pillar) appraisal contracts: `module/ssot/05_SSOT_performance.md`, `module/ssot/05_SSOT_performance-contribution.md`, `module/ssot/05_SSOT_performance-attributes.md`, `module/ssot/05_SSOT_performance-dashboards.md`

## Status
- Project status: Core SSOT baseline active with implemented foundation, tenant/workspace, and ESS core slices
- Code status: shared-platform, auth-session, tenant-resolution, platform-admin, tenant-settings, offices, departments, job-titles, work-schedules, memberships-users, employees, ess-portal foundation, holidays, attendance (ESS Slice 1), leave core flows, workspaces/work-management, performance family, inventory-management foundation, and the hire SSOT family are active/aligned
- Current milestone: most SSOTs are substantially completed, the hire family is already done, work/performance are linked to code-backed or approved SSOT contracts, and exit SSOT/development is currently being handled by another owner. Remaining active alignment focus is on exit, rejoin-improvement, reports, subscription-billing, vendor-master, inventory-management UI/API, asset-management, and completion of the asset-category-master live backfill rollout while keeping employee document attachments, HR Policies version history, holiday type behavior, and exit workspace contracts aligned with code
