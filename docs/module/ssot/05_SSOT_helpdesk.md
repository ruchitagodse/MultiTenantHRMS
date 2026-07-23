# SSOT - helpdesk Module
## Status: Implemented (Phase 1)

**Module:** `helpdesk`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_notification-preferences.md`, `module/ssot/05_SSOT_leave.md`, `04_PRD.md`

## 1. Purpose
This module provides tenant-scoped Helpdesk ticketing for employee support and HR operations.

It owns:
- helpdesk category management in tenant settings
- ticket creation with auto-generated ticket number
- ticket conversation and replies
- ticket attachments and metadata
- ticket status and priority workflow
- ticket activity history timeline
- tenant-admin helpdesk queue and ticket operations
- ESS employee helpdesk workspace
- ESS manager helpdesk workspace for reportees
- helpdesk email template management contracts

It does not own:
- user identity and session verification
- employee source-record ownership
- generic notification inbox ownership
- external email provider internals

## 2. Locked v1 Scope
- ticket number is auto-generated and unique per tenant
- ticket priorities: `low`, `medium`, `high`, `critical`
- ticket statuses: `new`, `open`, `in_progress`, `resolved`, `closed`
- ticket list supports search, status, priority, category, and creation date-range filters (`dateFrom`, `dateTo`)
- each tenant receives the configured default Helpdesk categories when the category set is initialized
- attachments are supported on create and reply
- each create or reply request accepts at most 10 attachments
- each attachment is limited to 10 MB
- supported attachment types are PDF, JPG/JPEG, PNG, WebP, TXT, and DOCX
- attachment type and size limits are shown in the Helpdesk upload UI and checked before submission
- the attachment picker supports adding files across multiple selections
- the attachment picker prevents selecting the same file content more than once and reports the duplicate
- activity timeline records all tracked events
- role-based visibility is enforced at service level
- in-app and email-capable notifications are triggered for key ticket events
- helpdesk templates are configurable from tenant template management

## 3. Data Ownership

Primary tables:
- `helpdesk_categories`
- `helpdesk_tickets`
- `helpdesk_ticket_replies`
- `helpdesk_ticket_attachments`
- `helpdesk_ticket_activities`

Minimum `helpdesk_categories` fields:
- `id`
- `tenant_id`
- `name`
- `code`
- `description`
- `is_active`
- `created_at`
- `updated_at`

Minimum `helpdesk_tickets` fields:
- `id`
- `tenant_id`
- `ticket_number`
- `category_id`
- `created_by_membership_id`
- `created_by_employee_id`
- `line_manager_membership_id`
- `subject`
- `message`
- `status`
- `priority`
- `created_at`
- `updated_at`
- `closed_at`
- `closed_by_membership_id`

Minimum `helpdesk_ticket_replies` fields:
- `id`
- `tenant_id`
- `ticket_id`
- `author_membership_id`
- `author_employee_id`
- `message`
- `created_at`
- `updated_at`

Minimum `helpdesk_ticket_attachments` fields:
- `id`
- `tenant_id`
- `ticket_id`
- `reply_id` (nullable for initial ticket attachments)
- `uploaded_by_membership_id`
- `file_name`
- `file_url`
- `storage_path`
- `mime_type`
- `file_size_bytes`
- `created_at`

Minimum `helpdesk_ticket_activities` fields:
- `id`
- `tenant_id`
- `ticket_id`
- `actor_membership_id`
- `event_type`
- `event_label`
- `event_payload_json`
- `created_at`

Required indexes:
- `(tenant_id, ticket_number)` unique on `helpdesk_tickets`
- `(tenant_id, status, updated_at)` on `helpdesk_tickets`
- `(tenant_id, priority, updated_at)` on `helpdesk_tickets`
- `(tenant_id, category_id, updated_at)` on `helpdesk_tickets`
- `(tenant_id, ticket_id, created_at)` on replies, attachments, and activities

## 4. Interface Contracts

Required category behaviors:
- `listHelpdeskCategories(tenantId, ctx)`
- `createHelpdeskCategory(input, ctx)`
- `updateHelpdeskCategory(input, ctx)`
- `setHelpdeskCategoryActiveState(input, ctx)`

Required ticket behaviors:
- `createHelpdeskTicket(input, ctx)`
- `listHelpdeskTickets(input, ctx)`
- `getHelpdeskTicketById(input, ctx)`
- `addHelpdeskTicketReply(input, ctx)`
- `updateHelpdeskTicketStatus(input, ctx)`
- `updateHelpdeskTicketPriority(input, ctx)`
- `closeHelpdeskTicket(input, ctx)`

Required API surfaces:
- `GET /api/tenant/helpdesk/categories`
- `POST /api/tenant/helpdesk/categories`
- `PATCH /api/tenant/helpdesk/categories/[categoryId]`
- `GET /api/tenant/helpdesk/tickets`
- `POST /api/tenant/helpdesk/tickets`
- `GET /api/tenant/helpdesk/tickets/[ticketId]`
- `POST /api/tenant/helpdesk/tickets/[ticketId]/replies`
- `PATCH /api/tenant/helpdesk/tickets/[ticketId]/status`
- `PATCH /api/tenant/helpdesk/tickets/[ticketId]/priority`
- `POST /api/tenant/helpdesk/tickets/[ticketId]/close`

Required UI surfaces:
- tenant admin page: `/app/helpdesk`
- settings page: `/app/settings/helpdesk`
- ESS employee page: `/ess/helpdesk`
- ESS manager page: `/ess/helpdesk/team`
- header quick access icon in tenant and ESS shells

## 5. Business Rules
- all helpdesk data is tenant-scoped
- employees can create and view only their own tickets
- managers can view tickets of direct-report employees only
- tenant admins can view and manage all tenant tickets
- only active categories can be used when creating tickets
- ticket creation may optionally notify the employee's line manager when a line manager is available
- ticket number is immutable after creation
- status transitions are explicit and recorded in activity history
- priority changes are recorded in activity history
- closing a ticket sets `closed_at` and `closed_by_membership_id`
- reopening a closed ticket clears close metadata and logs activity
- attachment validation errors are displayed in the active drawer and the UI scrolls to the error message
- all ticket reads and writes must enforce role + resource visibility

## 6. Notifications and Email
In-app and email-capable events:
- ticket created
- ticket reply added
- ticket status changed
- ticket priority changed
- ticket closed

Channel policy:
- helpdesk delivery channels are resolved via `notification-preferences` category `helpdesk`
- `in_app` controls bell/inbox notification creation for helpdesk events
- `email` controls email-capable helpdesk template delivery
- mandatory in-app rules from notifications and notification-preferences SSOTs take precedence where declared

Recipient rules:
- tenant admins
- ticket creator employee
- ticket line manager when selected or available

Template management:
- category: `helpdesk`
- variants:
  - `ticket_created`
  - `ticket_reply_added`
  - `ticket_status_changed`
  - `ticket_priority_changed`
  - `ticket_closed`

## 7. Audit Requirements
Activity timeline and audit logging required for:
- ticket created
- reply added
- status changed
- priority changed
- attachment uploaded
- ticket closed

Every activity entry must include:
- actor identity
- event type and label
- event timestamp
- relevant delta metadata in payload

## 8. Tests Required
- ticket number is unique and auto-generated per tenant
- employee can create ticket with valid category and priority
- inactive category cannot be used for new ticket
- employee sees only own tickets
- manager sees only direct-report tickets
- tenant admin sees all tickets
- reply creation stores conversation and activity entries
- status and priority updates enforce access and log activity
- close and reopen behavior updates close metadata correctly
- attachment upload validates type and size and remains tenant-scoped
- search/filter contracts return expected scoped tickets
- notifications trigger correct recipients for each helpdesk event

## 9. SSOT Rule
Helpdesk code must remain tenant-scoped, role-guarded, and activity-auditable. If status workflow, template variants, or recipient rules change, update this SSOT first or in the same change.
