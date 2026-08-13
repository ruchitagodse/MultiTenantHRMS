# SSOT - exit-documents Module
## Status: Implemented

**Module:** `exit-documents`  
**Depends On:** `05_SSOT_exit.md`, `05_SSOT_tenant-settings.md`, `05_SSOT_document-management.md`

## 1. Purpose
Owns the document requirements and link/issue lifecycle for an Exit Case. File storage and canonical document records remain owned by document management.

## 2. Exit-type document matrix
- Resignation: resignation letter, resignation acceptance letter, relieving letter, experience letter, exit interview form, and common exit documents.
- Termination: termination letter, relieving letter, experience letter, and common exit documents. No exit interview form.
- Absconding: absconding no-contact notice and common exit documents. No exit interview form.
- Common documents: final settlement sheet, asset handover form, no-dues acknowledgement, payment acknowledgement, and cheque copy.

## 3. Required / Optional policy
Tenant Settings stores one boolean policy per supported document type. `Required` is the default; `Optional` remains uploadable but does not block completion. The saved policy is the sole determination of the Required/Optional label for every applicable document card.

## 4. Lifecycle
Each applicable document is `missing`, `ready`, or `issued`.

- Uploading or linking a file makes it ready.
- Issuing requires a linked file.
- A user can view a linked file in the right-hand drawer and remove it using the inline remove icon after confirmation; removal archives the exit-case link and allows replacement upload.
- More than one evidence/supporting file may be attached where the linked record supports it; completion still evaluates the required document type deterministically.

## 5. Rules and tests
- Unsupported documents must not appear for an exit type.
- Required document types must be ready or issued before exit completion.
- Optional document types never block readiness.
- All document reads and mutations are tenant-scoped and audited.
