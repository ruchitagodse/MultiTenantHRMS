# Exit Module Review Findings

**Module reviewed:** Tenant-side Exit Module  
**Review date:** 18 August 2026  
**Review approach:** The written requirements, application behaviour, stored test data, and available tests were checked. No application code or database data was changed.

## Overall conclusion

The Exit module can complete the main employee-exit process, and most form information is being saved in the correct place.

However, several important problems remain. The most serious problems are cancellation not reversing completed exit actions, inconsistent exit-reason values changing system behaviour, incomplete settlement calculations, an evidence display error that can crash the page, and a difficult user experience with weak action feedback and an unreliable multi-document upload process.

The module should be treated as **partially ready** and the urgent findings below should be corrected before production use.

## Findings

### 1. The same exit reason can be entered in different ways

**Priority:** High

The system allows the exit reason to be typed as normal text. Because some rules expect an exact spelling in lowercase, values such as `resignation`, `Resignation`, and `RESIGNATION` may be treated differently.

**Example:** If a user selects or enters `Resignation` with a capital letter, the system may not require the exit interview even though it should.

**Business impact:** Required steps may be skipped, and the wrong exit documents may be prepared.

**Recommended action:** Provide a fixed list of approved exit reasons and make every part of the system use the same value.

### 2. Cancelling an exit does not undo completed exit actions

**Priority:** Urgent

An exit can be cancelled because the employee is being retained, but actions already completed for that exit are not reversed.

**Example:** DeveloperTwo Test is marked as retained and active, but the account is still disabled, clearance is still completed, settlement is still paid, and ten exit documents remain issued.

**Business impact:** An employee who continues working may be unable to access the system and may still have records showing that the exit was completed.

**Recommended action:** Either prevent cancellation after final actions are completed or introduce an approved rollback process that restores access and handles settlement and documents correctly.

### 3. Cancelled exits can still appear as active or overdue

**Priority:** High

The dashboard treats almost every case that is not completed as active. This can include cancelled cases.

**Example:** A cancelled exit with a past last-working date may still be shown in the overdue list.

**Business impact:** Management reports and dashboard counts can be misleading.

**Recommended action:** Exclude cancelled and retained cases from active, overdue, and escalated exit counts.

### 4. Document names and types are not properly controlled

**Priority:** High

The document type can be saved as open text instead of being selected from a controlled list.

**Example:** A user could save `resignation_leter` with a spelling mistake or attach a termination letter to a resignation case.

**Business impact:** Documents may be missing from checks, shown under the wrong category, or issued for the wrong type of exit.

**Recommended action:** Allow only approved document types that are valid for the selected exit reason.

### 5. Mandatory-document policy confirmed; tenant enforcement remains

**Priority:** High

The reviewed tenant previously had every exit-document requirement marked optional. The final policy below supersedes that configuration and must be enforced in tenant settings and validation.

**Example:** DeveloperOne Test was completed without a single exit document being issued.

**Business impact:** Employees may complete the exit process without receiving required paperwork such as a relieving letter or settlement statement.

**Resolution:** Every document applicable to the selected exit reason is required by default. A tenant administrator may mark an individual document optional only where the company’s documented exit policy approves that exception. A tenant policy must not make every applicable document optional for an exit reason.

### 6. Exit documents can be permanently deleted

**Priority:** High

Storing exit files directly in the Exit module is an intentional design decision and is not considered a problem. The separate concern is that the system provides an option to permanently delete a document record.

**Example:** An issued relieving letter could be removed completely instead of being archived.

**Business impact:** The company may lose proof of what was issued to an employee and when it was issued.

**Recommended action:** Confirm the company’s document-retention policy. If historical records must be preserved, replace permanent deletion with archive or controlled removal with an audit history.

### 7. Final settlement does not use all required information

**Priority:** High

The settlement mainly uses the latest payroll totals. It does not fully collect information from attendance, leave, and asset recovery. When payroll information is missing, the system may use zero instead of stopping the process.

**Example:** The cost of an unreturned laptop may not be included in the employee’s recovery amount.

**Business impact:** The employee may be paid too much or too little, and the error may not be noticed before approval.

**Recommended action:** Collect settlement values from payroll, attendance, leave, and asset owners, and stop settlement preparation when required information is unavailable.

### 8. Approval and payment are treated as one status

**Priority:** Medium

The settlement first becomes approved and later changes to paid. The system does not separately keep an approval status and a payment status.

