# SSOT - notifications Module
## Status: Draft

**Module:** `notifications`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_memberships-users.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped in-app notifications, announcements, and email-capable notification orchestration.

It owns:
- in-app notification records
- tenant announcement publishing
- notification dispatch decisions once event-to-channel mapping is defined

It does not own:
- leave or attendance business rules
- settings-facing notification preference controls
- external email provider implementation details beyond integration boundary

## 2. Locked v1 Rules
- v1 supports hybrid notification capability
- supported outcomes per event type are:
  - in-app only
  - email only if later required
  - in-app plus email
- exact event-to-channel routing is deferred to module-level decisions and later refinement

## 3. Data Ownership

Primary tables:
- `notifications`
- `announcements`

Minimum `notifications` fields:
- `id`
- `tenant_id`
- `membership_id` or `employee_id` depending on target model
- `type`
- `message`
- `channel_record`
- `read_at`
- `created_at`

Minimum `announcements` fields:
- `id`
- `tenant_id`
- `title`
- `message`
- `created_by_membership_id`
- `created_at`

## 4. Interface Contracts

Required behaviors:
- `listNotificationsForRecipient(recipientId, ctx)`
- `markNotificationRead(notificationId, ctx)`
- `publishAnnouncement(input, ctx)`
- `notifyEvent(input)`
- `resolveChannelsForEvent(eventType)`

## 5. Business Rules
- notifications are tenant-scoped
- employees only receive notifications from their own tenant
- tenant admin can publish announcements within their tenant
- channel resolution logic must remain explicit and configurable in code/SSOT, not hidden in ad hoc conditionals
- notification delivery failure should not corrupt primary business records
- when email delivery is enabled for an event, failure handling must be observable without leaking secrets

## 6. Failure Cases
- cross-tenant notification access -> not found
- unauthorized announcement publishing -> forbidden
- notification delivery provider failure -> external service error or logged non-blocking failure depending on caller contract

## 7. Audit Requirements
Audit events required for:
- announcement published
- announcement updated/deleted if later supported

## 8. Tests Required
- tenant-scoped user can list only own notifications
- cross-tenant notification access is rejected
- tenant admin can publish announcement
- event notification can produce in-app notification
- hybrid channel configuration can invoke both in-app and email-capable flows
- delivery failure handling does not destroy core business operation contract where notifications are side effects

## 9. SSOT Rule
Notification channel behavior must remain explicit, tenant-scoped, and aligned with upstream module side-effect contracts.
