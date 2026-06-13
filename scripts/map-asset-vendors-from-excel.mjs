import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const usage = `
Usage:
  node --env-file=.env scripts/map-asset-vendors-from-excel.mjs --tenant-id TENANT_ID --file PATH [--sheet NAME] [--report PATH] [--dry-run]
  node --env-file=.env scripts/map-asset-vendors-from-excel.mjs --tenant-id TENANT_ID --file PATH [--sheet NAME] [--report PATH] --apply

Options:
  --tenant-id    Tenant id to target (required)
  --file         Source .xlsx, .csv, or .tsv file path (required)
  --sheet        Worksheet name for .xlsx files only. Defaults to the first sheet in the workbook
  --report       JSON report path. Default: data/asset-vendor-mapping.<tenant>.json
  --python       Python executable override. Default: python
  --dry-run      Validate and report only (default)
  --apply        Create missing vendors and update matching assets
  --help         Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    mode: 'dry-run',
    tenantId: '',
    filePath: '',
    sheetName: '',
    reportPath: '',
    pythonPath: process.env.PYTHON_EXECUTABLE || 'python'
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }
    if (current === '--apply') {
      parsed.mode = 'apply';
      continue;
    }
    if (current === '--dry-run') {
      parsed.mode = 'dry-run';
      continue;
    }
    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--file') {
      parsed.filePath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--sheet') {
      parsed.sheetName = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--report') {
      parsed.reportPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--python') {
      parsed.pythonPath = argv[index + 1] ?? 'python';
      index += 1;
      continue;
    }
  }

  return parsed;
};

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeNullable = (value) => {
  const normalized = normalizeWhitespace(value);
  if (!normalized) {
    return null;
  }
  if (/^(na|n\/a|null|undefined|nil|-)$/i.test(normalized)) {
    return null;
  }
  return normalized;
};

const normalizeKey = (value) => normalizeWhitespace(value).toLowerCase();

const normalizeTag = (value) => {
  const normalized = normalizeNullable(value);
  return normalized ? normalized.toUpperCase() : null;
};

const parseDelimitedText = (text, delimiter) => {
  const rows = [];
  let current = '';
  let inQuotes = false;
  let row = [];

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === delimiter && !inQuotes) {
      row.push(current);
      current = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        index += 1;
      }
      row.push(current);
      if (row.some((value) => normalizeWhitespace(value).length > 0)) {
        rows.push(row);
      }
      row = [];
      current = '';
      continue;
    }

    current += char;
  }

  row.push(current);
  if (row.some((value) => normalizeWhitespace(value).length > 0)) {
    rows.push(row);
  }

  return rows;
};

const rowsToObjects = (rows) => {
  const header = rows[0] ?? [];
  const body = rows.slice(1);
  return body.map((row) => {
    const record = {};
    header.forEach((key, index) => {
      if (key === undefined || key === null) {
        return;
      }
      record[normalizeWhitespace(String(key))] = row[index] ?? '';
    });
    return record;
  });
};

const readDelimitedRows = async (filePath) => {
  const rawText = await fs.readFile(filePath, 'utf8');
  const text = rawText.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiterCounts = [
    { delimiter: ',', count: (firstLine.match(/,/g) ?? []).length },
    { delimiter: '\t', count: (firstLine.match(/\t/g) ?? []).length },
    { delimiter: ';', count: (firstLine.match(/;/g) ?? []).length }
  ].sort((a, b) => b.count - a.count);
  const delimiter = delimiterCounts[0]?.count > 0 ? delimiterCounts[0].delimiter : ',';
  const rows = parseDelimitedText(text, delimiter);
  return { sheetName: path.basename(filePath), rows: rowsToObjects(rows) };
};

const readWorkbookRows = ({ pythonPath, filePath, sheetName }) => {
  const pythonCode = `
import json
import re
import sys
import zipfile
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
    return raw

