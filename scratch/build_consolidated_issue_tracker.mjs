import fs from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const input = JSON.parse(await fs.readFile("scratch/issue_tracker_rows.json", "utf8"));
const outputDir = "outputs/consolidated-issue-tracker";
const outputPath = `${outputDir}/Consolidated_Issue_Tracker.xlsx`;
const workbook = Workbook.create();
const tabs = [
  ["Hire", "#2563EB", "HireIssues"],
  ["Work", "#0F766E", "WorkIssues"],
  ["WorkSpace", "#7C3AED", "WorkspaceIssues"],
  ["Grow", "#16A34A", "GrowIssues"],
  ["Exit", "#EA580C", "ExitIssues"],
  ["Settings", "#64748B", "SettingsIssues"],
  ["Invoice & Billing", "#0891B2", "InvoiceBillingIssues"],
  ["New Features", "#9333EA", "NewFeaturesIssues"],
];

const groups = new Map(tabs.map(([name]) => [name, []]));
for (const record of input.records) groups.get(record.destination).push(record.values);

const widths = [13, 39, 22, 38, 64, 16, 18, 18, 16, 38, 24, 34, 30, 30, 30, 18, 30, 30, 12];
const colNames = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S"];
const tabColors = new Map(tabs.map(([name, color]) => [name, color]));

function dateValue(value) {
  if (typeof value !== "string") return value;
  if (value.includes("\uFFFD") || value.trim() === "") return null;
  let match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) return new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])));
  return value;
}

for (const [index, [name, , tableName]] of tabs.entries()) {
  const sheet = workbook.worksheets.add(name);
  const rows = groups.get(name).map((row) => row.map((value, col) => [6, 7, 15].includes(col) ? dateValue(value) : value));
  const matrix = [input.headers, ...rows];
  sheet.getRange(`A1:S${matrix.length}`).values = matrix;
  sheet.tabColor = tabColors.get(name);
  sheet.showGridLines = false;
  sheet.freezePanes.freezeRows(1);
  sheet.getRange("A1:S1").format.fill = "#17324D";
  sheet.getRange("A1:S1").format.font = { bold: true, color: "#FFFFFF", size: 10 };
  sheet.getRange(`A1:S${matrix.length}`).format.verticalAlignment = "top";
  sheet.getRange(`A2:S${matrix.length}`).format.wrapText = true;
  for (let column = 0; column < widths.length; column++) {
    sheet.getRange(`${colNames[column]}:${colNames[column]}`).format.columnWidth = widths[column];
  }
  if (rows.length) {
    const table = sheet.tables.add(`A1:S${matrix.length}`, true, tableName);
    table.style = "TableStyleMedium2";
    table.showFilterButton = true;
    sheet.getRange(`G2:H${matrix.length}`).setNumberFormat("dd-mmm-yyyy");
    sheet.getRange(`P2:P${matrix.length}`).setNumberFormat("dd-mmm-yyyy");
  }
}

await fs.mkdir(outputDir, { recursive: true });
const preview = await workbook.render({ sheetName: "WorkSpace", autoCrop: "all", scale: 0.7, format: "png" });
await fs.writeFile(`${outputDir}/workspace-preview.png`, new Uint8Array(await preview.arrayBuffer()));
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);
console.log(JSON.stringify({
  outputPath,
  sheets: tabs.map(([name]) => ({ name, rows: groups.get(name).length })),
  totalRecords: input.records.length,
}));
