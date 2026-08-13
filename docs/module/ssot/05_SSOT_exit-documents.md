# SSOT - exit-documents Module
## Status: In Progress

**Module:** `exit-documents`
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_employees.md`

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
- archiving and historical visibility through the document backbone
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
- document entities from `document-management`
- HR document metadata from `hr-documents`
- exit-case linkage from `exit-cases`

This module should not create a separate document storage system in v1.

If an exit-document linkage entity is introduced, minimum fields should include:
- `id`
- `tenant_id`
- `exit_case_id`
- `document_id`
- `document_type`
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
- required document sets may vary by exit reason or policy, but readiness state must still be deterministic
- tenant settings define Required or Optional for each supported applicable document type; optional documents remain uploadable but never block completion
- a required applicable document must be ready or issued before completion; unsupported document types must not be shown for that exit type
- document presence tracking at the exit surface must not replace the document repository's version and audit responsibilities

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
Exit-document code must use the platform document backbone as the only storage and history system, keep every file traceably linked to its exit case, and provide deterministic readiness visibility without inventing a parallel document repository.
