import json
from collections import Counter
from openpyxl import load_workbook

path = r"C:\Users\Admin\Downloads\Issue_Tracker.xlsx"
book = load_workbook(path, data_only=True, read_only=True)
out = []
for sheet in book.worksheets:
    rows = sheet.iter_rows(values_only=True)
    header = next(rows, ())
    headers = [str(v).strip() if v is not None else "" for v in header]
    if sheet.title == "Dashboard":
        continue
    nonempty = [list(row) for row in rows if any(v is not None for v in row)]
    records = []
    for row in nonempty:
        vals = {headers[i]: row[i] for i in range(min(len(headers), len(row))) if headers[i]}
        issue_id = vals.get("ISSUE ID")
        raised = vals.get("ISSUE / Suggestion / Requirement RAISED")
        desc = vals.get("ISSUE / Suggestion / Requirement Description")
        # Ignore dropdown option blocks and metadata-only rows; retain issue-like rows.
        if issue_id is not None or raised is not None or desc is not None:
            records.append({
                "id": str(issue_id) if issue_id is not None else None,
                "module": vals.get("MODULE") or vals.get("ISSUE TYPE"),
                "title": str(raised)[:140] if raised is not None else None,
                "status": vals.get("DEV STAUS") or vals.get("DEV STATUS"),
                "priority": vals.get("Priority Status"),
                "description": str(desc)[:220] if desc is not None else None,
            })
    out.append({
        "sheet": sheet.title,
        "populated_rows": len(nonempty),
        "issue_records": len(records),
        "headers": headers[:22],
        "status_counts": dict(Counter(str(r["status"]) for r in records if r["status"])),
        "records": records[:80],
    })
print(json.dumps(out, ensure_ascii=False, default=str))
