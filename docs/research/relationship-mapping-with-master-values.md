# Relationship Mapping With Master Values

This document lists tenant settings and master-data modules whose records are reused by downstream modules at runtime.

It focuses on:

- which master records feed other modules
- whether the relation is ID-based or value-based
- how the runtime join/match happens
- what example row flow looks like

## 1. Master Summary

| Master Name | Relation To Other Module |
| --- | --- |
| Tenant Settings | Branding, onboarding, attendance timezone, leave timezone, reporting timezone |
| Leave Policy Settings | Leave rules, leave balance, leave import |
| Leave Master (`LeaveType`) | Leave request creation, leave import, leave balance reporting |
| Departments | Employees, holidays, work schedules, announcements, scrum planning |
| Offices | Employees, work-schedule fallback, leave evaluation, announcement audiences |
| Job Titles | Employee setup, announcement audiences, job-title counts/reporting |
| Work Schedules | Attendance, leave day evaluation, employee schedule resolution |
| Holidays | Attendance, leave evaluation, scrum capacity/holiday checks |
| Email Templates | Onboarding email, notification email flows, asset lifecycle email flows |
| Employee Document Categories | Employee document records |
| Asset Category Master | Asset master, governed asset-tag generation |
| Vendor Master | Asset master, inventory, maintenance, AMC, rental vendor links |
| Asset Master | Employee asset allocation, asset space allocation, maintenance events, rental/AMC contracts, disposal, ESS asset visibility |

## 2. Section-Wise Mapping

### 2.1 Tenant Settings

**Master table**

- `TenantSettings`

**Used by**

- `tenant-settings`
- `attendance`
- `leave`
- `reports`
- tenant app layout branding

**How relation works**

- direct relation by `tenant_settings.tenant_id = tenants.id`
- runtime reads settings by `tenantId`
- if settings row is missing, service falls back to defaults

**Join / match style**

- ID-based
- safe

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:519)
- Effective settings resolution: [src/modules/tenant-settings/tenant-settings.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/tenant-settings/tenant-settings.service.ts:118)
- Leave timezone usage: [src/modules/leave/leave.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/leave/leave.service.ts:644)

**Working clause**

- `where: { tenantId }`
- fallback like `tenant.settings?.defaultTimezone ?? DEFAULT_TIMEZONE`

**Example**

- Tenant `cmp_1`
- `tenant_settings.tenant_id = cmp_1`
- leave module reads `defaultTimezone = Asia/Calcutta`
- all leave date evaluation uses that tenant timezone

### 2.2 Leave Policy Settings

**Master table**

- `LeavePolicySettings`

**Used by**

- `leave`
- `leave-balance`
- `leave-import`

**How relation works**

- direct relation by `tenantId`
- runtime reads one tenant policy and applies it to all employee leave calculations

**Join / match style**

- ID-based
- safe

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2182)
- Policy read in leave flow: [src/modules/leave/leave.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/leave/leave.service.ts:659)
- Policy read in import: [src/modules/leave-import/leave-import.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/leave-import/leave-import.service.ts:765)

**Working clause**

- `findUnique({ where: { tenantId } })`

**Example**

- Tenant policy says `excludeHolidays = true`
- employee submits leave
- leave engine reads policy first
- leave days are counted using that policy

### 2.3 Leave Master

**Master table**

- `LeaveType`

**Used by**

- `leave`
- `leave-import`
- `leave-balance`

**How relation works**

- leave master records are created in settings
- leave request rows now store `leaveTypeId`
- legacy `leaveRequest.leaveType` text is still kept for backward compatibility
- runtime resolves selected leave against active leave master and saves both the master ID and legacy text
- usage and import flows now prefer `leaveTypeId` and fall back to text only for older rows

**Join / match style**

- mixed during transition
- primary path is ID-based
- safe after backfill, with fallback logic still present for legacy compatibility

**Where it happens**

- Leave request relation: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma)
- Runtime save flow: [src/modules/leave/leave.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/leave/leave.service.ts)
- Import flow: [src/modules/leave-import/leave-import.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/leave-import/leave-import.service.ts)
- Backfill script: [backfill-leave-request-leave-type-id.mjs](C:/KhizarShaikh/Project/saashrms/scripts/backfill-leave-request-leave-type-id.mjs)

