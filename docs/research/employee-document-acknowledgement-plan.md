# Employee Document Acknowledgement Implementation Plan

## 1. Objective

Add a simple, version-specific acknowledgement flow for employee documents shared through:

- HR: `/app/employees/[employeeId]` -> `Documents`
- ESS: `/ess/profile?tab=documents`

This feature applies only to employee-specific documents. Tenant-wide HR Policies are outside this scope.

## 2. Agreed First-Release Scope

HR can mark an employee document as requiring acknowledgement.

The linked employee can acknowledge the current document version from the ESS Documents table. The initial acknowledgement interaction contains:

- document title and version
- category
- `View document` action
- a simple confirmation statement
- a confirmation checkbox
- a `Confirm acknowledgement` action

The first release does not require:

- notes
- evidence images
- deadlines or reminders
- typed employee name
- OTP or password confirmation
- questionnaires
- electronic signatures

## 3. Locked Business Rules

### 3.1 ESS visibility

- Only documents with `visible_to_employee = true` can have an actionable acknowledgement requirement.
- HR cannot enable acknowledgement for an internal-only document.
- Turning off ESS visibility removes any pending acknowledgement action from ESS.
- Previously completed acknowledgements remain available in HR history when visibility is turned off.
- Hidden and archived documents cannot be acknowledged.

### 3.2 Employee ownership

- The signed-in employee is resolved through the tenant membership linked to the employee record.
- Employees can acknowledge only documents assigned to their own employee record.
- Cross-tenant and cross-employee acknowledgement attempts must be rejected.

### 3.3 Version-specific acknowledgement

- An acknowledgement applies to one exact document version.
- One acknowledgement covers the complete attachment package for that version.
- Replacing a file or changing the effective attachment package creates a new version.
- Acknowledgements belonging to older versions remain immutable history.
- An older acknowledgement does not satisfy the requirement for a newer version.
- Metadata-only changes do not create a new version or invalidate an acknowledgement.

Metadata-only changes include:

- title
- notes
- category
- display or sort information
- ESS visibility

Version-changing operations include:

- adding an attachment
- removing an attachment
- replacing an attachment
- replacing the complete document file/package

### 3.4 Submission behaviour

- An employee cannot edit or withdraw a completed acknowledgement in the first release.
- Submission must be idempotent.
- Retrying or double-clicking must not create duplicate acknowledgement records.
- The server is the authority for visibility, ownership, version, and acknowledgement-state validation.

## 4. User Experience

### 4.1 HR employee Documents tab

Add an option to the employee document create/edit experience:

`Require employee acknowledgement`

Behaviour:

- The option is enabled only when `Visible to employee` is `Yes`.
- Selecting internal-only automatically disables acknowledgement for the current version.
- If acknowledgement remains required when a new file version is created, the new version begins in `Pending` state.

Show one of these current statuses on each active document:

- `Not required`
- `Pending acknowledgement`
- `Acknowledged` with date and time

The document history should show each version with its acknowledgement requirement and result.

### 4.2 ESS Documents table

Add an `Acknowledgement` column beside the existing `View` action.

| Condition | ESS presentation |
| --- | --- |
| Acknowledgement not required | `Not required` |
| Required for current version and not completed | `Acknowledge` button |
| Current version acknowledged | `Acknowledged` with timestamp |
| Document hidden, archived, or superseded | Not shown as actionable in ESS |

The effective rule for showing the action is:

```text
document is active
+ visible in ESS
+ acknowledgement is required
+ current version is not acknowledged
= show Acknowledge action
```

### 4.3 ESS acknowledgement drawer/modal

Use the existing ESS Asset acknowledgement interaction as a visual reference only. Document acknowledgement must have its own API, authorization, and persistence.

The drawer/modal includes:

1. Document title and version.
2. Category.
3. `View document` action.
4. Confirmation statement.
5. Confirmation checkbox.
6. `Confirm acknowledgement` and `Cancel` actions.

After a successful submission, refresh the ESS profile data and replace the action with the acknowledged status and timestamp.

## 5. Proposed Data Design

### 5.1 Document version identity

Extend employee documents with a stable document-series identity and version number, or introduce equivalent version records.

Minimum version information:

- document series ID
- version number
- tenant ID
- employee ID
- acknowledgement-required flag
- file/attachment snapshot belonging to the version
- created-by membership
- created timestamp
- current/superseded state

Existing document rows must be preserved and treated as Version 1 through a non-destructive backfill.

When the attachment package changes:

1. Preserve the previous version and its attachments.
2. Mark the previous version as superseded/read-only.
3. Create the next version under the same document series.
4. Copy the applicable acknowledgement-required setting.
5. Present the new version to ESS as pending when acknowledgement is required.

### 5.2 Acknowledgement record

Add a version-aware acknowledgement record containing at least:

