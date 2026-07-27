# SSOT - document-management Module
## Status: Implemented; shared upload foundation added, reusable access and durable audit expansion pending

**Module:** `document-management`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `04_PRD.md`

## 1. Purpose
This module manages shared tenant-scoped document metadata, file associations, and access primitives used by document-owning business modules.

It owns:
- document metadata records
- secure linkage between business records and file storage references
- upload, list, and archive metadata flows for reusable document records
- tenant-scoped document access primitives reused by business modules

It does not own:
- object storage infrastructure client itself beyond integration usage
- employee document category ownership or employee-profile document business rules
- HR Policies publishing lifecycle and policy business rules
- leave review workflow

## 2. Stakeholder Alignment
This module supports the stakeholder capability area:
- Document Management

This module is a shared backbone, not a standalone user-facing workspace domain.

v1 scope includes:
- shared metadata for employee-linked documents consumed by employee profile flows
- shared metadata for tenant-wide HR Policies uploaded from work navigation (`HR Policies`, currently routed through `/app/documents`)
- employee access to tenant-visible HR Policies from `/ess/documents`
- reusable version history for tenant documents and HR Policies
- one shared upload foundation for HR Policies and employee documents, with business-specific wrappers retained at each owning module
- future-ready attachment support for employee and leave-related workflows
- additive document lifecycle extensions must remain backward-compatible with existing tenant data; when legacy rows need to be materialized into attachment or version tables, the rollout must preserve the original records and avoid destructive cleanup

## 3. Data Ownership

Primary shared records in v1:
- `tenant_documents`
- `tenant_document_versions`
- `employee_documents`
- document category links owned by employee document flows
- document attachment rows owned by the employee-document business module when multi-file behavior is enabled

Minimum shared metadata fields:
- `id`
- `tenant_id`
- `file_name`
- `file_url`
- `storage_path`
- `mime_type`
- `file_size_bytes`
- `created_at`
- `updated_at`
- `archived_at` where soft archive is used

## 4. Interface Contracts

Required shared behaviors:
- `uploadDocumentFile(file, tenantId, storageScope, options?)`
- `uploadDocumentFiles(files, tenantId, storageScope, options?)`
- `createDocumentRecord(input, ctx)`
- `getDocumentById(documentId, ctx)`
- `listDocumentsForOwner(ownerType, ownerId, ctx)`
- `archiveDocument(documentId, ctx)`
- `assertDocumentAccess(documentId, ctx)`
- `listTenantDocuments(tenantId, ctx)`
- `createTenantDocumentRecord(input, ctx)`
- `listEssTenantDocuments(ctx)`

## 5. Business Rules
- document metadata records are always tenant-scoped
- file metadata lives in Postgres and binary files live in object storage
- access to a document must be derived from tenant scope plus owner/resource authorization
- storage keys must avoid exposing sensitive information unnecessarily
- HR Policy and Employee Document uploads use the shared uploader for size validation, filename normalization, tenant-scoped storage paths, signed read URLs, and persisted file metadata
- HR Policy and Employee Document uploads accept only `application/pdf`, `image/jpeg`, `image/png`, and `image/webp`
- HR Policy and Employee Document uploads are limited to `25 MB` per file
- the same allowed types and size limit are displayed in the HR Policy and Employee Document upload UI
- the shared uploader validates the file signature against the declared PDF/JPEG/PNG/WebP type
- permanent document storage uses tenant-scoped paths and downloads use signed read URLs
- this module must remain reusable by `employees`, `hr-documents`, and workflow modules instead of duplicating file metadata logic
- this module must not take over business ownership from `employees` or `hr-documents`
- archival history is the preferred mechanism for document replacement and must preserve prior file versions for read-only access when a business module enables that lifecycle
- the first attachment or version should remain the primary file reference on the parent document for backward compatibility
- reusable document history and attachment rows must be additive, not destructive, when migrating existing records

## 6. Failure Cases
- cross-tenant document access -> not found
- invalid owner reference -> validation/conflict
- unauthorized document read -> forbidden/not found depending on resource pattern
- unsupported file metadata -> validation error
- file content does not match its declared type -> validation error
- file content does not match its declared type -> validation error

Current implementation gaps:
- generic owner/resource document access primitives are not yet centralized
- document audit events are still operational logs in the current document services and require durable audit-writer integration

## 7. Audit Requirements
Audit events required for:
- document metadata created
- document archived/deleted
- sensitive document access where policy requires it
- document replacement and edit history where a business module enables those lifecycle events

## 8. Tests Required
- tenant-scoped document metadata can be created
- cross-tenant document access is rejected
- document listing returns only documents tied to the authorized owner/resource
- archive behavior preserves history correctly
- document attachment materialization preserves existing file references
- storage metadata validation rejects unsupported inputs

## 9. SSOT Rule
All reusable document metadata and access primitives must flow through this module contract. Business ownership of employee documents and HR Policies must remain in their owning modules.
