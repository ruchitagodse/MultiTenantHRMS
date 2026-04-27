# SSOT - policies Module
## Status: Draft

**Module:** `policies`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped policy metadata and policy access for employees and tenant admins.

It owns:
- policy metadata records
- policy listing and retrieval
- policy document linkage through document-management patterns

It does not own:
- low-level document storage infrastructure
- employee document repository rules
- announcement/notification delivery itself

## 2. v1 Scope
Policy support in v1 includes:
- upload/register policy file metadata
- policy listing for tenant admins and employees
- policy visibility within tenant scope

Future-ready but deferred:
- policy acknowledgement workflow
- versioned policy acceptance tracking
- automated re-notification on policy change

## 3. Data Ownership

Primary tables:
- `policies`

Minimum fields:
- `id`
- `tenant_id`
- `title`
- `description`
- `document_id` or equivalent document reference
- `status`
- `created_by_membership_id`
- `created_at`
- `updated_at`

Supported status values:
- `active`
- `archived`

## 4. Interface Contracts

Required behaviors:
- `listPolicies(tenantId, ctx)`
- `getPolicyById(policyId, ctx)`
- `createPolicy(input, ctx)`
- `updatePolicy(input, ctx)`
- `archivePolicy(policyId, ctx)`

## 5. Business Rules
- policies are tenant-scoped
- only tenant admin may create or manage policies in v1
- employees may only see policies for their own tenant
- policy file metadata must reference document-management abstractions rather than bespoke file linkage
- archived policies remain historically queryable if needed, but are not shown as active policies

## 6. Failure Cases
- cross-tenant policy access -> not found
- invalid document reference -> validation/conflict
- unauthorized policy management attempt -> forbidden
- archived or missing policy fetch behavior must be explicit per caller use case

## 7. Audit Requirements
Audit events required for:
- policy created
- policy updated
- policy archived

## 8. Tests Required
- tenant admin can create policy
- employee can list only own-tenant active policies
- cross-tenant policy access is rejected
- invalid document reference is rejected
- archived policy is excluded from active listing

## 9. SSOT Rule
Policy metadata and access behavior must remain tenant-scoped and must reuse document-management contracts rather than creating a parallel document model.
