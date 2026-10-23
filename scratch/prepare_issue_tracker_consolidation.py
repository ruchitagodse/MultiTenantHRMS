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

headers = [
    "Issue ID", "Issue / Suggestion / Requirement", "Current Module", "Feature Area",
    "Description", "Dev Status", "Issue Raised Date", "Resolved Date", "Priority Status",
    "Evidence", "Raised By", "Blocker / Dependency", "Dev Remarks", "PMC Comments",
    "Client Remark", "Approved Date", "Final Remarks", "Khizar Remarks", "Source Row",
]
records = []
for source_row, row in enumerate(sheet.iter_rows(values_only=True), start=1):
    if source_row == 1 or not any(value is not None for value in row[:18]):
        continue
    issue_id = row[0]
    destination, area = assignment.get(issue_id, ("Work", "Attendance / Regularization (ID required)"))
    record = [
        issue_id if issue_id is not None else "Needs ID",
        row[3], row[1], area, row[4], row[5], row[6], row[7], row[8], row[9],
        row[10], row[11], row[12], row[13], row[14], row[15], row[16], row[17], source_row,
    ]
    records.append({"destination": destination, "values": record})

with open(output_path, "w", encoding="utf-8") as file:
    json.dump({"headers": headers, "records": records}, file, ensure_ascii=False, default=str)
print(json.dumps({"numbered": sum(1 for r in records if isinstance(r["values"][0], int)),
                  "needs_id": sum(1 for r in records if r["values"][0] == "Needs ID"),
                  "by_destination": {name: sum(1 for r in records if r["destination"] == name)
                                     for name in sorted({r["destination"] for r in records})},
                  "json_path": output_path}, ensure_ascii=False))
