# Birthday Backlog

Status: active working backlog

Working rule:
- this file is the active implementation backlog for the HRMS birthday module
- stories will be added step by step from the birthday and celebrations product flow
- user-facing product term can be `Birthdays` or `Celebrations`

Engineering rules:
- every relationship must use explicit primary key and foreign key references
- never use title, name, label, or other display text as a relationship key
- proper indexing is required for lookup, filter, sort, and relationship paths
- tenant-scoped tables must include indexes that support tenant-safe querying
- uniqueness rules must be enforced at the database level where applicable
- route handlers and server actions must call services
- services must own business rules, validation, and authorization
- repositories must stay tenant-scoped and data-access-only
- privileged writes must not live in client components
- external inputs must use schema validation
- expected business failures must use typed errors
- any product, contract, or cross-cutting change must update docs in the same change
- birthday lookup must be tenant-timezone aware
- employee-facing APIs must not expose raw date-of-birth values unless explicitly allowed by tenant settings
- birth year and age must never be returned from employee-facing birthday APIs
- notification and email generation must be idempotent per tenant, employee, celebration date, and channel
- scheduled birthday jobs must use internal scheduler authentication

## Story Queue

## BDAY-N1 - Birthday celebrations module for HRMS

**Screen:** ESS dashboard under `/ess`, tenant employee surfaces under `/app/employees`, and optional tenant settings under `/app/settings/company` or a future celebrations settings page.

**Goal:** Let employees and HR see birthdays in a privacy-aware way, and give HR an automated way to surface birthday wishes inside the HRMS portal.

**Description**

Add a birthday celebrations feature that uses the existing employee profile date-of-birth data to show today's birthdays and upcoming birthdays in role-appropriate places.

The first implementation should be useful without becoming a social network. Employees should see a concise birthday widget in ESS, while HR and tenant admins should get a broader birthday view for the tenant. The module should support tenant-level privacy and notification preferences so customers can decide how much birthday information is visible.

The user-facing feature can be named `Celebrations` if the product team wants to leave room for work anniversaries later, but this story is limited to employee birthdays only.

**Business rules**

1. Birthday data is read from the employee profile date-of-birth field.
2. Only active employees are included by default.
3. Birthday visibility is tenant-configurable:
- show employee name and day/month only
- show employee name, day/month, and department or office
- hide birthdays from employee-facing surfaces while keeping HR visibility
4. Birth year and age must not be shown on employee-facing surfaces.
5. HR and tenant admin can view a broader birthday list with filters by department, office, job title, and date range.
6. Employee-facing birthday widgets must respect tenant visibility settings.
7. Cross-tenant access returns `404`.
8. Birthday queries must be tenant-scoped and timezone-aware using the tenant's configured timezone where available.
9. Today's birthday calculation must compare month and day, not the full birth date year.
10. Upcoming birthdays should support a configurable look-ahead window, with a default of 30 days.
11. Leap-day birthdays should have a defined behavior for non-leap years. Default behavior: show February 29 birthdays on February 28 in non-leap years unless the tenant later configures otherwise.
12. Notification generation must be idempotent per tenant, employee, date, and notification type.
13. Admin-triggered or scheduled birthday notifications must use the existing notification service.
14. Email greetings may use the existing email template system if email delivery is enabled for the tenant.
15. The module must not send external Slack, Teams, WhatsApp, or similar third-party messages in this story.

**Acceptance criteria**

1. ESS dashboard shows a birthday widget when the birthday feature is enabled for employee-facing surfaces.
2. ESS birthday widget shows today's birthdays and upcoming birthdays based on tenant timezone.
3. ESS birthday widget never shows birth year or age.
4. ESS birthday widget respects tenant visibility settings.
5. HR/admin can view today's birthdays and upcoming birthdays for active employees.
6. HR/admin birthday list can be filtered by department, office, job title, and date range.
7. HR/admin can see enough employee context to identify the employee, such as name, employee code, department, office, and job title where those fields exist.
8. Tenant settings allow birthday feature visibility to be configured.
9. Default upcoming birthday look-ahead window is 30 days.
10. Birthday matching uses month/day logic and does not require the birth year to match the current year.
11. Leap-day birthday behavior works for leap and non-leap years.
12. A scheduled birthday notification job can create in-app notifications for today's birthdays when enabled.
13. Running the birthday notification job more than once on the same tenant/date does not duplicate notifications.
14. Email birthday greeting is sent only when tenant email delivery and birthday email greeting are enabled.
15. Cross-tenant access returns `404`.
16. Employees without a date of birth are excluded without error.
17. Soft-deleted, inactive, or terminated employees are excluded from employee-facing results.
18. Birthday feature configuration and any admin-triggered notification actions are audited.

