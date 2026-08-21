# SSOT - exit-documents Module
## Status: In Progress

**Module:** `exit-documents`
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_employees.md`

## 1. Purpose
This module defines the exit-document workspace for employee separation paperwork.

It owns:
- grouped visibility of all exit-related documents
- exit-document completeness tracking
- generation and upload entry points for exit paperwork
- document linkage back to the exit case

It does not own:
- the binary storage system
- document template governance across the platform
- company-wide document category governance
- final employee master state

## 2. v1 Scope
Exit documents support:
- listing all documents linked to an exit case
- showing issued vs pending document readiness
- generating supported exit letters where templates exist
- uploading externally prepared exit files
- Exit-owned document metadata, archiving, and historical visibility
- easy download / retrieval of exit paperwork

Minimum exit-document types in scope:
- resignation letter
- resignation acceptance letter
- termination letter where applicable
- relieving letter
- experience letter
- final-settlement sheet
- handover acknowledgement
- no-dues acknowledgement
- payment acknowledgement

Future-ready but deferred:
- employee self-service delivery and acknowledgement workflow
- digital-signature workflow
- automatic template-rule selection by employee category
- expiry / revocation handling for issued letters

## 3. Data Ownership
Primary references:
- exit-case linkage from `exit-cases`
- Exit-owned document records and file metadata
- the approved platform storage provider for the binary file

Exit owns the exit-document record and its history. It does not replace the platform storage provider or template governance.

Minimum exit-document record fields include:
- `id`
- `tenant_id`
- `exit_case_id`
- `document_type`
- `file_name`
- `file_url`
- `storage_path`
- `is_generated`
- `issued_at` (nullable)
- `archived_at` (nullable)
- `created_at`

Recommended document readiness states:
- `Missing`
- `Partial`
- `Ready`
- `Issued`

## 4. Interface Contracts

Required behaviors:
- `listExitDocuments(exitCaseId, ctx)`
- `generateExitDocument(exitCaseId, documentType, ctx)`
- `uploadExitDocument(exitCaseId, input, ctx)`
- `archiveExitDocument(documentId, ctx)`
- `downloadExitDocument(documentId, ctx)`
- `getExitDocumentReadiness(exitCaseId, ctx)`

Representative HTTP surfaces:
- `GET /api/tenant/exit/cases/[exitCaseId]/documents`
- `POST /api/tenant/exit/cases/[exitCaseId]/documents/generate`
- `POST /api/tenant/exit/cases/[exitCaseId]/documents`
- `POST /api/tenant/exit/documents/[documentId]/archive`

Tenant admin / HR UI surfaces:
- `/app/exit/documents`
- `/app/exit/documents/[exitCaseId]`

## 5. Business Rules
- exit documents must be tenant-scoped
- every exit document must remain linked to the relevant exit case and employee context
- generated documents must be traceable to the template / generation action that produced them
- archiving must preserve historical readability and must not hard-delete issued exit paperwork in v1
- the applicable document set is selected from the normalized exit reason, and readiness state must be deterministic
- every applicable supported document is **Required by default**
- a tenant administrator may mark an individual applicable document Optional only when that exception is approved by the company’s documented exit policy; optional documents remain uploadable but do not block completion
- a tenant policy must not make every applicable document Optional for an exit reason
- a required applicable document must be ready or issued before completion; unsupported document types must not be shown for that exit type
- document presence tracking and archive history are owned by the Exit module; storage-provider files remain retrievable through the stored file metadata

## 6. Failure Cases
- cross-tenant exit-document access -> not found
- generating a document for an invalid or unauthorized exit case -> forbidden / not found
- issuing a document type without required source data -> validation error
- archiving a document from the wrong tenant or wrong case -> forbidden
- showing a document as issued when the file or reference is missing -> data integrity defect

## 7. Audit Requirements
Audit events required for:
- exit document generated
- exit document uploaded
- exit document archived
- exit document reissued if that flow is approved

## 8. Tests Required
- exit document list returns the correct files for the case
- document readiness state reflects required vs available files accurately
- generated and uploaded documents stay linked to the correct exit case
- archived documents remain historically visible but read-only
- tenant scoping prevents cross-tenant access
- invalid generation without required source data is rejected

## 9. SSOT Rule
Exit-document code must own the metadata and audit history for exit paperwork, keep every file traceably linked to its exit case, use the approved platform storage provider for file binaries, and block completion until required applicable documents are ready or issued.
