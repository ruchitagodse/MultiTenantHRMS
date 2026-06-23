# Performance Backlog New

Status: active working backlog

Legacy references:
- `docs/performance-backlog.md`
- `docs/module/ssot/05_SSOT_performance.md`
- `docs/module/ssot/05_SSOT_performance-contribution.md`
- `docs/module/ssot/05_SSOT_performance-attributes.md`
- `docs/module/ssot/05_SSOT_performance-dashboards.md`
- `docs/06_DEV_STANDARDS.md`

Working rule:
- legacy docs are reference only
- this file is the active implementation backlog
- stories will be added step by step from the new product flow
- user-facing product term is `Performance Review`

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

## Story Queue

## PERF-N1 · Settings foundation: performance review definitions and column definitions

**Screen:** `/app/settings/performance`

**Goal:** Build the first settings layer for performance so the business can define:
- which performance reviews exist
- who owns each performance review
- which columns belong to each performance review
- who fills each column
- whether the column is fixed, variable, or computed

**Description**

Add a settings experience where admin users can manage a master table of performance review definitions and a second table of performance review column definitions.

This story is the starting point for the new performance review design.

The performance review definition decides:
- performance review name
- ownership: `hr` or `manager`

Example master records:
- `Contribution` -> `manager`
- `Teamwork` -> `manager`
- `Enhancement` -> `hr`
- `Alignment` -> `manager`
- `Empowerment` -> `manager`

The column definition decides:
- which performance review it belongs to
- column name
- `dataType`: `text | rating | number | date | attachment | computed`
- `filledBy`: `owner | employee | manager | hr | system`
- `type`: `fixed | variable | computed`
- display order

Column data types and scoring meaning:
- `text` -> assessments, comments, expectations -> not scorable
- `rating` -> score input from 1 to 5 -> scorable
- `number` -> hours, counts, numeric values -> scorable
- `date` -> timelines and dates -> not scorable
- `attachment` -> supporting documents/files -> not scorable
- `computed` -> derived from other columns using a supported operation and compatible source columns -> scorable

**Business rules**

1. Performance review ownership controls where templates are created later:
- `manager` owned performance reviews will be created from ESS portal Manager section, for example `/ess/...`
- `hr` owned performance reviews will be created from tenant Work nav, for example `/app/work/performance`

2. `filledBy=owner` with `type=fixed` means:
- values are entered during template preparation
- template cannot move forward until fixed values are completed for each used row

3. `filledBy=employee|manager|hr` with `type=variable` means:
- values are not filled during settings
- they are filled later per assigned employee performance review instance

4. `filledBy=system` with `type=computed` means:
- value is system-derived
- value is never directly editable by a user

5. Column `dataType` controls whether the column is scorable:
- scorable: `rating`, `number`, `computed`
- not scorable: `text`, `date`, `attachment`

6. Computed columns in this story must support:
- operation from a controlled dropdown
- initial supported operations: `sum`, `average`, `min`, `max`, `multiply`
- source column picker filtered to operation-compatible columns
- internal default scope of `per_row`
- per-row examples such as `Score = Weightage * Rating`

7. Scope is not user-configurable in this story.

8. For this first phase, computed columns are numeric-only and must use a numeric result type.

9. Invalid combinations must be rejected server-side.

**Acceptance criteria**

