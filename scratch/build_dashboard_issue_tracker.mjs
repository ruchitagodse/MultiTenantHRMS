import fs from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const source = JSON.parse(await fs.readFile("scratch/issue_tracker_rows.json", "utf8"));
const outputDir = "outputs/consolidated-issue-tracker";
const outputPath = `${outputDir}/Issue_Tracker_Dashboard_Final.xlsx`;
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
const workbook = Workbook.create();
const dashboard = workbook.worksheets.add("Dashboard");
const groups = new Map(tabs.map(([name]) => [name, []]));
for (const record of source.records) groups.get(record.destination).push(record.values);

const headers = source.headers;
const dataWidths = [20, 13, 39, 22, 40, 64, 17, 19, 19, 17, 38, 25, 34, 30, 30, 30, 19, 30, 30, 24, 18, 17, 17, 17, 19, 17, 20, 20, 20, 22, 17, 70, 12];
const colNames = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA", "AB", "AC", "AD", "AE", "AF", "AG"];

function asExcelDate(value) {
  if (typeof value !== "string" || value.trim() === "") return value;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
  const local = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (local) return new Date(Date.UTC(Number(local[3]), Number(local[2]) - 1, Number(local[1])));
  return value;
}

for (const [name, color, tableName] of tabs) {
  const sheet = workbook.worksheets.add(name);
  const rows = groups.get(name).map((row) => row.map((value, index) => [7, 8, 16, 20].includes(index) ? asExcelDate(value) : value));
  const matrix = [headers, ...rows];
  sheet.getRange(`A1:AG${matrix.length}`).values = matrix;
  sheet.tabColor = color;
  sheet.showGridLines = false;
  sheet.freezePanes.freezeRows(1);
  sheet.getRange("A1:AG1").format.fill = "#17324D";
  sheet.getRange("A1:AG1").format.font = { bold: true, color: "#FFFFFF", size: 10 };
  sheet.getRange(`A1:AG${matrix.length}`).format.verticalAlignment = "top";
  sheet.getRange(`A2:AG${matrix.length}`).format.wrapText = true;
  for (let i = 0; i < dataWidths.length; i++) sheet.getRange(`${colNames[i]}:${colNames[i]}`).format.columnWidth = dataWidths[i];
  const table = sheet.tables.add(`A1:AG${matrix.length}`, true, tableName);
  table.style = "TableStyleMedium2";
  table.showFilterButton = true;
  if (rows.length) {
    sheet.getRange(`H2:I${matrix.length}`).setNumberFormat("dd-mmm-yyyy");
    sheet.getRange(`Q2:Q${matrix.length}`).setNumberFormat("dd-mmm-yyyy");
    const formulaColumns = [
      (row) => `=IF(B${row}="","Yes","No")`,
      (row) => `=IF(OR(G${row}="",G${row}="Unspecified"),"Yes","No")`,
      (row) => `=IF(H${row}="","Yes","No")`,
      (row) => `=IF(OR(J${row}="",J${row}="Unspecified"),"Yes","No")`,
      (row) => `=IF(AND(OR(G${row}="Open",G${row}="Pending",G${row}="In Progress",G${row}="Review",G${row}="Reopened"),T${row}=""),"Yes","No")`,
      (row) => `=IF(AND(OR(G${row}="Open",G${row}="Pending",G${row}="In Progress",G${row}="Review",G${row}="Reopened"),U${row}=""),"Yes","No")`,
      (row) => `=IF(AND(OR(G${row}="Open",G${row}="Pending",G${row}="In Progress",G${row}="Review",G${row}="Reopened"),V${row}=""),"Yes","No")`,
      (row) => `=IF(AND(G${row}="Closed",I${row}=""),"Yes","No")`,
      (row) => `=IF(OR(W${row}="Yes",X${row}="Yes",Y${row}="Yes",Z${row}="Yes",AA${row}="Yes",AB${row}="Yes",AC${row}="Yes",AD${row}="Yes"),"Yes","No")`,
    ];
    for (let column = 0; column < formulaColumns.length; column++) {
      const letter = colNames[22 + column];
      sheet.getRange(`${letter}2:${letter}${matrix.length}`).formulas = rows.map((_, index) => [formulaColumns[column](index + 2)]);
    }
  }
  sheet.getRange("G2:G1000").dataValidation = { rule: { type: "list", values: ["Open", "Pending", "In Progress", "Review", "Reopened", "Deferred", "Closed", "Unspecified"] } };
  sheet.getRange("J2:J1000").dataValidation = { rule: { type: "list", values: ["High", "Medium", "Low", "Unspecified"] } };
  sheet.getRange("V2:V1000").dataValidation = { rule: { type: "list", values: ["Critical", "High", "Medium", "Low"] } };
}

