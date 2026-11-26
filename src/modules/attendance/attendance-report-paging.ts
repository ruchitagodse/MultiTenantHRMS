/**
 * Server-side paging for the attendance report: the page, filters and totals are worked out
 * on the server so the browser only receives one page of employees.
 */

export const REPORT_PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_REPORT_PAGE_SIZE = 25;
export const REPORT_FILTER_MAX_LENGTH = 120;
const MAX_PAGE = 100_000;
const ABSENCE_PREVIEW_COUNT = 8;

export type AttendanceReportQuery = {
  page: number;
  pageSize: number;
  q: string;
  department: string;
};

export type AttendanceReportQueryInput = {
  page?: string | number | null;
  pageSize?: string | number | null;
  q?: string | null;
  department?: string | null;
};

const round2 = (value: number) => Number(value.toFixed(2));

/** Turns untrusted URL values into a safe query: valid page, allowed page size, bounded text. */
export const normalizeReportQuery = (input: AttendanceReportQueryInput): AttendanceReportQuery => {
  const page = Math.floor(Number(input.page));
  const pageSize = Number(input.pageSize);

  return {
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
    pageSize: (REPORT_PAGE_SIZES as readonly number[]).includes(pageSize)
      ? pageSize
      : DEFAULT_REPORT_PAGE_SIZE,
    q: (input.q ?? '').trim().slice(0, REPORT_FILTER_MAX_LENGTH),
    department: (input.department ?? '').trim().slice(0, REPORT_FILTER_MAX_LENGTH)
  };
};

export type FilterableEmployee = {
  displayName: string;
  employeeCode: string | null;
  departmentName: string | null;
};

/** Same matching the page used in the browser: text search plus an exact department. */
export const employeeMatchesReportFilter = (
  employee: FilterableEmployee,
  query: Pick<AttendanceReportQuery, 'q' | 'department'>
) => {
  const term = query.q.toLowerCase();
  const matchesSearch =
    !term ||
    employee.displayName.toLowerCase().includes(term) ||
    (employee.employeeCode ?? '').toLowerCase().includes(term) ||
    (employee.departmentName ?? '').toLowerCase().includes(term);
  const matchesDepartment = !query.department || employee.departmentName === query.department;

  return matchesSearch && matchesDepartment;
};

export const getPageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));

export const clampPage = (page: number, total: number, pageSize: number) =>
  Math.min(page, getPageCount(total, pageSize));

export const sliceForPage = <T>(items: T[], page: number, pageSize: number) =>
  items.slice((page - 1) * pageSize, page * pageSize);

export type AttendanceReportTotals = {
  employees: number;
  workingDays: number;
  presentAdjustedLeaves: number;
  lop: number;
};

export type AttendanceReportAbsence = {
  employeeCount: number;
  totalDays: number;
  top: Array<{ employeeId: string; displayName: string; days: number }>;
};

export type AttendanceReportPaging = {
  page: number;
  pageSize: number;
  totalPages: number;
  /** Employees matching the current filters. */
  totalEmployees: number;
  /** Rows in the payroll snapshot table matching the filters (0 when there is none). */
  frozenTotal: number;
  q: string;
  department: string;
  departments: string[];
  totals: AttendanceReportTotals;
  /** Across all employees, ignoring filters: used by the approve-for-payroll warning. */
  absence: AttendanceReportAbsence;
  adjustedDayCount: number;
};

export const emptyReportPaging = (query: AttendanceReportQuery): AttendanceReportPaging => ({
  page: 1,
  pageSize: query.pageSize,
  totalPages: 1,
  totalEmployees: 0,
  frozenTotal: 0,
  q: query.q,
  department: query.department,
  departments: [],
  totals: { employees: 0, workingDays: 0, presentAdjustedLeaves: 0, lop: 0 },
  absence: { employeeCount: 0, totalDays: 0, top: [] },
  adjustedDayCount: 0
});

export const buildAbsenceSummary = (
  absentByEmployee: Array<{ employeeId: string; displayName: string; days: number }>
): AttendanceReportAbsence => {
  const withAbsence = absentByEmployee
    .filter((entry) => entry.days > 0)
    .sort((left, right) => left.displayName.localeCompare(right.displayName));

  return {
    employeeCount: withAbsence.length,
    totalDays: round2(withAbsence.reduce((total, entry) => total + entry.days, 0)),
    top: withAbsence.slice(0, ABSENCE_PREVIEW_COUNT).map((entry) => ({ ...entry, days: round2(entry.days) }))
  };
};

type PageableRow = FilterableEmployee & {
  employeeId: string;
  summary: { workingDays: number; presentAdjustedLeaves: number; absent: number; lop: number };
  cells: Array<{ isAdjusted?: boolean }>;
};

type PageableFrozenRow = { employeeCode: string | null; departmentName: string | null };

/**
 * Filters and slices a report that was calculated in full (live calculation or payroll
 * snapshot). The browser then receives one page, with totals computed over the filtered set.
 */
export const paginateCalculatedRows = <R extends PageableRow, F extends PageableFrozenRow>(input: {
  rows: R[];
  frozenRows: F[] | null;
  getFrozenName: (row: F) => string;
  query: AttendanceReportQuery;
}) => {
  const { rows, query } = input;
  const filtered = rows.filter((row) => employeeMatchesReportFilter(row, query));
  const page = clampPage(query.page, filtered.length, query.pageSize);
  const pageRows = sliceForPage(filtered, page, query.pageSize);
  const filteredFrozen = input.frozenRows
    ? input.frozenRows.filter((row) =>
        employeeMatchesReportFilter(
          {
            displayName: input.getFrozenName(row),
            employeeCode: row.employeeCode,
            departmentName: row.departmentName
          },
          query
        )
      )
    : [];
  const frozenPage = clampPage(query.page, filteredFrozen.length, query.pageSize);
  const departments = Array.from(
    new Set(
      rows
        .map((row) => row.departmentName?.trim())
        .filter((value): value is string => Boolean(value))
    )
  ).sort((left, right) => left.localeCompare(right));

  const paging: AttendanceReportPaging = {
    page,
    pageSize: query.pageSize,
    totalPages: getPageCount(filtered.length, query.pageSize),
    totalEmployees: filtered.length,
    frozenTotal: filteredFrozen.length,
    q: query.q,
    department: query.department,
    departments,
    totals: {
      employees: filtered.length,
      workingDays: filtered.reduce((total, row) => total + row.summary.workingDays, 0),
      presentAdjustedLeaves: round2(
        filtered.reduce((total, row) => total + row.summary.presentAdjustedLeaves, 0)
      ),
      lop: round2(filtered.reduce((total, row) => total + row.summary.lop, 0))
    },
    absence: buildAbsenceSummary(
      rows.map((row) => ({
        employeeId: row.employeeId,
        displayName: row.displayName,
        days: row.summary.absent
      }))
    ),
    adjustedDayCount: rows.reduce(
      (total, row) => total + row.cells.filter((cell) => cell.isAdjusted).length,
      0
    )
  };

  return {
    pageRows,
    pageFrozenRows: input.frozenRows ? sliceForPage(filteredFrozen, frozenPage, query.pageSize) : null,
    filteredRows: filtered,
    filteredFrozenRows: filteredFrozen,
    paging
  };
};
