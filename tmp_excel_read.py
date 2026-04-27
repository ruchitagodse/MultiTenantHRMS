from openpyxl import load_workbook
from pathlib import Path
path = Path(r"E:\Faisal\projects\Employee Master File_ Karuyaki and UJustBe.xlsx")
wb = load_workbook(path, data_only=True)
print('SHEETS:', wb.sheetnames)
for ws in wb.worksheets:
    print(f'--- SHEET: {ws.title} rows={ws.max_row} cols={ws.max_column}')
    headers = [ws.cell(1, c).value for c in range(1, ws.max_column + 1)]
    print('HEADERS:', headers)
    for r in range(2, min(ws.max_row, 6) + 1):
        row = [ws.cell(r, c).value for c in range(1, ws.max_column + 1)]
        print(f'ROW {r}:', row)
