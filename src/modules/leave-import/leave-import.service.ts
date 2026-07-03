import { deflateRawSync, inflateRawSync } from 'node:zlib';
import {
  LeaveApprovalStageStatus,
  LeaveCancellationSource,
  LeaveRequestStatus,
  LeaveTypeStatus
} from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, ValidationError } from '@/shared/errors';
import { getEffectiveLeavePolicy } from '@/modules/leave-settings/leave-settings.service';
import { ensureTenantLeaveBuckets } from '@/modules/leave-buckets/leave-buckets.service';
import {
  createLeaveRequestAccounting,
  getEmployeeLeaveBucketBalanceSnapshot,
  markLeaveRequestAccountingConsumed,
  releaseLeaveRequestAccounting,
  refreshEmployeeLeaveBalanceSnapshot
} from '@/modules/leave-balance/leave-balance.service';
import type { TenantScopedSession } from '@/modules/auth-session/types';

type LeavePolicySummary = Awaited<ReturnType<typeof getEffectiveLeavePolicy>>;

type LeaveImportRowInput = {
  employeeCode: string;
  leaveCode: string;
  startDate: string;
  endDate: string;
  leavesDuration: number;
  status: LeaveRequestStatus;
  reason: string | null;
};

type ParsedWorkbookRow = LeaveImportRowInput & {
  rowNumber: number;
};

type LeaveImportPreviewRow = ParsedWorkbookRow & {
  employeeName: string | null;
  leaveTypeName: string | null;
  valid: boolean;
  warnings: string[];
  errors: string[];
  normalizedStartDate: string | null;
  normalizedEndDate: string | null;
};

type LeaveImportPreviewSummary = {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  approvedRows: number;
  pendingRows: number;
  declinedRows: number;
  cancelledRows: number;
  totalDuration: number;
  employeesAffected: number;
  leaveTypesUsed: number;
};

export type LeaveImportPreview = {
  summary: LeaveImportPreviewSummary;
  rows: LeaveImportPreviewRow[];
  lossOfPayLeaveTypeCode: string | null;
  lossOfPayLeaveTypeName: string | null;
};

export type LeaveImportCommitResult = LeaveImportPreview & {
  importedRows: number;
};

type ResolvedLeaveType = {
  id: string;
  tenantId: string;
  bucketId: string | null;
  name: string;
  code: string;
  status: LeaveTypeStatus;
  isPaid: boolean;
  countsTowardBalance: boolean;
};

type ResolvedEmployee = {
  id: string;
  employeeCode: string | null;
  displayName: string;
  employmentStatus: string;
  actualConfirmationDate: Date | null;
};

const LEAVE_IMPORT_HEADERS = [
  'Employee Code',
  'Leave Code',
  'DOL or Start Date',
  'DOR or End Date',
  'Leaves Duration',
  'Status',
  'Reason'
] as const;

const STATUS_VALUES: LeaveRequestStatus[] = ['approved', 'pending', 'declined', 'cancelled'];

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;
const IMPORT_TIME_ZONE = 'Asia/Kolkata';

const xmlEscape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const formatIsoDate = (date: Date) => date.toISOString().slice(0, 10);

const getCurrentLeaveYear = () => new Date().getUTCFullYear();

const normalizeCode = (value: string | null | undefined) => (value ?? '').trim().toUpperCase();

const createDateOnlyUtc = (year: number, monthIndex: number, day: number) =>
  new Date(Date.UTC(year, monthIndex, day, 12));

const normalizeDateOnly = (date: Date) =>
  createDateOnlyUtc(
    Number(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: IMPORT_TIME_ZONE,
        year: 'numeric'
      })
        .formatToParts(date)
        .find((part) => part.type === 'year')?.value ?? date.getUTCFullYear()
    ),
    Number(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: IMPORT_TIME_ZONE,
        month: '2-digit'
      })
        .formatToParts(date)
        .find((part) => part.type === 'month')?.value ?? String(date.getUTCMonth() + 1)
    ) - 1,
    Number(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: IMPORT_TIME_ZONE,
        day: '2-digit'
      })
        .formatToParts(date)
        .find((part) => part.type === 'day')?.value ?? String(date.getUTCDate())
    )
  );

const normalizeMaybeString = (value: unknown) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
};

const decodeXmlEntities = (value: string) =>
  value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");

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

const columnIndexFromLetters = (letters: string) =>
  letters
    .toUpperCase()
    .split('')
    .reduce((index, letter) => index * 26 + (letter.charCodeAt(0) - 64), 0) - 1;

