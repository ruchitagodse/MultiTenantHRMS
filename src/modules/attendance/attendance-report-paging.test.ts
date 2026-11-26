import { describe, expect, it } from 'vitest';
import {
  buildAbsenceSummary,
  clampPage,
  employeeMatchesReportFilter,
  normalizeReportQuery,
  paginateCalculatedRows,
  sliceForPage
} from './attendance-report-paging';

describe('report query normalization', () => {
  it('falls back to safe defaults for missing or invalid values', () => {
    expect(normalizeReportQuery({})).toEqual({ page: 1, pageSize: 25, q: '', department: '' });
    expect(normalizeReportQuery({ page: 'abc', pageSize: '7', q: null, department: null })).toEqual({
      page: 1,
      pageSize: 25,
      q: '',
      department: ''
    });
    expect(normalizeReportQuery({ page: '-3' }).page).toBe(1);
    expect(normalizeReportQuery({ page: '0' }).page).toBe(1);
  });

  it('keeps valid values, trims text and bounds its length', () => {
    expect(normalizeReportQuery({ page: '3', pageSize: '50', q: '  asha ', department: ' Sales ' })).toEqual({
      page: 3,
      pageSize: 50,
      q: 'asha',
      department: 'Sales'
    });
    expect(normalizeReportQuery({ q: 'x'.repeat(500) }).q).toHaveLength(120);
    expect(normalizeReportQuery({ page: '99999999999' }).page).toBeLessThanOrEqual(100_000);
  });

  it('only allows the offered page sizes', () => {
    for (const size of [10, 25, 50, 100]) {
      expect(normalizeReportQuery({ pageSize: size }).pageSize).toBe(size);
    }
    expect(normalizeReportQuery({ pageSize: 1000 }).pageSize).toBe(25);
  });
});

describe('employee filter', () => {
  const employee = { displayName: 'Asha Rao', employeeCode: 'EMP-014', departmentName: 'Sales' };

  it('matches name, code and department text case-insensitively', () => {
    for (const q of ['asha', 'RAO', 'emp-014', 'sal']) {
      expect(employeeMatchesReportFilter(employee, { q, department: '' })).toBe(true);
    }
    expect(employeeMatchesReportFilter(employee, { q: 'nobody', department: '' })).toBe(false);
  });

  it('requires the exact department when one is chosen', () => {
    expect(employeeMatchesReportFilter(employee, { q: '', department: 'Sales' })).toBe(true);
    expect(employeeMatchesReportFilter(employee, { q: '', department: 'Sale' })).toBe(false);
    expect(employeeMatchesReportFilter({ ...employee, departmentName: null }, { q: '', department: 'Sales' })).toBe(false);
  });
});

describe('page maths', () => {
  it('slices pages and clamps a page past the end', () => {
    const items = Array.from({ length: 23 }, (_, index) => index + 1);

    expect(sliceForPage(items, 1, 10)).toHaveLength(10);
    expect(sliceForPage(items, 3, 10)).toEqual([21, 22, 23]);
    expect(clampPage(9, 23, 10)).toBe(3);
    expect(clampPage(2, 0, 10)).toBe(1);
  });

  it('summarizes absences by name and previews the first eight', () => {
    const entries = Array.from({ length: 10 }, (_, index) => ({
      employeeId: `e${String(index)}`,
      displayName: `Name ${String(9 - index)}`,
      days: index === 4 ? 0 : 1.5
    }));
    const summary = buildAbsenceSummary(entries);

    expect(summary.employeeCount).toBe(9);
    expect(summary.totalDays).toBe(13.5);
    expect(summary.top).toHaveLength(8);
    expect(summary.top[0].displayName).toBe('Name 0');
  });
});

describe('paginating a calculated report', () => {
  const row = (index: number, department: string, absent = 0, adjustedCells = 0) => ({
    employeeId: `e${String(index)}`,
    displayName: `Employee ${String(index).padStart(2, '0')}`,
    employeeCode: `C${String(index)}`,
    departmentName: department,
    summary: { workingDays: 20, presentAdjustedLeaves: 18.5, absent, lop: 1.5 },
    cells: Array.from({ length: 3 }, (_, cellIndex) => ({ isAdjusted: cellIndex < adjustedCells }))
  });
  const rows = Array.from({ length: 30 }, (_, index) => row(index + 1, index % 3 === 0 ? 'Sales' : 'Ops', index === 4 ? 2 : 0, index === 7 ? 2 : 0));
  const frozen = rows.map((entry) => ({
    employeeName: entry.displayName,
    employeeCode: entry.employeeCode,
    departmentName: entry.departmentName
  }));
  const run = (query: Parameters<typeof normalizeReportQuery>[0]) =>
    paginateCalculatedRows({
      rows,
      frozenRows: frozen,
      getFrozenName: (entry) => entry.employeeName,
      query: normalizeReportQuery(query)
    });

  it('returns one page with totals over everything that matches the filters', () => {
    const result = run({ pageSize: 10, page: 2 });

    expect(result.pageRows.map((entry) => entry.displayName)[0]).toBe('Employee 11');
    expect(result.pageRows).toHaveLength(10);
    expect(result.pageFrozenRows).toHaveLength(10);
    expect(result.paging).toMatchObject({ page: 2, totalPages: 3, totalEmployees: 30, frozenTotal: 30 });
    expect(result.paging.totals).toEqual({ employees: 30, workingDays: 600, presentAdjustedLeaves: 555, lop: 45 });
  });

  it('applies filters before slicing and totals', () => {
    const result = run({ pageSize: 10, department: 'Sales' });

    expect(result.paging.totalEmployees).toBe(10);
    expect(result.paging.totals.employees).toBe(10);
    expect(result.pageRows.every((entry) => entry.departmentName === 'Sales')).toBe(true);
    expect(result.paging.departments).toEqual(['Ops', 'Sales']);

    const searched = run({ q: 'employee 07' });
    expect(searched.paging.totalEmployees).toBe(1);
    expect(searched.paging.frozenTotal).toBe(1);
  });

  it('reports absences and adjusted days across everyone, ignoring filters', () => {
    const result = run({ department: 'Sales', pageSize: 10 });

    expect(result.paging.absence.employeeCount).toBe(1);
    expect(result.paging.absence.totalDays).toBe(2);
    expect(result.paging.absence.top[0]).toMatchObject({ displayName: 'Employee 05', days: 2 });
    expect(result.paging.adjustedDayCount).toBe(2);
  });

  it('clamps a page past the end instead of returning nothing', () => {
    const result = run({ pageSize: 10, page: 99 });

    expect(result.paging.page).toBe(3);
    expect(result.pageRows).toHaveLength(10);
  });
});
