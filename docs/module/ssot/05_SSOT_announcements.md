# SSOT - announcements Module
## Status: Implemented; durable audit integration pending

**Module:** `announcements`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_job-titles.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_notification-preferences.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module provides tenant-scoped announcement management for HR/admin users and announcement consumption for ESS users.

It owns:
- announcement authoring, scheduling, publishing, expiry, and archive state
- announcement audience targeting and audience resolution
- announcement read/unread tracking per recipient membership
- announcement attachment and optional banner metadata
- announcement rich-text body capture, sanitization, and rendering
- announcement activity timeline and change-history records
- announcement list/detail UI contracts for `/app` and `/ess`

It does not own:
- identity/session ownership
- global notification inbox ownership
- email template/provider implementation internals
- employee master data ownership
- department, designation/job-title, office/location source records

## 2. Locked v1 Scope
- all announcement records are strictly tenant-scoped
- tenant admins (HR/admin in v1 role mapping) can create, edit, delete, activate/deactivate, publish, schedule, and archive announcements
- announcements support save-as-draft workflow
- status lifecycle values:
  - `draft`
  - `scheduled`
  - `published`
  - `expired`
  - `archived`
- announcement types:
  - `general`
  - `hr_update`
  - `event`
  - `holiday`
  - `policy_update`
  - `emergency`
  - `custom`
- target audience options:
  - all employees/users in tenant
  - department
  - designation (job title)
  - team
  - location (office)
  - selected employees
- ESS view supports latest-first ordering, search, type filter, attachment visibility, and read tracking
- announcement body is authored as rich text HTML with a limited allowlist of formatting tags and must be sanitized before persistence
- attachments allow up to 10 files per request, with a 10 MB per-file limit and validated document/image MIME types
- banner uploads accept JPEG, PNG, or WebP images up to 8 MB
- announcement create/update/publish/schedule/expire events trigger notification side effects through `notifications`

## 3. Data Ownership

Primary tables:
- `announcements`
- `announcement_attachments`
- `announcement_audiences`
- `announcement_read_statuses`
- `announcement_activities`

Minimum `announcements` fields:
- `id`
- `tenant_id`
- `title`
- `subject`
- `content_html` (sanitized rich text payload)
- `content_text` (sanitized/plain preview text)
- `announcement_type`
- `custom_type_label` (nullable; required when type is custom)
- `status`
- `is_active`
- `publish_at`
- `published_at`
- `expires_at`
- `banner_image_url` (nullable)
- `banner_storage_path` (nullable)
- `created_by_membership_id`
- `updated_by_membership_id`
- `deleted_at` (soft-delete timestamp, nullable)
- `created_at`
- `updated_at`

Minimum `announcement_attachments` fields:
- `id`
- `tenant_id`
- `announcement_id`
- `uploaded_by_membership_id`
- `file_name`
- `file_url`
- `storage_path`
- `mime_type`
- `file_size_bytes`
- `created_at`

Minimum `announcement_audiences` fields:
- `id`
- `tenant_id`
- `announcement_id`
- `audience_type` (`all_employees`, `department`, `designation`, `team`, `location`, `selected_employee`)
- `department_id` (nullable)
- `job_title_id` (nullable)
- `manager_employee_id` (nullable; v1 team mapping)
- `office_id` (nullable)
- `employee_id` (nullable)
- `created_at`

Minimum `announcement_read_statuses` fields:
- `id`
- `tenant_id`
- `announcement_id`
- `membership_id`
- `employee_id` (nullable)
- `read_at`
- `created_at`
- `updated_at`

Minimum `announcement_activities` fields:
- `id`
- `tenant_id`
- `announcement_id`
- `actor_membership_id`
- `actor_employee_id` (nullable)
- `event_type` (`created`, `updated`, `published`, `scheduled`, `deleted`, `expired`, `audience_modified`, `activated`, `deactivated`, `archived`)
- `event_label`
- `old_value_json` (nullable)
- `new_value_json` (nullable)
- `created_at`

Required indexes:
- `(tenant_id, status, publish_at)` on `announcements`
- `(tenant_id, announcement_type, published_at)` on `announcements`
- `(tenant_id, is_active, published_at)` on `announcements`
- `(tenant_id, title)` for search support
- `(tenant_id, announcement_id)` on `announcement_attachments`
- `(tenant_id, announcement_id, audience_type)` on `announcement_audiences`
- unique `(announcement_id, membership_id)` on `announcement_read_statuses`
- `(tenant_id, membership_id, read_at)` on `announcement_read_statuses`
- `(tenant_id, announcement_id, created_at)` on `announcement_activities`

## 4. Interface Contracts

Required admin behaviors:
- `createAnnouncement(input, ctx)`
- `updateAnnouncement(input, ctx)`
- `deleteAnnouncement(input, ctx)`
- `setAnnouncementActiveState(input, ctx)`
- `publishAnnouncement(input, ctx)`
- `scheduleAnnouncement(input, ctx)`
- `saveAnnouncementDraft(input, ctx)`
- `archiveAnnouncement(input, ctx)`
- `listAnnouncements(input, ctx)`
- `getAnnouncementById(input, ctx)`
- `listAnnouncementActivities(input, ctx)`

Required ESS behaviors:
- `listEssAnnouncements(input, ctx)`
- `getEssAnnouncementById(input, ctx)`
- `markAnnouncementRead(input, ctx)`
- `getUnreadAnnouncementCount(input, ctx)`

