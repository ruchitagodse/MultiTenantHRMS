from __future__ import annotations

import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

NS_MAIN = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
NS_REL = {"r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
NS_PKG_REL = {"p": "http://schemas.openxmlformats.org/package/2006/relationships"}


def col_to_index(ref: str) -> int:
    letters = "".join(ch for ch in ref if ch.isalpha()).upper()
    value = 0
    for ch in letters:
        value = value * 26 + (ord(ch) - ord("A") + 1)
    return max(value - 1, 0)


def parse_shared_strings(zf: zipfile.ZipFile) -> list[str]:
    path = "xl/sharedStrings.xml"
    if path not in zf.namelist():
        return []

    root = ET.fromstring(zf.read(path))
    strings: list[str] = []
    for si in root.findall("m:si", NS_MAIN):
        text_parts = [t.text or "" for t in si.findall(".//m:t", NS_MAIN)]
        strings.append("".join(text_parts))
    return strings


def parse_workbook_sheets(zf: zipfile.ZipFile) -> list[dict[str, str]]:
    workbook_root = ET.fromstring(zf.read("xl/workbook.xml"))
    rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))

    rid_to_target: dict[str, str] = {}
    for rel in rels_root.findall("p:Relationship", NS_PKG_REL):
        rid = rel.attrib.get("Id")
        target = rel.attrib.get("Target")
        if rid and target:
            rid_to_target[rid] = target

    sheets: list[dict[str, str]] = []
    for sheet in workbook_root.findall("m:sheets/m:sheet", NS_MAIN):
        name = sheet.attrib.get("name", "Sheet")
        rid = sheet.attrib.get(f"{{{NS_REL['r']}}}id")
        if not rid:
            continue
        target = rid_to_target.get(rid, "")
        if not target:
            continue
        sheet_path = target if target.startswith("xl/") else f"xl/{target}"
        sheet_path = re.sub(r"^/+", "", sheet_path)
        sheets.append({"name": name, "path": sheet_path})
    return sheets


def extract_cell_value(cell: ET.Element, shared: list[str]) -> object:
    cell_type = cell.attrib.get("t")

    if cell_type == "inlineStr":
        text_node = cell.find("m:is/m:t", NS_MAIN)
        return text_node.text if text_node is not None else ""

    value_node = cell.find("m:v", NS_MAIN)
    if value_node is None:
        return None

    raw = value_node.text or ""
    if cell_type == "s":
        try:
            return shared[int(raw)]
        except Exception:
            return raw
    if cell_type == "b":
        return raw == "1"

    # Leave numerics/dates as-is; we do not resolve style-based date formatting here.
    return raw


def parse_sheet_preview(
    zf: zipfile.ZipFile, sheet_path: str, shared: list[str], sample_rows: int = 5
) -> dict[str, object]:
    root = ET.fromstring(zf.read(sheet_path))
    rows = root.findall("m:sheetData/m:row", NS_MAIN)

    max_col_idx = 0
    max_row = 0
    for row in rows:
        row_num = int(row.attrib.get("r", "0") or "0")
        max_row = max(max_row, row_num)
        for cell in row.findall("m:c", NS_MAIN):
            ref = cell.attrib.get("r", "")
            max_col_idx = max(max_col_idx, col_to_index(ref))

    col_count = max_col_idx + 1 if rows else 0

    header = [None] * col_count
    if rows:
        first = rows[0]
        for cell in first.findall("m:c", NS_MAIN):
            ref = cell.attrib.get("r", "")
            idx = col_to_index(ref)
            if 0 <= idx < col_count:
                header[idx] = extract_cell_value(cell, shared)

    body_samples: list[list[object]] = []
    target_last = 1 + sample_rows
    for row in rows[1:]:
        row_num = int(row.attrib.get("r", "0") or "0")
        if row_num > target_last:
            break
        values = [None] * col_count
        for cell in row.findall("m:c", NS_MAIN):
            ref = cell.attrib.get("r", "")
            idx = col_to_index(ref)
            if 0 <= idx < col_count:
                values[idx] = extract_cell_value(cell, shared)
        body_samples.append(values)

    return {
        "rows": max_row,
        "cols": col_count,
        "headers": header,
        "sample_rows": body_samples,
    }


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: profile_xlsx.py <path-to-xlsx>", file=sys.stderr)
        return 2

    path = Path(sys.argv[1])
    if not path.exists():
        print(f"File not found: {path}", file=sys.stderr)
        return 2

    with zipfile.ZipFile(path, "r") as zf:
        shared = parse_shared_strings(zf)
        sheets = parse_workbook_sheets(zf)

        output = {
            "file": str(path),
            "sheet_count": len(sheets),
            "sheets": [],
        }

        for sheet in sheets:
            preview = parse_sheet_preview(zf, sheet["path"], shared)
            output["sheets"].append(
                {
                    "name": sheet["name"],
                    **preview,
                }
            )

    print(json.dumps(output, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
