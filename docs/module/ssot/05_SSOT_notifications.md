# SSOT - notifications Module
## Status: Implemented; durable audit integration pending

**Module:** `notifications`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_memberships-users.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped in-app notifications and email-capable notification orchestration.

It owns:
- in-app notification records
- notification dispatch decisions once event-to-channel mapping is defined
- recipient visibility and read/unread state for each notification recipient
- notification inbox and bell-dropdown data contracts

It does not own:
- leave or attendance business rules
- settings-facing notification preference controls
- external email provider implementation details beyond integration boundary

## 2. Locked v1 Rules
- v1 supports hybrid notification capability
- supported outcomes per category are:
  - in-app only
  - email only where business-safe and explicitly allowed
  - in-app plus email
- each notification must be visible only to the intended recipient(s)
- each recipient must have independent read/unread state
- all app workspaces that support notifications must expose a top-right bell entry point
- the top-right bell dropdown must show recent notifications and a View more action
- bell data should be designed for live updates using Firebase Firestore or Firebase Realtime Database where feasible
- View more must navigate to a dedicated notifications page for the current workspace
- the dedicated notifications page must support read, unread, and all views with pagination
- users must be able to mark all visible or all current-recipient notifications as read
- notification history retention is 60 days for v1; records older than 60 days may be deleted by a scheduled cleanup
- exact event-to-channel routing is defined by explicit event contracts and may be refined later
- channel resolution must use tenant notification preferences matrix for:
  - `announcements`
  - `onboarding`
  - `leave_management`
  - `attendance`
  - `helpdesk`
  - `asset_management`
  - `payroll`
- channel decisions must be produced by the shared `resolveChannelsForEvent` helper rather than module-specific preference checks

## 3. Data Ownership

Primary tables:
- `notifications`
- optionally `notification_recipients` if read state is not stored directly on `notifications`
- `push_devices`

Minimum `notifications` fields:
- `id`
- `tenant_id`
- `type`
- `title`
- `message`
- `entity_type`
- `entity_id`
- `action_url`
- `channel_record`
- `expires_at` or cleanup-compatible timestamp policy for 60-day retention
- `created_at`

Minimum `push_devices` fields:
- `id`
- `tenant_id`
- `membership_id`
- `employee_id` nullable where available
- `token`
- `platform`
- `origin`
- `user_agent`
- `disabled_at`
- `last_seen_at`
- `created_at`
- `updated_at`

Minimum recipient-scoped fields:
- `id`
- `tenant_id`
- `notification_id`
- `membership_id`
- `employee_id` where available
- `read_at`
- `created_at`

## 4. Interface Contracts

Required behaviors:
- `listNotificationsForRecipient(input, ctx)`
- `markNotificationRead(notificationId, tenantId, ctx)`
- `markAllNotificationsRead(tenantId, ctx)`
- `getUnreadNotificationCount(tenantId, ctx)`
- `notifyEvent(input)`
- internal event-to-category and recipient-resolution helpers used by `notifyEvent(input)` and event-specific notification functions
- `registerPushDevice(input, ctx)`
- `getPushDeviceStatus(input, ctx)`
- `disablePushDevice(input, ctx)`

Minimum `resolveChannelsForEvent` behavior:
- map event type to preference category
- resolve channel flags from `notification-preferences` module
- enforce mandatory in-app workflow rules where required by SSOT contracts

Minimum `listNotificationsForRecipient` input:
- `status`: `all`, `read`, or `unread`
- `page`
- `pageSize`

Minimum `notifyEvent` input:
- `tenantId`
- `eventType`
- `actorMembershipId`
- `recipientMembershipIds`
- `recipientEmployeeIds` where available
- `entityType`
- `entityId`
- `title`
- `message`
- `actionUrl`
- `metadata`

Required UI surfaces:
- top-right bell icon in authenticated app shells
- bell dropdown with recent notifications, unread indicator, and View more action
- dedicated notifications page, for example `/app/notifications`
- notifications page with All, Unread, and Read filters
- notifications page with pagination
- Mark all read action on the notifications page

Realtime delivery:
- Postgres remains the durable source of truth for notification records and read/unread state
- Firebase Firestore or Firebase Realtime Database may be used as the realtime transport for bell updates
- Firebase realtime payloads should contain only the minimum data needed to refresh or display recent notifications
- polling may be used only as a fallback if Firebase realtime delivery is unavailable
- realtime updates must remain scoped to the current tenant and recipient