dashboard.showGridLines = false;
dashboard.tabColor = "#17324D";
dashboard.getRange("A1:R1").merge();
dashboard.getRange("A1").values = [["ISSUE TRACKER DASHBOARD"]];
dashboard.getRange("A2:R2").merge();
dashboard.getRange("A2").values = [["Overall issue status, priority, data quality, and distribution by destination sheet"]];
dashboard.getRange("A1:R1").format.fill = "#17324D";
dashboard.getRange("A1:R1").format.font = { bold: true, color: "#FFFFFF", size: 18 };
dashboard.getRange("A1:R1").format.rowHeight = 34;
dashboard.getRange("A2:R2").format.font = { color: "#526477", size: 10 };

dashboard.getRange("A4:F4").merge();
dashboard.getRange("A4").values = [["Dashboard Parameters"]];
dashboard.getRange("A4:F4").format.fill = "#DCE6F1";
dashboard.getRange("A4:F4").format.font = { bold: true, color: "#17324D", size: 11 };
dashboard.getRange("A5:F5").values = [["Destination sheet", "All", "Status", "All", "Priority", "All"]];
dashboard.getRange("A5:F5").format.fill = "#F1F5F9";
dashboard.getRange("A5:F5").format.verticalAlignment = "center";
dashboard.getRange("A5").format.font = { bold: true, color: "#334155" };
dashboard.getRange("C5").format.font = { bold: true, color: "#334155" };
dashboard.getRange("E5").format.font = { bold: true, color: "#334155" };
dashboard.getRange("B5").format.fill = "#FFFFFF";
dashboard.getRange("D5").format.fill = "#FFFFFF";
dashboard.getRange("F5").format.fill = "#FFFFFF";
dashboard.getRange("B5").dataValidation = { rule: { type: "list", values: ["All", ...tabs.map(([name]) => name)] } };
dashboard.getRange("D5").dataValidation = { rule: { type: "list", values: ["All", "Open", "Pending", "In Progress", "Review", "Reopened", "Deferred", "Closed", "Unspecified"] } };
dashboard.getRange("F5").dataValidation = { rule: { type: "list", values: ["All", "High", "Medium", "Low", "Unspecified"] } };

const sheetRef = (name, column) => `'${name}'!$${column}$2:$${column}$1000`;
const totalRange = (name) => sheetRef(name, "A");
const statusRange = (name) => sheetRef(name, "G");
const priorityRange = (name) => sheetRef(name, "J");
const qualityColumn = {
  "Missing issue ID": "W",
  "Status unspecified": "X",
  "Missing raised date": "Y",
  "Priority unspecified": "Z",
  "Active owner missing": "AA",
  "Active due date missing": "AB",
  "Active impact missing": "AC",
  "Closed without resolved date": "AD",
  "Records with any data flags": "AE",
};
const qualityRange = (name, label) => sheetRef(name, qualityColumn[label]);
const destinationGate = (name) => `OR($B$5="All",$B$5="${name}")`;
const statusFilter = `$D$5`;
const priorityFilter = `$F$5`;