1. `/app/settings/performance` shows a master section for performance review definitions.
2. User can create, edit, and list performance review definitions.
3. Each performance review definition stores `name` and `ownedBy`.
4. `ownedBy` accepts only `hr` or `manager`.
5. A second section allows column definitions to be created for a selected performance review.
6. Each column definition stores `performanceReview`, `columnName`, `dataType`, `filledBy`, `type`, and `displayOrder`.
7. `filledBy` accepts only `owner`, `employee`, `manager`, `hr`, or `system`.
8. `type` accepts only `fixed`, `variable`, or `computed`.
9. `dataType` accepts only `text`, `rating`, `number`, `date`, `attachment`, or `computed`.
10. `rating` input is constrained to `1..5`.
11. `owner + fixed` is allowed.
12. `employee/manager/hr + variable` is allowed.
13. `system + computed` is allowed.
14. Scorable behavior follows data type:
- `rating`, `number`, `computed` are scorable
- `text`, `date`, `attachment` are not scorable
15. Computed columns require operation and source column selection.
16. Computed column operation must be selected from a controlled dropdown, not free text.
17. Initial computed operations for this story are `sum`, `average`, `min`, `max`, and `multiply`.
18. Computed column scope is stored as `per_row` by default and is not exposed in the main form UI.
19. Source columns shown for a computed column must be filtered to operation-compatible columns only.
20. In this story, numeric computed operations may use only compatible numeric source columns such as `rating`, `number`, or compatible numeric computed columns if supported by the implementation design.
21. Row-aggregate behavior such as `down_rows` totals or footer summary calculations is not part of this story and will be handled later when the grid runtime is introduced.
22. Any unsupported combination is rejected with validation error.
23. Performance review definitions and column definitions are tenant-scoped.
24. Cross-tenant access returns `404`.
25. Create and update actions are audited.

**Out of scope**

- template creation
- prepare grid
- employee assignment
- employee performance review instance creation
- workflow execution
- advanced computed scopes like `down_rows` or `across_sheets`
- runtime row-aggregate or footer-total calculations

These will be handled in later stories.

**Implementation notes**

- Keep this story limited to settings foundation only.
- Do not introduce cycle generation in this story.
- Do not design around the legacy performance schema.
- Use this story as the base for later template, prepare, and assign stories.

**Suggested tables**

- `performance_review_definitions`
- `performance_review_definition_columns`
- `performance_review_column_sources`

Final naming can be adjusted during implementation, but the behavior above is the contract.

Computed source column relationships must use explicit foreign key rows.
Do not store source-column relationships as JSON arrays or name-based links.

**Tasks**

- **Design data contract and validation rules — 3h**
  Define final table names, enum values, ownership rules, data types, scorable rules, computed-column config, initial operation dropdown values, source-column compatibility rules, valid `filledBy + type` combinations, audit expectations, and tenant-scope behavior.

- **Prisma schema for performance review definitions and columns — 4h**
  Add the new performance settings foundation tables and enums to Prisma, including tenant scope, ordering fields, timestamps, data type fields, computed operation metadata, internal default scope behavior, scoring flags or derived scoring behavior, and soft-delete support if needed by the project conventions.

- **Performance review definition service layer — 4h**
  Implement list/create/update behavior for performance review definitions with tenant scoping, validation, and audit hooks.

- **Performance review column definition service layer — 5h**
  Implement list/create/update behavior for column definitions tied to a selected performance review, including server-side validation for allowed `filledBy + type` combinations, supported data types, computed-column config, operation whitelist enforcement, source-column compatibility filtering, and scoring constraints.

- **Settings API routes — 3h**
  Add route handlers for performance review definitions and performance review column definitions under `/app/settings/performance` support APIs with tenant/admin authorization and `404` cross-tenant handling.

- **Settings UI for performance review definitions — 4h**
  Build the master table UI for creating, listing, and editing performance review definitions with `name` and `ownedBy`.

- **Settings UI for column definitions — 5h**
  Build the second settings section for selecting a performance review and managing its columns with `columnName`, `dataType`, `filledBy`, `type`, `displayOrder`, and computed-column options where relevant. Computed UI should use an operation dropdown, filter source columns by compatibility, and keep scope hidden from the main form for this phase.

- **Tests — 4h**
  Cover valid/invalid ownership, supported data types, valid/invalid column combinations, scorable rules, computed-column validation, operation whitelist enforcement, source-column compatibility filtering, tenant scoping, cross-tenant `404`, and create/update behavior.

**Estimate:** about 32h

**Test cases**

