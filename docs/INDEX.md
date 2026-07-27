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
20. `module/ssot/05_SSOT_memberships-users.md`
21. `module/ssot/05_SSOT_employees.md`
22. `module/ssot/05_SSOT_employees-rejoin-improvement.md` (Proposed - long-term rejoin / rehire continuation)
23. `module/ssot/05_SSOT_ess-portal.md`
24. `module/ssot/05_SSOT_document-management.md`
25. `module/ssot/05_SSOT_holidays.md`
26. `module/ssot/05_SSOT_attendance.md`
27. `module/ssot/05_SSOT_leave.md`
28. `module/ssot/05_SSOT_notifications.md`
29. `module/ssot/05_SSOT_announcements.md`
30. `module/ssot/05_SSOT_notification-preferences.md`
31. `module/ssot/05_SSOT_subscription-billing.md`
32. `module/ssot/05_SSOT_hr-documents.md`
33. `module/ssot/05_SSOT_asset-category-master.md`
34. `module/ssot/05_SSOT_vendor-master.md`
35. `module/ssot/05_SSOT_inventory-management.md`
36. `module/ssot/05_SSOT_asset-management.md`
37. `module/ssot/05_SSOT_exit.md` (Proposed - Exit family spine)
38. `module/ssot/05_SSOT_exit-dashboard.md` (Proposed - Exit dashboard workspace)
39. `module/ssot/05_SSOT_exit-cases.md` (Proposed - Exit case-management workspace)
40. `module/ssot/05_SSOT_exit-clearance-recovery.md` (Proposed - Exit clearance and recovery workspace)
41. `module/ssot/05_SSOT_exit-settlement-payroll.md` (Proposed - Exit settlement and payroll workspace)
42. `module/ssot/05_SSOT_exit-documents.md` (Proposed - Exit document workspace)
43. `module/ssot/05_SSOT_reports.md`
44. `module/ssot/05_SSOT_scrum-task-management.md`
45. `module/ssot/05_SSOT_work-management.md`
46. `module/ssot/05_SSOT_helpdesk.md`
47. `module/ssot/05_SSOT_performance.md` (Draft - Performance/CREATE appraisal, family spine)
48. `module/ssot/05_SSOT_performance-contribution.md` (Draft - Contribution attribute + Scrum)
49. `module/ssot/05_SSOT_performance-attributes.md` (Draft - Alignment, Teamwork, Enhancement, Empowerment)
50. `module/ssot/05_SSOT_performance-dashboards.md` (Draft - role dashboards and portal surfaces)
51. `PLAN.md`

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
- For document contracts (employee docs + HR Policies backbone): `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_hr-documents.md`
- For HR operations contracts: `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_announcements.md`, `module/ssot/05_SSOT_notification-preferences.md`, `module/ssot/05_SSOT_subscription-billing.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_asset-category-master.md`, `module/ssot/05_SSOT_vendor-master.md`, `module/ssot/05_SSOT_inventory-management.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-dashboard.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_exit-documents.md`, `module/ssot/05_SSOT_reports.md`
- For Exit (separation) contracts: `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_exit-documents.md`, `module/ssot/05_SSOT_exit-dashboard.md`
- For employee rejoin / rehire improvement contracts: `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_employees-rejoin-improvement.md`, `module/ssot/05_SSOT_exit.md`
- For Scrum project execution contracts: `scrum-task-management-prd.md`, `module/ssot/05_SSOT_scrum-task-management.md`
- For employee operational task contracts: `module/ssot/05_SSOT_work-management.md`, `module/ssot/05_SSOT_workspaces.md`
- For Helpdesk ticketing contracts: `module/ssot/05_SSOT_helpdesk.md`
- For Performance (Grow pillar) appraisal contracts: `module/ssot/05_SSOT_performance.md`, `module/ssot/05_SSOT_performance-contribution.md`, `module/ssot/05_SSOT_performance-attributes.md`, `module/ssot/05_SSOT_performance-dashboards.md`

## Status
- Project status: Core SSOT baseline active with implemented foundation, tenant/workspace, and ESS core slices
- Code status: shared-platform, auth-session, tenant-resolution, platform-admin, tenant-settings, offices, departments, job-titles, work-schedules, memberships-users, employees, ess-portal foundation, holidays, attendance (ESS Slice 1), leave core flows, and inventory-management foundation are active
- Current milestone: continue SSOT/code alignment for remaining draft or in-progress modules (subscription-billing, vendor-master, inventory-management UI/API, asset-management, exit, rejoin-improvement, reports), complete the asset-category-master live backfill rollout, and keep employee document attachments, HR Policies version history, holiday type behavior, exit workspace contracts, and future rejoin handling guidance aligned with code
