# SSOT - hr-documents Module
## Status: Implemented (Core CRUD + ESS Listing)

**Module:** `hr-documents`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages one shared tenant-scoped document domain: **HR Documents**.

It owns:
- tenant-admin HR document lifecycle
- tenant-scoped HR document listing and retrieval
- employee-facing HR document visibility in ESS
- policy files as a subtype of HR documents where needed

It does not own:
- low-level object storage infrastructure
- employee-specific document ownership
- employee document category management

## 2. Locked v1 Scope
There is only one shared-doc domain in v1:
- `HR Documents`

Tenant side behavior:
- HR can upload HR documents
- HR can list HR documents
- HR can update HR document metadata
- HR can remove/archive HR documents

ESS side behavior:
- employees can list HR documents visible to employees
- employees can open/view HR documents visible to employees

## 3. Data Ownership
Primary ownership is HR document business behavior.

Storage and metadata persistence may be implemented through shared document-management abstractions.

Minimum HR document metadata fields:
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
- `GET /api/ess/documents` includes HR documents visible to the current employee

Required UI surfaces:
- tenant work nav entry labeled `HR Documents` (current route can remain `/app/documents`)
- ESS documents page lists shared HR documents

## 5. Business Rules
- HR documents are tenant-scoped
- only tenant admins may create, update, or remove HR documents in v1
- employees may only list/view HR documents for their own tenant
- employee-specific documents remain separate and owned by employee-domain flows
- archived HR documents are excluded from active tenant and ESS listings
- cross-tenant HR document access must return not found

## 6. Failure Cases
- cross-tenant HR document access -> not found
- unauthorized HR document create/update/remove -> forbidden
- invalid file metadata -> validation error
- update/remove of missing or archived resource -> not found or conflict (explicit by implementation contract)

## 7. Audit Requirements
Audit events required for:
- HR document created
- HR document updated
- HR document archived/removed

## 8. Tests Required
- tenant admin can upload HR document
- tenant admin can list HR documents in tenant scope only
- tenant admin can update HR document metadata
- tenant admin can archive/remove HR document
- employee can list only own-tenant HR documents marked visible
- cross-tenant HR document access is rejected
- archived HR documents are not returned in active listings

## 9. SSOT Rule
Treat shared tenant-side files as one domain only: **HR Documents**. Do not split shared docs into separate user-facing domains for policies vs other HR-shared files in v1.