- create performance review definition with `ownedBy=manager`
- create performance review definition with `ownedBy=hr`
- reject invalid `ownedBy`
- create valid `owner + fixed` column
- create valid `text` column
- create valid `rating` column with 1 to 5 scoring
- create valid `number` column
- create valid `date` column
- create valid `attachment` column
- create valid `employee + variable` column
- create valid `manager + variable` column
- create valid `hr + variable` column
- create valid `system + computed` column
- reject invalid data type
- reject rating definition outside `1..5` contract
- reject computed column without operation
- reject computed column without source column selection
- accept supported operation `sum`
- accept supported operation `multiply`
- store computed scope as internal default `per_row`
- reject unsupported operation value outside dropdown contract
- hide non-compatible source columns for numeric computed operations
- reject non-compatible source column selection server-side
- reject invalid `owner + variable` if not supported
- reject invalid `system + fixed`
- list only current tenant records
- cross-tenant read/update returns `404`

## PERF-N2 · Template create, list, and action entry points

**Screen:** `/app/work/performance` for HR-owned performance reviews and `/ess/...` under the Manager section for manager-owned performance reviews

**Goal:** Let the correct owner create a reusable template from a performance review definition, list created templates with filters, and access the next actions:
- `Prepare`
- `Assign`
- `View Performance Review`

**Description**

After performance review definitions and column definitions exist, the owner should be able to create a template for a selected performance review.

Template creation must respect performance review ownership:
- if `ownedBy=hr`, template is created from `/app/work/performance` in the tenant Work nav
- if `ownedBy=manager`, template is created from `/ess/...` in the ESS portal Manager section

The create form stores:
- `templateName`
- `description`
- `cycleName`
- `cadence`
- `periodStart`
- `periodEnd`

After creation, templates appear in a list view with filters and action buttons.

**Business rules**

1. A template belongs to exactly one performance review definition.
2. Only the owner type allowed by the performance review can create that template.
3. New templates start in `draft` status.
4. Template list must support filtering and quick action access.
5. `Prepare`, `Assign`, and `View Performance Review` are entry points only in this story.
6. Their deeper behaviors will be implemented in later stories.

**Acceptance criteria**

1. Owner can open template create flow for a performance review they are allowed to manage.
2. Template create form includes:
- `templateName`
- `description`
- `cycleName`
- `cadence`
- `periodStart`
- `periodEnd`
3. Template must be linked to one performance review definition.
4. Template is created with `draft` status.
5. Template list is available after create.
6. Template list supports filters for:
- template name
- cycle name
- date range
- cadence
7. Template list columns are:
- Template name
- Description
- Cycle name
- Cadence
- Period start
- Period end
- Action
8. Action column shows:
- `Prepare`
- `Assign`
- `View Performance Review`
9. `Prepare` opens the prepare flow entry for that template.
10. `Assign` opens the assign-to-employee flow entry for that template.
11. `View Performance Review` opens the employee performance review list for that template.
12. Cross-tenant access returns `404`.
13. Create and update actions are audited.
14. Unauthorized owner path is rejected server-side.

**Out of scope**

- prepare grid behavior
- assignment persistence rules
- employee performance review row editing
- workflow completion logic

Those are separate stories.

**Suggested tables**

- `performance_review_templates`

This table should reference:
- `performance_review_definitions`

**Tasks**

- **Design template contract and owner-path rules — 3h**
  Finalize template fields, ownership enforcement, status model, and which nav surfaces can create templates.

- **Prisma schema for templates — 4h**
  Add the template table with tenant scope, performance review reference, cadence, date fields, status, timestamps, and indexes needed for list filters.

- **Template service layer — 5h**
  Implement create/list behavior with owner enforcement, `draft` default status, tenant scoping, and audit hooks.

- **Template list filtering logic — 3h**
  Add filter support for template name, cycle name, cadence, and date range.

- **Template API routes — 3h**
  Add route handlers for create/list behavior, including secure owner validation and cross-tenant `404`.

- **Template create UI — 4h**
  Build the create form with performance review selection and the required metadata fields.

- **Template list UI — 5h**
  Build the list table with filters and the `Prepare`, `Assign`, and `View Performance Review` action buttons.

