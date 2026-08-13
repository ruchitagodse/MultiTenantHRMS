# SSOT - hr-documents Module
## Status: Implemented (Core CRUD + ESS Listing + Version History)

**Module:** `hr-documents`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages one shared tenant-scoped document domain: **HR Policies**.

It owns:
- tenant-admin HR Policies lifecycle
- tenant-scoped HR Policies listing and retrieval
- employee-facing HR Policies visibility in ESS
- policy files as a subtype of HR Policies where needed
- HR Policies version history and latest-version presentation

It does not own:
- low-level object storage infrastructure
- employee-specific document ownership
- employee document category management

## 2. Locked v1 Scope
There is only one shared-doc domain in v1:
- `HR Policies`

Tenant side behavior:
- HR can upload HR Policies
- HR can list HR Policies
- HR can update HR Policies metadata
- HR can remove/archive HR Policies
- HR can view version history for a selected policy and the latest version is the default active view

ESS side behavior:
- employees can list HR Policies visible to employees
- employees can open/view HR Policies visible to employees

## 3. Data Ownership
Primary ownership is HR Policies business behavior.

Storage and metadata persistence may be implemented through shared document-management abstractions.

Minimum HR Policies metadata fields:
- `id`
- `tenant_id`
- `title`
- `description`
- `file_name`
- `file_url`
- `storage_path`
- `mime_type`
- `file_size_bytes`
- `visible_to_employee`
- `created_by_membership_id`
- `created_at`
- `updated_at`
- `archived_at`

Optional subtype field:
- `document_kind` (for example `policy`, `handbook`, `hr_notice`)

## 4. Interface Contracts
Required behaviors:
- `listHrDocuments(tenantId, ctx)`
- `getHrDocumentById(documentId, ctx)`
- `createHrDocument(input, ctx)`
- `updateHrDocument(input, ctx)`
- `archiveHrDocument(documentId, ctx)`
- `listEssHrDocuments(ctx)`

Required tenant API surfaces:
- `GET /api/tenant/hr-documents`
- `POST /api/tenant/hr-documents`
- `GET /api/tenant/hr-documents/[documentId]`
- `PATCH /api/tenant/hr-documents/[documentId]`
- `DELETE /api/tenant/hr-documents/[documentId]`

Required ESS API surface:
- `GET /api/ess/documents` includes HR Policies visible to the current employee

Required UI surfaces:
- tenant work nav entry labeled `HR Policies` (current route can remain `/app/documents`)
- ESS documents page lists shared HR Policies

## 5. Business Rules
- HR Policies are tenant-scoped
- only tenant admins may create, update, or remove HR Policies in v1
- employees may only list/view HR Policies for their own tenant
- employee-specific documents remain separate and owned by employee-domain flows
- exit-case and clearance-generated documents remain owned by the Exit workspace and are excluded from HR Policies listings, including search, counts, and pagination
- archived HR Policies are excluded from active tenant and ESS listings
- updates to a policy must preserve prior versions for history views
- cross-tenant HR Policies access must return not found

## 6. Failure Cases
- cross-tenant HR Policies access -> not found
- unauthorized HR Policies create/update/remove -> forbidden
- invalid file metadata -> validation error
- update/remove of missing or archived resource -> not found or conflict (explicit by implementation contract)

## 7. Audit Requirements
Audit events required for:
- HR Policies created
- HR Policies updated
- HR Policies archived/removed

## 8. Tests Required
- tenant admin can upload HR Policies
- tenant admin can list HR Policies in tenant scope only
- tenant admin can update HR Policies metadata
- tenant admin can archive/remove HR Policies
- tenant admin can view HR Policies version history and latest-version data
- employee can list only own-tenant HR Policies marked visible
- cross-tenant HR Policies access is rejected
- archived HR Policies are not returned in active listings

## 9. SSOT Rule
Treat shared tenant-side files as one domain only: **HR Policies**. Do not split shared docs into separate user-facing domains for policies vs other HR-shared files in v1.
