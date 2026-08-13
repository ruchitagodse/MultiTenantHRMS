# SSOT - tenant-settings Module
## Status: Implemented

**Module:** `tenant-settings`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped company settings needed to personalize and operate a tenant workspace.

It owns:
- company profile and contact settings
- tenant branding settings
- tenant-level onboarding-completion settings that belong to tenant configuration

It does not own:
- tenant lifecycle creation/suspension at platform level
- office/location records
- department records
- job title catalogs
- work schedule templates
- leave policy settings
- notification preference routing rules (it only hosts settings entry surfaces)
- subscription visibility or billing history
- employee records
- holiday records themselves

## 2. v1 Scope
Tenant settings in v1 include:
- legal company name and company overview basics
- primary company contact information
- tenant display name overrides if needed
- logo/branding references
- primary brand colors or theme tokens if supported in UI
- default timezone
- onboarding-completion settings needed by downstream modules
- exit-document Required/Optional policy

Settings explicitly deferred unless later approved:
- advanced workflow automation
- complex org-level policies engine
- custom billing settings

Notification settings surface note:
- tenant settings workspace hosts `/app/settings/notifications` for tenant-admin configuration
- notification preference semantics and channel policy remain owned by `notification-preferences` and `notifications` modules

## 3. Data Ownership

Primary tables or records:
- `tenant_settings`

Minimum fields:
- `id`
- `tenant_id`
- `legal_company_name`
- `industry_type`
- `company_size`
- `registered_address`
- `admin_mobile_number`
- `branding_name`
- `logo_url`
- `primary_color`
- `secondary_color`
- `pan_number`
- `gst_number`
- `default_timezone`
- `onboarding_completed`
- `exit_document_policy` (JSON map of document type to required boolean)
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `getTenantSettings(tenantId, ctx)`
- `upsertTenantSettings(input, ctx)`
- `markOnboardingComplete(tenantId, ctx)`
- `getBrandingForTenant(tenantId)`

HTTP surfaces implemented:
- `GET /api/tenant/settings`
- `PUT /api/tenant/settings`
- `POST /api/tenant/settings/onboarding-complete`
- `GET /api/tenant/settings/exit-documents`
- `PUT /api/tenant/settings/exit-documents`

Tenant admin UI surfaces implemented:
- `/app/settings/company`
- legacy compatibility route `/app/settings/organization`

Rules:
- tenant-scoped access only
- tenant admin can update only their own tenant settings
- platform admin may read settings where platform workflows require it

## 5. Business Rules
- every tenant has one effective settings record
- if custom settings do not exist, module returns defaults rather than null where practical
- company info is the first live section inside the broader Settings workspace
- branding changes must remain tenant-scoped
- onboarding completion can only be marked when minimum tenant setup requirements are met
- timezone setting here is the future source for tenant-local display and domain logic, but downstream timezone-dependent modules must still define exact usage
- exit-document policy defaults every supported document type to Required; setting a type Optional leaves it available but removes it from exit-completion gating

## 6. Failure Cases
- cross-tenant settings access -> not found
- invalid branding payload -> validation error
- invalid timezone value -> validation error
- unauthorized update attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- tenant settings created
- tenant settings updated
- onboarding marked complete
- exit-document policy updated

## 8. Tests Required
- tenant admin can fetch own tenant settings
- tenant admin can update own tenant branding
- cross-tenant settings access is rejected
- missing settings can resolve to defaults
- onboarding completion respects validation rules
- saved exit-document policy is returned unchanged and affects exit-document readiness

## 9. SSOT Rule
Tenant settings code must match this module contract. If new tenant-level settings affect other modules, update this SSOT and dependent SSOTs together.