- **Tests — 4h**
  Cover valid owner create path, invalid owner create path, list filters, draft default status, cross-tenant `404`, and action visibility.

**Estimate:** about 31h

**Test cases**

- HR can create a template for `hr` owned performance review
- manager can create a template for `manager` owned performance review
- HR cannot create manager-owned template if rule forbids it
- manager cannot create HR-owned template
- created template defaults to `draft`
- list returns only current tenant templates
- template name filter works
- cycle name filter works
- cadence filter works
- date range filter works
- action column shows `Prepare`
- action column shows `Assign`
- action column shows `View Performance Review`
- cross-tenant read/update returns `404`

## PERF-N3 · Prepare grid for fixed owner-filled columns

**Screen:** template action `Prepare`

**Goal:** Allow the template owner to prepare a reusable performance review template by filling only the fixed owner columns in a grid before the template can move forward.

**Description**

When the owner clicks `Prepare` from the template list, open a grid screen that shows:
- all columns for the selected performance review definition
- 10 default rows

Editability rules:
- columns with `filledBy=owner` and `type=fixed` are editable
- columns with `type=variable` are disabled
- columns with `type=computed` are disabled

This prepare step is used only for owner-entered reusable template values.
It does not capture employee-specific performance review values.

**Business rules**

1. Grid loads with all configured columns for the selected performance review.
2. Grid loads with 10 default rows.
3. More rows may be added later if needed, but the first version must show 10 rows by default.
4. Only `owner + fixed` cells are editable.
5. Variable and computed cells are visible but disabled.
6. Template cannot move forward until required fixed values are completed for each used row.
7. A row becomes a used row when the owner starts entering any fixed-column value for that row.
8. Validation applies only to used rows.
9. Data validation must follow the column `dataType`.
10. This step stores reusable template preparation values, not employee performance review instance values.

**Acceptance criteria**

1. Clicking `Prepare` opens a grid for the selected template.
2. The grid shows all columns defined for the linked performance review.
3. The grid shows 10 rows by default.
4. `owner + fixed` cells are editable.
5. `employee/manager/hr + variable` cells are disabled.
6. `system + computed` cells are disabled.
7. User can save prepared values without activating the template.
8. Saved data is tied to the template.
9. Validation follows column `dataType`:
- `text` accepts text
- `rating` accepts `1..5`
- `number` accepts numeric input
- `date` accepts valid date
- `attachment` supports configured attachment input behavior
- `computed` cannot be manually edited
10. Template cannot move to the next usable state until required fixed values are complete for all used rows.
11. Incomplete unused rows do not block save.
12. Cross-tenant access returns `404`.
13. Save actions are audited.

**Out of scope**

- assignment to employee
- employee performance review record creation
- workflow stages
- score calculation against employee records

**Suggested tables**

- `performance_review_template_rows`
- `performance_review_template_cells`

These should reference:
- `performance_review_templates`
- `performance_review_definition_columns`

**Tasks**

- **Design prepare-grid persistence contract — 3h**
  Define how rows and prepared cell values are stored, how used rows are detected, and what completion means for this phase.

- **Prisma schema for template rows and cells — 4h**
  Add row/cell persistence for prepared template data with tenant scope, template reference, row ordering, cell values, and timestamps.

- **Prepare grid service layer — 5h**
  Implement load/save behavior for template preparation, editable-cell enforcement, used-row detection, and server-side validation by column type.

- **Prepare completion validation — 3h**
  Add logic that determines whether the template is complete enough to move forward based on fixed-column completion across used rows.

- **Prepare API routes — 3h**
  Add endpoints for loading and saving the prepare grid with tenant scoping, owner checks, and cross-tenant `404`.

- **Prepare grid UI — 7h**
  Build the grid with all columns, 10 default rows, editable fixed cells, disabled variable/computed cells, save interaction, and inline validation display.

- **Tests — 5h**
  Cover editable fixed cells, disabled variable/computed cells, per-type validation, used-row detection, completion gating, and cross-tenant `404`.