function countAll({ status = null, priority = null, quality = null, ignoreStatus = false, ignorePriority = false } = {}) {
  return tabs.map(([name]) => {
    const criteria = [totalRange(name), `"<>"`];
    if (status !== null) criteria.push(statusRange(name), `"${status}"`);
    else if (!ignoreStatus) criteria.push(statusRange(name), `IF(${statusFilter}="All","*",${statusFilter})`);
    if (priority !== null) criteria.push(priorityRange(name), `"${priority}"`);
    else if (!ignorePriority) criteria.push(priorityRange(name), `IF(${priorityFilter}="All","*",${priorityFilter})`);
    if (quality !== null) criteria.push(qualityRange(name, quality), `"Yes"`);
    return `IF(${destinationGate(name)},COUNTIFS(${criteria.join(",")}),0)`;
  }).join("+");
}

const statuses = ["Open", "Pending", "In Progress", "Review", "Reopened", "Closed", "Deferred", "Unspecified"];
const priorities = ["High", "Medium", "Low", "Unspecified"];
const qualityItems = [
  ["Missing issue ID", "Missing issue ID"],
  ["Status unspecified", "Status unspecified"],
  ["Missing raised date", "Missing raised date"],
  ["Priority unspecified", "Priority unspecified"],
  ["Active owner missing", "Active owner missing"],
  ["Active due date missing", "Active due date missing"],
  ["Active impact missing", "Active impact missing"],
  ["Closed without resolved date", "Closed without resolved date"],
  ["Records with any data flags", null],
];

// The sheet-level table is the dashboard's compact formula-backed analysis source.
dashboard.getRange("A24:T24").merge();
dashboard.getRange("A24").values = [["Sheet-wise Analysis"]];
dashboard.getRange("A24:T24").format.fill = "#DCE6F1";
dashboard.getRange("A24:T24").format.font = { bold: true, color: "#17324D", size: 11 };
const sheetHeaders = ["Destination sheet", "Issues in view", "Open", "Pending", "In Progress", "Review", "Reopened", "Closed", "Deferred", "Unspecified status", "High priority", "Missing ID", "Missing status", "Missing raised date", "Missing priority", "Active owner missing", "Active due date missing", "Active impact missing", "Closed missing resolved date", "Records with any flags"];
dashboard.getRange("A25:T25").values = [sheetHeaders];
dashboard.getRange("A25:T25").format.fill = "#17324D";
dashboard.getRange("A25:T25").format.font = { bold: true, color: "#FFFFFF", size: 9 };
dashboard.getRange("A25:T25").format.wrapText = true;
dashboard.getRange("A25:T25").format.rowHeight = 34;

const sheetDataRows = tabs.map(([name], index) => {
  const row = 26 + index;
  const values = Array(20).fill(null);
  values[0] = name;
  return { row, values, name };
});
dashboard.getRange(`A26:T${25 + tabs.length}`).values = sheetDataRows.map((x) => x.values);

function formulaForSheetCount(name, row, { status = null, priority = null, quality = null, ignoreStatus = false, ignorePriority = false } = {}) {
  const criteria = [totalRange(name), `"<>"`];
  if (status !== null) criteria.push(statusRange(name), `"${status}"`);
  else if (!ignoreStatus) criteria.push(statusRange(name), `IF(${statusFilter}="All","*",${statusFilter})`);
  if (priority !== null) criteria.push(priorityRange(name), `IF(${priorityFilter}="All","${priority}",IF(${priorityFilter}="${priority}","${priority}","__NO_MATCH__"))`);
  else if (!ignorePriority) criteria.push(priorityRange(name), `IF(${priorityFilter}="All","*",${priorityFilter})`);
  if (quality !== null) criteria.push(qualityRange(name, quality), `"Yes"`);
  const gate = `OR($B$5="All",$B$5="${name}")`;
  let statusGate = "TRUE";
  if (status !== null) statusGate = `OR(${statusFilter}="All",${statusFilter}="${status}")`;
  return `=IF(AND(${gate},${statusGate}),COUNTIFS(${criteria.join(",")}),0)`;
}

