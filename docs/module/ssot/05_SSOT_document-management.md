# SSOT - document-management Module
## Status: Implemented (Company Documents + Employee Documents)

**Module:** `document-management`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped document metadata, file associations, and access rules for HR operations.

It owns:
- document metadata records
- secure linkage between business records and file storage references
- tenant-scoped access rules for documents
- shared document patterns reused by employee records, policy files, and workflow attachments

It does not own:
- object storage infrastructure client itself beyond integration usage
- employee business rules
- leave review workflow
- policy business rules

## 2. Stakeholder Alignment
This module is the engineering realization of the stakeholder capability area:
- Document Management

v1 scope includes:
- tenant-admin-managed company documents uploaded from `/app/documents`
- employee access to tenant-visible company documents from `/ess/documents`
- employee-linked documents
- HR operational document references
- policy-file metadata support patterns
- future-ready attachment support for leave and related workflows

## 3. Data Ownership

Primary tables:
- `documents`
- `tenant_documents`
- optional link tables or polymorphic references depending on implementation style

Minimum fields:
- `id`
- `tenant_id`
- `owner_type`
- `owner_id`
- `document_type`
- `file_name`
- `storage_key`
- `mime_type`
- `file_size_bytes`
- `uploaded_by_membership_id`
- `created_at`
- `updated_at`
- `archived_at` nullable if soft archive used

## 4. Interface Contracts

Required behaviors:
- `createDocumentRecord(input, ctx)`
- `getDocumentById(documentId, ctx)`
- `listDocumentsForOwner(ownerType, ownerId, ctx)`
- `archiveDocument(documentId, ctx)`
- `assertDocumentAccess(documentId, ctx)`
- `listTenantDocuments(tenantId, ctx)`
- `createTenantDocumentRecord(input, ctx)`
- `listEssTenantDocuments(ctx)`

## 5. Business Rules
- documents are always tenant-scoped
- file metadata lives in Postgres; binary files live in object storage
- access to a document must be derived from tenant scope plus owner/resource authorization
- storage keys must avoid exposing sensitive information unnecessarily
- document metadata must be reusable by employee, policy, and workflow modules instead of duplicated ad hoc
- if physical file upload pipeline is not yet implemented, this module still owns the metadata contract

## 6. Failure Cases
- cross-tenant document access -> not found
- invalid owner reference -> validation/conflict
- unauthorized document read -> forbidden/not found depending on resource pattern
- unsupported file metadata -> validation error

## 7. Audit Requirements
Audit events required for:
- document metadata created
- document archived/deleted
- sensitive document access where policy requires it

## 8. Tests Required
- tenant-scoped document metadata can be created
- cross-tenant document access is rejected
- document listing returns only documents tied to the authorized owner/resource
- archive behavior preserves history correctly
- storage metadata validation rejects unsupported inputs

## 9. SSOT Rule
All document metadata and access logic must flow through this module contract. Other modules may reference documents, but must not create competing document-storage abstractions.