Required system behaviors:
- `resolveAnnouncementAudienceMembershipIds(input, ctx)`
- lifecycle synchronization for scheduled publishing and expiry is performed internally by announcement list/detail flows
- `emitAnnouncementNotification(eventInput)`

The implementation consolidates active-state, draft, and archive transitions under `setAnnouncementState(input, ctx)` rather than exposing separate state functions.

Required API surfaces:
- `GET /api/tenant/announcements`
- `POST /api/tenant/announcements`
- `GET /api/tenant/announcements/[announcementId]`
- `PATCH /api/tenant/announcements/[announcementId]`
- `DELETE /api/tenant/announcements/[announcementId]`
- `PATCH /api/tenant/announcements/[announcementId]/status`
- `POST /api/tenant/announcements/[announcementId]/publish`
- `POST /api/tenant/announcements/[announcementId]/schedule`
- `GET /api/tenant/announcements/[announcementId]/activities`
- `GET /api/ess/announcements`
- `GET /api/ess/announcements/[announcementId]`
- `PATCH /api/ess/announcements/[announcementId]/read`
- `GET /api/ess/announcements/unread-count`

Required UI surfaces:
- tenant-admin workspace page: `/app/announcements`
- ESS page: `/ess/announcements`
- admin split layout:
  - left pane: announcement list with search and filters
  - right pane: announcement details/editor/history
- ESS list with latest-first ordering, unread indicator, attachment preview, and banner rendering in announcement detail

## 5. Business Rules
- tenant isolation is mandatory for all reads and writes
- only `tenant_admin` can create/edit/delete/publish/schedule/archive/activate/deactivate announcements
- all active tenant users mapped by selected audience are recipients
- `all_employees` audience includes all active tenant memberships except disabled memberships
- department/designation/location audience resolution uses employee-linked membership records
- team audience in v1 is resolved by `manager_employee_id` (direct-report grouping)
- selected employee audience resolves through employee-to-membership linkage; unresolved employees are skipped and logged
- designation audiences resolve only through `Employee.jobTitleId` and location audiences resolve only through `Employee.officeId`; legacy free-text `designation` and `office` values are not used for recipient matching
- employees missing a canonical job-title or office mapping are excluded from those targeted audiences until their employee master data is corrected
- announcements with `status=published` and `is_active=true` are visible in the default ESS Active view to recipients until expired/archived/deleted
- expired announcements remain available in the ESS Expired view to their original recipients as read-only historical records; drafts, scheduled, archived, deleted, and inactive announcements remain hidden
- scheduled announcement must have `publish_at` in the future
- publish operation can be immediate (`published_at=now`) or from scheduler when `publish_at <= now`
- expiry operation moves `published` records to `expired` when `expires_at <= now`
- soft delete sets `deleted_at` and removes announcement from all active list responses
- search supports title, subject, and content-text match within tenant scope
- list sorting defaults to newest published first for ESS and newest updated first for admin

## 6. Notification Integration
Events that must trigger `notifications.notifyEvent`:
- announcement published
- announcement updated
- announcement scheduled
- announcement expired

Notification payload contract:
- `title` -> announcement title
- `message` -> short description/summary (subject or truncated text)
- `entityType` -> `announcement`
- `entityId` -> announcement id
- `actionUrl` -> announcement detail route
- scheduled or expired announcement notifications expose no actionable detail URL

Recipient contract:
- recipients are all active memberships resolved from `announcement_audiences`
- recipients are always tenant-scoped and deduplicated before dispatch

Channel contract:
- category mapping remains `announcements` in `notification-preferences`
- in-app channel is mandatory for announcement events in v1
- email channel is disabled for announcement events in v1 and must be ignored even if a payload attempts email delivery

## 7. Audit Requirements
Activity/audit events required for:
- created
- updated
- published
- scheduled
- deleted
- expired
- audience modified
- activated/deactivated
- archived

Each tracked event must capture:
- user (actor membership and employee where available)
- action/event label
- old value snapshot (where applicable)
- new value snapshot (where applicable)
- date/time

Service-level audit logging must also emit structured logger records with:
- `service: 'announcements'`
- `auditEvent: true`
- tenant id
- announcement id
- actor membership id

The current implementation emits these structured records through application logging. They must be routed through the durable shared audit writer before this requirement is considered complete.

## 8. Tests Required
- tenant admin can create/update/delete within own tenant only
- non-tenant-admin cannot create/update/publish/schedule announcements
- cross-tenant announcement access is rejected
- draft save does not send publish notification
- scheduled announcement publishes at schedule time and creates notifications
- published announcement creates recipient-scoped notifications
- updated announcement sends update notification to resolved audience
- expired announcement is hidden from ESS active list and emits expiry notification
- ESS user sees only tenant-scoped announcements matching audience
- ESS list defaults to latest first
- ESS provides separate Active and Expired views; expired items cannot be marked as read or generate new notifications
- read status is isolated per membership
- unread count reflects mark-read changes correctly
- rich-text content is sanitized before persistence and rendered consistently in ESS/admin details
- audience updates are reflected in subsequent visibility and notifications
- attachments and banner metadata remain tenant-scoped
- activity history records old/new values for tracked events

## 9. SSOT Rule
Announcement code must remain tenant-scoped, role-guarded, notification-integrated, and activity-auditable. Any changes to status lifecycle, audience resolution, or notification events must update this SSOT and dependent SSOT contracts in the same change.
