import { describe, expect, it } from 'vitest';
import {
  buildCellFromStoredRow,
  buildHistoryEntry,
  buildReportDayRecord,
  buildReportRowFromStoredRows,
  getAvailableAdjustments,
  isAdjustmentType,
  overrideForAdjustmentType,
  planReportSync,
  type AdjustableDayFacts,
  type ReportCellInput,
  type ReportDayRecord,
  type ReportStoreDeps,
  type StoredDayRow
} from './attendance-report-store.logic';

const deps: ReportStoreDeps = {
  getAttendancePayable: ({ code, isLateMarkPenalty, lateMarkPenaltyMode }) => {
    if (code === 'P / LM') return isLateMarkPenalty && lateMarkPenaltyMode === 'lop_half_day' ? 0.5 : 0;
    if (code === 'P') return 1;
    if (code === 'HD' || code.startsWith('HD/')) return 0.5;
    return 0;
  },
  formatTime: (value) => (value ? value.toISOString().slice(11, 19) : '--'),
  formatMinutes: (minutes) => `${String(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, '0')}m`,
  breakWarningMinutes: 60
};

const cell = (dateKey: string, overrides: Partial<ReportCellInput> = {}): ReportCellInput => ({
  dateKey,
  code: 'P',
  isScheduledWorkingDay: true,
  isHoliday: false,
  paidLeaveFraction: 0,
  lopLeaveFraction: 0,
  workMode: 'wfo',
  firstLoginAt: `${dateKey}T09:00:00.000Z`,
  lastLogoutAt: `${dateKey}T18:00:00.000Z`,
  hasActiveSession: false,
  timezone: 'UTC',
  totalWorkedMinutes: 540,
  breakMinutes: 30,
  scheduledWorkMinutes: 480,
  exceededWorkMinutes: 60,
  scheduleStartTime: '09:00',
  loginLateMinutes: 0,
  lateMarkGraceMinutes: 15,
  allowedLateMarksPerMonth: 2,
  lateMarkSequenceNumber: null,
  isLateLogin: false,
  isLateMarkPenalty: false,
  lateMarkPenaltyMode: null,
  isBeforeJoinDate: false,
  ...overrides
});

const record = (c: ReportCellInput, finalCell: ReportCellInput | null = null, adjustmentId: string | null = null) =>
  buildReportDayRecord({ tenantId: 't', periodId: 'p', employeeId: 'e1', cell: c, finalCell, adjustmentId }, deps);

const stored = (r: ReportDayRecord, id: string): StoredDayRow => ({ ...r, id });

const facts = (overrides: Partial<AdjustableDayFacts> = {}): AdjustableDayFacts => ({
  isServiceDay: true,
  isScheduledWorkingDay: true,
  isHoliday: false,
  calculatedCode: 'P',
  finalCode: 'P',
  isLateMark: false,
  isLateMarkPenalty: false,
  loginLateMinutes: 0,
  lateMarkGraceMinutes: 15,
  hasActiveSession: false,
  paidLeaveFraction: 0,
  lopLeaveFraction: 0,
  activeAdjustmentType: null,
  ...overrides
});

const typesOf = (day: AdjustableDayFacts) => getAvailableAdjustments(day).map((option) => option.type);