**Estimate:** about 30h

**Test cases**

- prepare screen opens for valid template
- grid shows all configured columns
- grid shows 10 default rows
- `owner + fixed` cell is editable
- `employee + variable` cell is disabled
- `manager + variable` cell is disabled
- `hr + variable` cell is disabled
- `system + computed` cell is disabled
- text fixed cell saves correctly
- rating fixed cell rejects value outside `1..5`
- number fixed cell rejects non-numeric input
- date fixed cell rejects invalid date
- computed cell cannot be posted manually
- partially used row with missing required fixed cell blocks completion
- completely unused row does not block completion
- saved values reload correctly
- cross-tenant read/update returns `404`

## PERF-N4 · Assign template to employee

**Screen:** template action `Assign`

**Goal:** Allow the template owner to assign a prepared template to employees so employee-level performance review records can be created and tracked for that template.

**Description**

When the owner clicks `Assign` from the template list, open an employee assignment screen for that template.

The owner should be able to:
- search employees
- select one or more employees
- assign the template
- review existing assigned employees
- unassign employees if needed for future handling rules

This action creates records in a separate table for template-to-employee assignment.

**Business rules**

1. Assignment happens only against a template.
2. One template can be assigned to many employees.
3. One employee can be assigned only once to the same template.
4. Assignments are tenant-scoped.
5. Assignment must validate that the employee belongs to the same tenant.
6. Assignment should validate that the employee is active.
7. Assignment is available only after the template is sufficiently prepared.
8. Owner permissions still follow the performance review ownership rule.
9. This story is about assignment records first.
10. Employee-level performance review creation behavior may happen immediately or in the next related story, but the assignment contract must support the later `View Performance Review` list.

**Acceptance criteria**

1. Clicking `Assign` opens the assignment screen for the selected template.
2. User can search employees by name or employee code.
3. User can assign one employee to the template.
4. User can assign multiple employees to the template.
5. Duplicate assignment for the same `template + employee` is rejected.
6. Inactive employees cannot be assigned.
7. Employees from another tenant cannot be assigned.
8. Existing assignments are shown in the assignment screen.
9. User can remove an assignment.
10. Assignment changes are audited.
11. Cross-tenant access returns `404`.
12. Assignment screen is blocked if the template is not sufficiently prepared.

**Suggested tables**

- `performance_review_template_assignments`

This should reference:
- `performance_review_templates`
- `employees`

**Tasks**

- **Design assignment contract and readiness gate — 3h**
  Define assignment rules, uniqueness rules, active-employee checks, and what prepare-complete state is required before assignment is allowed.

- **Prisma schema for template assignments — 3h**
  Add the template assignment table with tenant scope, template reference, employee reference, uniqueness, timestamps, and indexes for lookup.

- **Assignment service layer — 5h**
  Implement assign/list/unassign behavior with active employee validation, duplicate prevention, tenant scoping, and owner authorization.

- **Assignment readiness validation — 2h**
  Reuse or extend prepare completeness checks so assignment is blocked until the template is ready.

- **Assignment API routes — 3h**
  Add endpoints for listing, creating, and removing assignments with secure tenant and owner checks.

- **Assignment UI — 5h**
  Build the Assign screen with employee search, multi-select or repeated assignment flow, assigned employee list, and remove action.

- **Tests — 4h**
  Cover single assign, multi-assign, duplicate reject, inactive employee reject, cross-tenant `404`, remove assignment, and readiness gate.

**Estimate:** about 25h

**Test cases**

- assign one active employee successfully
- assign multiple active employees successfully
- duplicate assignment is rejected
- inactive employee is rejected
- employee from another tenant is rejected with `404`
- assigned employee list loads correctly
- assignment can be removed
- assignment blocked when template preparation is incomplete
- unauthorized owner path is rejected
- cross-tenant read/update returns `404`

## PERF-N5 · View performance review list and employee performance review records

**Screen:** template action `View Performance Review`