const getExcelDateFromSerial = (serial: number) => {
  const days = Math.floor(serial);
  const fractional = serial - days;
  // EXCEL_EPOCH already accounts for Excel's 1900 date-system offset.
  const date = new Date(EXCEL_EPOCH + days * DAY_MS + Math.round(fractional * DAY_MS));
  return normalizeDateOnly(date);
};

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11
};

const tryParseDate = (value: unknown): Date | null => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return normalizeDateOnly(value);
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = getExcelDateFromSerial(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const raw = value.trim();
  if (!raw) {
    return null;
  }

  if (/^\d+(\.\d+)?$/.test(raw)) {
    const date = getExcelDateFromSerial(Number(raw));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const date = createDateOnlyUtc(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const slashMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3].length === 2 ? `20${slashMatch[3]}` : slashMatch[3]);
    const maybeMonthFirst = createDateOnlyUtc(year, first - 1, second);
    if (!Number.isNaN(maybeMonthFirst.getTime()) && maybeMonthFirst.getUTCMonth() === first - 1) {
      return maybeMonthFirst;
    }

    const maybeDayFirst = createDateOnlyUtc(year, second - 1, first);
    return Number.isNaN(maybeDayFirst.getTime()) ? null : maybeDayFirst;
  }

  const monthNameMatch = raw.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[-/ ](\d{2,4})$/);
  if (monthNameMatch) {
    const day = Number(monthNameMatch[1]);
    const monthIndex = MONTH_NAME_TO_INDEX[monthNameMatch[2].toLowerCase()];
    const year = Number(
      monthNameMatch[3].length === 2 ? `20${monthNameMatch[3]}` : monthNameMatch[3]
    );

    if (Number.isInteger(monthIndex)) {
      const date = createDateOnlyUtc(year, monthIndex, day);
      if (!Number.isNaN(date.getTime()) && date.getUTCMonth() === monthIndex) {
        return date;
      }
    }
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : normalizeDateOnly(parsed);
};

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