**Working clause**

- save:
  `leaveTypeId: leaveType.id`
- compatibility text:
  `leaveType: leaveType.name`
- usage/read side:
  prefer `leaveTypeId`, fall back to text only for old rows

**Example**

- Master row: `code = CL`, `name = Casual Leave`
- employee submits `CL`
- runtime maps `CL` to master record
- saved leave request stores `leaveTypeId = <master-id>` and also keeps `leaveType = "Casual Leave"`

### 2.4 Departments

**Master table**

- `Department`

**Used by**

- `employees`
- `holidays`
- `work-schedules`
- `announcements`
- `scrum-task-management`

**How relation works**

- employee stores `departmentId`
- holiday may store `departmentId`
- work-schedule assignment may store `assigneeType = department` and `assigneeId = department.id`

**Join / match style**

- ID-based
- mostly safe

**Where it happens**

- Employee relation: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:687)
- Holiday relation: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2408)
- Schedule layer usage: [src/modules/work-schedules/work-schedule-assignment.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/work-schedules/work-schedule-assignment.service.ts:650)

**Working clause**

- `where: { id: departmentId, tenantId }`
- schedule layer:
  `assigneeType: 'department', assigneeId: employee.departmentId`

**Example**

- Department master row: `Engineering`, id `dep_1`
- employee row stores `departmentId = dep_1`
- holiday row stores `departmentId = dep_1`
- schedule engine checks department assignment using `dep_1`

### 2.5 Offices

**Master table**

- `Office`

**Used by**

- `employees`
- `work-schedules`
- `attendance`
- `leave`
- `announcements`

**How relation works**

- office audience records safely store `officeId`
- employee records now store `officeId`
- legacy `employee.office` text is still kept for backward compatibility
- runtime now prefers `officeId` and falls back to office name only for legacy rows

**Join / match style**

- mixed
- primary path is ID-based
- employee side was value-based and risky before migration
- audience side is ID-based

**Where it happens**

- Office relation: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma)
- Employee save flow: [src/modules/employees/employee-management.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/employees/employee-management.service.ts)
- Backfill script: [backfill-employee-office-id.mjs](C:/KhizarShaikh/Project/saashrms/scripts/backfill-employee-office-id.mjs)
- Announcement audience expansion: [src/modules/announcements/announcement.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/announcements/announcement.service.ts)

**Working clause**

- save:
  `officeId: office?.id ?? null`
- compatibility text:
  `office: office?.name ?? null`
- read side:
  prefer `officeId`, fall back to `office` text only where legacy rows still exist

**Example**

- Office master row: `Mumbai`, id `off_1`
- employee row now stores `officeId = off_1`
- legacy text may still contain `office = "Mumbai"` during transition
- rename drift risk is removed for migrated rows because business logic can use the ID

### 2.6 Job Titles

**Master table**

- `JobTitle`

**Used by**

- `employees`
- `announcements`
- job-title counts/reporting

**How relation works**

- employee records now store `jobTitleId`
- legacy `designation` text is still kept for backward compatibility
- runtime resolves designation from active job-title master at save time and saves both the ID and legacy text
- reader flows now prefer `jobTitleId` and fall back to designation text only for old rows

**Join / match style**

- mixed
- primary path is ID-based
- employee side was value-based and risky before migration

**Where it happens**

- Job title relation: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma)
- Employee save flow: [src/modules/employees/employee-management.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/employees/employee-management.service.ts)
- Announcement audience expansion: [src/modules/announcements/announcement.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/announcements/announcement.service.ts)
- Job-title counting and rename sync: [src/modules/job-titles/job-title.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/job-titles/job-title.service.ts)
- Backfill script: [backfill-employee-job-title-id.mjs](C:/KhizarShaikh/Project/saashrms/scripts/backfill-employee-job-title-id.mjs)

**Working clause**

- save:
  `jobTitleId: jobTitle?.id ?? null`
