# SSOT - job-titles Module
## Status: Implemented

**Module:** `job-titles`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages reusable tenant-scoped job titles and designation catalogs.

It owns:
- job title create/update/list/archive operations
- active/archived state for reusable titles
- title metadata used by employee management

It does not own:
- employee records themselves
- payroll grade/band rules
- org chart relationships

## 2. v1 Scope
Job titles in the first pass support:
- title
- optional description
- active/archived state
- employee count summary in admin list views
- title and description search in admin list views

Later planned scope:
- grade/band linkage
- level or family metadata
- reporting and compensation references

## 3. Data Ownership

Primary tables:
- `job_titles`

Minimum fields:
- `id`
- `tenant_id`
- `title`
- `description`
- `status`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `listJobTitles(tenantId, ctx)`
- `createJobTitle(input, ctx)`
- `updateJobTitle(input, ctx)`
- `archiveJobTitle(jobTitleId, tenantId, ctx)`
- `getJobTitleById(jobTitleId, tenantId, ctx)`

HTTP surfaces implemented:
- `GET /api/tenant/job-titles`
- `POST /api/tenant/job-titles`
- `GET /api/tenant/job-titles/[jobTitleId]`
- `PATCH /api/tenant/job-titles/[jobTitleId]`
- `DELETE /api/tenant/job-titles/[jobTitleId]`

Tenant admin UI surfaces implemented:
- `/app/settings/job-titles`
- add/edit job-title drawer in the settings workspace

## 5. Business Rules
- job titles must be unique within a tenant
- titles are normalized to title case before persistence
- archived job titles cannot be assigned in new employee flows
- archived job titles can be reactivated by updating their status back to `active`
- employee counts in settings are summaries, not ownership of employee records
- renaming a job title synchronizes legacy employee designation values while preserving the job-title relation
- tenant admins can manage job titles in v1
- platform-admin sessions may manage job titles only through an explicitly authorized platform workflow

## 6. Failure Cases
- duplicate job title in tenant -> conflict
- cross-tenant job title lookup -> not found
- unauthorized management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- job title created
- job title updated
- job title archived

## 8. Dependency Notes
- employees should later consume job titles from this module instead of relying on free-text-only designation fields

## 9. SSOT Rule
Job-title management code must match this contract. If employee records begin storing both free-text and catalog-backed titles, update this SSOT and `05_SSOT_employees.md` together.