def parse_sheet_rows(zf: zipfile.ZipFile, sheet_path: str, shared: list[str]) -> list[dict[str, object]]:
    root = ET.fromstring(zf.read(sheet_path))
    rows = root.findall("m:sheetData/m:row", NS_MAIN)
    if not rows:
        return []

    max_col_idx = 0
    for row in rows:
        for cell in row.findall("m:c", NS_MAIN):
            ref = cell.attrib.get("r", "")
            max_col_idx = max(max_col_idx, col_to_index(ref))
    col_count = max_col_idx + 1

    header = [None] * col_count
    first = rows[0]
    for cell in first.findall("m:c", NS_MAIN):
        ref = cell.attrib.get("r", "")
        idx = col_to_index(ref)
        if 0 <= idx < col_count:
            header[idx] = extract_cell_value(cell, shared)

    body: list[dict[str, object]] = []
    for row in rows[1:]:
        values = [None] * col_count
        for cell in row.findall("m:c", NS_MAIN):
            ref = cell.attrib.get("r", "")
            idx = col_to_index(ref)
            if 0 <= idx < col_count:
                values[idx] = extract_cell_value(cell, shared)

        record = {}
        has_value = False
        for index, key in enumerate(header):
            if key is None:
              continue
            value = values[index] if index < len(values) else None
            if value not in (None, ""):
                has_value = True
            record[str(key).strip()] = value

        if has_value:
            body.append(record)

    return body

file_path = sys.argv[1]
requested_sheet = sys.argv[2] if len(sys.argv) > 2 else ""

with zipfile.ZipFile(file_path, "r") as zf:
    shared = parse_shared_strings(zf)
    sheets = parse_workbook_sheets(zf)
    if not sheets:
        raise SystemExit("Workbook has no sheets")
    sheet = sheets[0]
    if requested_sheet:
        for candidate in sheets:
            if candidate["name"] == requested_sheet:
                sheet = candidate
                break
        else:
            raise SystemExit(f'Sheet not found: {requested_sheet}')
    rows = parse_sheet_rows(zf, sheet["path"], shared)
    print(json.dumps({"sheetName": sheet["name"], "rows": rows}, ensure_ascii=False))
