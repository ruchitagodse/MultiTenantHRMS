import type { getTenantMonthlyAttendanceReportData } from './attendance.service';

type ReportData = Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>;
type ReportRow = Extract<ReportData['rows'][number], { displayName: string }>;
type ReportCell = ReportRow['cells'][number];

export const CSV_DISPLAY_OPTIONS = [
  { key: 'attendance', label: 'Attendance' },
  { key: 'login', label: 'Login' },
  { key: 'logout', label: 'Logout' },
  { key: 'break', label: 'Break' },
  { key: 'totalWork', label: 'Total work' },
  { key: 'workMode', label: 'Work mode' }
] as const;

export type CsvDisplayOptionKey = (typeof CSV_DISPLAY_OPTIONS)[number]['key'];

/** Reads the comma-separated `fields` query value; attendance is used when nothing valid is given. */
export const parseCsvDisplayOptions = (value: string | null | undefined) => {
  const requested = new Set((value ?? '').split(',').map((entry) => entry.trim()));
  const selected = CSV_DISPLAY_OPTIONS.filter((option) => requested.has(option.key));

  return selected.length > 0 ? selected : [CSV_DISPLAY_OPTIONS[0]];
};

const toCsvValue = (value: string | number | null | undefined) =>
  `"${String(value ?? '').replaceAll('"', '""')}"`;

/** Stops spreadsheet apps from running an employee name that starts like a formula. */
const guardFormula = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

const formatNumber = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

const formatWorkMode = (workMode: ReportCell['workMode']) =>
  workMode === 'wfo' ? 'Office' : workMode === 'wfh' ? 'WFH' : '--';

const getCellValue = (cell: ReportCell, option: CsvDisplayOptionKey) => {
  switch (option) {
    case 'attendance':
      return cell.code;
    case 'login':
      return cell.loginTimeLabel;
    case 'logout':
      return cell.logoutTimeLabel;
    case 'totalWork':
      return cell.totalWorkedLabel;
    case 'workMode':
      return formatWorkMode(cell.workMode);
    default:
      return cell.breakTimeLabel;
  }
};

/** CSV of the month matrix (the same layout the page used to build in the browser). */
export const buildAttendanceReportCsv = (
  data: ReportData,
  options: ReadonlyArray<{ key: CsvDisplayOptionKey; label: string }>
) => {
  const rows = data.rows as unknown as ReportRow[];
  const csvRows: Array<Array<string | number | null | undefined>> = [
    [
      '',
      ...data.days.map((day) => day.weekday),
      'Workday count - WFH',
      'Workday count - WFO',
      'Working days',
      'Present + adjusted leaves',
      'Absent',
      'Half day count',
      'LOP',
      'Late marks',
      'Exceeded work hours'
    ],
    ['Employee Name', ...data.days.map((day) => day.dayNumber), '', '', '', '', '', '', '', '', ''],
    ...rows.flatMap((row) =>
      options.map((option) => [
        guardFormula(`${row.displayName} - ${option.label}`),
        ...row.cells.map((cell) => getCellValue(cell, option.key)),
        option.key === 'attendance' ? row.summary.wfhWorkdays : '',
        option.key === 'attendance' ? row.summary.wfoWorkdays : '',
        option.key === 'attendance' ? row.summary.workingDays : '',
        option.key === 'attendance' ? formatNumber(row.summary.presentAdjustedLeaves) : '',
        option.key === 'attendance' ? formatNumber(row.summary.absent) : '',
        option.key === 'attendance' ? formatNumber(row.summary.halfDay) : '',
        option.key === 'attendance' ? row.summary.lop : '',
        option.key === 'attendance' ? row.summary.lateMarkCount : '',
        option.key === 'attendance'
          ? `${String(row.summary.exceededWorkDayCount)} days / ${row.summary.totalExceededWorkLabel}`
          : ''
      ])
    ),
    [''],
    ['Leave type', 'Meaning', 'Explanation'],
    ...data.legend.map((item) => [item.code, item.meaning, item.explanation])
  ];

  return csvRows.map((row) => row.map(toCsvValue).join(',')).join('\n');
};
