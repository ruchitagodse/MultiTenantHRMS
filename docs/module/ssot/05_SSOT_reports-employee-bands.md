# SSOT - Employee Band Reports
## Status: Implemented

**Owning module:** `employee-bands`  
**Depends On:** `module/ssot/05_SSOT_employee-bands.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_reports.md`

## 1. Purpose
This report surface gives HR/admin users an operational view of how employee bands are being used.

It owns:
- headcount by band
- employee list filtered and grouped by band
- employee band movement history reporting
- read-only report summaries and export-ready JSON for employee-band analytics

It does not own:
- employee-band master create/update/archive operations
- employee-band assignment mutation
- payroll salary-structure ownership
- promotion approval workflow

## 2. v1 Scope
Employee band reporting in the first pass supports:
- current headcount by band
- employee list by selected band
- employee-band assignment status visibility for active and archived bands
- movement history of employee band changes
- date-range filtering for movement history
- department / office / employee-status filters for employee list views
- top summary cards for quick operational counts

Later planned scope:
- salary distribution by band
- promotion trend analytics
- leave / benefit policy comparison by band
- scheduled exports and emailed report deliveries

## 3. Data Ownership

This report is read-only and consumes:
- `employee_bands`
- `employee_band_assignments`
- `employees`
- `departments` (read-only enrichment)
- `offices` (read-only enrichment)
- `job_titles` (read-only enrichment where helpful in employee rows)

Notes:
- `employee_band_assignments` is the source of truth for movement history
- cached `employees.employee_band_id` may be used for fast current-state reads, but must not replace assignment-history logic for movement reporting
- archived bands remain reportable in both current and historical views when referenced by existing employees or history rows

## 4. Interface Contracts

Required behaviors:
- `getEmployeeBandReportSummary(filters, ctx)`
- `getEmployeeBandHeadcountReport(filters, ctx)`
- `listEmployeesByBand(filters, ctx)`
- `listEmployeeBandMovements(filters, ctx)`

Representative filters:
- `bandId`
- `status` (`active` / `archived` / `all`)
- `departmentId`
- `officeId`
- `employeeStatus`
- `fromDate`
- `toDate`
- `search`

Required tenant API surfaces:
- `GET /api/tenant/reports/employee-bands/summary`
- `GET /api/tenant/reports/employee-bands/headcount`
- `GET /api/tenant/reports/employee-bands/employees`
- `GET /api/tenant/reports/employee-bands/movements`

Required tenant admin UI surface:
- `/app/reports/employee-bands`

## 4A. UI Surface Placement

Use a dedicated reporting page for employee-band analytics. This page is read-only and must stay separate from settings ownership.

Recommended navigation placement:
- tenant shell group `Work` or `Reports`
- menu item label `Employee Band Reports` or `Band Reports`

The page should expose these tabs:
- `Headcount`
- `Employees`
- `Movement History`

### UI design reference
Use the provided screenshot as a layout and visual-structure reference only, not as a finance-domain contract.

Expected page composition:
- a large hero card at the top with eyebrow, page title, and short subtitle
- a horizontal tab strip directly below the hero
- a row of compact summary KPI cards below the tabs
- a main white report card containing the active table/report body

Recommended employee-band page copy direction:
- eyebrow: `WORK` or `REPORTS`
- title: `Employee Band Reports`
- subtitle: `Track headcount, current assignments, and movement across employee bands.`

### Headcount tab
Should show:
- total active bands
- total employees currently assigned to a band
- optionally unassigned employees count
- table or cards with one row per band:
  - band code
  - band name
  - grade code / grade name when available
  - minimum / maximum experience guidance when available
  - current employee count
  - active / archived status
  - action to drill into employees

### Employees tab
Should show:
- filter controls
- employee list grouped or filtered by band
- row fields:
  - employee name
  - employee code
  - band
  - department
  - office
  - job title
  - employee status

### Movement History tab
Should show:
- date-range filters
- historical rows from `employee_band_assignments`
- row fields:
  - employee name
  - previous/current band context as available
  - effective-from date
  - effective-to date
  - reason
  - changed-by reference if available

## 5. Business Rules
- all report results are tenant-scoped
- current headcount must count employees by current active assignment state, not by stale free-text values
- movement history must be derived from assignment lineage, not inferred only from the cached employee field
- archived bands remain visible in report outputs when they have current or historical references
- employee rows without a band may be shown as `Unassigned` when the report filter includes all employees
- date-range filtering applies only to movement-history events, not to current headcount snapshots unless explicitly documented
- report endpoints are read-only and must not mutate assignments, employees, or settings
- tenant admins can access these reports in v1

## 6. Failure Cases
- cross-tenant report access -> not found
- invalid date range (`fromDate > toDate`) -> validation error
- unknown band / department / office filter -> not found or empty result per endpoint contract
- unauthorized report access -> forbidden

## 7. Audit Requirements
Audit events required for:
- report export trigger, if export is implemented later

Routine page reads do not require heavy audit logging unless platform-wide reporting access policy says otherwise.

## 8. Tests Required
- tenant admin can load employee-band summary metrics
- headcount by band returns correct counts from current assignment state
- archived bands still appear when they have assigned or historical employees
- employee list can be filtered by band
- movement history returns effective-dated assignment rows in expected order
- invalid date range is rejected
- cross-tenant report access is rejected

## 9. SSOT Rule
Employee-band reports must remain read-only analytics built on top of employee-band master data and assignment lineage. Current headcount views may use cached employee-band state for performance, but movement history and reporting correctness must always reconcile to `employee_band_assignments` as the authoritative timeline.