**Example:** After payment, reports show only `paid`; they cannot clearly show that the settlement was approved first and paid later.

**Business impact:** Approval and payment reporting is less clear, and audit checks become harder.

**Recommended action:** Keep approval and payment as two separate statuses with their own dates and responsible users.

### 9. Overall clearance can remain completed after an item changes

**Priority:** High

After clearance is completed, changing or blocking one of its individual items does not automatically reopen the overall clearance.

**Example:** HR system access could be changed to pending after overall clearance is complete, while the main clearance still says completed.

**Business impact:** The application can show that clearance is complete when an important task is still unfinished.

**Recommended action:** Recheck and update the overall clearance whenever a mandatory clearance item changes.

### 10. Blocking a clearance item is not fully recorded in history

**Priority:** Medium

When a clearance item is blocked, the reason is saved, but the action is not properly added to the audit history.

**Example:** A laptop dispute may be visible on the clearance form, but the history may not clearly show who blocked it and when.

**Business impact:** Disputes and delays are harder to investigate.

**Recommended action:** Record the user, date, time, and reason every time a clearance item is blocked or unblocked.

### 11. Uploaded clearance evidence can crash the page

**Priority:** Urgent

New evidence files are saved correctly, but one screen still tries to read them using the older data format.

**Example:** Ten verified evidence records contain valid file links, but the screen looks for the link in an empty location and shows: `Cannot read properties of null (reading 'fileUrl')`.

**Business impact:** Users may be unable to open or continue working on the clearance screen even though the uploaded evidence exists.

**Recommended action:** Make every screen and service return evidence in one consistent format and safely handle older records.

### 12. Generated letters can mention the wrong exit reason

**Priority:** Medium

Some generated letters use resignation wording even when the employee’s actual exit reason is different.

**Example:** An experience letter for a terminated employee may say that the employee left because of resignation.

**Business impact:** An official company document may contain incorrect and potentially sensitive information.

**Recommended action:** Use separate approved wording for resignation, termination, absconding, and other exit reasons.

### 13. Some category fields still allow inconsistent values

**Priority:** Medium

Several fields that should use controlled choices are stored as normal text. The current screens limit some choices, but other imports or future integrations could still save inconsistent values.

**Example:** Two users or integrations could record the same payment method using `bank`, `bank transfer`, and `Bank Transfer`.

**Business impact:** Reports can split one category into several incorrect groups.

**Recommended action:** Use controlled lists for all important categories and validate values before saving them.

### 14. Drawer-based workflow accepted

**Priority:** Low

Earlier written requirements described separate pages for clearance, settlement, and documents. The accepted design keeps these functions in stage-specific side drawers from the Exit Cases workspace.

**Example:** The expected separate clearance workspace does not exist, although clearance can still be managed from the exit case.

**Resolution:** The SSOT now records the drawer-based workflow as the approved product design. Separate full-page stage workspaces are not required.


### 15. Automated testing is not sufficient

**Priority:** High

Only a small number of automated tests cover the Exit module, and the review also found many code-quality warnings in Exit-related files.

**Example:** There is no automated test proving that cancelling an exit restores employee access or that both old and new evidence records open safely.

**Business impact:** A future change can break an important exit process without being detected before release.

**Recommended action:** Add tests for the complete lifecycle, cancellation, clearance, settlement, documents, dashboard counts, access removal, and audit history.

## End-user experience findings

### 16. Action feedback is inconsistent and often far from the clicked button

**Priority:** High

Some actions show a loading message or disable a button, but this behaviour is not consistent across the full process. Success and error messages can also appear away from the place where the user clicked.

**Example:** A user clicks a button inside a long drawer and does not see an immediate message beside that button. The user may click again because it is unclear whether the first click worked.

**Business impact:** Users can repeat actions, create accidental updates, or believe the application has stopped working.

**Recommended action:** Every action button should immediately show a spinner or `Working...` label, remain disabled while processing, and show success or error feedback beside the same button or form section.

### 17. The exit process does not feel like one guided flow

**Priority:** High

The process contains several stages, but the user is not guided through them using a clear step-by-step screen. Users must understand what to open, what to complete, and where to go next.

**Example:** After completing one stage, the user may return to the case list and search for the next available button instead of being taken directly to the next required stage.

**Business impact:** Training takes longer, important steps can be missed, and completing one employee exit requires unnecessary effort.

**Recommended action:** Introduce a visible stepper such as **1. Exit details → 2. Retention → 3. Clearance → 4. Settlement → 5. Documents → 6. Complete**, with completed, current, and blocked stages clearly shown.

