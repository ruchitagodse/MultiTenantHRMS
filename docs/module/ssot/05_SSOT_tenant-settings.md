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
- tenant Work Management settings, including Time Log policy configuration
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
- LOP report scheduling settings (`lop_report_settings`: automatic delivery on or off, send day or end of the month); these belong to the `lop-report` module (`module/ssot/05_SSOT_lop-report.md`). Tenant Settings only hosts the Attendance > LOP report screen and supplies `default_timezone`, which the LOP schedule uses as the tenant's local date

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
- Work Management settings exposed under `Settings > Work Management`
- Time Log settings, including whether employee editing is restricted and the edit window when restricted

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
- `work_management_time_log_edit_restriction_enabled`
- `work_management_time_log_edit_window_days`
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
- effective Work Management / Time Log settings are returned by `getTenantSettings(tenantId, ctx)`
- Work Management / Time Log settings are updated through the tenant settings update contract

HTTP surfaces implemented:
- `GET /api/tenant/settings`
- `PUT /api/tenant/settings`
- `POST /api/tenant/settings/onboarding-complete`
- `GET /api/tenant/settings/branding`
- `POST /api/tenant/settings/logo`
- `DELETE /api/tenant/settings/logo`
- `GET /api/tenant/settings/exit-documents`
- `PUT /api/tenant/settings/exit-documents`
- `PUT /api/tenant/settings/work-management`

Tenant admin UI surfaces implemented:
- `/app/settings/company`
- legacy compatibility route `/app/settings/organization`
- `/app/settings/work-management`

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
- the tenant-admin settings UI exposes Work Management settings under `Settings > Work Management > Time Log`
- the Time Log employee edit window is an integer number of tenant-local calendar days from `0` through `365`
- the default Time Log employee edit window is `1` calendar day
- when restriction is disabled, employees can edit or delete their own time logs without a time limit
- when restriction is enabled, `0` means employees cannot edit or delete a time log after creation
- Time Log settings are tenant-scoped and do not change the ownership or attribution of existing time logs
- timezone values must be valid IANA timezone identifiers
- date format controls the visible format of every tenant-facing date input through the shared `FormattedDateInput` component
- the configured display format does not change the persisted or submitted ISO date value (`YYYY-MM-DD`)
- brand colors must be valid hexadecimal colors
- PAN and GST values must pass their respective format validation when supplied
- uploaded logos must remain under the tenant-scoped branding storage path and be limited to approved image types and size
- changing the Time Log edit-window value does not silently rewrite existing time-log windows; each time log uses the window value captured when it was created
- changing the restriction toggle applies immediately to existing and new time logs: disabled means no edit-time restriction, enabled means the captured window is enforced
- marking settings onboarding complete must not replace platform-admin ownership of tenant lifecycle activation
- timezone setting here is the future source for tenant-local display and domain logic, but downstream timezone-dependent modules must still define exact usage

## 6. Failure Cases
- cross-tenant settings access -> not found
- invalid branding payload -> validation error
- invalid timezone value -> validation error
- invalid date/time format -> validation error
- invalid tax identifier or brand color -> validation error
- invalid Time Log restriction or edit window -> validation error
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
Tenant settings code must match this module contract. If new tenant-level settings affect other modules, update this SSOT and dependent SSOTs together. Changing `default_timezone` changes which local date the LOP report schedule uses (see `module/ssot/05_SSOT_lop-report.md`).