for (const { row, name } of sheetDataRows) {
  dashboard.getRange(`B${row}`).formulas = [[formulaForSheetCount(name, row)]];
  for (let index = 0; index < statuses.length; index++) {
    const column = String.fromCharCode(67 + index);
    dashboard.getRange(`${column}${row}`).formulas = [[formulaForSheetCount(name, row, { status: statuses[index] })]];
  }
  dashboard.getRange(`K${row}`).formulas = [[formulaForSheetCount(name, row, { priority: "High" })]];
  for (let index = 0; index < qualityItems.length; index++) {
    const [label, flag] = qualityItems[index];
    const column = String.fromCharCode(76 + index);
    const formula = flag === null
      ? formulaForSheetCount(name, row, { quality: label })
      : formulaForSheetCount(name, row, { quality: flag });
    dashboard.getRange(`${column}${row}`).formulas = [[formula]];
  }
}

const totalRow = 26 + tabs.length;
dashboard.getRange(`A${totalRow}`).values = [["All selected sheets"]];
dashboard.getRange(`B${totalRow}:T${totalRow}`).formulas = [[...Array.from({ length: 19 }, (_, i) => `=SUM(${String.fromCharCode(66 + i)}26:${String.fromCharCode(66 + i)}${totalRow - 1})`)]];
dashboard.getRange(`A${totalRow}:T${totalRow}`).format.fill = "#E8EEF5";
dashboard.getRange(`A${totalRow}:T${totalRow}`).format.font = { bold: true, color: "#17324D" };

dashboard.getRange("A11:B11").merge();
dashboard.getRange("A11").values = [["Status mix (selected destination and priority)"]];
dashboard.getRange("D11:E11").merge();
dashboard.getRange("D11").values = [["Priority mix (selected destination and status)"]];
dashboard.getRange("G11:H11").merge();
dashboard.getRange("G11").values = [["Data quality"]];
for (const range of ["A11:B11", "D11:E11", "G11:H11"]) {
  dashboard.getRange(range).format.fill = "#DCE6F1";
  dashboard.getRange(range).format.font = { bold: true, color: "#17324D", size: 10 };
}
dashboard.getRange("A12:B12").values = [["Status", "Count"]];
dashboard.getRange("D12:E12").values = [["Priority", "Count"]];
dashboard.getRange("G12:H12").values = [["Data check", "Count"]];
for (const range of ["A12:B12", "D12:E12", "G12:H12"]) {
  dashboard.getRange(range).format.fill = "#17324D";
  dashboard.getRange(range).format.font = { bold: true, color: "#FFFFFF" };
}
dashboard.getRange("A13:A20").values = statuses.map((value) => [value]);
dashboard.getRange("D13:D16").values = priorities.map((value) => [value]);
dashboard.getRange("G13:G21").values = qualityItems.map(([label]) => [label]);
for (let i = 0; i < statuses.length; i++) dashboard.getRange(`B${13 + i}`).formulas = [[`=${countAll({ status: statuses[i], ignorePriority: false })}`]];
for (let i = 0; i < priorities.length; i++) dashboard.getRange(`E${13 + i}`).formulas = [[`=${countAll({ priority: priorities[i], ignoreStatus: false })}`]];
for (let i = 0; i < qualityItems.length; i++) {
  const [label] = qualityItems[i];
  const formula = `=${countAll({ quality: label })}`;
  dashboard.getRange(`H${13 + i}`).formulas = [[formula]];
}