describe('saved attendance report records', () => {
  it('stores a present day as one payable day with no loss of pay', () => {
    expect(record(cell('2026-09-21'))).toMatchObject({
      calculatedCode: 'P',
      finalCode: 'P',
      calculatedPayable: 1,
      finalPayable: 1,
      calculatedLop: 0,
      finalLop: 0,
      isAdjusted: false,
      isServiceDay: true
    });
  });

  it('counts a half day as 0.5 payable and 0.5 LOP, and an absence as 1 LOP', () => {
    expect(record(cell('2026-09-22', { code: 'HD' }))).toMatchObject({ finalPayable: 0.5, finalLop: 0.5 });
    expect(record(cell('2026-09-25', { code: 'A' }))).toMatchObject({ finalPayable: 0, finalLop: 1 });
  });

  it('keeps the calculated result next to an adjusted final result and the raw times', () => {
    const day = record(
      cell('2026-09-22', { code: 'HD', lastLogoutAt: '2026-09-22T16:00:00.000Z' }),
      cell('2026-09-22', { code: 'P', lastLogoutAt: '2026-09-22T16:00:00.000Z' }),
      'adj-1'
    );

    expect(day).toMatchObject({
      calculatedCode: 'HD',
      calculatedPayable: 0.5,
      calculatedLop: 0.5,
      finalCode: 'P',
      finalPayable: 1,
      finalLop: 0,
      finalAttendancePayable: 1,
      isAdjusted: true,
      appliedAdjustmentId: 'adj-1'
    });
    expect(day.lastLogoutAt?.toISOString()).toBe('2026-09-22T16:00:00.000Z');
  });

  it('takes the late-mark fields from the final result', () => {
    const day = record(
      cell('2026-09-23', { isLateLogin: true, lateMarkSequenceNumber: 3, isLateMarkPenalty: true, lateMarkPenaltyMode: 'lop_half_day', code: 'P / LM' }),
      cell('2026-09-23', { isLateLogin: false, lateMarkSequenceNumber: null, isLateMarkPenalty: false, lateMarkPenaltyMode: 'lop_half_day', code: 'P' }),
      'adj-2'
    );

    expect(day).toMatchObject({
      calculatedCode: 'P / LM',
      calculatedPayable: 0.5,
      finalCode: 'P',
      finalPayable: 1,
      isLateMark: false,
      lateMarkSequence: null,
      isLateMarkPenalty: false
    });
  });

  it('does not mark a day as adjusted when only another day\'s adjustment changed it', () => {
    const day = record(
      cell('2026-09-30', { code: 'P', isLateLogin: true, lateMarkSequenceNumber: 3 }),
      cell('2026-09-30', {
        code: 'P / LM',
        isLateLogin: true,
        lateMarkSequenceNumber: 3,
        isLateMarkPenalty: true,
        lateMarkPenaltyMode: 'lop_half_day'
      })
    );

    expect(day).toMatchObject({
      calculatedCode: 'P',
      finalCode: 'P / LM',
      finalPayable: 0.5,
      finalLop: 0.5,
      // Only the day HR adjusted is marked as adjusted; a day whose penalty moved because of it is not.
      isAdjusted: false,
      appliedAdjustmentId: null,
      isLateMarkPenalty: true
    });
  });
});

describe('adjustment types', () => {
  it('recognises only the three offered adjustments', () => {
    expect(isAdjustmentType('full_day')).toBe(true);
    expect(isAdjustmentType('full_day_late_mark')).toBe(true);
    expect(isAdjustmentType('waive_late_mark')).toBe(true);
    expect(isAdjustmentType('P')).toBe(false);
    expect(isAdjustmentType('toString')).toBe(false);
  });

  it('tells the calculator what each adjustment does', () => {
    expect(overrideForAdjustmentType('full_day')).toEqual({ treatAsFullDay: true, waiveLateMark: true });
    expect(overrideForAdjustmentType('full_day_late_mark')).toEqual({ treatAsFullDay: true, waiveLateMark: false });
    expect(overrideForAdjustmentType('waive_late_mark')).toEqual({ treatAsFullDay: false, waiveLateMark: true });
  });
});