const buildWorksheetXml = (rows: string[][]) => {
  const rowXml = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const cellRef = columnNameFromIndex(columnIndex) + String(rowIndex + 1);
          if (value === '') {
            return '';
          }

          if (Number.isFinite(Number(value)) && value.trim() !== '' && /^-?\d+(\.\d+)?$/.test(value.trim())) {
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

const buildLeaveImportWorkbook = () => {
  const leaveImportSheetRows = [
    [...LEAVE_IMPORT_HEADERS],
  ];

  const guideSheetRows = [
    ['Leave Import Guide', ''],
    ['Purpose', 'Import historical leave rows for an employee into the tenant leave workflow.'],
    ['Step 1', 'Download the sample Excel file.'],
    ['Step 2', 'Add the employee historical data in the sample workbook only.'],
    ['Step 3', 'For a one-day leave, DOL and DOR must be the same.'],
    ['Step 4', 'Half-day leave is counted as 0.5.'],
    ['Step 5', 'Any fraction like 1.5 or 4.5 must be broken into 1 + 0.5 or 4 + 0.5 before upload.'],
    ['Step 6', 'Upload the workbook, preview the import, and cross-check the preview totals with the KPI data.'],
    ['Step 7', 'Verify the preview, then import the rows. Imported rows cannot be reverted here.'],
    ['Employee Code', 'Use the unique employee code from the employee record.'],
    ['Leave Code', 'Use the leave type code from Settings -> Leave -> Leave Types.'],
    ['Date format', 'Use YYYY-MM-DD. The importer also accepts common Excel date cells.'],
    ['Status values', 'approved, pending, declined, cancelled'],
    ['Example employee path', 'Tenant Portal -> Employees -> open employee -> Leave tab -> Import Leave'],
    ['Example leave code path', 'Tenant Portal -> Settings -> Leave -> Leave Types'],
    ['Help', 'Before import make sure opening balance/carry-forward is added for the employee.'],
    ['Help', 'Only this year leave will be added.'],
    ['Help', 'Half leave is supported only for single-day rows using 0.5. Multi-day fractional rows must be split before upload.'],
    ['Note', 'The importer calculates paid leave and Loss of Pay automatically from balance and accrual.'],
    ['', ''],
    ['Sample row', 'Employee Code: KSPL000004 | Leave Code: ANNUAL | DOL: 2026-01-02 | DOR: 2026-01-05 | Leaves Duration: 1 | Status: approved'],
    ['Sample half-day row', 'Employee Code: KSPL000004 | Leave Code: ANNUAL | DOL: 2026-01-09 | DOR: 2026-01-09 | Leaves Duration: 0.5 | Status: approved']
  ];

  const files = [
    {
      name: '[Content_Types].xml',
      data: buildContentTypesXml()
    },
    {
      name: '_rels/.rels',
      data: buildRootRelsXml()
    },
    {
      name: 'docProps/app.xml',
      data: buildAppPropsXml(['Leave_Import', 'Guide'])
    },
    {
      name: 'docProps/core.xml',
      data: buildCorePropsXml()
    },
    {
      name: 'xl/workbook.xml',
      data: buildWorkbookXml(['Leave_Import', 'Guide'])
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: buildWorkbookRelsXml(2)
    },
    {
      name: 'xl/styles.xml',
      data: buildStylesXml()
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: buildWorksheetXml(leaveImportSheetRows)
    },
    {
      name: 'xl/worksheets/sheet2.xml',
      data: buildWorksheetXml(guideSheetRows)
    }
  ];

  return buildZipArchive(files);
};

const unzipArchive = (buffer: Buffer) => {
  const entries = new Map<string, Buffer>();
  const signature = 0x06054b50;
  let eocdIndex = -1;

  for (let index = buffer.length - 22; index >= 0; index -= 1) {
    if (buffer.readUInt32LE(index) === signature) {
      eocdIndex = index;
      break;
    }
  }

  if (eocdIndex < 0) {
    throw new ValidationError('Uploaded file is not a valid Excel workbook');
  }

  const centralDirectoryOffset = buffer.readUInt32LE(eocdIndex + 16);
  const totalEntries = buffer.readUInt16LE(eocdIndex + 10);
  let cursor = centralDirectoryOffset;

  for (let entryIndex = 0; entryIndex < totalEntries; entryIndex += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new ValidationError('Uploaded file is not a valid Excel workbook');
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const fileName = buffer.toString('utf8', cursor + 46, cursor + 46 + fileNameLength);
    const localHeaderFileNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localHeaderExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localHeaderFileNameLength + localHeaderExtraLength;
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);
    const fileData =
      compressionMethod === 8
        ? inflateRawSync(compressedData)
        : Buffer.from(compressedData);

    if (fileData.length !== uncompressedSize) {
      throw new ValidationError('Uploaded file is corrupted or incomplete');
    }

    entries.set(fileName, fileData);
    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
};

const extractSheetRows = (xml: string, sharedStrings: string[]) => {
  const rowMatches = [...xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];

  return rowMatches.map((rowMatch) => {
    const rowXml = rowMatch[2];
    const cells = new Map<number, string>();
    const cellMatches = [...rowXml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)];

    for (const cellMatch of cellMatches) {
      const attributes = cellMatch[1];
      const cellXml = cellMatch[2];
      const refMatch = attributes.match(/\br="([A-Z]+)(\d+)"/);
      const typeMatch = attributes.match(/\bt="([^"]+)"/);

      if (!refMatch) {
        continue;
      }

      const colIndex = columnIndexFromLetters(refMatch[1]);
      const cellType = typeMatch ? typeMatch[1] : '';
      let value = '';

      if (cellType === 'inlineStr') {
        const textMatch = cellXml.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        value = textMatch ? decodeXmlEntities(textMatch[1]) : '';
      } else if (cellType === 's') {
        const valueMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        const sharedStringIndex = valueMatch ? Number(valueMatch[1]) : Number.NaN;
        value =
          Number.isInteger(sharedStringIndex) &&
          sharedStringIndex >= 0 &&
          sharedStringIndex < sharedStrings.length
            ? sharedStrings[sharedStringIndex]
            : '';
      } else {
        const valueMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        value = valueMatch ? valueMatch[1] : '';
      }

      cells.set(colIndex, value);
    }

    const maxIndex = Math.max(-1, ...cells.keys());
    return Array.from({ length: maxIndex + 1 }, (_, index) => cells.get(index) ?? '');
  });
};

