import json
from collections import Counter
from openpyxl import load_workbook

path = r"C:\KhizarShaikh\Project\saashrms\outputs\consolidated-issue-tracker\Consolidated_Issue_Tracker.xlsx"
book = load_workbook(path, data_only=True, read_only=True)
fields = ["Issue ID", "Issue / Suggestion / Requirement", "Current Module", "Feature Area", "Description", "Dev Status", "Issue Raised Date", "Resolved Date", "Priority Status", "Evidence", "Raised By", "Blocker / Dependency", "Dev Remarks", "PMC Comments", "Client Remark", "Approved Date", "Final Remarks", "Khizar Remarks"]
summary = {"sheets": {}, "records": 0, "filled_by_field": {field: 0 for field in fields}, "status": Counter(), "priority": Counter()}
for sheet in book.worksheets:
    rows = [row for row in sheet.iter_rows(min_row=2, values_only=True) if any(value is not None for value in row)]
    summary["sheets"][sheet.title] = len(rows)
    summary["records"] += len(rows)
    for index, field in enumerate(fields):
        summary["filled_by_field"][field] += sum(1 for row in rows if row[index] not in (None, ""))
    summary["status"].update(str(row[5]) if row[5] not in (None, "") else "(blank)" for row in rows)
    summary["priority"].update(str(row[8]) if row[8] not in (None, "") else "(blank)" for row in rows)
summary["status"] = dict(summary["status"])
summary["priority"] = dict(summary["priority"])
print(json.dumps(summary, ensure_ascii=False))