describe('which adjustments fit a day', () => {
  it('offers only "count as full day" for a half day that was not late', () => {
    expect(typesOf(facts({ calculatedCode: 'HD', finalCode: 'HD', loginLateMinutes: 5 }))).toEqual(['full_day']);
  });

  it('also offers "full day and late mark" when a half day started late', () => {
    expect(typesOf(facts({ calculatedCode: 'HD', finalCode: 'HD', loginLateMinutes: 45 }))).toEqual([
      'full_day',
      'full_day_late_mark'
    ]);
  });

  it('does not offer the late-mark variant when late marks are not enabled', () => {
    expect(
      typesOf(facts({ calculatedCode: 'HD', finalCode: 'HD', loginLateMinutes: 45, lateMarkGraceMinutes: null }))
    ).toEqual(['full_day']);
  });

  it('hides the adjustment that is already active and offers the other one', () => {
    expect(
      typesOf(
        facts({ calculatedCode: 'HD', finalCode: 'P', loginLateMinutes: 45, activeAdjustmentType: 'full_day' })
      )
    ).toEqual(['full_day_late_mark']);
  });

  it('offers to waive a late mark on any late day, labelled by what it does', () => {
    expect(getAvailableAdjustments(facts({ isLateMark: true }))).toEqual([
      { type: 'waive_late_mark', label: 'Waive late mark' }
    ]);
    expect(
      getAvailableAdjustments(
        facts({ calculatedCode: 'P / LM', finalCode: 'P / LM', isLateMark: true, isLateMarkPenalty: true })
      )
    ).toEqual([{ type: 'waive_late_mark', label: 'Convert to P (waive late mark)' }]);
  });

  it('offers nothing on days an adjustment does not apply to', () => {
    const none: Array<Partial<AdjustableDayFacts>> = [
      {}, // on-time full day
      { calculatedCode: 'A', finalCode: 'A' },
      { calculatedCode: 'PL', finalCode: 'PL', paidLeaveFraction: 1 },
      { calculatedCode: 'HD', finalCode: 'HD', lopLeaveFraction: 0.5 },
      { calculatedCode: 'WO', finalCode: 'WO', isScheduledWorkingDay: false },
      { calculatedCode: 'NH', finalCode: 'NH', isHoliday: true },
      { calculatedCode: '', finalCode: '', isServiceDay: false },
      { calculatedCode: '', finalCode: '' }, // future or unmarked day
      { calculatedCode: 'HD', finalCode: 'HD', hasActiveSession: true },
      { isLateMark: false, activeAdjustmentType: 'waive_late_mark' } // already waived
    ];

    for (const overrides of none) {
      expect(typesOf(facts(overrides))).toEqual([]);
    }
  });
});

