# SSOT - departments Module
## Status: Implemented

**Module:** `departments`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped departments used by employee assignment and department-aware holiday logic.

It owns:
- department create/update/list/archive/restore operations
- department identity within a tenant
- department timezone metadata
- direct department-level work-schedule assignment controls in the settings workspace

It does not own:
- employee records themselves
- department-specific holiday records directly
- membership authorization rules

## 2. v1 Scope
Departments are used for:
- employee assignment
- filtering and grouping in admin UX
- department-specific holidays
- department-level work-schedule assignment in layered schedule fallback
- future reporting segmentation
- future parent-child hierarchy and org-chart compatibility

## 3. Data Ownership

Primary tables:
- `departments`

Minimum fields:
- `id`
- `tenant_id`
- `name`
- `code` or slug if adopted
- `timezone`
- `status`
- `created_at`
- `updated_at`

Minimum status values:
- `active`
- `archived`

## 4. Interface Contracts

Required behaviors:
- `listDepartments(tenantId, ctx)`
- `createDepartment(input, ctx)`
- `updateDepartment(input, ctx)`
- `archiveDepartment(departmentId, ctx)`
- `restoreDepartment(departmentId, tenantId, ctx)`
- `getDepartmentById(departmentId, tenantId, ctx)`

HTTP surfaces implemented:
- `GET /api/tenant/departments`
- `POST /api/tenant/departments`
- `GET /api/tenant/departments/[departmentId]`
- `PATCH /api/tenant/departments/[departmentId]`
- `DELETE /api/tenant/departments/[departmentId]`

`PATCH /api/tenant/departments/[departmentId]` also supports:
- `{ action: "restore" }`

Tenant admin UI surfaces implemented:
- `/app/settings/departments`
- settings workspace department listing and add/edit drawer

## 5. Business Rules
- department names must be unique within a tenant
- department codes, when provided, must be unique within a tenant
- department codes are normalized to uppercase
- department timezone must be a valid IANA timezone
- archived departments cannot be assigned to new employees
- archived departments cannot receive new work-schedule assignments
- archived departments may be restored back to `active` by tenant admins
- existing employee associations to archived departments must remain readable historically
- tenant admins can manage departments in v1
- platform-admin sessions may manage departments only through an explicitly authorized platform workflow
- department data is tenant-scoped and never global

## 6. Failure Cases
- duplicate department name in tenant -> conflict
- duplicate department code in tenant -> conflict
- cross-tenant department lookup -> not found
- assigning archived department in downstream flows -> conflict
- assigning work schedule to archived department -> conflict
- unauthorized management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- department created
- department updated
- department archived
- department restored

## 8. Tests Required
- tenant admin can create department
- duplicate department name is rejected
- archived department is not assignable downstream
- cross-tenant access is rejected

## 9. SSOT Rule
Department management code must match this contract and remain compatible with employee and holiday modules.

## 10. Implementation Notes
- v1 implementation includes optional department `code`, required department `timezone`, and department-level archive action
- restore action is available from the same settings workspace for archived departments
- UI is tenant-admin only and exposed from the tenant settings workspace
- employee assignment is not yet implemented, but department records already support future employee linking
- department settings now also expose direct work-schedule assignment as the department layer in schedule fallback
- settings UI supports department search by name or code while retaining active and archived records
- hierarchy, parent-child editing, and org-chart visualization are explicitly planned but not fully implemented in the first pass