### 18. Too much work is placed inside a side drawer

**Priority:** Medium

Clearance, settlement, documents, and case details are handled inside side drawers. These activities contain large forms and many records, so the available space feels restricted and the user can lose context.

**Example:** A user may need to review many clearance items or documents inside a narrow drawer while repeatedly scrolling up and down.

**Business impact:** The process feels crowded, static, and harder to understand, especially on smaller screens.

**Recommended action:** Use full-page workspaces for the major stages. Drawers should be limited to short forms, quick previews, or confirmation actions.

### 19. Dates are checked for presence, but not for logical order

**Priority:** High

The system checks whether some date fields contain a date, but it does not fully check whether the dates make sense together.

**Example:** A proposed last working day may be entered before the resignation date, or an exit interview date may be entered after an impossible stage of the process without a clear warning.

**Business impact:** Incorrect dates can affect notice calculations, overdue reporting, payroll, settlement, and official letters.

**Recommended action:** Add clear date rules and field-level messages. For example, the last working day must not be earlier than the resignation date, and completion dates must follow the relevant activity dates.

### 20. Uploading more than one selected document is unreliable

**Priority:** Urgent

Each document has its own file selector and Upload button. After one document is uploaded, the document section reloads. This rebuilds the file fields and removes the other files that the user had already selected but not yet uploaded.

**Example:** A user selects files for Document 1 and Document 2. The user uploads Document 1, the drawer reloads, and the selected file for Document 2 disappears. The user must select Document 2 again.

**Business impact:** Uploading several documents becomes repetitive, slow, and confusing. Users may assume all selected files were uploaded when some were actually discarded.

**Recommended action:** Keep all selected files in a visible upload queue and provide one **Upload selected documents** button. Upload progress and success or failure should be shown separately for every file without reloading the whole drawer.

### 21. The main frontend is not divided into manageable components

**Priority:** High

The entire Exit module is not literally stored in one file, but most of the main tenant-facing workflow is concentrated in one frontend file containing about 1,179 lines. This file controls the case list, drawers, clearance sections, evidence uploads, buttons, and many workflow actions.

**Example:** A developer changing the access-clearance screen must work inside the same large file that also controls assets, departments, workflow drawers, case actions, and evidence handling.

**Business impact:** Changes become slower and riskier because an update made for one stage can accidentally affect another stage. The large file is also difficult to test, review, debug, and improve.

**Recommended action:** Divide the frontend by business stage, for example: **Exit Case List**, **Exit Details**, **Retention**, **Clearance**, **Settlement**, **Documents**, and **Completion**. Shared buttons, feedback messages, upload controls, and step navigation should also be reusable components.

## SSOT findings

The SSOT is the approved written description of how the Exit module is expected to work. The review found both situations: in some areas the **code is behind the SSOT**, while in other areas the **SSOT is behind an intentional code change**.

### Direct contradictions between the SSOT and the code

These are not simply missing features. In these areas, the SSOT and the current implementation describe or enforce two different behaviours.

#### 1. Exit-document storage ownership

**Accepted design:** Exit owns its document records, metadata, archive history, and case linkage. Files are stored through the approved platform storage provider.

**Code does:** The Exit module stores and owns its own file information following an intentional migration.

**Conclusion:** Accepted implementation. The SSOT has been updated to describe Exit-owned document storage.

#### 2. Document deletion and record preservation

**SSOT says:** Exit records must be preserved and must not be permanently deleted.

**Code does:** A public Exit API action can permanently delete an exit-document record.

**Conclusion:** This is a real policy contradiction. Either permanent deletion must be removed from the code or the SSOT and company retention policy must explicitly approve it.

#### 3. Separate workspaces versus side drawers

**Accepted design:** Exit Cases is the primary workspace, with case details, clearance, settlement, and documents handled in stage-specific side drawers.

**Code does:** Most of these activities are opened inside side drawers from the Exit Cases screen.

**Conclusion:** Accepted implementation. The SSOT has been updated to describe the drawer-based workflow.

#### 4. Settlement approval and payment

**SSOT says:** Approval and payment should be separate states that can be tracked independently.

**Code does:** One status changes from approved to paid, so the approved state is replaced after payment.

**Conclusion:** The code is behind the SSOT and should keep approval and payment as separate information.

#### 5. Settlement information sources

**SSOT says:** Final settlement should use information from payroll, attendance, leave, assets, and other recoveries.