**Out of scope**

- Slack, Teams, WhatsApp, or other third-party messaging integrations
- employee wish wall, comments, likes, reactions, or public posts
- work anniversaries and joining-date celebrations
- custom celebration types
- employee self-service editing of date of birth
- importing missing birthday data
- gift cards, budgets, rewards, or payroll-linked benefits

These can be handled in later celebrations stories if the client approves them.

**Implementation notes**

- Prefer extending existing employee, notification, email-template, and tenant-settings patterns instead of creating a separate engagement subsystem.
- Keep birthday read APIs separate from employee management writes.
- Do not expose raw date-of-birth values to employee-facing APIs if the UI only needs day/month display.
- Use services for birthday lookup, visibility rules, scheduled notification generation, and email greeting dispatch.
- Add indexes that support tenant-scoped active employee lookup and date-of-birth month/day filtering, or document the chosen query strategy if the database cannot index month/day directly.
- If the current schema stores date of birth as a full date, presentation should format only the allowed fields based on visibility settings.

**Suggested tables**

- extend tenant settings with birthday/celebration visibility fields, or add `tenant_celebration_settings`
- `birthday_notification_runs` or a generic scheduled-job idempotency table if one does not already exist

If notification idempotency can be enforced through the existing notification table, use a unique key such as tenant, employee, celebration date, and notification type instead of adding a new table.

**Tasks**

- **Design birthday settings and privacy contract - 3h**
  Define visibility modes, employee-facing fields, HR/admin fields, default look-ahead window, leap-day behavior, email toggle behavior, audit expectations, and tenant timezone handling.

- **Birthday lookup service - 5h**
  Implement tenant-scoped services for today's birthdays and upcoming birthdays, with active employee filtering, month/day matching, date-range support, leap-day behavior, and privacy-shaped response models.

- **Birthday settings service and persistence - 4h**
  Add tenant birthday settings storage with validation, defaults, admin-only updates, audit hooks, and cross-tenant protection.

- **Birthday API routes - 4h**
  Add employee-facing and HR/admin read endpoints plus settings endpoints, calling service-layer methods and enforcing role scope server-side.

- **ESS birthday widget - 4h**
  Add a compact dashboard widget showing today's birthdays and upcoming birthdays according to tenant visibility settings.

- **HR/admin birthday list - 5h**
  Add an HR/admin view or employee-area panel with today/upcoming lists, filters, empty states, and employee context columns.

- **Birthday notification job - 5h**
  Add a scheduled/internal job that creates in-app birthday notifications for today's birthdays, using existing scheduler authentication and notification service patterns, with idempotency.

- **Email greeting support - 4h**
  Add optional birthday email greeting support through the existing email template system when tenant email delivery and birthday email greetings are enabled.

- **Tests - 6h**
  Cover tenant scope, visibility settings, employee-facing field hiding, HR/admin filters, active employee filtering, missing DOB handling, month/day matching, leap-day behavior, upcoming range behavior, notification idempotency, email toggle behavior, and cross-tenant `404`.

**Estimate:** about 40h

**Test cases**

- ESS widget shows today's birthdays when enabled
- ESS widget hides birth year and age
- ESS widget respects hidden employee-facing visibility
- HR/admin birthday list shows active employees only
- HR/admin filters birthdays by department
- HR/admin filters birthdays by office
- HR/admin filters birthdays by job title
- upcoming birthdays default to a 30-day look-ahead window
- birthday matching uses month and day across different birth years
- employee without date of birth is excluded
- inactive employee is excluded from employee-facing results
- terminated employee is excluded from employee-facing results
- February 29 birthday appears on February 29 in a leap year
- February 29 birthday appears on February 28 in a non-leap year
- scheduled birthday notification creates one in-app notification per birthday employee
- rerunning the scheduled job for the same tenant/date does not duplicate notifications
- email greeting is skipped when email delivery is disabled
- email greeting is sent when email delivery and birthday greeting are enabled
- cross-tenant birthday list access returns `404`
- birthday settings changes are audited