## 5. Business Rules
- notifications are tenant-scoped
- employees only receive notifications from their own tenant
- a user must never see notifications intended for a different membership, employee, tenant, or role context
- notification recipient resolution must be role-aware and relationship-aware
- HR maps to `tenant_admin` for v1, but recipient resolution must leave room for a future HR-specific role
- channel resolution logic must remain explicit and configurable in code/SSOT, not hidden in ad hoc conditionals
- category-to-event mapping must remain explicit and versioned in code/SSOT
- current implementation resolves event categories and recipients internally before dispatching notifications; these mappings remain part of this module's explicit contract
- notification delivery failure should not corrupt primary business records
- when email delivery is enabled for an event, failure handling must be observable without leaking secrets
- notification read/unread changes affect only the current recipient's notification state
- notification list and bell dropdown must be ordered by newest first
- clicking a notification with `action_url` must navigate to the related business page where the user is authorized
- required workflow notifications must remain visible in-app even if future notification preferences disable optional channels
- category channel preferences may control optional notification delivery, but not required in-app workflow notifications
- records older than 60 days are outside v1 notification history and should be eligible for deletion

Leave notification recipient examples:
- when an employee applies for leave, tenant admins acting as HR in v1 and the employee's line manager must be notified
- when a line manager approves, declines, or reviews a leave request, the employee must be notified
- when HR or tenant admin approves, declines, or reviews a leave request, the employee must be notified; in v1 this HR recipient maps to tenant admin
- when approval mode requires the next reviewer after a manager decision, the next reviewer group must be notified where applicable
- leave notification routing must be triggered by the leave module after a valid leave state transition; notifications must not decide leave approval eligibility

Attendance correction notification recipient examples:
- when an employee submits an attendance correction, active tenant admins (HR in v1) and the employee's direct manager must receive an in-app notification
- a direct manager who is also a tenant admin must receive only one notification for that correction request
- correction-review notifications link tenant admins to `/app/attendance/corrections` and direct managers to `/ess/team-attendance/corrections`
- when a correction is approved or rejected, the requesting employee must receive an in-app notification linking to `/ess/attendance`
- attendance correction notifications are emitted only after the corresponding request submission or review state transition succeeds; notifications do not grant review authority

## 6. Failure Cases
- cross-tenant notification access -> not found
- unauthorized notification read/update -> not found
- invalid recipient target -> validation error
- invalid pagination input -> validation error
- realtime subscription attempted across tenant or recipient boundary -> forbidden or not found
- notification delivery provider failure -> external service error or logged non-blocking failure depending on caller contract

## 7. Audit Requirements
Audit events required for:
- notification read-state bulk update if mark-all-read is supported
- notification retention cleanup summary

The current implementation logs retention cleanup, but mark-all-read does not yet emit a durable audit event. Both events must use the durable shared audit writer before this requirement is considered complete.

## 8. Tests Required
- tenant-scoped user can list only own notifications
- cross-tenant notification access is rejected
- notification intended for employee A is invisible to employee B
- notification intended for a line manager is invisible to unrelated managers
- bell dropdown lists recent notifications for the current recipient only
- View more route lists all notifications for the current recipient
- notifications page supports all/read/unread filters
- notifications page supports pagination
- marking one recipient notification read does not mark another recipient's copy read
- mark all read affects only the current recipient's notifications
- realtime event delivery is scoped to the current tenant and recipient
- notification retention cleanup removes records older than 60 days without deleting newer records
- event notification can produce in-app notification
- leave apply event notifies tenant admins and the reporting manager
- leave review event notifies the employee
- attendance correction submission notifies tenant admins and the direct manager without duplicate delivery
- attendance correction approval and rejection notify the requesting employee
- hybrid channel configuration can invoke both in-app and email-capable flows
- channel matrix preference updates affect subsequent notification delivery decisions without mutating historical notification records
- delivery failure handling does not destroy core business operation contract where notifications are side effects

## 9. SSOT Rule
Notification channel behavior, recipient visibility, and read/unread state must remain explicit, tenant-scoped, and aligned with upstream module side-effect contracts.

## 10. Current Implementation Notes
- `resolveChannelsForEvent` centrally maps an event to its preference category and returns the configured `inApp` and `email` decisions.
- Generic `notifyEvent` currently persists in-app notifications and publishes realtime/push updates.
- Asset lifecycle notifications currently use the shared channel resolver for their email-capable delivery path.
- Other event-specific email deliveries require their approved template payload before they can use the common email delivery path.