dashboard.getRange("A7:C7").merge();
dashboard.getRange("D7:F7").merge();
dashboard.getRange("G7:I7").merge();
dashboard.getRange("J7:L7").merge();
dashboard.getRange("M7:O7").merge();
dashboard.getRange("P7:R7").merge();
dashboard.getRange("A8:C9").merge();
dashboard.getRange("D8:F9").merge();
dashboard.getRange("G8:I9").merge();
dashboard.getRange("J8:L9").merge();
dashboard.getRange("M8:O9").merge();
dashboard.getRange("P8:R9").merge();
dashboard.getRange("A7:R7").format.fill = "#E8EEF5";
dashboard.getRange("A7:R7").format.font = { bold: true, color: "#334155", size: 9 };
dashboard.getRange("A7:R7").format.horizontalAlignment = "center";
dashboard.getRange("A8:R9").format.fill = "#F8FAFC";
dashboard.getRange("A8:R9").format.font = { bold: true, color: "#17324D", size: 21 };
dashboard.getRange("A8:R9").format.horizontalAlignment = "center";
dashboard.getRange("A8:R9").format.verticalAlignment = "center";
dashboard.getRange("A7").values = [["ISSUE RECORDS"]];
dashboard.getRange("D7").values = [["ACTIVE"]];
dashboard.getRange("G7").values = [["CLOSED"]];
dashboard.getRange("J7").values = [["DEFERRED"]];
dashboard.getRange("M7").values = [["HIGH PRIORITY"]];
dashboard.getRange("P7").values = [["RECORDS WITH DATA FLAGS"]];
dashboard.getRange("A8").formulas = [[`=B${totalRow}`]];
dashboard.getRange("D8").formulas = [[`=SUM(C${totalRow}:G${totalRow})`]];
dashboard.getRange("G8").formulas = [[`=H${totalRow}`]];
dashboard.getRange("J8").formulas = [[`=I${totalRow}`]];
dashboard.getRange("M8").formulas = [[`=K${totalRow}`]];
dashboard.getRange("P8").formulas = [[`=T${totalRow}`]];

dashboard.getRange("A23:T23").merge();
dashboard.getRange("A23").values = [["Sheet-wise figures respond to the selected status and priority. The destination selector focuses the view on one sheet."]];
dashboard.getRange("A23:T23").format.font = { italic: true, color: "#526477", size: 9 };

const widths = [23, 13, 14, 14, 16, 14, 25, 14, 14, 18, 15, 13, 15, 18, 17, 20, 22, 18, 22, 18];
for (let i = 0; i < widths.length; i++) dashboard.getRange(`${String.fromCharCode(65 + i)}:${String.fromCharCode(65 + i)}`).format.columnWidth = widths[i];
dashboard.getRange("A11:H21").format.verticalAlignment = "center";
dashboard.getRange("A25:T34").format.verticalAlignment = "center";
dashboard.getRange("A25:T34").format.wrapText = true;
dashboard.getRange("B26:T34").format.horizontalAlignment = "center";
dashboard.getRange("A26:T34").format.rowHeight = 25;
dashboard.freezePanes.freezeRows(5);

const statusChart = dashboard.charts.add("bar", dashboard.getRange("A12:B20"));
statusChart.title = "Issues by Status";
statusChart.setPosition("J11", "R22");
statusChart.legend = { position: "bottom" };
statusChart.yAxis = { numberFormatCode: "0", numberFormatSourceLinked: false };
const destinationChart = dashboard.charts.add("bar", dashboard.getRange(`A25:B${totalRow - 1}`));
destinationChart.title = "Issue Records by Destination Sheet";
destinationChart.setPosition("J40", "R56");
destinationChart.legend = { position: "bottom" };
destinationChart.yAxis = { numberFormatCode: "0", numberFormatSourceLinked: false };

await fs.mkdir(outputDir, { recursive: true });
workbook.recalculate();
const preview = await workbook.render({ sheetName: "Dashboard", autoCrop: "all", scale: 0.75, format: "png" });
await fs.writeFile(`${outputDir}/dashboard-preview.png`, new Uint8Array(await preview.arrayBuffer()));
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);
const summary = await workbook.inspect({ kind: "sheet,table,drawing", maxChars: 5000, tableMaxRows: 3, tableMaxCols: 5 });
console.log(JSON.stringify({ outputPath, summary: summary.ndjson }));
