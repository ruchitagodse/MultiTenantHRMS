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
- structured office and commute address settings
- tax and registration identifiers
- tenant display date/time format settings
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
- display date format: `dd-mm-yyyy` or `mm-dd-yyyy`
- display time format: `12h` or `24h`
- structured office address and optional separate commute address
- PAN and GST identifiers when provided
- onboarding-completion settings needed by downstream modules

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
- structured office address fields
- structured commute address fields
- commute-address-same-as-office flag
- `admin_mobile_number`
- `branding_name`
- `logo_url`
- `primary_color`
- `secondary_color`
- `pan_number`
- `gst_number`
- `default_timezone`
- `date_format`
- `time_format`
- `onboarding_completed`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `getTenantSettings(tenantId, ctx)`
- `upsertTenantSettings(input, ctx)`
- `markOnboardingComplete(tenantId, ctx)`
- `getBrandingForTenant(tenantId)`
- `setTenantLogoUrl(input, ctx)`
- `clearTenantLogoUrl(tenantId, ctx)`

HTTP surfaces implemented:
- `GET /api/tenant/settings`
- `PUT /api/tenant/settings`
- `POST /api/tenant/settings/onboarding-complete`
- `GET /api/tenant/settings/branding`
- `POST /api/tenant/settings/logo`
- `DELETE /api/tenant/settings/logo`
- `GET /api/tenant/settings/exit-documents`
- `PUT /api/tenant/settings/exit-documents`

Tenant admin UI surfaces implemented:
- `/app/settings/company`
- legacy compatibility route `/app/settings/organization`

Rules:
- tenant-scoped access only
- tenant admin can update only their own tenant settings
- platform admin may read or update settings where an explicit platform workflow requires it

## 5. Business Rules
- every tenant has one effective settings record
- if custom settings do not exist, module returns defaults rather than null where practical
- company info is the first live section inside the broader Settings workspace
- branding changes must remain tenant-scoped
- onboarding completion can only be marked when minimum tenant setup requirements are met
- minimum onboarding setup requires legal company name, industry, company size, office address, administrator mobile number, timezone, date format, and time format
- timezone values must be valid IANA timezone identifiers
- date format controls the visible format of every tenant-facing date input through the shared `FormattedDateInput` component
- the configured display format does not change the persisted or submitted ISO date value (`YYYY-MM-DD`)
- brand colors must be valid hexadecimal colors
- PAN and GST values must pass their respective format validation when supplied
- uploaded logos must remain under the tenant-scoped branding storage path and be limited to approved image types and size
- marking settings onboarding complete must not replace platform-admin ownership of tenant lifecycle activation
- timezone setting here is the future source for tenant-local display and domain logic, but downstream timezone-dependent modules must still define exact usage

## 6. Failure Cases
- cross-tenant settings access -> not found
- invalid branding payload -> validation error
- invalid timezone value -> validation error
- invalid date/time format -> validation error
- invalid tax identifier or brand color -> validation error
- invalid logo type, size, or storage path -> validation error
- unauthorized update attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- tenant settings created
- tenant settings updated
- onboarding marked complete
- tenant logo uploaded
- tenant logo removed

## 8. Tests Required
- tenant admin can fetch own tenant settings
- tenant admin can update own tenant branding
- cross-tenant settings access is rejected
- missing settings can resolve to defaults
- onboarding completion respects validation rules
- date/time formats and branding colors are validated
- structured address values resolve consistently with legacy address text
- logo upload and removal remain tenant-scoped
- saved exit-document policy is returned unchanged and determines exit-document readiness

## 9. SSOT Rule
Tenant settings code must match this module contract. If new tenant-level settings affect other modules, update this SSOT and dependent SSOTs together.