`;

  const result = spawnSync(
    pythonPath,
    ['-c', pythonCode, filePath, sheetName ?? ''],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 * 40 }
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'Failed to read workbook');
  }

  return JSON.parse(result.stdout);
};

const pickFirst = (row, aliases) => {
  const normalizedEntries = new Map(
    Object.entries(row).map(([key, value]) => [normalizeKey(key), value])
  );

  for (const alias of aliases) {
    const value = normalizedEntries.get(normalizeKey(alias));
    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
};

const buildImportRows = (rows) => {
  const issues = [];
  const records = [];
  const seenTags = new Map();

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const assetTag = normalizeTag(
      pickFirst(rawRow, ['Asset Tag', 'assetTag', 'Asset Code', 'Code'])
    );
    const vendorName = normalizeNullable(
      pickFirst(rawRow, ['Vendor / Owner', 'Vendor/Owner', 'Vendor', 'vendorName', 'Owner'])
    );
    const assetName = normalizeNullable(
      pickFirst(rawRow, ['Asset', 'Asset Description', 'assetName'])
    );
    const category = normalizeNullable(
      pickFirst(rawRow, ['Category', 'Asset type', 'assetCategory'])
    );
    const serialNumber = normalizeNullable(
      pickFirst(rawRow, ['Serial', 'Serial number', 'serialNumber'])
    );

    if (!assetTag) {
      issues.push({ rowNumber, field: 'Asset Tag', message: 'Missing asset tag' });
      return;
    }

    const tagKey = assetTag.toLowerCase();
    const existingRows = seenTags.get(tagKey) ?? [];
    existingRows.push(rowNumber);
    seenTags.set(tagKey, existingRows);

    records.push({
      rowNumber,
      assetTag,
      vendorName,
      assetName,
      category,
      serialNumber,
      rawRow
    });
  });

  for (const [tagKey, rowNumbers] of seenTags.entries()) {
    if (rowNumbers.length > 1) {
      for (const rowNumber of rowNumbers) {
        issues.push({
          rowNumber,
          field: 'Asset Tag',
          message: `Duplicate asset tag in source file (${tagKey})`
        });
      }
    }
  }

  return { records, issues };
};

const writeReport = async (reportPath, payload) => {
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, JSON.stringify(payload, null, 2));
};

const args = parseArgs(process.argv.slice(2));
if (!args.tenantId || !args.filePath) {
  console.error('Missing required arguments: --tenant-id and --file');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const filePath = path.resolve(args.filePath);
  const reportPath = path.resolve(
    args.reportPath || path.join('data', `asset-vendor-mapping.${args.tenantId}.json`)
  );
  const isDelimitedFile = /\.(csv|tsv)$/i.test(filePath);
  const workbook = isDelimitedFile
    ? await readDelimitedRows(filePath)
    : readWorkbookRows({
        pythonPath: args.pythonPath,
        filePath,
        sheetName: args.sheetName
      });
  const { records, issues } = buildImportRows(workbook.rows);

  const vendorNameMap = new Map();
  const vendorNameVariants = [];
  for (const row of records) {
    if (!row.vendorName) {
      continue;
    }
    const key = normalizeKey(row.vendorName);
    const existing = vendorNameMap.get(key);
    if (!existing) {
      vendorNameMap.set(key, row.vendorName);
      continue;
    }
    if (existing !== row.vendorName) {
      vendorNameVariants.push({
        normalizedKey: key,
        canonicalName: existing,
        variantName: row.vendorName
      });
    }
  }
  const vendorNames = [...vendorNameMap.values()];
  const assetTags = [...new Set(records.map((row) => row.assetTag).filter(Boolean))];

  const tenant = await prisma.tenant.findUnique({
    where: { id: args.tenantId },
    select: { id: true, name: true, slug: true }
  });
  if (!tenant) {
    throw new Error(`Tenant not found: ${args.tenantId}`);
  }

  const existingVendors = await prisma.vendor.findMany({
    where: { tenantId: args.tenantId },
    select: {
      id: true,
      vendorName: true,
      vendorCode: true,
      isActive: true,
      archivedAt: true
    },
    orderBy: { vendorName: 'asc' }
  });

  const vendorMap = new Map();
  const vendorConflicts = [];
  for (const vendor of existingVendors) {
    const key = normalizeKey(vendor.vendorName);
    if (!key) {
      continue;
    }
    const bucket = vendorMap.get(key) ?? [];
    bucket.push(vendor);
    vendorMap.set(key, bucket);
  }

  const missingVendors = [];
  for (const vendorName of vendorNames) {
    const key = normalizeKey(vendorName);
    const matches = vendorMap.get(key) ?? [];
    if (matches.length === 0) {
      missingVendors.push(vendorName);
      continue;
    }
    if (matches.length > 1) {
      vendorConflicts.push({
        vendorName,
        matches: matches.map((match) => ({
          id: match.id,
          vendorName: match.vendorName,
          vendorCode: match.vendorCode
        }))
      });
    }
  }

  const existingAssets = await prisma.asset.findMany({
    where: {
      tenantId: args.tenantId,
      assetTag: {
        not: null
      }
    },
    select: {
      id: true,
      assetTag: true,
      vendorId: true
    }
  });

  const assetMap = new Map();
  const assetConflicts = [];
  for (const asset of existingAssets) {
    const key = normalizeKey(asset.assetTag);
    if (!key) {
      continue;
    }
    const bucket = assetMap.get(key) ?? [];
    bucket.push(asset);
    assetMap.set(key, bucket);
  }

  for (const [key, matches] of assetMap.entries()) {
    if (matches.length > 1) {
      assetConflicts.push({
        assetTag: key,
        matches: matches.map((match) => ({
          id: match.id,
          assetTag: match.assetTag,
          vendorId: match.vendorId
        }))
      });
    }
  }

  const rowsToApply = [];
  const rowsSkipped = [];

  for (const row of records) {
    if (!row.vendorName) {
      rowsSkipped.push({
        rowNumber: row.rowNumber,
        assetTag: row.assetTag,
        reason: 'blank_vendor_name'
      });
      continue;
    }

    const assetMatches = assetMap.get(normalizeKey(row.assetTag)) ?? [];
    if (assetMatches.length === 0) {
      rowsSkipped.push({
        rowNumber: row.rowNumber,
        assetTag: row.assetTag,
        reason: 'asset_not_found'
      });
      continue;
    }

    if (assetMatches.length > 1) {
      rowsSkipped.push({
        rowNumber: row.rowNumber,
        assetTag: row.assetTag,
        reason: 'ambiguous_asset_tag'
      });
      continue;
    }

    const vendorMatches = vendorMap.get(normalizeKey(row.vendorName)) ?? [];
    if (vendorMatches.length > 1) {
      rowsSkipped.push({
        rowNumber: row.rowNumber,
        assetTag: row.assetTag,
        reason: 'ambiguous_vendor_name'
      });
      continue;
    }

    rowsToApply.push({
      rowNumber: row.rowNumber,
      assetId: assetMatches[0].id,
      assetTag: assetMatches[0].assetTag,
      vendorId: vendorMatches[0]?.id ?? null,
      vendorName: vendorMatches[0]?.vendorName ?? row.vendorName,
      vendorSourceName: row.vendorName,
      willCreateVendor: vendorMatches.length === 0,
      previousVendorId: assetMatches[0].vendorId
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    mode: args.mode,
    tenant,
    sourceFile: filePath,
    sheetName: workbook.sheetName,
    summary: {
      sourceRows: records.length,
      vendorNamesFound: vendorNames.length,
      vendorNameVariants: vendorNameVariants.length,
      missingVendors: missingVendors.length,
      assetsMatched: rowsToApply.length,
      rowsSkipped: rowsSkipped.length,
      rowIssues: issues.length,
      vendorConflicts: vendorConflicts.length,
      assetConflicts: assetConflicts.length
    },
    missingVendors,
    vendorNameVariants,
    vendorConflicts,
    assetConflicts,
    issues,
    skippedRows: rowsSkipped,
    plannedUpdates: rowsToApply
  };

  if (args.mode === 'dry-run') {
    await writeReport(reportPath, report);
    console.log(
      JSON.stringify(
        {
          reportPath,
          ...report.summary
        },
        null,
        2
      )
    );
    process.exit(0);
  }

  if (issues.length > 0 || vendorConflicts.length > 0 || assetConflicts.length > 0) {
    await writeReport(reportPath, report);
    throw new Error(`Resolve report issues before apply. Report written to ${reportPath}`);
  }

  const nextVendorMap = new Map(vendorMap);
  for (const vendorName of missingVendors) {
    const created = await prisma.vendor.create({
      data: {
        tenantId: args.tenantId,
        vendorName
      },
      select: {
        id: true,
        vendorName: true,
        vendorCode: true
      }
    });
    const key = normalizeKey(created.vendorName);
    const bucket = nextVendorMap.get(key) ?? [];
    bucket.push(created);
    nextVendorMap.set(key, bucket);
  }

  let updatedCount = 0;
  const updatedRows = [];
  for (const row of rowsToApply) {
    const nextVendor = (nextVendorMap.get(normalizeKey(row.vendorName)) ?? [])[0];
    if (!nextVendor) {
      continue;
    }

    const result = await prisma.asset.updateMany({
      where: {
        id: row.assetId,
        tenantId: args.tenantId
      },
      data: {
        vendorId: nextVendor.id
      }
    });

    if (result.count > 0) {
      updatedCount += result.count;
      updatedRows.push({
        ...row,
        appliedVendorId: nextVendor.id
      });
    }
  }

  const appliedReport = {
    ...report,
    mode: 'apply',
    appliedAt: new Date().toISOString(),
    summary: {
      ...report.summary,
      vendorsCreated: missingVendors.length,
      assetsUpdated: updatedCount
    },
    updatedRows
  };

  await writeReport(reportPath, appliedReport);
  console.log(
    JSON.stringify(
      {
        reportPath,
        vendorsCreated: missingVendors.length,
        assetsUpdated: updatedCount,
        skippedRows: rowsSkipped.length
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown vendor mapping error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
