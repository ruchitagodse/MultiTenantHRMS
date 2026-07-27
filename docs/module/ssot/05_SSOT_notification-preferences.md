# SSOT - notification-preferences Module
## Status: Implemented; durable audit integration pending

**Module:** `notification-preferences`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_notifications.md`, `04_PRD.md`

## 1. Purpose
This module manages settings-facing notification preference controls for tenant and user-facing operational communication.

It owns:
- category-by-channel preference controls exposed from the settings workspace
- persistence of preference state for supported categories

It does not own:
- notification inbox data
- notification delivery orchestration
- announcement content

## 2. Implemented Scope
Notification preferences in the current implementation support:
- category-level channel controls with `in_app` and `email` flags
- tenant-admin-facing settings UI
- future-safe separation from notification inbox routes
- category-level channel constraints where unsupported channels are forced off by backend rules

Initial categories:
- `announcements`
- `onboarding`
- `leave_management`
- `attendance`
- `helpdesk`
- `asset_management`
- `payroll`
- Payroll in-app notifications default to disabled when no tenant-specific preference has been saved

## 3. Data Ownership

Primary tables:
- `notification_preferences`

Minimum fields:
- `id`
- `tenant_id`
- `category`
- `in_app_enabled`
- `email_enabled`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `listNotificationPreferences(tenantId, ctx)`
- `upsertNotificationPreferences(input, ctx)`
- `isNotificationChannelEnabled(tenantId, category, channel)`
- `resolveNotificationChannels(tenantId, category)`

Minimum preference payload contract:
- `category`
- `inAppEnabled`
- `emailEnabled`

Implemented tenant admin UI surfaces:
- `/app/settings/notifications`

Current implementation alignment:
- tenant-scoped preference reads and writes use the tenant id explicitly
- attendance, asset management, and payroll categories are supported by the current preference resolver
- unsupported email channels for these categories are forced off by the implementation
- the shared preference resolver returns both in-app and email channel decisions for each category
- asset lifecycle notifications currently use the email decision for configured email delivery
- other categories may store an email preference, but their event-specific email delivery is not yet implemented in the notifications module

## 5. Business Rules
- preference controls must not change historical notification records
- notification inbox and delivery remain owned by the notifications module
- unsupported categories should not be exposed in UI until delivery logic exists
- required workflow notifications, such as leave submission and approval updates, must remain visible in-app even if optional preferences are later disabled
- channel preferences are tenant-scoped and apply across all relevant module workflows for that tenant
- `in_app` controls in-product notifications (bell, dropdown, notification list surfaces)
- `email` controls email-capable delivery for supported notification events
- `announcements` is in-app only in v1; email is unsupported and must remain disabled in UI and API persistence
- `attendance` is in-app only in v1; email is unsupported and must remain disabled in UI and API persistence
- `payroll` is in-app only in v1; email is unsupported and must remain disabled in UI and API persistence
- preferences may later control additional channels, but they must not suppress mandatory in-app workflow notifications

## 6. Failure Cases
- cross-tenant preference lookup -> not found
- invalid category key -> validation error
- unauthorized update attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- notification preferences updated

The current implementation emits preference events through application logging. These events must be routed through the durable shared audit writer before this requirement is considered complete.

## 8. SSOT Rule
Notification preference code must remain distinct from notification inbox and delivery code. If preferences expand to role-based or event-based routing, update this SSOT and `05_SSOT_notifications.md` together.