- compatibility text:
  `designation: jobTitle?.title ?? null`
- read side:
  prefer `jobTitleId`, fall back to `designation` text only for legacy rows

**Example**

- Job title master row: `Software Engineer`, id `jt_1`
- employee now stores `jobTitleId = jt_1`
- legacy text may still keep `designation = "Software Engineer"`
- announcement audience can use `jobTitleId = jt_1` directly, so rename drift is removed for migrated rows

### 2.7 Work Schedules

**Master tables**

- `WorkSchedule`
- `WorkScheduleAssignment`

**Used by**

- `attendance`
- `leave`
- employee schedule resolution

**How relation works**

- schedule is master template
- assignment table links a schedule to employee, department, office, or tenant
- runtime does layered fallback resolution

**Join / match style**

- assignment table is ID-based
- runtime resolution is rule-based fallback

**Where it happens**

- Master: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2317)
- Assignment: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2373)
- Runtime employee schedule resolver: [src/modules/work-schedules/work-schedule-assignment.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/work-schedules/work-schedule-assignment.service.ts:603)

**Working clause**

- layer order:
  `employee -> department -> office -> tenant`
- assignment lookup:
  `where: { tenantId, assigneeType, assigneeId, effectiveFrom <= targetDate, effectiveTo >= targetDate | null }`

**Example**

- Employee has no direct schedule
- Department has one active schedule assignment
- runtime checks employee layer, misses
- checks department layer, finds schedule
- attendance uses that department schedule

### 2.8 Holidays

**Master table**

- `Holiday`

**Used by**

- `attendance`
- `leave`
- `scrum-task-management`

**How relation works**

- holiday rows can be tenant-wide or department-specific
- runtime first checks department holiday
- if not found, it checks tenant holiday

**Join / match style**

- ID-based on `departmentId`
- runtime precedence logic

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2397)
- Runtime resolver: [src/modules/holidays/holiday.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/holidays/holiday.service.ts:423)

**Working clause**

- first:
  `where: { tenantId, departmentId, scope: 'department', holidayDate: { gte: start, lt: end } }`
- fallback:
  `where: { tenantId, departmentId: null, scope: 'tenant', holidayDate: { gte: start, lt: end } }`

**Example**

- `Engineering` has a department holiday on `2026-08-15`
- tenant also has a general holiday on `2026-08-15`
- engineering employee gets department holiday first

### 2.9 Email Templates

**Master table**

- `EmailTemplate`

**Used by**

- `email`
- `notifications`
- onboarding mail flow

**How relation works**

- template is resolved by tenant, category, and variant
- used at runtime when email is sent

**Join / match style**

- value-based enum lookup
- controlled and relatively safe

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2237)
- Template resolver: [src/modules/email-templates/email-template.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/email-templates/email-template.service.ts:259)
- Email send path: [src/modules/email/emailjs-runtime.ts](C:/KhizarShaikh/Project/saashrms/src/modules/email/emailjs-runtime.ts:99)

**Working clause**

- `where: { tenantId, category, variant: variant ?? null }`

**Example**

- category `asset_management`
- variant `allocated`
- notification flow resolves that template and sends the email

### 2.10 Employee Document Categories

**Master table**

- `EmployeeDocumentCategory`

**Used by**

- `EmployeeDocument`

**How relation works**

- document row stores `categoryId`
- service validates category before create/update

**Join / match style**

- ID-based
- safe

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1453)
- Document relation: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1490)
- Category resolver: [src/modules/employees/employee-documents.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/employees/employee-documents.service.ts:124)

**Working clause**

- `where: { id: categoryId, tenantId }`

**Example**

- Category master: `Offer Letter`
- employee document create uses `categoryId`
- document row keeps that category ID safely

### 2.11 Asset Category Master

**Master table**

- `AssetCategory`

**Used by**

- `asset-management`
- generated asset identifier flow

**How relation works**

- asset stores `assetCategoryId`
- category also drives asset-tag generation template and counters

**Join / match style**

- ID-based
- safe

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1568)
- Category resolution: [src/modules/asset-categories/asset-category.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/asset-categories/asset-category.service.ts:426)
- Asset usage: [src/modules/asset-management/asset-management.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/asset-management/asset-management.service.ts:3237)