describe('saved attendance report storage', () => {
  it('plans creates, updates, unchanged rows and removals', () => {
    const unchanged = record(cell('2026-09-21'));
    const changedBefore = record(cell('2026-09-22', { code: 'HD' }));
    const changedAfter = record(cell('2026-09-22', { code: 'P' }));
    const created = record(cell('2026-09-23'));
    const removedEmployeeDay = { ...record(cell('2026-09-24')), employeeId: 'gone' };

    const plan = planReportSync(
      [stored(unchanged, 's1'), stored(changedBefore, 's2'), stored(removedEmployeeDay, 's3')],
      [unchanged, changedAfter, created]
    );

    expect(plan.unchanged).toBe(1);
    expect(plan.toCreate.map((r) => r.businessDateKey)).toEqual(['2026-09-23']);
    expect(plan.toUpdate).toHaveLength(1);
    expect(plan.toUpdate[0]).toMatchObject({ id: 's2', finalChanged: true });
    expect(plan.toDeleteIds).toEqual(['s3']);
  });

  it('does not flag a final change when only non-visible details move', () => {
    const before = record(cell('2026-09-21'));
    const after = record(cell('2026-09-21', { totalWorkedMinutes: 545 }));
    const plan = planReportSync([stored(before, 's1')], [after]);

    expect(plan.toUpdate[0]).toMatchObject({ finalChanged: false });
  });

  it('builds a history entry with old and new final values', () => {
    const before = stored(record(cell('2026-09-22', { code: 'HD' })), 's1');
    const after = record(cell('2026-09-22', { code: 'HD' }), cell('2026-09-22', { code: 'P' }), 'adj');
    const entry = buildHistoryEntry({
      tenantId: 't',
      periodId: 'p',
      periodStatus: 'open',
      changeSource: 'adjustment',
      changedByMembershipId: 'm1',
      adjustmentId: 'adj',
      note: 'client visit',
      before,
      after
    });

    expect(entry).toMatchObject({
      oldCode: 'HD',
      newCode: 'P',
      oldPayable: 0.5,
      newPayable: 1,
      oldLop: 0.5,
      newLop: 0,
      changeSource: 'adjustment',
      note: 'client visit'
    });
  });

  it('rebuilds monthly totals from stored rows and follows adjustments', () => {
    const dateKeys = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24'];
    const build = (adjusted: boolean) => {
      const rows = [
        record(cell('2026-09-21')),
        record(
          cell('2026-09-22', { code: 'HD' }),
          adjusted ? cell('2026-09-22', { code: 'P' }) : null,
          adjusted ? 'adj' : null
        ),
        record(cell('2026-09-23', { code: 'A' })),
        record(cell('2026-09-24', { code: 'WO', isScheduledWorkingDay: false }))
      ].map((r, index) => stored(r, `s${String(index)}`));

      return buildReportRowFromStoredRows(
        {
          employee: {
            employeeId: 'e1',
            employeeCode: 'E1',
            displayName: 'X',
            departmentName: null,
            joinDate: null,
            lastWorkingDay: null
          },
          dayRowsByDateKey: new Map(rows.map((r) => [r.businessDateKey, r])),
          dateKeys,
          historyDateKeys: new Set(adjusted ? ['2026-09-22'] : []),
          adjustmentTypeById: new Map<string, string>(adjusted ? [['adj', 'full_day']] : []),
          fromDateKey: '2026-09-21',
          toDateKey: '2026-09-24',
          fallbackTimezone: 'UTC'
        },
        deps
      );
    };

    const base = build(false);
    const adjusted = build(true);

    expect(base.summary).toMatchObject({ workingDays: 3, presentAdjustedLeaves: 1.5, absent: 1, halfDay: 1, lop: 1.5 });
    expect(adjusted.summary).toMatchObject({ workingDays: 3, presentAdjustedLeaves: 2, absent: 1, halfDay: 0, lop: 1 });
    expect(adjusted.cells[1]).toMatchObject({
      code: 'P',
      isAdjusted: true,
      calculatedCode: 'HD',
      hasHistory: true,
      adjustmentType: 'full_day'
    });
    expect(base.cells[1]).toMatchObject({
      code: 'HD',
      isAdjusted: false,
      calculatedCode: null,
      hasHistory: false,
      adjustmentType: null
    });
  });

  it('shows login, logout, active session and pre-joining labels like the live report', () => {
    const flags = { hasHistory: false, fallbackTimezone: 'UTC', adjustmentType: null };
    const normal = buildCellFromStoredRow(stored(record(cell('2026-09-21')), 's1'), deps, flags);
    const active = buildCellFromStoredRow(
      stored(record(cell('2026-09-22', { hasActiveSession: true, lastLogoutAt: null })), 's2'),
      deps,
      flags
    );
    const beforeJoin = buildCellFromStoredRow(
      stored(record(cell('2026-09-01', { code: '', isBeforeJoinDate: true, totalWorkedMinutes: 0, breakMinutes: 0 })), 's3'),
      deps,
      flags
    );

    expect(normal).toMatchObject({ loginTimeLabel: '09:00:00', logoutTimeLabel: '18:00:00', totalWorkedLabel: '9h 00m', breakTimeLabel: '0h 30m', isTotalWorkExceeded: true, isLongBreak: false });
    expect(active.logoutTimeLabel).toBe('Active');
    expect(beforeJoin).toMatchObject({ code: '', loginTimeLabel: '--', logoutTimeLabel: '--', totalWorkedLabel: '--', isBeforeJoinDate: true });
  });
});