const readWorkbookRows = (buffer: Buffer) => {
  const entries = unzipArchive(buffer);
  const sheet1 = entries.get('xl/worksheets/sheet1.xml');
  const sheet2 = entries.get('xl/worksheets/sheet2.xml');
  const sharedStringsXml = entries.get('xl/sharedStrings.xml');

  if (!sheet1 || !sheet2) {
    throw new ValidationError('Uploaded workbook must contain Leave_Import and Guide sheets');
  }

  const sharedStrings = sharedStringsXml
    ? [...sharedStringsXml.toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => {
        const textRuns = [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((textMatch) =>
          decodeXmlEntities(textMatch[1])
        );
        return textRuns.join('');
      })
    : [];

  return {
    leaveImportRows: extractSheetRows(sheet1.toString('utf8'), sharedStrings),
    guideRows: extractSheetRows(sheet2.toString('utf8'), sharedStrings)
  };
};

const parseLeaveImportWorkbookRows = (buffer: Buffer): ParsedWorkbookRow[] => {
  const { leaveImportRows } = readWorkbookRows(buffer);

  if (leaveImportRows.length === 0) {
    throw new ValidationError('Leave import workbook is missing the Leave_Import sheet header row');
  }

  const headers = leaveImportRows[0].map((header) => header.trim());
  const headerToIndex = new Map(headers.map((header, index) => [header, index]));

  for (const requiredHeader of LEAVE_IMPORT_HEADERS) {
    if (!headerToIndex.has(requiredHeader)) {
      throw new ValidationError(`Leave import workbook is missing the "${requiredHeader}" column`);
    }
  }

  const rows: ParsedWorkbookRow[] = [];

  for (let rowIndex = 1; rowIndex < leaveImportRows.length; rowIndex += 1) {
    const row = leaveImportRows[rowIndex];
    const normalizedRow = row.map((value) => normalizeMaybeString(value));

    if (normalizedRow.every((value) => value.length === 0)) {
      continue;
    }

    const get = (header: (typeof LEAVE_IMPORT_HEADERS)[number]) =>
      normalizedRow[headerToIndex.get(header) ?? -1] ?? '';

    const parsedDuration = Number(get('Leaves Duration'));
    const status = get('Status').toLowerCase() as LeaveRequestStatus;
    const startDate = get('DOL or Start Date');
    const endDate = get('DOR or End Date');

    rows.push({
      rowNumber: rowIndex + 1,
      employeeCode: get('Employee Code'),
      leaveCode: get('Leave Code'),
      startDate,
      endDate,
      leavesDuration: Number.isFinite(parsedDuration) ? parsedDuration : Number.NaN,
      status,
      reason: get('Reason') || null
    });
  }

  return rows;
};

const getInitialApprovalStages = (
  policy: LeavePolicySummary
): {
  managerApprovalStatus: LeaveApprovalStageStatus;
  hrApprovalStatus: LeaveApprovalStageStatus;
} => {
  switch (policy.approvalMode) {
    case 'manager_only':
      return {
        managerApprovalStatus: 'pending' as LeaveApprovalStageStatus,
        hrApprovalStatus: 'not_required' as LeaveApprovalStageStatus
      };
    case 'hr_only':
      return {
        managerApprovalStatus: 'not_required' as LeaveApprovalStageStatus,
        hrApprovalStatus: 'pending' as LeaveApprovalStageStatus
      };
    case 'manager_then_hr':
      return {
        managerApprovalStatus: 'pending' as LeaveApprovalStageStatus,
        hrApprovalStatus: 'waiting' as LeaveApprovalStageStatus
      };
    default:
      return {
        managerApprovalStatus: 'pending' as LeaveApprovalStageStatus,
        hrApprovalStatus: 'pending' as LeaveApprovalStageStatus
      };
  }
};

const getFinalApprovalStages = (
  policy: LeavePolicySummary,
  status: LeaveRequestStatus
): {
  managerApprovalStatus: LeaveApprovalStageStatus;
  hrApprovalStatus: LeaveApprovalStageStatus;
} => {
  if (status === 'pending') {
    return getInitialApprovalStages(policy);
  }

  if (status === 'declined') {
    return {
      managerApprovalStatus:
        policy.approvalMode === 'hr_only' ? 'not_required' : 'declined',
      hrApprovalStatus:
        policy.approvalMode === 'manager_only' ? 'not_required' : 'declined'
    };
  }

  return {
    managerApprovalStatus:
      policy.approvalMode === 'hr_only' ? 'not_required' : 'approved',
    hrApprovalStatus:
      policy.approvalMode === 'manager_only' ? 'not_required' : 'approved'
  };
};

const resolveLeaveImportPolicy = async (tenantId: string): Promise<LeavePolicySummary> => getEffectiveLeavePolicy(tenantId);

const buildLeaveImportSummary = (rows: LeaveImportPreviewRow[]): LeaveImportPreviewSummary => {
  const validRows = rows.filter((row) => row.valid);
  return {
    totalRows: rows.length,
    validRows: validRows.length,
    invalidRows: rows.length - validRows.length,
    approvedRows: rows.filter((row) => row.status === 'approved').length,
    pendingRows: rows.filter((row) => row.status === 'pending').length,
    declinedRows: rows.filter((row) => row.status === 'declined').length,
    cancelledRows: rows.filter((row) => row.status === 'cancelled').length,
    totalDuration: rows.reduce((total, row) => total + (Number.isFinite(row.leavesDuration) ? row.leavesDuration : 0), 0),
    employeesAffected: new Set(rows.map((row) => row.employeeCode.toUpperCase())).size,
    leaveTypesUsed: new Set(rows.map((row) => row.leaveCode.toUpperCase())).size
  };
};

const analyzeLeaveImportRows = async (
  tx: Prisma.TransactionClient | typeof prisma,
  tenantId: string,
  rawRows: ParsedWorkbookRow[],
  lossOfPayLeaveCode?: string | null
) => {
  const normalizedLossOfPayCode = normalizeCode(lossOfPayLeaveCode);

  if (!normalizedLossOfPayCode) {
    throw new ValidationError('Select a Loss of Pay leave code before previewing or importing the workbook');
  }

  const policy = await resolveLeaveImportPolicy(tenantId);
  await ensureTenantLeaveBuckets(tx, tenantId);
  const employeeCodes = Array.from(new Set(rawRows.map((row) => normalizeCode(row.employeeCode)).filter(Boolean)));
  const leaveCodes = Array.from(new Set(rawRows.map((row) => normalizeCode(row.leaveCode)).filter(Boolean)));

  const [employees, leaveTypes, selectedLossOfPayLeaveType, existingRequests] = await Promise.all([
    tx.employee.findMany({
      where: {
        tenantId,
        employeeCode: {
          in: employeeCodes
        }
      },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        employmentStatus: true,
        actualConfirmationDate: true
      }
    }),
    tx.leaveType.findMany({
      where: {
        tenantId,
        code: {
          in: leaveCodes
        }
      },
      select: {
        id: true,
        tenantId: true,
        bucketId: true,
        name: true,
        code: true,
        status: true,
        isPaid: true,
        countsTowardBalance: true
      }
    }),
    normalizedLossOfPayCode
      ? tx.leaveType.findFirst({
          where: {
            tenantId,
            code: normalizedLossOfPayCode
          },
          select: {
            id: true,
            tenantId: true,
            bucketId: true,
            name: true,
            code: true,
            status: true,
            isPaid: true,
            countsTowardBalance: true
          }
        })
      : Promise.resolve(null),
    tx.leaveRequest.findMany({
      where: {
        tenantId,
        employee: {
          employeeCode: {
            in: employeeCodes
          }
        }
      },
      select: {
        employeeId: true,
        leaveTypeId: true,
        leaveType: true,
        startDate: true,
        endDate: true,
        status: true
      }
    })
  ]);

  const employeeByCode = new Map(employees.map((employee) => [normalizeCode(employee.employeeCode ?? ''), employee]));
  const leaveTypeByCode = new Map(leaveTypes.map((leaveType) => [normalizeCode(leaveType.code), leaveType]));
  const seenRowKeys = new Set<string>();
  const previewRows: LeaveImportPreviewRow[] = [];

  if (normalizedLossOfPayCode && !selectedLossOfPayLeaveType) {
    throw new ValidationError(
      'Loss of Pay leave code ' + String(lossOfPayLeaveCode) + ' was not found in tenant leave settings.'
    );
  }

  if (selectedLossOfPayLeaveType && selectedLossOfPayLeaveType.status !== LeaveTypeStatus.active) {
    throw new ValidationError('Loss of Pay leave code ' + String(lossOfPayLeaveCode) + ' is not active.');
  }

  for (const rawRow of rawRows) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const normalizedEmployeeCode = normalizeCode(rawRow.employeeCode);
    const normalizedLeaveCode = normalizeCode(rawRow.leaveCode);
    const employee = employeeByCode.get(normalizedEmployeeCode) ?? null;
    const leaveType = leaveTypeByCode.get(normalizedLeaveCode) ?? null;
    const startDate = tryParseDate(rawRow.startDate);
    const endDate = tryParseDate(rawRow.endDate);

    if (!normalizedEmployeeCode) {
      errors.push('Employee Code is required.');
    }

    if (!normalizedLeaveCode) {
      errors.push('Leave Code is required.');
    }

    if (employee === null && normalizedEmployeeCode) {
      errors.push('Employee Code ' + rawRow.employeeCode + ' was not found in this tenant.');
    }

    if (leaveType === null && normalizedLeaveCode) {
      errors.push('Leave Code ' + rawRow.leaveCode + ' was not found in tenant leave settings.');
    }

    if (leaveType && leaveType.status !== LeaveTypeStatus.active) {
      errors.push('Leave Code ' + rawRow.leaveCode + ' is not active.');
    }

    if (!startDate) {
      errors.push('DOL or Start Date is invalid.');
    }

    if (!endDate) {
      errors.push('DOR or End Date is invalid.');
    }

    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      errors.push('DOL or Start Date must be on or before DOR or End Date.');
    }

    const currentLeaveYear = getCurrentLeaveYear();
    if (
      (startDate && startDate.getUTCFullYear() !== currentLeaveYear) ||
      (endDate && endDate.getUTCFullYear() !== currentLeaveYear)
    ) {
      errors.push('Leave import rows can only include the current leave year.');
    }

    if (!STATUS_VALUES.includes(rawRow.status)) {
      errors.push('Status must be approved, pending, declined, or cancelled.');
    }

    if (!Number.isFinite(rawRow.leavesDuration) || rawRow.leavesDuration <= 0) {
      errors.push('Leaves Duration must be greater than zero.');
    }

    const hasFractionalDuration =
      Number.isFinite(rawRow.leavesDuration) && Math.abs(rawRow.leavesDuration % 1) > 1e-8;
    const isSingleDayRange =
      startDate !== null && endDate !== null && startDate.getTime() === endDate.getTime();
    if (hasFractionalDuration && !isSingleDayRange) {
      errors.push(
        'This row contains a fractional duration across multiple days. For now, only single-day half leave (0.5) is supported. Please split the leave into separate rows and re-upload.'
      );
    } else if (hasFractionalDuration && Math.abs(rawRow.leavesDuration - 0.5) > 1e-8) {
      errors.push('Only 0.5 is supported for single-day half leave in this import.');
    }

    if (startDate && employee && leaveType) {
      const rowKey = [
        normalizedEmployeeCode,
        normalizedLeaveCode,
        formatIsoDate(startDate),
        formatIsoDate(endDate || startDate)
      ].join(':');

      if (seenRowKeys.has(rowKey)) {
        errors.push('This row duplicates another row in the uploaded workbook.');
      } else {
        seenRowKeys.add(rowKey);
      }

      const overlappingRequest = existingRequests.find((request) => {
        if (request.employeeId !== employee.id) {
          return false;
        }

        const rowEndDate = endDate || startDate;
        const overlaps =
          request.startDate.getTime() <= rowEndDate.getTime() &&
          request.endDate.getTime() >= startDate.getTime();
        const sameLeaveType =
          request.leaveTypeId === leaveType.id ||
          normalizeCode(request.leaveType) === normalizeCode(leaveType.name) ||
          normalizeCode(request.leaveType) === normalizeCode(leaveType.code);
        return overlaps && sameLeaveType && request.status !== LeaveRequestStatus.cancelled;
      });

      if (overlappingRequest) {
        errors.push(
          `This leave overlaps an existing ${overlappingRequest.status} leave request.`
        );
      }
    }

    if (
      employee &&
      policy.accrualEnabled &&
      policy.accrualStartsAfterProbation &&
      !employee.actualConfirmationDate
    ) {
      warnings.push(
        'Monthly accrual will not start until the employee has an actual confirmation date.'
      );
    }

    previewRows.push({
      ...rawRow,
      employeeName: employee?.displayName ?? null,
      leaveTypeName: leaveType?.name ?? null,
      valid: errors.length === 0,
      warnings,
      errors,
      normalizedStartDate: startDate ? formatIsoDate(startDate) : null,
      normalizedEndDate: endDate ? formatIsoDate(endDate) : null
    });
  }

  return {
    policy,
    employeeByCode,
    leaveTypeByCode,
    previewRows,
    summary: buildLeaveImportSummary(previewRows),
    lossOfPayLeaveTypeCode: selectedLossOfPayLeaveType?.code ?? null,
    lossOfPayLeaveTypeName: selectedLossOfPayLeaveType?.name ?? null
  };
};