**Goal:** Show the owner a template-specific employee performance review list and provide an entry point into each employee performance review record in editable view mode.

**Description**

When the owner clicks `View Performance Review` from the template list, open a template-level performance review listing page.

The page should show all employee performance review records connected to that template.

The list should help the owner track progress by participant role using simple completion flags such as:
- filled by employee
- filled by manager
- filled by HR

Each row should provide a `View` action that opens the employee performance review form in editable mode for the appropriate role and stage.

**Business rules**

1. `View Performance Review` is template-specific.
2. The list is based on employees assigned to the template.
3. Each assigned employee must have one employee performance review record for that template.
4. The system must support employee-level tracking for:
- employee fill progress
- manager fill progress
- HR fill progress
5. Completion flags are derived from actual saved performance review values, not manually toggled.
6. The list must support filter by employee name and date range.
7. `View` opens the employee-level performance review form.
8. The form opens in editable mode only according to ownership, role, and later workflow rules.
9. Cross-tenant access returns `404`.
10. Owner can only see performance reviews they are allowed to manage.

**Acceptance criteria**

1. Clicking `View Performance Review` opens the performance review list for the selected template.
2. The list supports filters:
- employee name
- date range
3. List columns are:
- employee name
- filled by employee
- filled by manager
- filled by HR
- action
4. Only employees assigned to the template are shown.
5. One employee appears only once per template performance review list.
6. `filled by employee` shows `yes/no` based on employee-entered values.
7. `filled by manager` shows `yes/no` based on manager-entered values.
8. `filled by HR` shows `yes/no` based on HR-entered values.
9. `View` action opens the employee performance review form.
10. The employee performance review record is linked to:
- template
- employee
- performance review definition
11. Cross-tenant access returns `404`.
12. View/open actions are auditable if required by module conventions.

**Suggested tables**

- `employee_performance_reviews`
- `employee_performance_review_rows`
- `employee_performance_review_cells`

These should reference:
- `performance_review_templates`
- `employees`
- `performance_review_definition_columns`

**Tasks**

- **Design employee performance review record contract — 4h**
  Define how one template produces employee-level performance review records, how row/cell data is copied or referenced, and how role completion flags are derived.

- **Prisma schema for employee performance review records — 5h**
  Add employee performance review header/row/cell persistence with tenant scope, template reference, employee reference, row ordering, timestamps, and indexes for list queries.

- **Employee performance review creation/load service layer — 5h**
  Implement record creation or ensure-on-read behavior for employee performance reviews tied to template assignments, plus list queries and completion-flag derivation.

- **Performance review list filtering logic — 3h**
  Add filtering by employee name and date range for the template-specific performance review list.

- **Performance review list and detail API routes — 4h**
  Add endpoints to list employee performance reviews for a template and open one employee performance review record securely with tenant and owner authorization.

- **Performance review list UI — 5h**
  Build the list page with filters, yes/no participant completion columns, and `View` action.

- **Employee performance review form shell — 5h**
  Build the initial per-employee performance review form shell in editable view mode, ready for later stories to apply detailed field editability rules.

- **Tests — 5h**
  Cover assigned-only visibility, one record per employee/template, completion-flag derivation, filters, cross-tenant `404`, and secure form access.

**Estimate:** about 36h

**Test cases**

- `View Performance Review` opens template-specific employee list
- only assigned employees are shown
- one employee appears once per template
- employee name filter works
- date range filter works
- `filled by employee` shows `yes` when employee values exist
- `filled by employee` shows `no` when employee values do not exist
- `filled by manager` shows `yes` when manager values exist
- `filled by manager` shows `no` when manager values do not exist
- `filled by HR` shows `yes` when HR values exist
- `filled by HR` shows `no` when HR values do not exist
- `View` opens the employee performance review form
- cross-tenant list access returns `404`
- cross-tenant performance review form access returns `404`
- unauthorized owner path is rejected

## PERF-N6 · Employee performance review form and role-based fill behavior

**Screen:** employee performance review form opened from `View`

