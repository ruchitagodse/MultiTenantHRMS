import json
from datetime import date, datetime
from openpyxl import load_workbook

source_path = r"C:\Users\Admin\Downloads\Issue_Tracker.xlsx"
output_path = r"C:\KhizarShaikh\Project\saashrms\scratch\issue_tracker_rows.json"
workbook = load_workbook(source_path, data_only=True, read_only=True)
sheet = workbook["Issue Tracker"]
assignment = {
    10001: ("Work", "Attendance / Corrections & Late Mark Policy"),
    10002: ("WorkSpace", "Work Management / Time Logs"),
    10003: ("WorkSpace", "Work Management / Task Priority"),
    10004: ("Work", "Employee Data / Dashboard"),
    10005: ("Work", "Leave / Regularization"),
    10006: ("Work", "Attendance / Leave Status"),
    10007: ("Work", "Attendance / Absence Reason"),
    10008: ("WorkSpace", "ESS Workspace / Work Management Filters"),
    10009: ("Work", "Leave / Leave Table"),
    10010: ("Work", "Leave / Attendance Interaction"),
    10011: ("Work", "Payroll / LOP Report"),
    10012: ("Work", "Employee Profile / Reports"),
    10013: ("Exit", "Employee Visibility After Exit"),
    10014: ("WorkSpace", "Work Management / Task Categories"),
    10015: ("Work", "Announcements / Dashboard"),
    10016: ("Grow", "Performance Management / CREATE"),
    10017: ("Grow", "CREATE / Payable Amount"),
    10018: ("Invoice & Billing", "HRMS Accounting / Invoice Generation"),
    10019: ("WorkSpace", "Team Activity Logs"),
    10020: ("Settings", "Leave Accrual Settings"),
    10021: ("Hire", "Employee Onboarding"),
    10022: ("Exit", "Service Period End Reminders"),
    10023: ("Work", "Attendance / Payroll LOP Reports"),
    10024: ("WorkSpace", "Projects / Deletion & Recovery"),
    10025: ("New Features", "Integrations / Outlook"),
    10026: ("New Features", "Meetings / Calendar Scheduling"),
    10027: ("Settings", "Assets / Asset Tag Standards"),
    10028: ("WorkSpace", "Work Management / Task Categories"),
    10029: ("WorkSpace", "Work Management / Task Priority"),
    10030: ("WorkSpace", "Work Management / Task Permissions"),
    10031: ("WorkSpace", "Work Management / Time Log Permissions"),
    10032: ("Settings", "Assets / Allocation & Availability"),
    10033: ("WorkSpace", "Work Management / Due Date Reminders"),
    10034: ("Work", "Documents / Employee Acknowledgement"),
    10035: ("WorkSpace", "Manager View / Team Activity"),
    10036: ("WorkSpace", "Manager View / Task Export"),
    10037: ("Work", "Application / iPhone PWA"),
    10038: ("WorkSpace", "WMS / Time Filters"),
    10040: ("WorkSpace", "WMS / Feature Review"),
    10041: ("WorkSpace", "WMS / Task List"),
    10042: ("WorkSpace", "WMS / My Tasks"),
    10043: ("Work", "Attendance / Pending Logout"),
    10044: ("Work", "Attendance / Report Colour Coding"),
    10045: ("Work", "Attendance / Report Dates"),
    10046: ("Work", "Attendance / Calendar Holidays & Events"),
    10047: ("WorkSpace", "WMS / My Tasks"),
    10048: ("WorkSpace", "WMS / My Tasks Filters"),
    10049: ("WorkSpace", "WMS / My Tasks Display"),
    10050: ("WorkSpace", "WMS / Task Notifications"),
    10051: ("WorkSpace", "WMS / Recurring Tasks"),
}

def clean(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, str):
        if value.strip() == "\uFFFD":
            return None
        value = value.replace(" \uFFFD ", " – ").replace("\uFFFD", "’")
        value = value.strip()
        return value or None
    return value