const importLeaveRequestRow = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  employee: ResolvedEmployee,
  leaveType: ResolvedLeaveType,
  policy: LeavePolicySummary,
  row: LeaveImportPreviewRow,
  session: TenantScopedSession,
  lossOfPayLeaveTypeName: string | null
) => {
  const startDate = tryParseDate(row.startDate);
  const endDate = tryParseDate(row.endDate);

  if (!startDate || !endDate) {
    throw new ValidationError(`Row ${String(row.rowNumber)} has invalid leave dates`);
  }

  const approvalStages = getFinalApprovalStages(policy, row.status);
  const balanceSnapshot = await refreshEmployeeLeaveBalanceSnapshot(
    tx,
    tenantId,
    employee.id,
    endDate,
    policy
  );
  const bucketBalanceSnapshot =
    leaveType.isPaid && leaveType.countsTowardBalance && leaveType.bucketId
      ? await getEmployeeLeaveBucketBalanceSnapshot(
          tx,
          tenantId,
          employee.id,
          leaveType.bucketId,
          endDate,
          policy
        )
      : null;
  const totalDays = row.leavesDuration;
  const paidDays = Math.min(
    totalDays,
    Math.max(0, bucketBalanceSnapshot?.availablePaid ?? balanceSnapshot.availablePaid)
  );
  const lopDays = totalDays - paidDays;

  if (lopDays > 0 && !policy.allowLossOfPay) {
    throw new ValidationError('Paid balance is insufficient and Loss of Pay fallback is disabled');
  }

    if (lopDays > 0 && !lossOfPayLeaveTypeName) {
      throw new ValidationError(
        'Row ' + String(row.rowNumber) + ' requires a Loss of Pay leave code mapping before importing.'
      );
    }

  const leaveRequest = await tx.leaveRequest.create({
    data: {
      tenantId,
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      leaveType: leaveType.name,
      startDate,
      endDate,
      halfDayPlacement: 'none',
      reason: row.reason,
      status: row.status,
      managerApprovalStatus: approvalStages.managerApprovalStatus,
      hrApprovalStatus: approvalStages.hrApprovalStatus,
      reviewReason: [
        row.reason ?? 'Imported leave request',
        lossOfPayLeaveTypeName && lopDays > 0
          ? 'Loss of Pay mapped to ' + lossOfPayLeaveTypeName
          : null
      ]
        .filter((value): value is string => Boolean(value))
        .join(' | '),
      reviewedByMembershipId:
        row.status === 'approved' || row.status === 'declined' ? session.membershipId : null,
      reviewedAt:
        row.status === 'approved' || row.status === 'declined' ? new Date() : null,
      cancelReason: row.status === 'cancelled' ? row.reason : null,
      cancelledAt: row.status === 'cancelled' ? new Date() : null,
      cancelledByMembershipId: row.status === 'cancelled' ? session.membershipId : null,
      cancelSource: row.status === 'cancelled' ? LeaveCancellationSource.hr_admin : null
    }
  });

  await createLeaveRequestAccounting(tx, {
    tenantId,
    employeeId: employee.id,
    requestId: leaveRequest.id,
    bucketId: leaveType.bucketId,
    segments: [
      {
        leaveYear: startDate.getUTCFullYear(),
        startDate,
        endDate,
        totalDays,
        paidDays,
        lopDays
      }
    ]
  });

  if (row.status === 'approved') {
    await markLeaveRequestAccountingConsumed(tx, {
      tenantId,
      employeeId: employee.id,
      requestId: leaveRequest.id,
      reason: row.reason ?? 'Imported approved leave request'
    });
  } else if (row.status === 'declined' || row.status === 'cancelled') {
    await releaseLeaveRequestAccounting(tx, {
      tenantId,
      employeeId: employee.id,
      requestId: leaveRequest.id,
      reason:
        row.reason ??
        (row.status === 'declined'
          ? 'Imported declined leave request'
          : 'Imported cancelled leave request'),
      source: row.status === 'declined' ? 'declined' : 'cancelled'
    });
  }

  return leaveRequest.id;
};

