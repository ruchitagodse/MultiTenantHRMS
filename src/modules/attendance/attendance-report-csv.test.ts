import { describe, expect, it } from 'vitest';
import {
  buildAttendanceReportCsv,
  CSV_DISPLAY_OPTIONS,
  parseCsvDisplayOptions
} from './attendance-report-csv';

type Report = Parameters<typeof buildAttendanceReportCsv>[0];

const cell = (code: string) => ({
  code,
  workMode: 'wfo',
  loginTimeLabel: '09:00:00',
  logoutTimeLabel: '18:00:00',
  totalWorkedLabel: '9h 00m',
  breakTimeLabel: '0h 30m'
});

const report = {
  days: [
    { dateKey: '2026-09-21', dayNumber: 21, weekday: 'Mon' },
    { dateKey: '2026-09-22', dayNumber: 22, weekday: 'Tue' }
  ],
  rows: [
    {
      displayName: 'Asha "AR" Rao',
      cells: [cell('P'), cell('HD')],
      summary: {
        wfhWorkdays: 0,
        wfoWorkdays: 2,
        workingDays: 2,
        presentAdjustedLeaves: 1.5,
        absent: 0,
        halfDay: 1,
        lop: 0.5,
        lateMarkCount: 0,
        exceededWorkDayCount: 1,
        totalExceededWorkLabel: '1h 00m'
      }
    },
    {
      displayName: '=HYPERLINK("http://example.test")',
      cells: [cell('P'), cell('P')],
      summary: {
        wfhWorkdays: 0,
        wfoWorkdays: 2,
        workingDays: 2,
        presentAdjustedLeaves: 2,
        absent: 0,
        halfDay: 0,
        lop: 0,
        lateMarkCount: 0,
        exceededWorkDayCount: 0,
        totalExceededWorkLabel: '--'
      }
    }
  ],
  legend: [{ code: 'P', meaning: 'Present', explanation: 'Employee completed attendance.' }]
} as unknown as Report;

describe('attendance report CSV', () => {
  it('uses attendance when no valid fields are requested', () => {
    expect(parseCsvDisplayOptions(null).map((option) => option.key)).toEqual(['attendance']);
    expect(parseCsvDisplayOptions('nonsense').map((option) => option.key)).toEqual(['attendance']);
    expect(parseCsvDisplayOptions('login,attendance,bogus').map((option) => option.key)).toEqual([
      'attendance',
      'login'
    ]);
  });

  it('writes the header, one line per employee and option, and the legend', () => {
    const lines = buildAttendanceReportCsv(report, [CSV_DISPLAY_OPTIONS[0], CSV_DISPLAY_OPTIONS[1]]).split('\n');

    expect(lines[0]).toContain('"Mon","Tue"');
    expect(lines[1]).toContain('"Employee Name","21","22"');
    expect(lines).toHaveLength(2 + 2 * 2 + 3);
    expect(lines[2]).toContain('"P","HD"');
    expect(lines[2]).toContain('"1.5"');
    expect(lines[3]).toContain('"09:00:00","09:00:00"');
    expect(lines[3].endsWith('"","","","","","","","",""')).toBe(true);
    expect(lines[lines.length - 1]).toBe('"P","Present","Employee completed attendance."');
  });

  it('escapes quotes and neutralizes names that start like a spreadsheet formula', () => {
    const lines = buildAttendanceReportCsv(report, [CSV_DISPLAY_OPTIONS[0]]).split('\n');

    expect(lines[2].startsWith('"Asha ""AR"" Rao - Attendance"')).toBe(true);
    expect(lines[3].startsWith('"\'=HYPERLINK(')).toBe(true);
  });
});
