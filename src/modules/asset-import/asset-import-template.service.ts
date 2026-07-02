import { deflateRawSync } from 'node:zlib';

const ASSET_IMPORT_HEADERS = [
  'Asset Tag',
  'Asset Description',
  'Asset type',
  'Item Type',
  'Serial number',
  'Owner',
  'Current user',
  'Previous user',
  'Manufacturer',
  'Model',
  'Colour',
  'Vendor',
  'Vendor Name',
  'Vendor Code',
  'Vendor ID',
  'Vendor Details',
  'Remarks',
  'Purchase / Rental price',
  'Purchase date/ Use Date',
  'Status'
] as const;

const xmlEscape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const crc32Table = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let crc = i;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

const crc32 = (buffer: Uint8Array) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crc32Table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (~crc) >>> 0;
};

const writeUInt16LE = (value: number) => {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value, 0);
  return buffer;
};

const writeUInt32LE = (value: number) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0, 0);
  return buffer;
};

const buildZipArchive = (files: Array<{ name: string; data: string | Buffer }>) => {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const raw = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, 'utf8');
    const compressed = deflateRawSync(raw);
    const useCompression = compressed.length < raw.length;
    const data = useCompression ? compressed : raw;
    const compressionMethod = useCompression ? 8 : 0;
    const crc = crc32(raw);
    const fileName = Buffer.from(file.name, 'utf8');

    const localHeader = Buffer.concat([
      writeUInt32LE(0x04034b50),
      writeUInt16LE(20),
      writeUInt16LE(0),
      writeUInt16LE(compressionMethod),
      writeUInt16LE(0),
      writeUInt16LE(0),
      writeUInt32LE(crc),
      writeUInt32LE(data.length),
      writeUInt32LE(raw.length),
      writeUInt16LE(fileName.length),
      writeUInt16LE(0),
      fileName
    ]);

    localParts.push(localHeader, data);

    const centralHeader = Buffer.concat([
      writeUInt32LE(0x02014b50),
      writeUInt16LE(20),
      writeUInt16LE(20),
      writeUInt16LE(0),
      writeUInt16LE(compressionMethod),
      writeUInt16LE(0),
      writeUInt16LE(0),
      writeUInt32LE(crc),
      writeUInt32LE(data.length),
      writeUInt32LE(raw.length),
      writeUInt16LE(fileName.length),
      writeUInt16LE(0),
      writeUInt16LE(0),
      writeUInt16LE(0),
      writeUInt16LE(0),
      writeUInt32LE(0),
      writeUInt32LE(offset),
      fileName
    ]);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endOfCentralDirectory = Buffer.concat([
    writeUInt32LE(0x06054b50),
    writeUInt16LE(0),
    writeUInt16LE(0),
    writeUInt16LE(files.length),
    writeUInt16LE(files.length),
    writeUInt32LE(centralDirectory.length),
    writeUInt32LE(offset),
    writeUInt16LE(0)
  ]);

  return Buffer.concat([...localParts, centralDirectory, endOfCentralDirectory]);
};