const ensureLeaveImportEligibility = (row: LeaveImportPreviewRow) => {
  if (!row.valid) {
    throw new ValidationError(
      `Row ${String(row.rowNumber)} must be fixed before importing: ${row.errors.join(' ')}`
    );
  }
};

const ensureAdminContext = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for leave import');
  }
};

export const buildLeaveImportSampleWorkbook = () => buildLeaveImportWorkbook();

export const parseLeaveImportWorkbook = (fileBuffer: Buffer) =>
  parseLeaveImportWorkbookRows(fileBuffer);

export const previewLeaveImportWorkbook = async (input: {
  tenantId: string;
  fileBuffer: Buffer;
  lossOfPayLeaveCode?: string | null;
}) => {
  const rawRows = parseLeaveImportWorkbookRows(input.fileBuffer);
  const { previewRows, summary, lossOfPayLeaveTypeCode, lossOfPayLeaveTypeName } =
    await analyzeLeaveImportRows(prisma, input.tenantId, rawRows, input.lossOfPayLeaveCode);
  return {
    summary,
    rows: previewRows,
    lossOfPayLeaveTypeCode,
    lossOfPayLeaveTypeName
  } satisfies LeaveImportPreview;
};

export const importLeaveWorkbook = async (input: {
  tenantId: string;
  fileBuffer: Buffer;
  session: TenantScopedSession;
  lossOfPayLeaveCode?: string | null;
}) => {
  ensureAdminContext(input.session);

  return prisma.$transaction(async (tx) => {
    const rawRows = parseLeaveImportWorkbookRows(input.fileBuffer);
    const analyzed = await analyzeLeaveImportRows(
      tx,
      input.tenantId,
      rawRows,
      input.lossOfPayLeaveCode
    );
    const invalidRows = analyzed.previewRows.filter((row) => !row.valid);

    if (invalidRows.length > 0) {
      const firstError = invalidRows[0];
      throw new ValidationError(
        'Leave import contains invalid rows. Fix row ' + String(firstError.rowNumber) + ' before importing.'
      );
    }

    const importRows = [...analyzed.previewRows].sort((left, right) => {
      const leftDate = tryParseDate(left.startDate)?.getTime() ?? 0;
      const rightDate = tryParseDate(right.startDate)?.getTime() ?? 0;
      return leftDate - rightDate;
    });

    let importedRows = 0;

    for (const row of importRows) {
      ensureLeaveImportEligibility(row);
      const employee = analyzed.employeeByCode.get(normalizeCode(row.employeeCode));
      const leaveType = analyzed.leaveTypeByCode.get(normalizeCode(row.leaveCode));

      if (!employee || !leaveType) {
        throw new ValidationError(
          'Unable to resolve employee or leave type for row ' + String(row.rowNumber)
        );
      }

      const rowStart = tryParseDate(row.startDate);
      const rowEnd = tryParseDate(row.endDate);

      if (!rowStart || !rowEnd) {
        throw new ValidationError('Row ' + String(row.rowNumber) + ' has invalid leave dates');
      }

      const existingExactDuplicate = await tx.leaveRequest.findFirst({
        where: {
          tenantId: input.tenantId,
          employeeId: employee.id,
          OR: [
            {
              leaveTypeId: leaveType.id
            },
            {
              leaveType: leaveType.name
            },
            {
              leaveType: leaveType.code
            }
          ],
          startDate: rowStart,
          endDate: rowEnd
        },
        select: {
          id: true
        }
      });

      if (existingExactDuplicate) {
        throw new ConflictError(
          'Row ' + String(row.rowNumber) + ' duplicates an existing leave request in the tenant.'
        );
      }

      await importLeaveRequestRow(
        tx,
        input.tenantId,
        employee,
        leaveType,
        analyzed.policy,
        row,
        input.session,
        analyzed.lossOfPayLeaveTypeName
      );
      importedRows += 1;
    }

    const leaveYear = new Date().getUTCFullYear();
    const affectedEmployeeIds = Array.from(
      new Set(
        importRows
          .map((row) => analyzed.employeeByCode.get(normalizeCode(row.employeeCode))?.id)
          .filter((employeeId): employeeId is string => Boolean(employeeId))
      )
    );

    await Promise.all(
      affectedEmployeeIds.map((employeeId) =>
        refreshEmployeeLeaveBalanceSnapshot(tx, input.tenantId, employeeId, new Date(), analyzed.policy)
      )
    );

    return {
      ...analyzed,
      rows: analyzed.previewRows,
      importedRows,
      leaveYear
    } satisfies LeaveImportCommitResult & { leaveYear: number };
  });
};

export const parseLeaveImportPreview = async (input: {
  tenantId: string;
  fileBuffer: Buffer;
  lossOfPayLeaveCode?: string | null;
}) => previewLeaveImportWorkbook(input);

export const leaveImportUtils = {
  buildLeaveImportSampleWorkbook,
  parseLeaveImportWorkbook,
  previewLeaveImportWorkbook,
  importLeaveWorkbook
};
