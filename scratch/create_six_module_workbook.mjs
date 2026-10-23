import fs from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = "outputs/six-module-workbook";
const outputPath = `${outputDir}/Six_Module_Workbook.xlsx`;
const workbook = Workbook.create();
const tabs = [
  ["Hire", "#2563EB"],
  ["Work", "#0F766E"],
  ["WorkSpace", "#7C3AED"],
  ["Grow", "#16A34A"],
  ["Exit", "#EA580C"],
  ["Settings", "#64748B"],
];

for (const [name, color] of tabs) {
  const sheet = workbook.worksheets.add(name);
  sheet.tabColor = color;
  sheet.showGridLines = false;
  sheet.getRange("A:Z").format.columnWidth = 16;
}

await fs.mkdir(outputDir, { recursive: true });
const file = await SpreadsheetFile.exportXlsx(workbook);
await file.save(outputPath);
console.log(JSON.stringify({ outputPath, sheets: tabs.map(([name]) => name) }));