**Working clause**

- `where: { id: categoryId, tenantId }`

**Example**

- Category: `Laptop`, code `LAP`
- asset create picks category ID
- asset tag is generated from category template like `UJB/LAP/0001`

### 2.12 Vendor Master

**Master table**

- `Vendor`

**Used by**

- `asset-management`
- `inventory-management`
- maintenance/rental/AMC vendor links

**How relation works**

- asset and inventory rows store vendor IDs
- services validate vendor by `tenantId + vendorId`

**Join / match style**

- mostly ID-based
- safe for normal flows

**Where it happens**

- Schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1668)
- Vendor usage in asset management: [src/modules/asset-management/asset-management.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/asset-management/asset-management.service.ts:373)
- Vendor usage in inventory: [src/modules/inventory-management/inventory-management.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/inventory-management/inventory-management.service.ts:525)

**Working clause**

- `where: { id: vendorId, tenantId }`

**Example**

- Vendor master row: `Dell`, id `ven_1`
- asset row stores `vendorId = ven_1`
- asset detail later joins back to vendor safely by ID

### 2.13 Asset Master

**Master table**

- `Asset`

**Relevant upstream masters present or not**

- Present: `AssetCategory`
- Present: `Vendor`
- Present: `Employee`
- Present: `AssetSpace`

**Used by**

- `employee asset allocation`
- `asset space allocation`
- `asset maintenance`
- `asset rental contracts`
- `asset AMC contracts`
- `asset disposal`
- `asset event history`
- ESS asset views

**How relation works**

- asset master is the parent/source record for downstream asset lifecycle tables
- asset itself also depends on other masters like category and vendor
- when an asset is assigned to an employee, the system creates an allocation row linked to both `assetId` and `employeeId`

**Join / match style**

- ID-based
- safe for main lifecycle links

**Where it happens**

- Asset schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1594)
- Employee allocation schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1831)
- Space allocation schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:2021)
- Maintenance schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1910)
- Disposal schema: [prisma/schema.prisma](C:/KhizarShaikh/Project/saashrms/prisma/schema.prisma:1958)
- Asset management module: [src/modules/asset-management/asset-management.service.ts](C:/KhizarShaikh/Project/saashrms/src/modules/asset-management/asset-management.service.ts:3313)

**Working clause**

- asset to category:
  `asset.assetCategoryId = asset_category.id`
- asset to vendor:
  `asset.vendorId = vendor.id`
- asset to employee allocation:
  `employee_asset_allocations.assetId = asset.id`
- employee allocation to employee:
  `employee_asset_allocations.employeeId = employee.id`

**Important meaning**

- `Asset Category Master` and `Vendor Master` are setup masters used by `Asset Master`
- `Asset Master` then becomes the operational parent/master for assignment and lifecycle records
- so yes, asset master should be included if the report covers parent records that are reused by child tables

**Example**

- Category master row: `Laptop`, id `cat_1`
- Vendor master row: `Dell`, id `ven_1`
- Asset master row: `Dell Latitude 5440`, id `ast_1`, `assetCategoryId = cat_1`, `vendorId = ven_1`
- Employee row: `Rahul`, id `emp_1`
- Allocation row created:
  `employeeAssetAllocation.assetId = ast_1`
  `employeeAssetAllocation.employeeId = emp_1`
- Result: the asset is appointed/allocated to that employee through an ID-based relation

## 3. Quick Risk Summary

**Mostly safe ID-based masters**

- Tenant Settings
- Leave Policy Settings
- Departments
- Work Schedules and Assignments
- Holidays
- Employee Document Categories
- Asset Category Master
- Vendor Master
- Asset Master

**Partly or fully value-based masters**

- Legacy compatibility only:
  `Leave Master`
- Legacy compatibility only:
  `Offices`
- Legacy compatibility only:
  `Job Titles`

These were the main rename-drift risks. After the recent migrations, the primary runtime path is ID-based, and the remaining text usage exists only as transitional fallback compatibility.