**Code does:** The calculation mainly reads the latest payroll totals and can use zero when payroll information is missing.

**Conclusion:** The code is behind the SSOT and does not yet provide the complete settlement calculation described in the requirements.

#### 6. Required document rules versus tenant configuration

**Accepted policy:** All documents applicable to the selected exit reason are required by default. Only individually approved tenant-policy exceptions may be optional, and no policy may make every applicable document optional.

**Current configuration does:** Every exit-document requirement for the reviewed tenant is optional, allowing an exit to complete with no documents.

**Conclusion:** The policy is now formally confirmed in the SSOT. Tenant configuration and validation must enforce it.

### Code is behind the SSOT

#### 1. Exit reasons are not controlled

The SSOT expects consistent exit categories, but the system still allows free-text values. This means spelling and capitalisation can change the workflow.

#### 2. Approval and payment are not maintained separately

The SSOT expects settlement approval and payment to be separately visible. The current system replaces the approved status with paid.

#### 3. Settlement does not use every required source

The SSOT expects settlement to consider payroll, attendance, leave, assets, and recoveries. The current calculation mainly depends on payroll and can use zero when information is unavailable.

#### 4. Clearance history and overall status are incomplete

The SSOT expects a reliable, auditable clearance process. Blocking an item is not fully recorded in history, and changing an item after completion does not automatically reopen the overall clearance.

#### 5. Permanent document deletion conflicts with record preservation

The SSOT expects exit records to remain traceable. The current system still provides an action that can permanently delete an exit-document record instead of only archiving it.

#### 6. Expected quality and test coverage are not present

The SSOT describes important lifecycle and tenant-safety behaviour, but the available automated tests do not cover the complete workflow, cancellation rollback, evidence compatibility, settlement sources, and audit behaviour.

### SSOT is behind the accepted implementation

#### 1. Exit-document storage was intentionally changed

The SSOT now records the accepted Exit-owned document design.

#### 2. The screen structure is different

The SSOT now records the accepted Exit Cases and side-drawer workflow.

### SSOT areas that match the implementation

- Company and agency assets are treated as mandatory, while client assets are informational.
- Internal case notes have a valid place and are created through the **Add note** action.
- The main exit information, clearance information, settlement information, and exit-document information are generally stored in their intended areas.

### Overall SSOT conclusion

The SSOT and code are **partially aligned**. The code is behind the SSOT on workflow control, settlement, audit history, record retention, and testing. The SSOT is behind the code on the intentionally migrated Exit-owned document design and possibly on the accepted screen structure.

Before final approval, each difference should be formally decided as either:

1. **Change the code to follow the SSOT**, or
2. **Approve the implementation and update the SSOT**.

## What was verified as working or intentional

- Most form information is stored in the correct area of the database.
- Exit documents owning their own file information is an intentional change made through migration; it is not listed as a defect.
- Company and agency assets are correctly treated as mandatory, while client assets are informational.
- The internal-notes table is used by the **Internal note > Add note** action. It remains empty when no one uses that action.
- DeveloperThree Test completed the full process with consistent final information.
- The active evidence-upload process only attaches evidence; it does not itself disable access or complete the clearance item.

## Recommended order of correction

### Fix first

1. Prevent or correctly reverse late exit cancellation.
2. Fix the clearance-evidence page crash.
3. Use one controlled list for exit reasons.
4. Fix multi-document upload so a refresh does not discard remaining selections.
5. Add immediate loading, success, and error feedback beside every action.

### Fix next

6. Add logical validation between all exit dates.
7. Create a clear guided workflow for the complete exit process.
8. Correct dashboard counting for cancelled cases.
9. Validate document types and required-document settings.
10. Complete settlement-source integration.
11. Recalculate clearance when an item changes.
12. Confirm document-retention and deletion rules.

### Improve after the main risks are resolved

13. Move major workflow stages from drawers to suitable full-page workspaces.
14. Split the large Exit frontend file into components based on each workflow stage.
15. Separate approval and payment statuses.
16. Correct generated letter wording.
17. Improve audit history and controlled category values.
18. Formally resolve every SSOT difference and update either the code or the SSOT.
19. Add full automated test coverage.

## Final assessment

The Exit module has a usable basic workflow, but it is **not fully production-ready** because some problems can leave an active employee disabled, produce an incorrect settlement or document, misreport cancelled exits, crash the clearance screen, or make routine actions difficult and unreliable for end users.

The three urgent items should be resolved and retested before production approval.