- ID
- tenant ID
- employee ID
- employee document version ID
- acknowledged-by membership ID
- acknowledgement statement snapshot
- acknowledged timestamp
- created timestamp

Add a unique database constraint preventing more than one acknowledgement for the same employee and document version.

The statement snapshot is stored so history continues to show exactly what the employee confirmed, even if default wording changes later.

### 5.3 Timeline events

Extend the employee-document event vocabulary to support:

- acknowledgement requested
- acknowledgement requirement removed
- document version shared
- document version acknowledged
- acknowledgement superseded by a newer version

Acknowledgement and version records are the source of truth. Timeline events describe the lifecycle and must not be the only persistence for current acknowledgement state.

## 6. Service and API Plan

### 6.1 HR document operations

Update employee-document create/edit services to:

- accept the acknowledgement-required setting
- reject acknowledgement-required when ESS visibility is false
- return current version and acknowledgement status
- distinguish metadata-only changes from attachment-package changes
- create a new version for file/attachment changes
- preserve old versions, attachments, and acknowledgements

### 6.2 ESS document listing

Extend the ESS profile document payload with:

- current version number
- acknowledgement required
- acknowledgement status
- acknowledged timestamp
- acknowledgement timeline entries permitted for the employee

ESS must continue to return only active, employee-visible documents belonging to the signed-in employee.

### 6.3 ESS acknowledgement endpoint

Add a dedicated employee-document acknowledgement endpoint.

Before recording acknowledgement, validate:

- authenticated employee session
- tenant match
- membership-to-employee link
- document ownership
- document is active
- document is visible in ESS
- requested version is current
- acknowledgement is required

If the same version is already acknowledged, return the existing acknowledgement successfully instead of creating another record.

## 7. Delivery Phases

### Phase 1: Persistence and migration

- Add version-aware document fields/records.
- Add acknowledgement persistence.
- Add database uniqueness and tenant/employee indexes.
- Backfill existing employee documents as Version 1.
- Preserve existing document and attachment data.

### Phase 2: Domain services

- Add version-aware create/update behaviour.
- Add acknowledgement-state calculation.
- Add employee acknowledgement service with authorization and idempotency.
- Add version and acknowledgement timeline formatting.

### Phase 3: HR experience

- Add `Require employee acknowledgement` to the employee document form.
- Enforce its dependency on ESS visibility.
- Show current acknowledgement status.
- Show version-specific acknowledgement history.

### Phase 4: ESS experience

- Add the `Acknowledgement` column beside `View`.
- Add pending and completed states.
- Add the simple confirmation drawer/modal.
- Refresh status immediately after acknowledgement.
- Add the employee-visible version timeline.

### Phase 5: Verification

- Run schema generation and type checking.
- Add service tests for authorization, visibility, versioning, and idempotency.
- Add API tests for HR and ESS acknowledgement operations.
- Add UI tests for conditional actions and status refresh.
- Manually verify the full HR-to-ESS workflow with a linked employee account.

## 8. Required Test Matrix

- HR can require acknowledgement for an ESS-visible document.
- HR cannot require acknowledgement for an internal-only document.
- Internal-only documents do not appear in ESS.
- Pending visible documents show `Acknowledge` beside `View`.
- Documents without a requirement show `Not required`.
- Acknowledgement stores the correct tenant, employee, membership, version, statement, and timestamp.
- Double submission creates only one acknowledgement.
- Employees cannot acknowledge another employee's document.
- Cross-tenant acknowledgement is rejected.
- Archived and superseded versions cannot be acknowledged.
- Metadata-only edits preserve the existing version and acknowledgement.
- Adding, removing, or replacing an attachment creates a new version.
- Previous acknowledgements remain readable after a new version is created.
- A new version becomes pending when acknowledgement remains required.
- HR and ESS calculate the same current acknowledgement status.
- ESS timeline does not reveal internal HR-only audit details.

## 9. Explicitly Deferred

- category-level acknowledgement defaults
- acknowledgement deadlines
- reminder notifications
- escalation rules
- notes or evidence requirements
- minimum viewing time
- scroll-to-end validation
- typed-name confirmation
- OTP or password confirmation
- questionnaires
- electronic signatures
- bulk acknowledgement requests or dashboards

These capabilities must extend the version-aware acknowledgement contract without changing or rewriting historical acknowledgement records.

## 10. Completion Criteria

The first release is complete when:

- HR can require acknowledgement for an ESS-visible employee document.
- The linked employee sees `Acknowledge` beside `View` for the current pending version.
- The employee can confirm through the simple drawer/modal.
- HR and ESS immediately show the acknowledged status and timestamp.
- File/attachment changes create a new version and a new pending acknowledgement when required.
- Older acknowledgements remain immutable and visible in the correct timeline.
- Tenant, employee, visibility, archive, and version boundaries are enforced by the server.
- Automated tests cover the locked rules.