const columnNameFromIndex = (index: number) => {
  let n = index + 1;
  let result = '';

  while (n > 0) {
    const remainder = (n - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    n = Math.floor((n - 1) / 26);
  }

  return result;
};

const buildWorksheetXml = (rows: string[][]) => {
  const rowXml = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const cellRef = columnNameFromIndex(columnIndex) + String(rowIndex + 1);
          if (value === '') {
            return '';
          }

          if (
            Number.isFinite(Number(value)) &&
            value.trim() !== '' &&
            /^-?\d+(\.\d+)?$/.test(value.trim())
          ) {
            return `<c r="${cellRef}"><v>${xmlEscape(value)}</v></c>`;
          }

          return `<c r="${cellRef}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
        })
        .join('');

      return '<row r="' + String(rowIndex + 1) + '">' + cells + '</row>';
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`;
};

const buildWorkbookXml = (sheetNames: string[]) => {
  const sheets = sheetNames
    .map(
      (sheetName, index) =>
        '<sheet name="' +
        xmlEscape(sheetName) +
        '" sheetId="' +
        String(index + 1) +
        '" r:id="rId' +
        String(index + 1) +
        '"/>'
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets}</sheets></workbook>`;
};

const buildWorkbookRelsXml = (sheetCount: number) => {
  const sheetRels = Array.from({ length: sheetCount }, (_, index) =>
    '<Relationship Id="rId' +
    String(index + 1) +
    '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' +
    String(index + 1) +
    '.xml"/>'
  ).join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheetRels +
    '<Relationship Id="rId' +
    String(sheetCount + 1) +
    '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
  );
};

const buildRootRelsXml = () =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

const buildContentTypesXml = () =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

const buildStylesXml = () =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`;

const buildCorePropsXml = () => {
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>ujustgrow</dc:creator><cp:lastModifiedBy>ujustgrow</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
};

const buildAppPropsXml = (sheetNames: string[]) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>ujustgrow</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>' +
  String(sheetNames.length) +
  '</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size="' +
  String(sheetNames.length) +
  '" baseType="lpstr">' +
  sheetNames.map((sheetName) => '<vt:lpstr>' + xmlEscape(sheetName) + '</vt:lpstr>').join('') +
  '</vt:vector></TitlesOfParts></Properties>';

const buildAssetImportWorkbook = () => {
  const assetImportSheetRows = [
    [...ASSET_IMPORT_HEADERS],
    [
      'ASSET-001',
      'Demo Laptop',
      'Laptop',
      'Notebook',
      'SN-001',
      'Operations',
      '',
      '',
      'Dell',
      'Latitude 5440',
      'Black',
      'Acme Corp',
      'Acme Corp',
      'ACM-001',
      '',
      'Preferred vendor',
      'New hire laptop',
      '1200',
      '2026-06-01',
      'available'
    ],
    [
      'ASSET-002',
      'Conference Monitor',
      'Display',
      'Monitor',
      'SN-002',
      'Facilities',
      '',
      '',
      'LG',
      '27UL500',
      'White',
      'Northstar Supplies',
      'Northstar Supplies',
      'NS-200',
      '',
      'Use for meeting rooms',
      'Shared room screen',
      '450',
      '2026-05-18',
      'available'
    ]
  ];

  const guideSheetRows = [
    ['Asset Import Guide', ''],
    ['Purpose', 'Import asset master records using the supported CSV column layout.'],
    ['Step 1', 'Download this sample workbook and review the Guide sheet first.'],
    ['Step 2', 'Use the Asset_Import sheet as the column reference when preparing your CSV file.'],
    ['Step 3', 'Populate required fields: Asset Tag, Asset Description, and Asset type.'],
    ['Step 4', 'If vendor fields are provided, Vendor, Vendor Code, or Vendor ID must already exist as an active vendor.'],
    ['Step 5', 'Preview the CSV before import and resolve any invalid rows first.'],
    ['Step 6', 'Import only after the preview shows the expected create and update counts.'],
    ['Required fields', 'Asset Tag, Asset Description, Asset type'],
    ['Supported date format', 'Use YYYY-MM-DD where dates are provided. Example: 2026-06-15'],
    ['Status values', 'available, allocated, under maintenance, retired, disposed, archived'],
    ['Duplicate handling', 'If Asset Tag already exists in the system, the row updates that asset. Duplicate Asset Tags inside the same CSV are rejected in preview.'],
    ['Vendor validation', 'Vendor references are optional, but when included they must resolve to an existing active vendor record.'],
    ['Allocation guidance', 'This import updates asset master records only. Employee allocation and Common Space allocation should be completed after import from the normal asset workflows.'],
    ['Important note', 'Imported rows cannot be reverted from the Asset Import screen. Review the preview carefully before confirming import.'],
    ['Example row', 'Asset Tag: ASSET-001 | Asset Description: Demo Laptop | Asset type: Laptop | Vendor Code: ACM-001 | Purchase date/ Use Date: 2026-06-01 | Status: available']
  ];

  const files = [
    { name: '[Content_Types].xml', data: buildContentTypesXml() },
    { name: '_rels/.rels', data: buildRootRelsXml() },
    { name: 'docProps/app.xml', data: buildAppPropsXml(['Asset_Import', 'Guide']) },
    { name: 'docProps/core.xml', data: buildCorePropsXml() },
    { name: 'xl/workbook.xml', data: buildWorkbookXml(['Asset_Import', 'Guide']) },
    { name: 'xl/_rels/workbook.xml.rels', data: buildWorkbookRelsXml(2) },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', data: buildWorksheetXml(assetImportSheetRows) },
    { name: 'xl/worksheets/sheet2.xml', data: buildWorksheetXml(guideSheetRows) }
  ];

  return buildZipArchive(files);
};

export const buildAssetImportSampleWorkbook = () => buildAssetImportWorkbook();