headers = [
    "Record Key", "Issue ID", "Issue / Suggestion / Requirement", "Current Module", "Feature Area",
    "Description", "Dev Status", "Issue Raised Date", "Resolved Date", "Priority Status",
    "Evidence", "Raised By", "Blocker / Dependency", "Dev Remarks", "PMC Comments",
    "Client Remark", "Approved Date", "Final Remarks", "Khizar Remarks", "Assigned To",
    "Due Date", "Impact", "Missing Issue ID?", "Missing Status?", "Missing Raised Date?",
    "Missing Priority?", "Active Owner Missing?", "Active Due Date Missing?",
    "Active Impact Missing?", "Closed Missing Resolved Date?", "Any Data Quality Flag?",
    "Data Quality Notes", "Source Row",
]
active_statuses = {"Open", "Pending", "In Progress", "Review", "Reopened"}
records = []
for source_row, row in enumerate(sheet.iter_rows(values_only=True), start=1):
    if source_row == 1 or not any(value is not None for value in row[:18]):
        continue
    issue_id = row[0]
    destination, area = assignment.get(issue_id, ("Work", "Attendance / Regularization"))
    title = clean(row[3])
    module = clean(row[1])
    if module and module.casefold() == "attandance":
        module = "Attendance"
    if title and title.casefold() == "attandance regularization":
        title = "Attendance regularization"
    description = clean(row[4])
    status = clean(row[5]) or "Unspecified"
    raised_date, resolved_date, approved_date = clean(row[6]), clean(row[7]), clean(row[15])
    priority = clean(row[8]) or "Unspecified"
    if isinstance(priority, str):
        priority = {"high": "High", "medium": "Medium", "low": "Low"}.get(priority.casefold(), priority)
    elif priority == 0:
        priority = "Unspecified"
    if isinstance(status, str):
        status = {"open": "Open", "pending": "Pending", "in progress": "In Progress", "review": "Review", "reopened": "Reopened", "deferred": "Deferred", "closed": "Closed"}.get(status.casefold(), status)
    quality = []
    if issue_id is None:
        quality.append("Missing issue ID")
    if status == "Unspecified":
        quality.append("Status unspecified")
    if raised_date is None:
        quality.append("Missing raised date")
    if priority == "Unspecified":
        quality.append("Priority unspecified")
    if status in active_statuses:
        quality.extend(["Active owner missing", "Active due date missing", "Active impact missing"])
    if status == "Closed" and resolved_date is None:
        quality.append("Closed without resolved date")
    flags = [
        issue_id is None,
        status == "Unspecified",
        raised_date is None,
        priority == "Unspecified",
        status in active_statuses,
        status in active_statuses,
        status in active_statuses,
        status == "Closed" and resolved_date is None,
        bool(quality),
    ]
    record = [
        f"ISSUE-{issue_id}" if issue_id is not None else f"RECORD-MISSING-{source_row}",
        issue_id, title, module, area, description, status, raised_date, resolved_date, priority,
        clean(row[9]), clean(row[10]), clean(row[11]), clean(row[12]), clean(row[13]), clean(row[14]),
        approved_date, clean(row[16]), clean(row[17]), None, None, None,
        *["Yes" if flag else "No" for flag in flags], "; ".join(quality) or None, source_row,
    ]
    records.append({"destination": destination, "values": record})

with open(output_path, "w", encoding="utf-8") as file:
    json.dump({"headers": headers, "records": records}, file, ensure_ascii=False, default=str)
print(json.dumps({"numbered": sum(1 for r in records if isinstance(r["values"][1], int)),
                  "needs_id": sum(1 for r in records if r["values"][1] is None),
                  "by_destination": {name: sum(1 for r in records if r["destination"] == name)
                                     for name in sorted({r["destination"] for r in records})},
                  "json_path": output_path}, ensure_ascii=False))