**Goal:** Make the employee performance review form truly usable by enforcing editable behavior based on:
- column definition
- `filledBy`
- `type`
- current actor

This story is where the employee-level performance review becomes the real working form.

**Description**

When an employee performance review record is opened, the form should render all rows and columns from the linked template and allow editing only for the actor who is responsible for a given variable column.

Edit rules should follow the column contract:
- `owner + fixed`
  - visible as prepared template value
  - not editable in employee performance review form
- `employee + variable`
  - editable by employee
- `manager + variable`
  - editable by manager
- `hr + variable`
  - editable by HR
- `system + computed`
  - visible but never editable

This story is about role-based editability and save behavior, not yet the final workflow engine.

**Business rules**

1. The employee performance review form renders from the selected employee performance review record.
2. Fixed values prepared at template level are visible in the employee performance review form.
3. Fixed values are read-only in the employee performance review form.
4. Variable values are editable only by the actor named in `filledBy`.
5. Computed values are always read-only.
6. Role-based editability must be enforced server-side, not only in the UI.
7. Data validation must follow the column `dataType`.
8. Save must preserve values already entered by other participants unless explicitly changed by the correct actor.
9. Cross-tenant access returns `404`.
10. Users must not be able to edit records they are not authorized to access.

**Acceptance criteria**

1. Employee can open their own employee performance review form when allowed by the portal flow.
2. Manager can open assigned employee performance review forms they are allowed to manage.
3. HR can open employee performance review forms they are allowed to manage.
4. The form renders all rows and columns from the linked template.
5. Fixed template values are shown as read-only.
6. Employee variable columns are editable only by employee.
7. Manager variable columns are editable only by manager.
8. HR variable columns are editable only by HR.
9. Computed columns are shown but never editable.
10. Save validates by data type:
- `text` saves text
- `rating` saves only `1..5`
- `number` saves numeric values
- `date` saves valid date values
- `attachment` follows configured attachment input handling
- `computed` rejects manual save
11. Unauthorized edit attempts are rejected server-side.
12. Cross-tenant form access returns `404`.
13. Save actions are audited.

**Suggested tables**

Use the tables introduced in earlier stories:
- `employee_performance_reviews`
- `employee_performance_review_rows`
- `employee_performance_review_cells`

**Tasks**

- **Design role-based cell edit contract — 3h**
  Define exactly how `filledBy`, actor identity, and read-only behavior apply at the cell level in employee performance review records.

- **Performance review form load/save service layer — 6h**
  Implement secure load and save behavior for employee performance review records, including fixed-value rendering, role-based editable checks, and server-side validation.

- **Role authorization and access rules — 4h**
  Add or refine helper logic for employee own-access, manager report-access, and HR access for performance review records.

- **Computed and fixed cell protection — 3h**
  Ensure fixed and computed cells reject manual updates even if a client tries to post them.

- **Performance review form API routes — 3h**
  Add endpoints for secure load/save of employee performance review form data with tenant and actor validation.

- **Employee performance review form UI — 7h**
  Build the editable form with mixed read-only/editable cells, per-role behavior, validation feedback, and save handling.

- **Tests — 5h**
  Cover employee edits, manager edits, HR edits, fixed/computed protection, invalid type saves, unauthorized access, and cross-tenant `404`.

**Estimate:** about 31h

**Test cases**

- employee can edit `employee + variable` cell
- employee cannot edit `manager + variable` cell
- employee cannot edit `hr + variable` cell
- employee cannot edit `owner + fixed` cell
- employee cannot edit `system + computed` cell
- manager can edit `manager + variable` cell
- manager cannot edit `employee + variable` cell unless explicitly allowed later
- HR can edit `hr + variable` cell
- fixed prepared value is visible and read-only
- computed value is visible and read-only
- rating rejects values outside `1..5`
- number rejects non-numeric input
- date rejects invalid value
- computed cell manual post is rejected
- unauthorized actor edit is rejected server-side
- cross-tenant form read/update returns `404`
